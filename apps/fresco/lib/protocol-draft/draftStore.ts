import type {
  PlanContext,
  SectionWrite,
} from '@codaco/protocol-builder-core/planning/types';
import {
  contentHash,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import {
  ASSETS_SECTION,
  SETTINGS_SECTION,
} from '@codaco/protocol-builder-core/sections/protocol-sections';
import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { isRecord } from '@codaco/shared-consts';
import { prisma, type TransactionClient } from '~/lib/db';
import { type Asset, Prisma } from '~/lib/db/generated/client';
import { foldUndoHistory } from '~/lib/protocol-draft/foldUndoHistory';
import {
  checkLease,
  type LeaseState,
  readLease,
  readUndoFrom,
} from '~/lib/protocol-draft/lease';
import {
  makeAssets,
  manifestEntriesOf,
  readChosen,
  type StagedResource,
} from '~/lib/protocol-draft/stagedResources';
import {
  type DraftOperation,
  DraftOperationSchema,
  type Editor,
  type HistoryResult,
  HistoryResultSchema,
  type Person,
  type SectionChange,
  SectionChangesSchema,
  type StoredSections,
  StoredSectionsSchema,
  type WriteResult,
  WriteResultSchema,
} from '~/lib/protocol-draft/types';
import { withLineageLock } from '~/lib/protocol/lineageLock';

export type Draft = Readonly<{
  lineageId: string;
  name: string | null;
  sections: StoredSections;
  sequence: bigint;
  cleanSequence: bigint;
  baseVersionId: string | null;
  updatedAt: Date;
  /** Without the values of API keys. */
  assets: readonly Omit<Asset, 'value'>[];
}>;

type DraftEvent = Readonly<{
  sequence: bigint;
  operation: DraftOperation;
  changes: SectionChange[];
  authorName: string;
  createdAt: Date;
}>;

/**
 * What a write does. A plan without `writes` is a refusal, so each planning
 * function of `protocol-builder-core` gives a plan.
 */
type Plan = Readonly<{
  status: string;
  writes?: readonly SectionWrite[];
  /** The section whose revision the caller gets. The last one by default. */
  sectionId?: ProtocolSectionId;
  /** The keys of the assets that the draft starts to use. */
  assets?: readonly string[];
  /** Whatever else a repeated request must be told. It must be JSON. */
  details?: Readonly<Record<string, unknown>>;
}>;

export type WriteRequest = Readonly<{
  lineageId: string;
  editor: Editor;
  /** Identifies the write, so that a repeat of it changes nothing. */
  requestId: string;
}>;

export type NotWritten =
  | { status: 'leaseLost'; lease: LeaseState }
  | { status: 'noDraft' }
  /** Somebody else already used the id of this request. */
  | { status: 'requestIdTaken' };

/** A resource that the write uses is not staged any more, or never was. */
type PromotionFailed = { status: 'promotionFailed'; resourceId: string };

type Repeated = { status: 'repeated'; result: unknown };

/** `null` when the protocol has no draft, or does not exist. */
export async function readDraft(
  lineageId: string,
  client: TransactionClient = prisma,
): Promise<Draft | null> {
  const row = await client.protocolDraft.findUnique({
    where: { lineageId },
    select: {
      name: true,
      sections: true,
      sequence: true,
      cleanSequence: true,
      baseVersionId: true,
      updatedAt: true,
      assets: { omit: { value: true }, orderBy: { assetId: 'asc' } },
    },
  });
  if (!row || row.sections === null) return null;
  return {
    ...row,
    lineageId,
    sections: StoredSectionsSchema.parse(row.sections),
  };
}

/** Whether the protocol has a draft, without reading it. */
export async function hasDraft(lineageId: string): Promise<boolean> {
  const draft = await prisma.protocolDraft.findFirst({
    where: { lineageId, sections: { not: Prisma.AnyNull } },
    select: { lineageId: true },
  });
  return draft !== null;
}

const documentsOf = (sections: StoredSections): Record<string, SectionDoc> =>
  Object.fromEntries(
    Object.entries(sections).map(([id, { document }]) => [id, document]),
  );

/**
 * The draft, for the planning functions of `protocol-builder-core`. The lease
 * covers the whole draft and every write checks it, so nothing is blocked.
 */
export const planContextOf = (draft: Draft): PlanContext => ({
  documents: documentsOf(draft.sections),
  access: { callerHolds: () => true, blockedBy: () => [] },
});

/**
 * The changes made after `sequence`, and the current sequence. `gap` means that
 * some of them are no longer stored, or that `sequence` is not one of this
 * draft, and that the whole draft must be read instead. A protocol that was
 * deleted also gives a gap.
 */
export async function readEventsAfter(
  lineageId: string,
  sequence: bigint,
): Promise<{ events: DraftEvent[]; sequence: bigint; gap: boolean }> {
  const draft = await prisma.protocolDraft.findUnique({
    where: { lineageId },
    select: { sequence: true },
  });
  if (!draft) return { events: [], sequence: 0n, gap: true };
  const current = draft.sequence;
  if (current === sequence) return { events: [], sequence, gap: false };

  const rows = await prisma.protocolDraftEvent.findMany({
    where: { lineageId, sequence: { gt: sequence, lte: current } },
    orderBy: { sequence: 'asc' },
    select: {
      sequence: true,
      operation: true,
      changes: true,
      authorName: true,
      createdAt: true,
    },
  });
  if (BigInt(rows.length) !== current - sequence) {
    return { events: [], sequence: current, gap: true };
  }
  return {
    events: rows.map((row) => ({
      ...row,
      operation: DraftOperationSchema.parse(row.operation),
      changes: SectionChangesSchema.parse(row.changes),
    })),
    sequence: current,
    gap: false,
  };
}

/**
 * What can be undone and redone after `undoFrom`. Nothing can when an event is
 * missing, because the events are then not the whole history.
 */
async function readUndoHistory(
  client: TransactionClient,
  lineageId: string,
  undoFrom: bigint,
) {
  const draft = await client.protocolDraft.findUnique({
    where: { lineageId },
    select: { sequence: true },
  });
  const sequence = draft?.sequence ?? 0n;
  const events = await client.protocolDraftEvent.findMany({
    where: { lineageId, sequence: { gt: undoFrom, lte: sequence } },
    orderBy: { sequence: 'asc' },
    select: { sequence: true, operation: true },
  });
  if (BigInt(events.length) !== sequence - undoFrom) {
    return { undo: [], redo: [] };
  }
  return foldUndoHistory(
    events.map((event) => ({
      sequence: event.sequence,
      operation: DraftOperationSchema.parse(event.operation),
    })),
  );
}

/** What this tab can undo and redo: nothing, unless it has the lease. */
export async function undoState(
  lineageId: string,
  viewer: Pick<Person, 'userId' | 'tabId'>,
): Promise<{ canUndo: boolean; canRedo: boolean }> {
  const undoFrom = await readUndoFrom(lineageId, viewer);
  if (undoFrom === null) return { canUndo: false, canRedo: false };
  const { undo, redo } = await readUndoHistory(prisma, lineageId, undoFrom);
  return { canUndo: undo.length > 0, canRedo: redo.length > 0 };
}

/**
 * Runs `write` for the person who has the lease. A repeated request gets the
 * stored result, even when the lease has gone to somebody else since.
 */
export function writeOnce<Outcome>(
  { lineageId, editor, requestId }: WriteRequest,
  operation: DraftOperation,
  write: (tx: TransactionClient, draft: Draft) => Promise<Outcome>,
): Promise<Outcome | Repeated | NotWritten> {
  return withLineageLock<Outcome | Repeated | NotWritten>(
    lineageId,
    async (tx) => {
      const earlier = await tx.protocolDraftEvent.findUnique({
        where: {
          lineageId_operation_requestId: { lineageId, operation, requestId },
        },
        select: { result: true, authorId: true },
      });
      if (earlier) {
        return earlier.authorId === editor.userId
          ? { status: 'repeated', result: earlier.result }
          : { status: 'requestIdTaken' };
      }
      const draft = await readDraft(lineageId, tx);
      if (!draft) return { status: 'noDraft' };
      if (!(await checkLease(tx, lineageId, editor))) {
        const lease = await readLease(lineageId, editor, tx);
        return { status: 'leaseLost', lease };
      }
      return write(tx, draft);
    },
  );
}

/** A section without the value of any API key, which only `Asset` contains. */
const withoutKeyValues = (document: SectionDoc): SectionDoc =>
  Object.fromEntries(
    Object.entries(document).map(([assetId, asset]) => {
      if (!isRecord(asset) || asset.type !== 'apikey') return [assetId, asset];
      const { value: _value, ...withoutValue } = asset;
      return [assetId, withoutValue];
    }),
  );

export const sectionToStore = (id: ProtocolSectionId, document: SectionDoc) =>
  id === ASSETS_SECTION ? withoutKeyValues(document) : document;

/** Stores the writes as one event, and gives the result that is stored with it. */
export async function store(
  tx: TransactionClient,
  draft: Draft,
  { editor, requestId }: WriteRequest,
  {
    operation,
    writes,
    assets = [],
    revisionOf,
    resultWith,
  }: {
    operation: DraftOperation;
    writes: readonly SectionWrite[];
    assets?: readonly string[];
    revisionOf?: ProtocolSectionId | undefined;
    resultWith: Readonly<Record<string, unknown>>;
  },
): Promise<unknown> {
  const { lineageId } = draft;
  const sequence = String(draft.sequence + 1n);
  const sections = { ...draft.sections };
  const changes: SectionChange[] = [];
  for (const [sectionId, document] of new Map(writes)) {
    const before = draft.sections[sectionId]?.document ?? null;
    const after =
      document === undefined ? null : sectionToStore(sectionId, document);
    changes.push({ sectionId, before, after });
    if (after === null) delete sections[sectionId];
    else sections[sectionId] = { document: after, sequence };
  }

  const named =
    changes.find(({ sectionId }) => sectionId === revisionOf) ?? changes.at(-1);
  const result = {
    ...resultWith,
    revision: {
      sequence,
      contentHash: contentHash(named?.after ?? named?.before ?? {}),
    },
    changedSections: changes.map(({ sectionId }) => sectionId),
  };

  const name = sections[SETTINGS_SECTION]?.document.name;
  // A document is `unknown` to TypeScript, so Prisma's own types refuse it.
  await tx.$executeRaw`
    UPDATE "ProtocolDraft"
    SET sections = ${JSON.stringify(sections)}::jsonb,
        name = ${typeof name === 'string' ? name : draft.name},
        sequence = sequence + 1,
        "updatedAt" = timezone('utc', clock_timestamp())
    WHERE "lineageId" = ${lineageId}`;
  await tx.$executeRaw`
    INSERT INTO "ProtocolDraftEvent"
      ("lineageId", sequence, operation, "requestId", changes, result,
       "authorId", "authorName", "createdAt")
    SELECT "lineageId", sequence, ${operation}, ${requestId},
           ${JSON.stringify(changes)}::jsonb, ${JSON.stringify(result)}::jsonb,
           ${editor.userId}, ${editor.username}, "updatedAt"
    FROM "ProtocolDraft" WHERE "lineageId" = ${lineageId}`;
  if (assets.length > 0) {
    await tx.protocolDraft.update({
      where: { lineageId },
      data: { assets: { connect: assets.map((key) => ({ key })) } },
    });
  }
  await disconnectUnusedAssets(
    tx,
    lineageId,
    editor,
    sections[ASSETS_SECTION]?.document ?? {},
  );
  return result;
}

/**
 * Disconnects the assets that the draft no longer names. One that an undo or a
 * redo would bring back stays connected, so that nothing deletes its file.
 */
async function disconnectUnusedAssets(
  tx: TransactionClient,
  lineageId: string,
  editor: Editor,
  manifest: SectionDoc,
) {
  const unnamed = await tx.asset.findMany({
    where: {
      drafts: { some: { lineageId } },
      assetId: { notIn: Object.keys(manifest) },
    },
    select: { key: true, assetId: true },
  });
  if (unnamed.length === 0) return;

  const undoFrom = await readUndoFrom(lineageId, editor, tx);
  if (undoFrom === null) return;
  const { undo, redo } = await readUndoHistory(tx, lineageId, undoFrom);
  const reachable = new Set([...undo, ...redo]);
  const events = await tx.protocolDraftEvent.findMany({
    where: {
      lineageId,
      sequence: { gt: undoFrom },
      changes: { array_contains: [{ sectionId: ASSETS_SECTION }] },
    },
    select: { sequence: true, changes: true },
  });
  const kept = new Set(
    events
      .filter(({ sequence }) => reachable.has(sequence))
      .flatMap(({ changes }) => SectionChangesSchema.parse(changes))
      .filter(({ sectionId }) => sectionId === ASSETS_SECTION)
      .flatMap(({ before, after }) => [
        ...Object.keys(before ?? {}),
        ...Object.keys(after ?? {}),
      ]),
  );
  const unused = unnamed.filter(({ assetId }) => !kept.has(assetId));
  if (unused.length === 0) return;
  await tx.protocolDraft.update({
    where: { lineageId },
    data: { assets: { disconnect: unused.map(({ key }) => ({ key })) } },
  });
}

/** What a write tells about a resource that it added to the protocol. */
const promotedOf = ({
  id,
  type,
  name,
  source,
  size,
  contentType,
}: StagedResource) => ({
  id,
  type,
  name,
  source: source ?? undefined,
  size: size ?? undefined,
  contentType: contentType ?? undefined,
});

const isRefusal = <P extends Plan>(
  plan: P,
): plan is P & Exclude<P, { status: 'ok' }> => plan.writes === undefined;

/**
 * Makes the writes that `plan` gives as one event, which one undo reverses.
 *
 * `plan` must be synchronous and pure: it runs while the lineage is locked. A
 * plan with an empty list of writes changes nothing and stores nothing, and its
 * revision has the sequence of the whole draft.
 *
 * `promote` names resources that were staged in one dialog. The plan gets their
 * entries for the asset manifest, and the write makes them assets of the draft.
 * The result then has their descriptions in `details.promoted`.
 */
export async function applyToDraft<P extends Plan>(
  request: WriteRequest &
    Readonly<{
      operation: Exclude<
        DraftOperation,
        'undo' | 'redo' | 'publish' | 'open' | 'discard'
      >;
      /** Refuses the write when the draft has another sequence. */
      expectedSequence?: bigint;
      promote?:
        | Readonly<{ editId: string; resourceIds: readonly string[] }>
        | undefined;
      plan: (
        draft: Draft,
        assetEntries: Readonly<Record<string, unknown>>,
      ) => P;
    }>,
): Promise<
  | { status: 'applied' | 'repeated'; result: WriteResult }
  | { status: 'changed'; sequence: bigint }
  | { status: 'refused'; refusal: Exclude<P, { status: 'ok' }> }
  | PromotionFailed
  | NotWritten
> {
  const { operation, expectedSequence, promote, plan: planFor } = request;
  const outcome = await writeOnce(request, operation, async (tx, draft) => {
    if (expectedSequence !== undefined && expectedSequence !== draft.sequence) {
      return { status: 'changed' as const, sequence: draft.sequence };
    }
    const chosen = promote
      ? await readChosen(
          tx,
          { ...request.editor, lineageId: draft.lineageId, ...promote },
          promote.resourceIds,
        )
      : { status: 'ok' as const, resources: [] };
    if (chosen.status === 'missing') {
      const { resourceId } = chosen;
      return { status: 'promotionFailed' as const, resourceId };
    }
    const { resources } = chosen;
    const plan = planFor(draft, manifestEntriesOf(resources));
    if (isRefusal(plan)) return { status: 'refused' as const, refusal: plan };

    // Everything that can refuse the write must come before the first change,
    // because the transaction is not rolled back for a refusal.
    const made = await makeAssets(tx, resources);
    if (made.status === 'missing') {
      const { resourceId } = made;
      return { status: 'promotionFailed' as const, resourceId };
    }
    const { writes = [], assets = [], sectionId } = plan;
    const details = promote
      ? { ...plan.details, promoted: resources.map(promotedOf) }
      : plan.details;
    if (writes.length === 0) {
      return {
        status: 'applied' as const,
        result: {
          revision: {
            sequence: String(draft.sequence),
            contentHash: contentHash(
              draft.sections[sectionId ?? SETTINGS_SECTION]?.document ?? {},
            ),
          },
          changedSections: [],
          sectionId,
          details,
        },
      };
    }
    const result = await store(tx, draft, request, {
      operation,
      writes,
      assets: [...assets, ...made.keys],
      revisionOf: sectionId,
      resultWith: { sectionId, details },
    });
    return { status: 'applied' as const, result };
  });
  return outcome.status === 'applied' || outcome.status === 'repeated'
    ? { ...outcome, result: WriteResultSchema.parse(outcome.result) }
    : outcome;
}

type HistoryOutcome =
  | { status: 'applied' | 'repeated'; result: HistoryResult }
  | { status: 'nothing' }
  | NotWritten;

async function moveInHistory(
  request: WriteRequest,
  operation: 'undo' | 'redo',
): Promise<HistoryOutcome> {
  const { lineageId, editor } = request;
  const outcome = await writeOnce(request, operation, async (tx, draft) => {
    const undoFrom = await readUndoFrom(lineageId, editor, tx);
    if (undoFrom === null) return { status: 'nothing' as const };
    const { undo, redo } = await readUndoHistory(tx, lineageId, undoFrom);
    const of = (operation === 'undo' ? undo : redo).at(-1);
    if (of === undefined) return { status: 'nothing' as const };

    const event = await tx.protocolDraftEvent.findUniqueOrThrow({
      where: { lineageId_sequence: { lineageId, sequence: of } },
      select: { changes: true },
    });
    const writes = SectionChangesSchema.parse(event.changes).map(
      ({ sectionId, before, after }) =>
        [
          sectionId,
          (operation === 'undo' ? before : after) ?? undefined,
        ] as const,
    );
    const result = await store(tx, draft, request, {
      operation,
      writes,
      resultWith: {
        of: String(of),
        canUndo: operation === 'redo' || undo.length > 1,
        canRedo: operation === 'undo' || redo.length > 1,
      },
    });
    return { status: 'applied' as const, result };
  });
  return outcome.status === 'applied' || outcome.status === 'repeated'
    ? { ...outcome, result: HistoryResultSchema.parse(outcome.result) }
    : outcome;
}

/** Reverses the last write that the person made since they got the lease. */
export const undoDraft = (request: WriteRequest) =>
  moveInHistory(request, 'undo');

/** Makes the write again that was undone last. */
export const redoDraft = (request: WriteRequest) =>
  moveInHistory(request, 'redo');
