// Studio serving the `@codaco/protocol-builder-core` host contract over its
// own storage: the sectioned draft, the lease table Studio's protocol sync
// keeps, and the protocol event log.
//
// The contract's lock is take-and-hold, with no renewal and no epoch, because
// one editor owns a section while it holds it. Studio's lease is a wall-clock
// expiry with a fencing epoch. The two are reconciled here and nowhere else:
// acquire takes the lease and hands the section back, the keeper renews it
// while the caller is alive (leases.ts), and every write re-reads the lease
// row inside its own transaction — that read, not the epoch a client presents,
// is what decides whether a write is admitted.
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { Effect, Redacted } from 'effect';
import type { SqlError } from 'effect/sql';

import { interfaceTextWithUpdates } from '@codaco/interview/supplied-wording';
import type {
  Presence,
  ResourceDescriptor,
  Revision,
  StageCodebookSection,
} from '@codaco/protocol-builder-core/contract/schemas';
import { retirableAssetsInSections } from '@codaco/protocol-builder-core/retired-assets';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  planEdgeTypeDirection,
  type EdgeTypeDirectionChange,
} from '@codaco/protocol-builder-core/sections/edge-type-direction';
import {
  assembledProtocol,
  entityTypeReferences,
  layoutReferences,
  stageReferences,
  sweepReferences,
  variableReferences,
  type CodebookSubject,
  type SectionReference,
} from '@codaco/protocol-builder-core/sections/references';
import {
  parseSectionId,
  sectionId as makeSectionId,
  type ProtocolSectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import {
  sectionShapeIssues,
  type SectionIssue,
} from '@codaco/protocol-builder-core/sections/validation';
import { type InterfaceTextUpdate } from '@codaco/protocol-validation';
import { Principal } from '@codaco/studio-contract/middleware/authenticated';
import type { Forbidden } from '@codaco/studio-contract/schema/errors';
import { SYNC_TABLES } from '@codaco/studio-sync/schema';
import type { Lease, UnknownSectionError } from '@codaco/studio-sync/server';

import { provideCaller } from '../audit/actor.ts';
import {
  audited,
  changed,
  unchanged,
  type AuditedResult,
  type AuditEventBody,
} from '../audit/audited.ts';
import { noAuditTransaction } from '../audit/no-audit.ts';
import type { Database } from '../db/client.ts';
import { sqlErrorsOnly, sqlErrorsOnlyBeside } from '../db/errors.ts';
import { TenantScope, type TeamAccess, Transaction } from '../db/tenant.ts';
import { RequestId } from '../http/middleware/request-id.ts';
import {
  sealAssetKeys,
  stripAssetKeyValues,
  withPlaceholderAssetKeyEntries,
} from '../protocol/asset-keys.ts';
import {
  lockProtocolActorMembership,
  lockProtocolDraft,
} from '../protocol/commands.ts';
import {
  advanceDraftManifest,
  changesFinishStage,
  creationIndex,
  fenceDraftLeases,
  isLastFinishStage,
  loadStageTypes,
  lockDraftHead,
  timelineStageOf,
  type DraftStructureError,
  type HeadState,
} from '../protocol/draft-structure.ts';
import { createProtocolSyncServer } from '../protocol/sync.ts';
import { requireProtocol } from '../rpc/team-scope.ts';
import type { SecretsCipherApi } from '../secrets/cipher.ts';
import type { StagingKey } from '../storage/object-store.ts';
import {
  appendProtocolEvents,
  type LoggedProtocolEvent,
  type ProtocolEventRecord,
} from './events.ts';
import { PROTOCOL_BUILDER_TABLES } from './schema.ts';
import { consumeStaged, type Consumed } from './staging-store.ts';
import { presenceOf } from './stored-shapes.ts';
import {
  readWriteReceipt,
  recordWriteReceipt,
  type WriteReceipt,
} from './writeReceipts.ts';

const { drafts, leases, manifests, sections } = SYNC_TABLES;
const { protocolEvents } = PROTOCOL_BUILDER_TABLES;

const sync = createProtocolSyncServer();

/** One caller on one protocol: the tenant, the draft, and the lock owner. */
export type ProtocolBuilderSession = {
  protocolId: string;
  draftId: string;
  access: TeamAccess;
  /**
   * Seals an `apikey` asset's value as the manifest naming it is written, and
   * opens it again for a preview (#1900). On the session because the write
   * boundary is `writeSections`, which every write this host makes goes
   * through, and because sealing binds the team and protocol the session
   * already resolved.
   */
  cipher: SecretsCipherApi;
  principal: Principal['Service'];
  requestId: string;
  /**
   * The connection this call arrived on, which is the presence identity. A
   * WebSocket gives one per socket; the unary plane, which has no connection to
   * name, falls back to the cookie session.
   */
  connectionId: string;
  /**
   * The browser tab: not the person, so two tabs of one researcher are two
   * owners and the second opens read-only behind the first, and not the
   * socket, so a tab that reconnects `/ws` is still the same owner. A client
   * that names no tab falls back to its connection.
   */
  clientSessionId: string;
};

export type SectionAtRevision = {
  document: Redacted.Redacted<SectionDoc>;
  revision: Revision;
};

export type AcquireOutcome =
  | ({ lock: 'held' } & SectionAtRevision)
  | ({ lock: 'readOnly'; holder: Presence } & SectionAtRevision);

/**
 * A promoted resource stopped being staged between the promotion's plan and
 * its write: discarded, released or collected. The write changed nothing.
 */
type StagingGone = { status: 'stagingGone'; resourceId: string };

export type SubmitOutcome =
  | {
      status: 'written';
      revision: Revision;
      /** Staged objects the write consumed, for the caller to delete. */
      stagedObjects: StagingKey[];
    }
  | { status: 'replayed'; receipt: WriteReceipt }
  | { status: 'notLockHolder'; holder?: Presence }
  | { status: 'blocked'; blocked: SectionHolder[] }
  | {
      status: 'invalidShape';
      /** The section refused, when it is not the one submitted. */
      sectionId?: ProtocolSectionId;
      issues: SectionIssue[];
    }
  | StagingGone;

export type CreatableSectionKind =
  | 'stage'
  | 'codebookNode'
  | 'codebookEdge'
  | 'codebookEgo'
  | 'codebookLayout';

export type CreateOutcome =
  | {
      status: 'created';
      sectionId: ProtocolSectionId;
      revision: Revision;
      stagedObjects: StagingKey[];
    }
  | { status: 'replayed'; receipt: WriteReceipt }
  | { status: 'exists'; sectionId: ProtocolSectionId }
  | { status: 'blocked'; blocked: SectionHolder[] }
  | {
      status: 'invalidShape';
      sectionId: ProtocolSectionId;
      issues: SectionIssue[];
    }
  | StagingGone;

export type SectionHolder = { sectionId: ProtocolSectionId; holder?: Presence };

/**
 * What a write needs beyond the document: the id its retry repeats, the
 * manifest entries a promotion adds, and the descriptors it answers with.
 *
 * `promoted` is carried through rather than derived, because the receipt has
 * to answer the retry with what the first attempt said — by then the staged
 * resources it describes have been consumed and cannot be described again.
 * `staged` names the rows the write consumes in its own transaction, so the
 * resources stop being staged exactly when they become committed.
 */
export type WriteIntent = {
  requestId: string;
  assetEntries?: Readonly<Record<string, unknown>>;
  promoted?: ResourceDescriptor[];
  staged?: { editId: string; resourceIds: readonly string[] };
  /** The shared words a stage brings in, written into the settings with it. */
  interfaceText?: readonly InterfaceTextUpdate[];
  /**
   * The codebook sections a stage's editor changed, each written whole with
   * it, in the stage's own revision. A section the draft lacks is created.
   */
  codebook?: readonly StageCodebookSection[];
  /**
   * Committed resources the write stops using. Each one that no section names
   * after the write is deleted from the manifest in the same revision.
   */
  retire?: readonly string[];
};

/**
 * Takes the write's staged rows under the draft head it holds, after every
 * check that could still refuse it, so a refusal leaves them staged.
 */
const consumePromotion = (
  session: ProtocolBuilderSession,
  staged: WriteIntent['staged'],
) =>
  staged === undefined
    ? Effect.succeed<Consumed>({ status: 'consumed', objectKeys: [] })
    : consumeStaged(
        {
          teamId: session.access.teamId,
          draftId: session.draftId,
          owner: sessionOwner(session),
          editId: staged.editId,
        },
        staged.resourceIds,
      );

/**
 * The settings at the draft head after `updates` to their shared words (see
 * `interfaceTextWithUpdates`): what a stage's write carries as
 * `interfaceText`. A draft always has its
 * settings, so one with none is a broken draft rather than a refusal.
 */
const settingsWith = (
  session: ProtocolBuilderSession,
  updates: readonly InterfaceTextUpdate[],
) =>
  Effect.flatMap(headSection(session, SETTINGS), (settings) => {
    if (settings === undefined) {
      return Effect.die(
        new Error(`draft ${session.draftId} has no settings section`),
      );
    }
    const { interfaceText: held, ...document } = Redacted.value(
      settings.document,
    );
    // Only the researcher's own wording is held, so settings left with none
    // hold no interface text at all.
    const interfaceText = interfaceTextWithUpdates(held, updates);
    return Effect.succeed<SectionDoc>(
      Object.keys(interfaceText).length === 0
        ? document
        : { ...document, interfaceText },
    );
  });

const CODEBOOK_CHANGED_MESSAGE =
  'This codebook section changed since you read it, or was created by someone else. Review it and try again.';

/**
 * Adds the codebook sections a stage's write carries to `writes`, or says why
 * they cannot be written. Taken on the terms the shared words are: an editor
 * holding one of the sections blocks the write, except that the writer's own
 * lease is no obstacle (a client holds each existing section while it reads
 * and writes it, to keep collaborators out between the two).
 *
 * A section that exists when the write is applied is written only by the
 * editor holding its lock, so a section another editor created or changed
 * since this writer read it is never overwritten unseen. A section that does
 * not exist is created.
 */
const withCodebook: (
  session: ProtocolBuilderSession,
  codebook: readonly StageCodebookSection[],
  isStage: boolean,
  writes: Map<ProtocolSectionId, SectionDoc | undefined>,
) => Effect.Effect<
  | { status: 'ok' }
  | { status: 'blocked'; blocked: SectionHolder[] }
  | {
      status: 'invalidShape';
      sectionId?: ProtocolSectionId;
      issues: SectionIssue[];
    },
  SqlError.SqlError,
  Transaction
> = Effect.fn('protocolBuilder.withCodebook')(
  function* (session, codebook, isStage, writes) {
    if (!isStage) {
      return {
        status: 'invalidShape' as const,
        issues: [
          {
            path: ['codebook'],
            message: 'only a stage is written with codebook sections',
          },
        ],
      };
    }
    for (const { sectionId, document } of codebook) {
      const issues = shapeIssues(sectionId, Redacted.value(document));
      if (issues.length > 0) {
        return { status: 'invalidShape' as const, sectionId, issues };
      }
    }
    const ids = codebook.map(({ sectionId }) => sectionId);
    const blocked = yield* blockedBy(session, ids, new Set(ids));
    if (blocked.length > 0) return { status: 'blocked' as const, blocked };
    const owner = sessionOwner(session);
    for (const sectionId of ids) {
      if ((yield* headSection(session, sectionId)) === undefined) continue;
      const lease = yield* lockLease(
        session.access.teamId,
        session.draftId,
        sectionId,
      );
      if (lease !== undefined && lease.live && lease.owner === owner) continue;
      return {
        status: 'invalidShape' as const,
        sectionId,
        issues: [
          {
            path: ['codebook'],
            message: CODEBOOK_CHANGED_MESSAGE,
          },
        ],
      };
    }
    for (const { sectionId, document } of codebook) {
      writes.set(sectionId, Redacted.value(document));
    }
    return { status: 'ok' as const };
  },
);

export type RefactorOutcome =
  | {
      status: 'applied';
      revision: Revision;
      changedSections: ProtocolSectionId[];
    }
  | { status: 'blocked'; blocked: SectionHolder[] }
  | { status: 'referenced'; remaining: SectionReference[] }
  | {
      /** Only a refactor that writes properties its caller gave it. */
      status: 'invalidShape';
      sectionId: ProtocolSectionId;
      issues: SectionIssue[];
    };

/** A write's outcome and the events it logged, for the caller to publish. */
export type Published<T> = { outcome: T; events: LoggedProtocolEvent[] };

export type AcquireResult = Published<AcquireOutcome | undefined>;

type ReleaseResult = Published<undefined>;

export function sessionOwner(session: ProtocolBuilderSession): string {
  return `${session.principal.userId}:${session.clientSessionId}`;
}

export function sessionPresence(
  session: ProtocolBuilderSession,
  mode: Presence['mode'],
  sectionId?: ProtocolSectionId,
): Presence {
  const displayName =
    Redacted.value(session.principal.name).trim() ||
    Redacted.value(session.principal.email).trim();
  return {
    sessionId: session.connectionId,
    userId: session.principal.userId,
    displayName: Redacted.make(displayName.slice(0, 320)),
    mode,
    ...(sectionId === undefined ? {} : { sectionId }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const ASSETS = makeSectionId({ kind: 'assets' });
const SETTINGS = makeSectionId({ kind: 'settings' });
const STAGE_ORDER = makeSectionId({ kind: 'stageOrder' });

/**
 * The shape check every write this host admits goes through. The `assets`
 * section is checked against a copy with each redacted API key's value filled
 * in (#1900): the shared schema requires an `apikey` entry to carry one, and
 * what is stored never does — so without the fill the host refused every edit
 * of a manifest that had ever had a key promoted into it. The filled copy is
 * used for the check alone; `writeSections` writes what the caller submitted,
 * minus any key value it strips and seals.
 */
function shapeIssues(
  id: ProtocolSectionId,
  document: SectionDoc,
): SectionIssue[] {
  return sectionShapeIssues(
    id,
    id === ASSETS ? withPlaceholderAssetKeyEntries(document) : document,
  );
}

function createdSectionId(
  kind: CreatableSectionKind,
  id: string | undefined,
): ProtocolSectionId {
  if (kind === 'codebookEgo') return makeSectionId({ kind: 'codebookEgo' });
  if (id === undefined) throw new Error(`a ${kind} section needs an id`);
  if (kind === 'stage') return makeSectionId({ kind: 'stage', stageId: id });
  if (kind === 'codebookLayout') {
    return makeSectionId({ kind: 'codebookLayout', layoutId: id });
  }
  return makeSectionId({ kind, typeId: id });
}

function codebookSectionId(subject: CodebookSubject): ProtocolSectionId {
  if (subject.entity === 'ego') return makeSectionId({ kind: 'codebookEgo' });
  if (subject.entity === 'node') {
    return makeSectionId({ kind: 'codebookNode', typeId: subject.type });
  }
  return makeSectionId({ kind: 'codebookEdge', typeId: subject.type });
}

const sectionHashAtHead = (sectionId: string) =>
  sql<string | null>`${manifests.sectionHashes} ->> ${sectionId}`;

/**
 * `::text` because a `sql` subquery carries no column codec, and node-postgres
 * hands an `int8` back as a string.
 */
const sectionSequenceAtHead = (sectionId: string) =>
  sql<string | null>`(
    SELECT ${protocolEvents.manifestSeq}::text FROM ${protocolEvents}
     WHERE ${protocolEvents.draftId} = ${drafts.id}
       AND ${protocolEvents.teamId} = ${drafts.teamId}
       AND ${protocolEvents.kind} = 'revision'
       AND ${protocolEvents.sectionId} = ${sectionId}
       AND ${protocolEvents.contentHash} = ${manifests.sectionHashes} ->> ${sectionId}
     ORDER BY ${protocolEvents.cursor} DESC LIMIT 1)`;

type SectionRow = {
  hash: string | null;
  headSeq: bigint;
  doc: SectionDoc | null;
  sectionSeq: string | null;
};

/**
 * A section as the contract describes it: the document, and where it sits in
 * the protocol's history.
 *
 * `sequence` is the manifest sequence the section last reached through this
 * host, so two sections written by one atomic operation carry the same one. A
 * section last written by another path — the command surface Studio still
 * serves — has no event of its own and takes the draft's head instead.
 */
function toSectionAtRevision(row: SectionRow): SectionAtRevision | undefined {
  if (row.hash === null || row.doc === null) return undefined;
  return {
    document: Redacted.make(row.doc),
    revision: {
      sequence: row.sectionSeq === null ? row.headSeq : BigInt(row.sectionSeq),
      contentHash: row.hash,
    },
  };
}

export const headSection: (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) => Effect.Effect<
  SectionAtRevision | undefined,
  SqlError.SqlError,
  Transaction
> = Effect.fn('protocolBuilder.headSection')(function* (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) {
  const { tx } = yield* Transaction;
  const rows = yield* tx
    .select({
      hash: sectionHashAtHead(sectionId),
      headSeq: drafts.headSeq,
      doc: sections.doc,
      sectionSeq: sectionSequenceAtHead(sectionId),
    })
    .from(drafts)
    .innerJoin(
      manifests,
      and(
        eq(manifests.draftId, drafts.id),
        eq(manifests.teamId, drafts.teamId),
        eq(manifests.seq, drafts.headSeq),
      ),
    )
    .leftJoin(
      sections,
      and(
        eq(sections.teamId, drafts.teamId),
        eq(sections.hash, sectionHashAtHead(sectionId)),
      ),
    )
    .where(
      and(
        eq(drafts.id, session.draftId),
        eq(drafts.teamId, session.access.teamId),
      ),
    );
  const row = rows[0];
  return row === undefined ? undefined : toSectionAtRevision(row);
}, sqlErrorsOnly);

export const authorizeCaller: (
  session: ProtocolBuilderSession,
) => Effect.Effect<void, Forbidden | SqlError.SqlError, Database> = Effect.fn(
  'protocolBuilder.authorizeCaller',
)(function* (session: ProtocolBuilderSession) {
  return yield* TenantScope.open(
    session.access,
    requireProtocol(session.access, session.protocolId).pipe(
      Effect.provideService(Principal)(session.principal),
    ),
  );
});

export const readSection: (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) => Effect.Effect<
  SectionAtRevision | undefined,
  Forbidden | SqlError.SqlError,
  Database
> = Effect.fn('protocolBuilder.readSection')(function* (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) {
  return yield* TenantScope.open(
    session.access,
    Effect.andThen(
      requireProtocol(session.access, session.protocolId),
      headSection(session, sectionId),
    ).pipe(provideCaller(session.principal)),
  );
});

export const listSectionIds: (
  session: ProtocolBuilderSession,
) => Effect.Effect<
  ProtocolSectionId[],
  Forbidden | SqlError.SqlError,
  Database
> = Effect.fn('protocolBuilder.listSectionIds')(function* (
  session: ProtocolBuilderSession,
) {
  return yield* TenantScope.open(
    session.access,
    Effect.andThen(
      requireProtocol(session.access, session.protocolId),
      Effect.gen(function* () {
        const { tx } = yield* Transaction;
        const rows = yield* tx
          .select({ sectionHashes: manifests.sectionHashes })
          .from(drafts)
          .innerJoin(
            manifests,
            and(
              eq(manifests.draftId, drafts.id),
              eq(manifests.teamId, drafts.teamId),
              eq(manifests.seq, drafts.headSeq),
            ),
          )
          .where(
            and(
              eq(drafts.id, session.draftId),
              eq(drafts.teamId, session.access.teamId),
            ),
          );
        return Object.keys(rows[0]?.sectionHashes ?? {}).map((id) =>
          makeSectionId(parseSectionId(id)),
        );
      }).pipe(sqlErrorsOnly),
    ).pipe(provideCaller(session.principal)),
  );
});

type LeaseRow = { owner: string; epoch: bigint; live: boolean };

/** The lease row, locked for the rest of the transaction. */
const lockLease: (
  teamId: string,
  draftId: string,
  sectionId: string,
) => Effect.Effect<LeaseRow | undefined, SqlError.SqlError, Transaction> =
  Effect.fn('protocolBuilder.lockLease')(function* (
    teamId: string,
    draftId: string,
    sectionId: string,
  ) {
    const { tx } = yield* Transaction;
    const rows = yield* tx
      .select({
        owner: leases.owner,
        epoch: leases.epoch,
        // Wall clock, not the transaction's start time: a transaction that
        // waited on the draft-head lock past the TTL would otherwise read an
        // expired lease as live.
        live: sql<boolean>`${leases.expiresAt} > clock_timestamp()`,
      })
      .from(leases)
      .where(
        and(
          eq(leases.draftId, draftId),
          eq(leases.sectionId, sectionId),
          eq(leases.teamId, teamId),
        ),
      )
      .for('update');
    return rows[0];
  }, sqlErrorsOnly);

/**
 * The presence recorded for whoever holds the lease now.
 *
 * Read from the log rather than from this process's memory, so a server that
 * did not serve the acquisition still names the holder.
 */
const lockedHolder: (
  teamId: string,
  draftId: string,
  lease: LeaseRow | undefined,
) => Effect.Effect<Presence | undefined, SqlError.SqlError, Transaction> =
  Effect.fn('protocolBuilder.lockedHolder')(function* (
    teamId: string,
    draftId: string,
    lease: LeaseRow | undefined,
  ) {
    if (lease === undefined || !lease.live) return undefined;
    const { tx } = yield* Transaction;
    const rows = yield* tx
      .select({ holder: protocolEvents.holder })
      .from(protocolEvents)
      .where(
        and(
          eq(protocolEvents.draftId, draftId),
          eq(protocolEvents.teamId, teamId),
          eq(protocolEvents.kind, 'lock'),
          eq(protocolEvents.owner, lease.owner),
        ),
      )
      .orderBy(desc(protocolEvents.cursor))
      .limit(1);
    const holder = rows[0]?.holder;
    return holder === undefined || holder === null
      ? undefined
      : presenceOf(holder);
  }, sqlErrorsOnly);

/**
 * The sections of `ids` an editor holds that this write may not write through,
 * with who holds each.
 *
 * `owned` names the sections the caller is changing under its own lock — the
 * section a submit is for, the codebook section a dialog has open and is
 * deleting from. Every other section the write touches has to be free, this
 * owner's own included: two editors in one tab are one owner, and a draft
 * lives in its form rather than in the draft head, so a write under one of
 * them is undone by that editor's next whole-section submit.
 */
const blockedBy: (
  session: ProtocolBuilderSession,
  ids: Iterable<ProtocolSectionId>,
  owned: ReadonlySet<ProtocolSectionId>,
) => Effect.Effect<SectionHolder[], SqlError.SqlError, Transaction> = Effect.fn(
  'protocolBuilder.blockedBy',
)(function* (
  session: ProtocolBuilderSession,
  ids: Iterable<ProtocolSectionId>,
  owned: ReadonlySet<ProtocolSectionId>,
) {
  const owner = sessionOwner(session);
  const teamId = session.access.teamId;
  const blocked: SectionHolder[] = [];
  for (const sectionId of ids) {
    const lease = yield* lockLease(teamId, session.draftId, sectionId);
    if (lease === undefined || !lease.live) continue;
    if (lease.owner === owner && owned.has(sectionId)) continue;
    const holder = yield* lockedHolder(teamId, session.draftId, lease);
    blocked.push({ sectionId, ...(holder === undefined ? {} : { holder }) });
  }
  return blocked;
});

/**
 * Takes the section, or reports who has it. `undefined` is "no such section".
 *
 * One transaction: the lease CAS runs under the same draft-head lock that
 * allocates the lock event's cursor, so no watcher can see two acquisitions in
 * the opposite order to the leases they took.
 */
export const acquireLock: (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) => Effect.Effect<
  AcquireResult,
  UnknownSectionError | DraftStructureError | Forbidden | SqlError.SqlError,
  Database
> = Effect.fn('protocolBuilder.acquireLock')(function* (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) {
  const owner = sessionOwner(session);
  const teamId = session.access.teamId;
  return yield* noAuditTransaction(
    'protocolBuilder.acquireLock',
    session.access,
    Effect.gen(function* () {
      // Decided on the role and grants locked in this transaction, not the ones
      // `openSession` read.
      yield* requireProtocol(session.access, session.protocolId);
      yield* lockDraftHead(teamId, session.draftId);
      const state = yield* headSection(session, sectionId);
      if (state === undefined) return { outcome: undefined, events: [] };

      // The sync package's spans publish the drizzle wrapper, whose message
      // interpolates every bind parameter, so it is unwrapped here.
      const lease = yield* sqlErrorsOnlyBeside<
        Lease | null,
        UnknownSectionError,
        Transaction
      >(sync.acquire(session.draftId, sectionId, owner));
      if (lease === null) {
        const held = yield* lockLease(teamId, session.draftId, sectionId);
        const holder = yield* lockedHolder(teamId, session.draftId, held);
        return {
          outcome: {
            lock: 'readOnly',
            ...state,
            // A live lease whose acquisition predates the log is still a
            // refusal; naming its owner without a display name is better than
            // reporting the section as free.
            holder: holder ?? {
              sessionId: held?.owner ?? 'unknown',
              userId: held?.owner ?? 'unknown',
              displayName: Redacted.make(held?.owner ?? 'another editor'),
              mode: 'editing',
              sectionId,
            },
          } satisfies AcquireOutcome,
          events: [],
        };
      }
      const events = yield* appendProtocolEvents(teamId, session.draftId, [
        {
          kind: 'lock',
          sectionId,
          owner,
          holder: sessionPresence(session, 'editing', sectionId),
        },
      ]);
      return {
        outcome: { lock: 'held', ...state } satisfies AcquireOutcome,
        events,
      };
    }).pipe(provideCaller(session.principal)),
  );
});

/**
 * Gives the section back, if this caller has it. Releasing something the
 * caller does not hold changes nothing and logs nothing.
 */
export const releaseLock: (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) => Effect.Effect<
  ReleaseResult,
  DraftStructureError | Forbidden | SqlError.SqlError,
  Database
> = Effect.fn('protocolBuilder.releaseLock')(function* (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
) {
  const owner = sessionOwner(session);
  const teamId = session.access.teamId;
  return yield* noAuditTransaction(
    'protocolBuilder.releaseLock',
    session.access,
    Effect.gen(function* () {
      yield* requireProtocol(session.access, session.protocolId);
      yield* lockDraftHead(teamId, session.draftId);
      const lease = yield* lockLease(teamId, session.draftId, sectionId);
      const releasing =
        lease !== undefined && lease.live && lease.owner === owner;
      if (releasing) {
        yield* sqlErrorsOnly(
          sync.release(session.draftId, sectionId, owner, lease.epoch),
        );
      }
      const events = releasing
        ? yield* appendProtocolEvents(teamId, session.draftId, [
            { kind: 'lock', sectionId },
          ])
        : [];
      return { outcome: undefined, events };
    }).pipe(provideCaller(session.principal)),
  );
});

type WrittenSections = {
  head: HeadState;
  writes: Map<ProtocolSectionId, SectionDoc | undefined>;
  /**
   * The section the returned revision names — a submit's own, a create's new
   * one. Absent for a change that has no single subject: a refactor answers
   * with `changedSections` instead, and the manifest's hash is then the only
   * thing that identifies what it wrote.
   */
  revisionOf?: ProtocolSectionId;
};

/**
 * Lands every write as one manifest revision and logs one event per section,
 * all carrying that revision's sequence.
 */
const writeSections: (
  session: ProtocolBuilderSession,
  written: WrittenSections,
) => Effect.Effect<
  { revision: Revision; events: LoggedProtocolEvent[] },
  SqlError.SqlError,
  Transaction
> = Effect.fn('protocolBuilder.writeSections')(function* (
  session: ProtocolBuilderSession,
  { head, writes, revisionOf }: WrittenSections,
) {
  const { tx } = yield* Transaction;
  const teamId = session.access.teamId;
  const added: Record<string, SectionDoc> = {};
  const removed: string[] = [];
  for (const [sectionId, document] of writes) {
    if (document === undefined) removed.push(sectionId);
    else added[sectionId] = document;
  }
  // The write boundary for API-key assets (#1900). Here rather than at the two
  // promotion merges because this is the one call every write this host makes
  // goes through — a submit, a create, and a refactor that rewrites the
  // manifest alike — and it is upstream of the hash: `advanceDraftManifest`
  // hashes what it is handed, so stripping the value first means the manifest
  // chain commits to the redacted document and nothing is broken by the edit.
  const assets = added[ASSETS];
  if (assets !== undefined) {
    const stripped = stripAssetKeyValues(assets);
    if (stripped.values.size > 0) {
      // In this transaction, so a refused write seals nothing and a committed
      // one cannot leave a manifest naming a key the store does not hold — for
      // an entry that arrived with a value. An entry written without one (the
      // stored shape, which validation admits) names a key nobody promoted,
      // and the inspect path reports that as "never promoted" rather than
      // failing.
      yield* sealAssetKeys(
        session.cipher,
        { teamId, protocolId: session.protocolId },
        stripped.values,
      );
    }
    added[ASSETS] = stripped.doc;
    // The event log carries the document it wrote, and a watcher replays from
    // it, so the redacted one has to be what the rest of this call sees too.
    writes.set(ASSETS, stripped.doc);
  }
  if (removed.length > 0) {
    yield* fenceDraftLeases(teamId, session.draftId, removed);
  }
  const result = yield* advanceDraftManifest(
    teamId,
    session.draftId,
    head,
    added,
    removed,
  );
  const manifestRows = yield* tx
    .select({ sectionHashes: manifests.sectionHashes })
    .from(manifests)
    .where(
      and(
        eq(manifests.draftId, session.draftId),
        eq(manifests.seq, result.manifestSeq),
        eq(manifests.teamId, teamId),
      ),
    );
  const manifestRow = manifestRows[0];
  if (manifestRow === undefined) {
    return yield* Effect.die(
      new Error(
        `draft ${session.draftId} has no manifest at seq ${String(result.manifestSeq)}`,
      ),
    );
  }
  const sectionHashes = manifestRow.sectionHashes;

  const records: ProtocolEventRecord[] = [];
  for (const [sectionId, document] of writes) {
    const hash = sectionHashes[sectionId] ?? head.sectionHashes[sectionId];
    if (hash === undefined) {
      return yield* Effect.die(
        new Error(`no content hash for written section ${sectionId}`),
      );
    }
    records.push({
      kind: 'revision',
      sectionId,
      manifestSeq: result.manifestSeq,
      contentHash: hash,
      ...(document === undefined ? {} : { document }),
    });
  }
  const events = yield* appendProtocolEvents(teamId, session.draftId, records);
  // Every section written by one operation carries that operation's sequence.
  // The hash identifies the section the caller asked about — the same hash its
  // revision event and its `getSection` answer carry, because the contract's
  // `contentHash` is the one the sectioned store keys documents by. Only a
  // change with no single subject falls back to the manifest's.
  const revisionHash =
    revisionOf === undefined ? undefined : sectionHashes[revisionOf];
  return {
    revision: {
      sequence: result.manifestSeq,
      contentHash: revisionHash ?? result.manifestHash,
    },
    events,
  };
}, sqlErrorsOnly);

/** The audit taxonomy's operation vocabulary, as far as this host writes. */
type ProtocolOperation = 'set' | 'unset' | 'addStage';

type CommitDetails = {
  affectedSectionIds: string[];
  operationTypes: ProtocolOperation[];
};

function committedEvent(
  protocol: { protocolId: string; protocolLabel: Redacted.Redacted },
  input: { draftId: string; revision: bigint } & CommitDetails,
): AuditEventBody {
  return {
    eventVersion: 1,
    category: 'protocol',
    subjectType: null,
    subjectId: null,
    subjectLabel: null,
    resourceType: 'protocol',
    resourceId: protocol.protocolId,
    resourceLabel: protocol.protocolLabel,
    eventType: 'protocol.draft.committed',
    details: {
      draftId: input.draftId,
      revision: String(input.revision),
      affectedSectionIds: input.affectedSectionIds,
      operationTypes: [...new Set(input.operationTypes)],
      operationCount: input.affectedSectionIds.length,
    },
  };
}

const auditedCommand = <A, E, R>(
  name: string,
  session: ProtocolBuilderSession,
  body: Effect.Effect<AuditedResult<A>, E, R>,
) =>
  audited(name, session.access, body).pipe(
    provideCaller(session.principal),
    Effect.provideService(RequestId)(session.requestId),
  );

/**
 * Writes the whole section, and the asset manifest entries handed with it, as
 * one revision.
 *
 * `assetEntries` is the submit's promotion: the bytes behind them are already
 * with the host, and this is where they and the section naming them become a
 * single revision, so a refused submit writes neither. The write's receipt is
 * recorded in that same revision's transaction, so a retry carrying the same
 * `requestId` is answered with what this attempt wrote rather than writing a
 * second time.
 */
export const submit = Effect.fn('protocolBuilder.submit')(function* (
  session: ProtocolBuilderSession,
  sectionId: ProtocolSectionId,
  document: SectionDoc,
  write: WriteIntent,
) {
  const owner = sessionOwner(session);
  const teamId = session.access.teamId;
  const key = {
    draftId: session.draftId,
    operation: 'submit' as const,
    requestId: write.requestId,
  };
  return yield* auditedCommand(
    'protocolBuilder.submit',
    session,
    Effect.gen(function* () {
      yield* lockProtocolActorMembership({
        teamId,
        actorUserId: session.principal.userId,
      });
      // Decided on the role and grants locked in this transaction, not the ones
      // `openSession` read.
      yield* requireProtocol(session.access, session.protocolId);
      const protocol = yield* lockProtocolDraft({
        teamId,
        protocolId: session.protocolId,
        draftId: session.draftId,
      });
      const head = yield* lockDraftHead(teamId, session.draftId);
      // Under the head lock, so two calls carrying one request id serialise
      // and the second finds what the first wrote. Asked before the section is
      // looked at: a retry is answered even once the section it wrote has been
      // deleted, and even once its lock has been given back.
      const already = yield* readWriteReceipt(teamId, key);
      if (already !== undefined) {
        return unchanged<Published<SubmitOutcome | undefined>>({
          outcome: { status: 'replayed', receipt: already },
          events: [],
        });
      }
      if (head.sectionHashes[sectionId] === undefined) {
        return unchanged<Published<SubmitOutcome | undefined>>({
          outcome: undefined,
          events: [],
        });
      }
      const lease = yield* lockLease(teamId, session.draftId, sectionId);
      if (lease === undefined || !lease.live || lease.owner !== owner) {
        const holder = yield* lockedHolder(teamId, session.draftId, lease);
        return unchanged<Published<SubmitOutcome | undefined>>({
          outcome: {
            status: 'notLockHolder',
            ...(holder === undefined ? {} : { holder }),
          },
          events: [],
        });
      }
      const issues = shapeIssues(sectionId, document);
      if (issues.length > 0) {
        return unchanged<Published<SubmitOutcome | undefined>>({
          outcome: { status: 'invalidShape', issues },
          events: [],
        });
      }
      // A protocol always ends at a finish stage, so a stage is never
      // rewritten into one or out of one: the first could cut off the stages
      // after it, the second leave the interview no ending. A further ending
      // is created as a finish stage instead.
      if (parseSectionId(sectionId).kind === 'stage') {
        const current = yield* headSection(session, sectionId);
        if (
          changesFinishStage(
            timelineStageOf(
              current === undefined
                ? undefined
                : Redacted.value(current.document),
            ),
            timelineStageOf(document),
          )
        ) {
          return unchanged<Published<SubmitOutcome | undefined>>({
            outcome: {
              status: 'invalidShape',
              issues: [
                {
                  path: ['type'],
                  message:
                    'A stage cannot be changed into a finish stage, or a finish stage into another kind of stage.',
                },
              ],
            },
            events: [],
          });
        }
      }
      const writes = new Map<ProtocolSectionId, SectionDoc | undefined>([
        [sectionId, document],
      ]);
      if (write.codebook !== undefined) {
        const refused = yield* withCodebook(
          session,
          write.codebook,
          parseSectionId(sectionId).kind === 'stage',
          writes,
        );
        if (refused.status !== 'ok') {
          return unchanged<Published<SubmitOutcome | undefined>>({
            outcome: refused,
            events: [],
          });
        }
      }
      if (write.assetEntries !== undefined || write.retire !== undefined) {
        // The manifest is a section like any other and a promotion writes it,
        // so it is taken on the terms every cross-section write uses. An
        // editor holding it would submit its own whole manifest next, over the
        // entry this promotion added, leaving the saved section naming a
        // resource the protocol no longer has. A retirement writes it too.
        const blocked = yield* blockedBy(
          session,
          [ASSETS],
          new Set([sectionId]),
        );
        if (blocked.length > 0) {
          return unchanged<Published<SubmitOutcome | undefined>>({
            outcome: { status: 'blocked', blocked },
            events: [],
          });
        }
      }
      if (write.assetEntries !== undefined) {
        const assets = yield* headSection(session, ASSETS);
        if (assets === undefined) {
          return yield* Effect.die(
            new Error(`draft ${session.draftId} has no assets section`),
          );
        }
        writes.set(ASSETS, {
          ...Redacted.value(assets.document),
          ...write.assetEntries,
        });
      }
      if (write.retire !== undefined) {
        yield* withRetired(session, head, write.retire, writes);
      }
      if (write.interfaceText !== undefined) {
        // Taken on the same terms as the manifest: an editor holding the
        // settings would submit them whole next, without these words.
        const blocked = yield* blockedBy(
          session,
          [SETTINGS],
          new Set([sectionId]),
        );
        if (blocked.length > 0) {
          return unchanged<Published<SubmitOutcome | undefined>>({
            outcome: { status: 'blocked', blocked },
            events: [],
          });
        }
        const settings = yield* settingsWith(session, write.interfaceText);
        const refused = shapeIssues(SETTINGS, settings);
        if (refused.length > 0) {
          return unchanged<Published<SubmitOutcome | undefined>>({
            outcome: {
              status: 'invalidShape',
              sectionId: SETTINGS,
              issues: refused,
            },
            events: [],
          });
        }
        writes.set(SETTINGS, settings);
      }
      const consumed = yield* consumePromotion(session, write.staged);
      if (consumed.status === 'gone') {
        return unchanged<Published<SubmitOutcome | undefined>>({
          outcome: { status: 'stagingGone', resourceId: consumed.resourceId },
          events: [],
        });
      }
      const written = yield* writeSections(session, {
        head,
        writes,
        revisionOf: sectionId,
      });
      yield* recordWriteReceipt(teamId, key, {
        revision: written.revision,
        ...(write.promoted === undefined ? {} : { promoted: write.promoted }),
      });
      return changed<Published<SubmitOutcome | undefined>>(
        {
          outcome: {
            status: 'written',
            revision: written.revision,
            stagedObjects: consumed.objectKeys,
          },
          events: written.events,
        },
        [
          committedEvent(protocol, {
            draftId: session.draftId,
            revision: written.revision.sequence,
            affectedSectionIds: [...writes.keys()],
            operationTypes: ['set'],
          }),
        ],
      );
    }),
  );
});

/**
 * Creates a section, registers its pointer — a stage's place in the stage
 * order — and writes the asset manifest entries handed with it, as one
 * revision. The host mints the id and serialises the call under the draft-head
 * lock, so it needs no lock of its own.
 *
 * `assetEntries` is the create's promotion, there for the reason a submit
 * cannot cover: a stage being ADDED can carry a file the researcher imported
 * while composing it, and there is no earlier revision of that stage to have
 * promoted it with. It and the pointer section are taken on the same terms —
 * this call holds no lock, so an editor holding either blocks it, whoever they
 * are, since their next whole-section submit would take the new pointer or the
 * new manifest entry straight back out. A retirement (`retire`) writes the
 * manifest too, and is taken on the same terms.
 *
 * The ego codebook is the one creatable singleton: a protocol whose researcher
 * has given the participant no attributes yet has no such section, and adding
 * the first one is what creates it. A singleton the protocol already has is
 * refused rather than overwritten.
 *
 * The receipt for `requestId` is written in the same transaction as the
 * section, so a retry is told which stage the first attempt made instead of
 * minting a second one.
 */
export const create = Effect.fn('protocolBuilder.create')(function* (
  session: ProtocolBuilderSession,
  input: WriteIntent & {
    kind: CreatableSectionKind;
    document: SectionDoc;
    position?: number;
    mintId: () => string;
  },
) {
  const teamId = session.access.teamId;
  const key = {
    draftId: session.draftId,
    operation: 'create' as const,
    requestId: input.requestId,
  };
  return yield* auditedCommand(
    'protocolBuilder.create',
    session,
    Effect.gen(function* () {
      yield* lockProtocolActorMembership({
        teamId,
        actorUserId: session.principal.userId,
      });
      // Decided on the role and grants locked in this transaction, not the ones
      // `openSession` read.
      yield* requireProtocol(session.access, session.protocolId);
      const protocol = yield* lockProtocolDraft({
        teamId,
        protocolId: session.protocolId,
        draftId: session.draftId,
      });
      const head = yield* lockDraftHead(teamId, session.draftId);
      // Under the head lock, before an id is minted: a create that ran twice
      // would put a second copy of the stage in the protocol and tell the
      // client about only one of them.
      const already = yield* readWriteReceipt(teamId, key);
      if (already !== undefined) {
        return unchanged<Published<CreateOutcome>>({
          outcome: { status: 'replayed', receipt: already },
          events: [],
        });
      }
      const touched = [
        ...(input.kind === 'stage' ? [STAGE_ORDER] : []),
        ...(input.assetEntries === undefined && input.retire === undefined
          ? []
          : [ASSETS]),
        ...(input.interfaceText === undefined ? [] : [SETTINGS]),
      ];
      if (touched.length > 0) {
        const blocked = yield* blockedBy(
          session,
          touched,
          new Set<ProtocolSectionId>(),
        );
        if (blocked.length > 0) {
          return unchanged<Published<CreateOutcome>>({
            outcome: { status: 'blocked', blocked },
            events: [],
          });
        }
      }
      const id = input.kind === 'codebookEgo' ? undefined : input.mintId();
      const target = createdSectionId(input.kind, id);
      if (head.sectionHashes[target] !== undefined) {
        return unchanged<Published<CreateOutcome>>({
          outcome: { status: 'exists', sectionId: target },
          events: [],
        });
      }
      // A stage document carries its own id, and the section it lands in is
      // keyed by that id: the host mints both together so they cannot differ.
      const created: SectionDoc =
        input.kind === 'stage' && id !== undefined
          ? { ...input.document, id }
          : input.document;
      const issues = shapeIssues(target, created);
      if (issues.length > 0) {
        return unchanged<Published<CreateOutcome>>({
          outcome: { status: 'invalidShape', sectionId: target, issues },
          events: [],
        });
      }
      const writes = new Map<ProtocolSectionId, SectionDoc | undefined>([
        [target, created],
      ]);
      if (input.kind === 'stage' && id !== undefined) {
        const order = yield* headSection(session, STAGE_ORDER);
        if (order === undefined) {
          return yield* Effect.die(
            new Error(`draft ${session.draftId} has no stageOrder section`),
          );
        }
        const stages = stageList(Redacted.value(order.document));
        const types = yield* loadStageTypes(teamId, head, stages);
        // Never put where no participant could reach it: a stage that is not
        // a finish stage goes before the first finish stage, and a finish
        // stage — a further ending — at or after it (`creationIndex`).
        const at = creationIndex(
          types,
          timelineStageOf(created),
          input.position === undefined
            ? stages.length
            : Math.min(input.position, stages.length),
        );
        stages.splice(at, 0, id);
        writes.set(STAGE_ORDER, { ...Redacted.value(order.document), stages });
      }
      if (input.codebook !== undefined) {
        const refused = yield* withCodebook(
          session,
          input.codebook,
          input.kind === 'stage',
          writes,
        );
        if (refused.status !== 'ok') {
          return unchanged<Published<CreateOutcome>>({
            outcome:
              refused.status === 'invalidShape'
                ? { ...refused, sectionId: refused.sectionId ?? target }
                : refused,
            events: [],
          });
        }
      }
      if (input.assetEntries !== undefined) {
        const assets = yield* headSection(session, ASSETS);
        if (assets === undefined) {
          return yield* Effect.die(
            new Error(`draft ${session.draftId} has no assets section`),
          );
        }
        writes.set(ASSETS, {
          ...Redacted.value(assets.document),
          ...input.assetEntries,
        });
      }
      if (input.retire !== undefined) {
        yield* withRetired(session, head, input.retire, writes);
      }
      if (input.interfaceText !== undefined) {
        const settings = yield* settingsWith(session, input.interfaceText);
        const refused = shapeIssues(SETTINGS, settings);
        if (refused.length > 0) {
          return unchanged<Published<CreateOutcome>>({
            outcome: {
              status: 'invalidShape',
              sectionId: SETTINGS,
              issues: refused,
            },
            events: [],
          });
        }
        writes.set(SETTINGS, settings);
      }
      const consumed = yield* consumePromotion(session, input.staged);
      if (consumed.status === 'gone') {
        return unchanged<Published<CreateOutcome>>({
          outcome: { status: 'stagingGone', resourceId: consumed.resourceId },
          events: [],
        });
      }
      const written = yield* writeSections(session, {
        head,
        writes,
        revisionOf: target,
      });
      yield* recordWriteReceipt(teamId, key, {
        revision: written.revision,
        createdSection: target,
        ...(input.promoted === undefined ? {} : { promoted: input.promoted }),
      });
      return changed<Published<CreateOutcome>>(
        {
          outcome: {
            status: 'created',
            sectionId: target,
            revision: written.revision,
            stagedObjects: consumed.objectKeys,
          },
          events: written.events,
        },
        [
          committedEvent(protocol, {
            draftId: session.draftId,
            revision: written.revision.sequence,
            affectedSectionIds: [...writes.keys()],
            operationTypes: input.kind === 'stage' ? ['addStage'] : ['set'],
          }),
        ],
      );
    }),
  );
});

/**
 * Deletes from the manifest in `writes` each retired resource that no section
 * names once `writes` are applied (`retirableAssetsInSections`), so the
 * deletion lands in the write's own revision.
 */
const withRetired: (
  session: ProtocolBuilderSession,
  head: HeadState,
  retire: readonly string[],
  writes: Map<ProtocolSectionId, SectionDoc | undefined>,
) => Effect.Effect<void, SqlError.SqlError, Transaction> = Effect.fn(
  'protocolBuilder.withRetired',
)(function* (session, head, retire, writes) {
  const documents = yield* headDocuments(session, head);
  for (const [id, written] of writes) {
    if (written === undefined) delete documents[id];
    else documents[id] = written;
  }
  const retired = new Set(retirableAssetsInSections(documents, retire));
  const manifest = documents[ASSETS];
  if (retired.size > 0 && manifest !== undefined) {
    writes.set(
      ASSETS,
      Object.fromEntries(
        Object.entries(manifest).filter(([id]) => !retired.has(id)),
      ),
    );
  }
});

type RefactorPlan = {
  writes: Map<ProtocolSectionId, SectionDoc | undefined>;
  /**
   * The sections the caller is changing under its own lock — the codebook
   * section a dialog has open and is deleting from. Every other section the
   * change writes has to be free, this caller's own included: a stage editor
   * and a codebook dialog in one tab are one connection, and the stage's draft
   * lives in its form, so a sweep under it would be undone by that editor's
   * next whole-section submit.
   */
  owned: ReadonlySet<ProtocolSectionId>;
  /** References the change cannot remove, so it must not be made at all. */
  remaining?: SectionReference[];
  /** A section the change would leave misshapen, so it is not made. */
  invalid?: { sectionId: ProtocolSectionId; issues: SectionIssue[] };
};

/**
 * A change that cannot be contained in one section, so it cannot be made under
 * one lock: it takes every section it writes, or fails naming who holds what.
 */
const refactor = Effect.fn('protocolBuilder.refactor')(function* (
  session: ProtocolBuilderSession,
  plan: (
    head: HeadState,
  ) => Effect.Effect<RefactorPlan | undefined, SqlError.SqlError, Transaction>,
  operationTypes: CommitDetails['operationTypes'],
) {
  const teamId = session.access.teamId;
  return yield* auditedCommand(
    'protocolBuilder.refactor',
    session,
    Effect.gen(function* () {
      yield* lockProtocolActorMembership({
        teamId,
        actorUserId: session.principal.userId,
      });
      // Decided on the role and grants locked in this transaction, not the ones
      // `openSession` read.
      yield* requireProtocol(session.access, session.protocolId);
      const protocol = yield* lockProtocolDraft({
        teamId,
        protocolId: session.protocolId,
        draftId: session.draftId,
      });
      const head = yield* lockDraftHead(teamId, session.draftId);
      const planned = yield* plan(head);
      if (planned === undefined) {
        return unchanged<Published<RefactorOutcome | undefined>>({
          outcome: undefined,
          events: [],
        });
      }
      if (planned.remaining !== undefined && planned.remaining.length > 0) {
        return unchanged<Published<RefactorOutcome | undefined>>({
          outcome: { status: 'referenced', remaining: planned.remaining },
          events: [],
        });
      }
      if (planned.invalid !== undefined) {
        return unchanged<Published<RefactorOutcome | undefined>>({
          outcome: { status: 'invalidShape', ...planned.invalid },
          events: [],
        });
      }
      const { writes, owned } = planned;

      const blocked = yield* blockedBy(session, writes.keys(), owned);
      if (blocked.length > 0) {
        return unchanged<Published<RefactorOutcome | undefined>>({
          outcome: { status: 'blocked', blocked },
          events: [],
        });
      }

      const written = yield* writeSections(session, { head, writes });
      const changedSections = [...writes.keys()];
      return changed<Published<RefactorOutcome | undefined>>(
        {
          outcome: {
            status: 'applied',
            revision: written.revision,
            changedSections,
          },
          events: written.events,
        },
        [
          committedEvent(protocol, {
            draftId: session.draftId,
            revision: written.revision.sequence,
            affectedSectionIds: changedSections,
            operationTypes,
          }),
        ],
      );
    }),
  );
});

/**
 * Removes a stage and its place in the stage order in one revision.
 *
 * Both writes or neither: a stage section the order does not name, or an order
 * naming a section that is gone, is a protocol that cannot be assembled. It
 * takes no lock of its own — `owned` is empty — so a stage or an order any
 * editor holds, this connection included, refuses the change.
 *
 * A stage other stages depend on is refused, not swept. The refactors strip
 * the references they remove because a codebook dialog is the researcher
 * deciding a variable is gone; nothing here is a decision about ANOTHER stage,
 * and a sweep would silently rewrite a collaborator's skip logic — or cut a
 * NarrativePedigree from the pedigree it describes — as a side effect of
 * removing something else.
 */
export function deleteStage(session: ProtocolBuilderSession, stageId: string) {
  return refactor(
    session,
    Effect.fnUntraced(function* (head: HeadState) {
      const target = makeSectionId({ kind: 'stage', stageId });
      if (head.sectionHashes[target] === undefined) return undefined;
      const documents = yield* headDocuments(session, head);
      const remaining = stageReferences(assembledProtocol(documents), stageId);
      if (remaining.length > 0) {
        return {
          writes: new Map<ProtocolSectionId, SectionDoc | undefined>(),
          owned: new Set<ProtocolSectionId>(),
          remaining,
        };
      }
      const order = yield* headSection(session, STAGE_ORDER);
      if (order === undefined) {
        return yield* Effect.die(
          new Error(`draft ${session.draftId} has no stageOrder section`),
        );
      }
      const listed = stageList(Redacted.value(order.document));
      // The interview has to end at a finish stage, so the last one stays.
      // The contract has no refusal of its own for that, and the stage order
      // naming the stage is the reference this host will not take out, so it
      // is the one the refusal names.
      if (
        isLastFinishStage(
          listed,
          yield* loadStageTypes(session.access.teamId, head, listed),
          stageId,
        )
      ) {
        return {
          writes: new Map<ProtocolSectionId, SectionDoc | undefined>(),
          owned: new Set<ProtocolSectionId>(),
          remaining: [
            {
              sectionId: STAGE_ORDER,
              path: ['stages', listed.indexOf(stageId)],
            },
          ],
        };
      }
      const stages = listed.filter((entry) => entry !== stageId);
      return {
        writes: new Map<ProtocolSectionId, SectionDoc | undefined>([
          [target, undefined],
          [STAGE_ORDER, { ...Redacted.value(order.document), stages }],
        ]),
        owned: new Set<ProtocolSectionId>(),
      };
    }),
    ['unset', 'set'],
  );
}

/**
 * Removes a codebook layout and the filter rules that name it.
 *
 * A stage that stores or shows positions in the layout refuses it, and is
 * asked for before the sweep, so a Narrative preset is never dropped as a
 * list entry. The layout is not open in a dialog the way a codebook type is,
 * so `owned` is empty: an editor holding its section, this connection
 * included, refuses the change.
 */
export function deleteLayout(
  session: ProtocolBuilderSession,
  layoutId: string,
) {
  return refactor(
    session,
    Effect.fnUntraced(function* (head: HeadState) {
      const target = makeSectionId({ kind: 'codebookLayout', layoutId });
      if (head.sectionHashes[target] === undefined) return undefined;
      const documents = yield* headDocuments(session, head);
      delete documents[target];
      const { stages } = layoutReferences(
        assembledProtocol(documents),
        layoutId,
      );
      if (stages.length > 0) {
        return {
          writes: new Map<ProtocolSectionId, SectionDoc | undefined>(),
          owned: new Set<ProtocolSectionId>(),
          remaining: stages,
        };
      }
      const plan = sweptPlan(
        documents,
        [[target, undefined]],
        (swept) => layoutReferences(assembledProtocol(swept), layoutId).rules,
      );
      return { ...plan, owned: new Set<ProtocolSectionId>() };
    }),
    ['unset', 'set'],
  );
}

export function deleteVariable(
  session: ProtocolBuilderSession,
  input: { subject: CodebookSubject; variableId: string },
) {
  return refactor(
    session,
    Effect.fnUntraced(function* (head: HeadState) {
      const ownerSection = codebookSectionId(input.subject);
      const state = yield* headSection(session, ownerSection);
      if (state === undefined) return undefined;
      const document = Redacted.value(state.document);
      const variables = isRecord(document.variables)
        ? { ...document.variables }
        : {};
      delete variables[input.variableId];
      return sweptPlan(
        yield* headDocuments(session, head),
        [[ownerSection, { ...document, variables }]],
        (documents) =>
          variableReferences(
            assembledProtocol(documents),
            input.subject,
            input.variableId,
          ),
      );
    }),
    ['unset', 'set'],
  );
}

export function deleteEntityType(
  session: ProtocolBuilderSession,
  input: { entity: 'node' | 'edge'; typeId: string },
) {
  return refactor(
    session,
    Effect.fnUntraced(function* (head: HeadState) {
      const ownerSection = codebookSectionId(
        input.entity === 'node'
          ? { entity: 'node', type: input.typeId }
          : { entity: 'edge', type: input.typeId },
      );
      if (head.sectionHashes[ownerSection] === undefined) return undefined;
      return sweptPlan(
        yield* headDocuments(session, head),
        [[ownerSection, undefined]],
        (documents) =>
          entityTypeReferences(
            assembledProtocol(documents),
            input.entity,
            input.typeId,
          ),
      );
    }),
    ['unset', 'set'],
  );
}

/**
 * Makes an edge type directed or undirected, with the stage changes that go
 * with it and the rest of the edge type when the change carries it, in one
 * revision. The edge type's section is the caller's to change under its lock;
 * every stage it rewrites has to be free.
 */
export function setEdgeTypeDirection(
  session: ProtocolBuilderSession,
  change: EdgeTypeDirectionChange,
) {
  return refactor(
    session,
    Effect.fnUntraced(function* (head: HeadState) {
      const plan = planEdgeTypeDirection(
        yield* headDocuments(session, head),
        change,
      );
      if (plan.status === 'notFound') return undefined;
      if (plan.status === 'referenced') {
        return {
          writes: new Map<ProtocolSectionId, SectionDoc | undefined>(),
          owned: new Set<ProtocolSectionId>(),
          remaining: plan.remaining,
        };
      }
      if (plan.status === 'invalidShape') {
        return {
          writes: new Map<ProtocolSectionId, SectionDoc | undefined>(),
          owned: new Set<ProtocolSectionId>(),
          invalid: { sectionId: plan.sectionId, issues: plan.issues },
        };
      }
      return {
        writes: new Map<ProtocolSectionId, SectionDoc | undefined>(plan.writes),
        owned: new Set<ProtocolSectionId>([
          codebookSectionId({ entity: 'edge', type: change.edgeTypeId }),
        ]),
      };
    }),
    ['set'],
  );
}

/**
 * The codebook change, plus every section that stops naming what it removes.
 *
 * The references come from the protocol schema rather than from the two or
 * three paths a host happens to know, so a stage naming a variable from a form
 * field or a filter rule is rewritten like one naming it from a prompt. What
 * the sweep cannot remove is reported instead: applying the change anyway
 * would leave the protocol naming something that no longer exists.
 */
function sweptPlan(
  documents: Record<string, SectionDoc>,
  seed: readonly (readonly [ProtocolSectionId, SectionDoc | undefined])[],
  referencesTo: (
    documents: Readonly<Record<string, SectionDoc>>,
  ) => SectionReference[],
): RefactorPlan {
  for (const [id, document] of seed) {
    if (document === undefined) delete documents[id];
    else documents[id] = document;
  }
  const sweep = sweepReferences(documents, referencesTo);
  return {
    writes: new Map([...seed, ...sweep.rewritten]),
    owned: new Set(seed.map(([id]) => id)),
    remaining: sweep.remaining,
  };
}

function stageList(order: SectionDoc): string[] {
  return Array.isArray(order.stages)
    ? order.stages.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

const headDocuments: (
  session: ProtocolBuilderSession,
  head: HeadState,
) => Effect.Effect<Record<string, SectionDoc>, SqlError.SqlError, Transaction> =
  Effect.fn('protocolBuilder.headDocuments')(function* (
    session: ProtocolBuilderSession,
    head: HeadState,
  ) {
    const documents: Record<string, SectionDoc> = {};
    const entries = Object.entries(head.sectionHashes);
    if (entries.length === 0) return documents;
    const { tx } = yield* Transaction;
    const rows = yield* tx
      .select({ hash: sections.hash, doc: sections.doc })
      .from(sections)
      .where(
        and(
          eq(sections.teamId, session.access.teamId),
          inArray(
            sections.hash,
            entries.map(([, hash]) => hash),
          ),
        ),
      );
    const byHash = new Map(rows.map((row) => [row.hash, row.doc]));
    for (const [id, hash] of entries) {
      const doc = byHash.get(hash);
      if (doc !== undefined) {
        documents[makeSectionId(parseSectionId(id))] = doc;
      }
    }
    return documents;
  }, sqlErrorsOnly);
