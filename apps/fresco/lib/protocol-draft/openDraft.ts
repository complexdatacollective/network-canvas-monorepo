import { createId } from '@paralleldrive/cuid2';

import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';
import { assembledCurrentProtocol } from '@codaco/protocol-builder-core/planning/assembledCurrentProtocol';
import type { SectionWrite } from '@codaco/protocol-builder-core/planning/types';
import {
  contentHash,
  type SectionDoc,
} from '@codaco/protocol-builder-core/sections/apply';
import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import {
  parseSectionId,
  type ProtocolSectionId,
  sectionId,
} from '@codaco/protocol-builder-core/sections/taxonomy';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { stripXmlIllegalCharacters } from '@codaco/shared-consts';
import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import {
  type Draft,
  type NotWritten,
  planContextOf,
  readDraft,
  sectionToStore,
  store,
  type WriteRequest,
  writeOnce,
} from '~/lib/protocol-draft/draftStore';
import { isSameAsPublished } from '~/lib/protocol-draft/isSameAsPublished';
import { readLease } from '~/lib/protocol-draft/lease';
import {
  migrateForEditing,
  type MigrationPreview,
  type MigrationRefusal,
  otherRefusal,
} from '~/lib/protocol-draft/migrateForEditing';
import {
  type LostNames,
  type WriteResult,
  WriteResultSchema,
} from '~/lib/protocol-draft/types';
import { deleteLineages } from '~/lib/protocol/deleteLineages';
import { lineageWhere } from '~/lib/protocol/lineage';
import { withLineageLock } from '~/lib/protocol/lineageLock';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import {
  readVersionDocument,
  requireStorage,
} from '~/lib/protocol/versionDocument';
import { DATABASE_NOW } from '~/lib/storage/sweepFiles';

type Refused = { status: 'refused'; refusal: MigrationRefusal };

type Opened = { status: 'open' } & LostNames;

export const sectionsOf = (
  document: CurrentProtocol,
): Map<ProtocolSectionId, SectionDoc> =>
  new Map(
    Array.from(
      protocolSections(withoutSuppliedWording(document)),
      ([id, section]) => [sectionId(parseSectionId(id)), section],
    ),
  );

const resourcesOf = (tx: TransactionClient, document: CurrentProtocol) =>
  tx.asset.findMany({
    where: { assetId: { in: Object.keys(document.assetManifest ?? {}) } },
    select: { key: true },
  });

/**
 * Creates the draft unless there is one. Call it with the lineage locked.
 *
 * The row can be left from a discarded draft. The sequence then goes on from
 * there without an event, so a tab that still shows that draft reads this one
 * as a whole.
 *
 * `assets` has the keys of the stored resources of the draft. Give it when a
 * resource of the document can be missing, because another protocol can have
 * stored a resource with the same id.
 */
export async function createDraft(
  tx: TransactionClient,
  lineageId: string,
  document: CurrentProtocol,
  baseVersionId: string | null,
  { assets }: { assets?: readonly string[] } = {},
): Promise<void> {
  const earlier = await tx.protocolDraft.findUnique({
    where: { lineageId },
    select: { sequence: true, sections: true },
  });
  if (earlier && earlier.sections !== null) return;

  const sequence = earlier ? earlier.sequence + 1n : 0n;
  const sections = Object.fromEntries(
    Array.from(sectionsOf(document), ([id, section]) => [
      id,
      { document: sectionToStore(id, section), sequence: String(sequence) },
    ]),
  );
  // A document is `unknown` to TypeScript, so Prisma's own types refuse it.
  await tx.$executeRaw`
    INSERT INTO "ProtocolDraft"
      ("lineageId", name, sections, sequence, "cleanSequence", "baseVersionId",
       "createdAt", "updatedAt")
    VALUES
      (${lineageId}, ${document.name}, ${JSON.stringify(sections)}::jsonb,
       ${sequence}, ${sequence}, ${baseVersionId}, ${DATABASE_NOW},
       ${DATABASE_NOW})
    ON CONFLICT ("lineageId") DO UPDATE SET
      name = excluded.name,
      sections = excluded.sections,
      sequence = excluded.sequence,
      "cleanSequence" = excluded."cleanSequence",
      "baseVersionId" = excluded."baseVersionId",
      "updatedAt" = excluded."updatedAt"`;
  await tx.protocolDraft.update({
    where: { lineageId },
    data: {
      assets: {
        set:
          assets?.map((key) => ({ key })) ?? (await resourcesOf(tx, document)),
      },
    },
  });
  await tx.protocolEditLease.updateMany({
    where: { lineageId },
    data: { undoFrom: sequence },
  });
}

/**
 * Creates a protocol that has a draft and no version. The document must be
 * valid, and the resources that it names must be stored already: the value of
 * an API key is never taken from the document.
 */
export async function createProtocol({
  document,
}: {
  document: CurrentProtocol;
}): Promise<{ lineageId: string }> {
  const lineageId = createId();
  await withLineageLock(lineageId, (tx) =>
    createDraft(tx, lineageId, document, null),
  );
  return { lineageId };
}

const refuse = (reason: string): Refused => ({
  status: 'refused',
  refusal: otherRefusal(new Error(reason)),
});

async function findVersion(
  lineageId: string,
  versionId: string | undefined,
  client: TransactionClient = prisma,
) {
  if (versionId !== undefined) {
    return client.protocol.findFirst({
      where: { AND: [{ id: versionId }, lineageWhere(lineageId)] },
      select: { id: true },
    });
  }
  const live = await resolveLiveVersion(lineageId, client);
  return live?.lineageId === lineageId ? live : null;
}

/**
 * Whether opening `versionId` replaces the draft. It does when the draft is
 * without changes and from another version, because such a draft is shown to
 * nobody. The draft stays while somebody has it open to edit it.
 */
async function isReplaceable(
  draft: Draft,
  versionId: string,
  client: TransactionClient = prisma,
): Promise<boolean> {
  const { lineageId, baseVersionId } = draft;
  if (baseVersionId === null || baseVersionId === versionId) return false;
  const baseVersion = await client.protocol.findUnique({
    where: { id: baseVersionId },
    select: { schemaVersion: true },
  });
  if (!isSameAsPublished({ ...draft, baseVersion })) return false;
  const nobody = { userId: '', tabId: '' };
  return (await readLease(lineageId, nobody, client)).holder === null;
}

/** Without `authoringLocale`, a schema 8 version is only previewed. */
async function openVersion(
  lineageId: string,
  versionId: string | undefined,
  authoringLocale?: string,
): Promise<
  | Opened
  | ({ status: 'needsMigration'; preview: MigrationPreview } & LostNames)
  | Refused
> {
  const existing = await readDraft(lineageId);
  const version = await findVersion(lineageId, versionId);
  if (existing && !(version && (await isReplaceable(existing, version.id)))) {
    return { status: 'open' };
  }
  if (!version) return refuse('The protocol has no such version');
  const source = await readVersionDocument(version.id);
  requireStorage(source);
  if (source.status !== 'ok') return refuse(source.reason);
  const lostNames: LostNames = source.namesLost ? { namesLost: true } : {};

  let { document } = source;
  if (document.schemaVersion !== 9) {
    const migrated = await migrateForEditing(source, authoringLocale ?? 'en');
    if (migrated.status !== 'ok') return migrated;
    if (authoringLocale === undefined) {
      return {
        status: 'needsMigration',
        preview: migrated.preview,
        ...lostNames,
      };
    }
    document = migrated.document;
  }
  const current = document;
  const created = await withLineageLock(lineageId, async (tx) => {
    // Another version can be live by now, or the protocol can be deleted.
    const found = await findVersion(lineageId, versionId, tx);
    if (found?.id !== version.id) return false;
    const draft = await readDraft(lineageId, tx);
    if (draft && (await isReplaceable(draft, version.id, tx))) {
      await tx.protocolDraft.update({
        where: { lineageId },
        data: { sections: Prisma.DbNull },
      });
    }
    await createDraft(tx, lineageId, current, version.id);
    return true;
  });
  return created
    ? { status: 'open', ...lostNames }
    : openVersion(lineageId, versionId, authoringLocale);
}

/**
 * Makes sure that the protocol has a draft: the one that exists, or a new one
 * from `versionId`, which is the live version by default. A draft without
 * changes that is from another version is replaced. A schema 8 version
 * needs `confirmMigration` instead. Throws while storage cannot give the file
 * that has the names of the resources.
 */
export const openDraft = (lineageId: string, versionId?: string) =>
  openVersion(lineageId, versionId);

/** Like `openDraft`, and migrates a schema 8 version. */
export async function confirmMigration({
  lineageId,
  versionId,
  authoringLocale,
}: {
  lineageId: string;
  versionId?: string;
  /** The language that the text of the protocol is written in. */
  authoringLocale: string;
}): Promise<Opened | Refused> {
  const opened = await openVersion(lineageId, versionId, authoringLocale);
  if (opened.status === 'needsMigration') {
    throw new Error('A migration with a language is not a preview');
  }
  return opened;
}

/** The writes that make a draft equal to `document`, or empty. */
export function writesToReplace(
  draft: Draft,
  document: CurrentProtocol | null,
): SectionWrite[] {
  const target = document
    ? sectionsOf(document)
    : new Map<ProtocolSectionId, SectionDoc>();
  const { documents } = planContextOf(draft);
  const ids = new Set([
    ...Object.keys(documents).map((id) => sectionId(parseSectionId(id))),
    ...target.keys(),
  ]);
  return [...ids]
    .map((id): SectionWrite => {
      const section = target.get(id);
      return [id, section && sectionToStore(id, section)];
    })
    .filter(([id, section]) => {
      const before = documents[id];
      return (
        !section || !before || contentHash(section) !== contentHash(before)
      );
    });
}

/** The live version, when a draft can be made from it without a migration. */
async function readLiveDocument(lineageId: string) {
  const live = await resolveLiveVersion(lineageId);
  if (!live) return { versionId: null, document: null };
  const read = await readVersionDocument(live.id);
  return {
    versionId: live.id,
    document:
      read.status === 'ok' && read.document.schemaVersion === 9
        ? read.document
        : null,
  };
}

/**
 * Makes the draft equal to the live version again. No draft remains when that
 * version has schema 8, because a draft would need another migration. A
 * protocol without a version is deleted: the caller records that, updates the
 * cached queries and starts a sweep. A repeat of such a request gives `noDraft`.
 */
export async function discardDraft(
  request: WriteRequest,
): Promise<
  | { status: 'discarded' | 'repeated'; result: WriteResult }
  | { status: 'deleted'; name: string }
  | NotWritten
> {
  const { lineageId } = request;
  const { versionId, document } = await readLiveDocument(lineageId);

  const outcome = await writeOnce(request, 'discard', async (tx, draft) => {
    const live = await resolveLiveVersion(lineageId, tx);
    if ((live?.id ?? null) !== versionId) {
      return { status: 'liveVersionChanged' as const };
    }
    if (versionId === null) {
      const [name = ''] = await deleteLineages(tx, [lineageId]);
      return { status: 'deleted' as const, name };
    }

    const result = await store(tx, draft, request, {
      operation: 'discard',
      writes: writesToReplace(draft, document),
      assets: document
        ? (await resourcesOf(tx, document)).map(({ key }) => key)
        : [],
      resultWith: {},
    });
    const sections = document ? Prisma.empty : Prisma.sql`sections = NULL,`;
    await tx.$executeRaw`
      UPDATE "ProtocolDraft"
      SET ${sections} "cleanSequence" = sequence, "baseVersionId" = ${versionId}
      WHERE "lineageId" = ${lineageId}`;
    return { status: 'discarded' as const, result };
  });
  if (outcome.status === 'liveVersionChanged') return discardDraft(request);
  return outcome.status === 'discarded' || outcome.status === 'repeated'
    ? {
        status: outcome.status,
        result: WriteResultSchema.parse(outcome.result),
      }
    : outcome;
}

/** Copies a draft to a new protocol without a version, and gives its id. */
export async function storeCopy(
  tx: TransactionClient,
  draft: Draft,
  name: string,
): Promise<string> {
  const document = assembledCurrentProtocol(planContextOf(draft).documents);
  const inUse = document.assetManifest ?? {};
  const copyId = createId();
  await createDraft(
    tx,
    copyId,
    { ...document, name: stripXmlIllegalCharacters(name) },
    null,
    {
      assets: draft.assets
        .filter(({ assetId }) => Object.hasOwn(inUse, assetId))
        .map(({ key }) => key),
    },
  );
  return copyId;
}

/** A new protocol without a version, which starts as a copy of the draft. */
export function copyDraft({
  lineageId,
  name,
}: {
  lineageId: string;
  name: string;
}): Promise<{ status: 'copied'; lineageId: string } | { status: 'noDraft' }> {
  return withLineageLock(lineageId, async (tx) => {
    const draft = await readDraft(lineageId, tx);
    if (!draft) return { status: 'noDraft' };
    return { status: 'copied', lineageId: await storeCopy(tx, draft, name) };
  });
}
