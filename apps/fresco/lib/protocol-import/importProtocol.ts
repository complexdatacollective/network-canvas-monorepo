import { createHash } from 'node:crypto';

import { createId } from '@paralleldrive/cuid2';
import { z } from 'zod/mini';

import type { CurrentProtocol } from '@codaco/protocol-validation';
import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import {
  type NotWritten,
  readDraft,
  store,
  writeOnce,
} from '~/lib/protocol-draft/draftStore';
import { readLease } from '~/lib/protocol-draft/lease';
import {
  migrateForEditing,
  type MigrationPreview,
  type MigrationRefusal,
} from '~/lib/protocol-draft/migrateForEditing';
import {
  createDraft,
  storeCopy,
  writesToReplace,
} from '~/lib/protocol-draft/openDraft';
import {
  asStored,
  findSame,
  findVersionsWithHash,
  type StoredVersion,
} from '~/lib/protocol-import/findSimilar';
import { hashDocument } from '~/lib/protocol-import/hashDocument';
import { readImportedDocument } from '~/lib/protocol-import/readImportedDocument';
import {
  type FileContents,
  type Missing,
  type MissingFile,
  type ResolvedResources,
  resolveResources,
} from '~/lib/protocol-import/resolveResources';
import { ensureAssetHashes } from '~/lib/protocol/assetHash';
import { insertVersion } from '~/lib/protocol/insertVersion';
import { lineageWhere } from '~/lib/protocol/lineage';
import { lockProtocolHash, withLineageLock } from '~/lib/protocol/lineageLock';
import { resolveLiveVersion } from '~/lib/protocol/liveVersion';
import { LEGACY_SCHEMA_VERSION } from '~/lib/schema-8/version';
import { createFileUrlBuilder } from '~/lib/storage/fileUrl';
import { HAS_FILE } from '~/lib/storage/storedFile';
import { claimUploads, secureUploads } from '~/lib/storage/unreferencedFiles';
import { isStorageReady } from '~/queries/storageProvider';
import {
  type ImportFile,
  type ImportProtocolRequest,
  importProtocolSchema,
} from '~/schemas/protocol';

const DraftReplacedSchema = z.object({
  /** The protocol that the changes of the earlier draft were copied to. */
  savedCopy: z.nullable(z.object({ lineageId: z.string(), name: z.string() })),
});

type DraftReplaced = {
  lineageId: string;
  missing: Missing;
} & z.infer<typeof DraftReplacedSchema>;

export type ImportOutcome =
  /** Version 1 of a new protocol. */
  | { status: 'imported'; lineageId: string; name: string }
  /** A new protocol without a version. */
  | {
      status: 'draftCreated';
      lineageId: string;
      name: string;
      missing: Missing;
      /** The same request created it earlier. */
      repeated: boolean;
    }
  | ({ status: 'draftReplaced' | 'repeated' } & DraftReplaced)
  | ({ status: 'alreadyHere' } & StoredVersion)
  /** Fresco stores a schema 8 protocol only once for each content hash. */
  | { status: 'hashTaken' }
  | { status: 'invalid' }
  /** A schema 8 protocol cannot be a draft, so it needs all its files. */
  | { status: 'filesMissing'; files: readonly MissingFile[] }
  /** An uploaded or a stored file was deleted. Inspect the protocol again. */
  | { status: 'filesGone' }
  /** Import again with the language of the protocol. */
  | { status: 'needsMigration'; preview: MigrationPreview }
  | { status: 'refused'; refusal: MigrationRefusal }
  /** There is a draft, or somebody has the lease, and no lease was given. */
  | { status: 'draftInUse' }
  | NotWritten;

type Importer = Readonly<{
  userId: string;
  username: string;
  /** The name of the copy of a draft that has changes. */
  savedCopyName: (name: string) => string;
}>;

type SeparateTarget = Extract<
  ImportProtocolRequest['target'],
  { kind: 'separate' }
>;

type FileUrl = (key: string) => string;

type Uploads = Readonly<{
  /** The key under which each upload that is not used yet can be used. */
  unused: ReadonlyMap<string, string>;
  /** The hash of each upload that a resource uses already. */
  used: ReadonlyMap<string, string | null>;
}>;

/**
 * The uploads of a request, or `null` unless each is a different file that this
 * server issued a key for, that is still there, and that nobody has chosen in
 * the resource browser. Without this check, a browser could have any object in
 * the storage read. An upload that is in use already belongs to an import that
 * is repeated, and is not read again.
 */
async function findUploads(
  files: readonly ImportFile[],
  originalFileKey: string | undefined,
): Promise<Uploads | null> {
  const keys = files.flatMap((file) =>
    file.source === 'uploaded' ? [file.key] : [],
  );
  const staged = await prisma.stagedResource.count({
    where: { key: { in: [...keys, originalFileKey ?? ''] } },
  });
  if (staged > 0) return null;

  // In this order: a file that is taken into use between the two is in both.
  const unused = await prisma.unreferencedFile.findMany({
    where: { key: { in: [...keys, originalFileKey ?? ''] }, claimedAt: null },
    select: { key: true },
  });
  const assets = await prisma.asset.findMany({
    where: { key: { in: keys }, ...HAS_FILE },
    select: { key: true, sha256: true },
  });
  const used = new Map(assets.map(({ key, sha256 }) => [key, sha256]));
  const issued = new Set([...unused.map(({ key }) => key), ...used.keys()]);
  if (
    new Set(keys).size < keys.length ||
    keys.some((key) => !issued.has(key))
  ) {
    return null;
  }
  const toSecure = unused.map(({ key }) => key).filter((key) => !used.has(key));
  const secured = await secureUploads(toSecure);
  return secured.size < toSecure.length ? null : { unused: secured, used };
}

/** The files that are there, with a hash of what was really uploaded. */
async function readFiles(
  files: readonly ImportFile[],
  { unused, used }: Uploads,
  fileUrl: FileUrl,
): Promise<Map<string, FileContents>> {
  const uploaded = await ensureAssetHashes(
    files.flatMap((file) => {
      const key = file.source === 'uploaded' && unused.get(file.key);
      return key
        ? {
            key,
            assetId: file.assetId,
            size: file.size,
            url: fileUrl(key),
            name: '',
            type: '',
            value: null,
            sha256: null,
          }
        : [];
    }),
  );
  return new Map<string, FileContents>([
    ...files.flatMap((file) => {
      if (file.source === 'missing') return [];
      const sha256 =
        file.source === 'stored' ? file.sha256 : (used.get(file.key) ?? null);
      return [[file.assetId, { sha256 }] as const];
    }),
    ...uploaded.map(
      ({ assetId, sha256, key, url, size }) =>
        [assetId, { sha256, upload: { key, url, size } }] as const,
    ),
  ]);
}

/**
 * Takes the resources of a protocol into use. Gives `false`, and changes
 * nothing, when one of them is not there any more.
 */
async function takeResources(
  tx: TransactionClient,
  { connect, create, notUploaded }: ResolvedResources,
  originalFileKey?: string,
): Promise<boolean> {
  if (notUploaded.length > 0) return false;
  // Locked, so that a deletion cannot remove one before it is connected.
  const locked = await tx.$queryRaw<unknown[]>`
    SELECT key FROM "Asset"
    WHERE key = ANY(${connect.map(({ key }) => key)}::text[])
    ORDER BY key
    FOR KEY SHARE`;
  if (locked.length < connect.length) return false;
  const claim = await claimUploads(tx, [
    ...(originalFileKey === undefined ? [] : [originalFileKey]),
    ...create.filter(({ value }) => value === null).map(({ key }) => key),
  ]);
  if (claim.status === 'expired') return false;
  await tx.asset.createMany({ data: [...create] });
  return true;
}

type Imported = Readonly<{
  resources: ResolvedResources;
  missing: Missing;
}>;

/** The id of a new draft, which is the same when the request is repeated. */
const draftIdFor = (userId: string, requestId: string) =>
  createHash('sha256')
    .update(JSON.stringify([userId, requestId]))
    .digest('hex')
    .slice(0, 32);

/**
 * Stores a new protocol without a version. Changes nothing when there is a
 * protocol with this id already, or when a resource is not there any more.
 */
export const storeAsDraft = (
  lineageId: string,
  document: CurrentProtocol,
  resources: ResolvedResources,
): Promise<'created' | 'repeated' | 'filesGone'> =>
  withLineageLock(lineageId, async (tx) => {
    const existing =
      (await readDraft(lineageId, tx)) ??
      (await tx.protocol.findFirst({
        where: lineageWhere(lineageId),
        select: { id: true },
      }));
    if (existing) return 'repeated';
    if (!(await takeResources(tx, resources))) return 'filesGone';
    await createDraft(tx, lineageId, document, null, {
      assets: [...resources.connect, ...resources.create].map(({ key }) => key),
    });
    return 'created';
  });

/** `null` when another import of the same content finished first. */
async function importSeparate(
  { resources, missing }: Imported,
  { requestId }: SeparateTarget,
  originalFile: { key: string; url: string } | undefined,
  { userId }: Importer,
): Promise<ImportOutcome | null> {
  const { document, contents, connect, create } = resources;
  const name = document.name;

  if (
    document.schemaVersion !== LEGACY_SCHEMA_VERSION &&
    (missing.files.length > 0 || missing.issues.length > 0)
  ) {
    const lineageId = draftIdFor(userId, requestId);
    const stored = await storeAsDraft(lineageId, document, resources);
    return stored === 'filesGone'
      ? { status: 'filesGone' }
      : {
          status: 'draftCreated',
          lineageId,
          name,
          missing,
          repeated: stored === 'repeated',
        };
  }
  if (!originalFile && (await isStorageReady())) return { status: 'invalid' };

  const hash = hashDocument(document);
  const compared = await findVersionsWithHash(hash);
  const same = await findSame(
    { document: asStored(document), assets: contents },
    compared,
  );
  if (same) return { status: 'alreadyHere', ...same };

  const lineageId = createId();
  return prisma.$transaction<ImportOutcome | null>(
    async (tx) => {
      await lockProtocolHash(tx, hash);
      const stored = await findVersionsWithHash(hash, tx);
      if (stored.some((id) => !compared.includes(id))) return null;
      if (
        stored.length > 0 &&
        document.schemaVersion === LEGACY_SCHEMA_VERSION
      ) {
        return { status: 'hashTaken' };
      }
      if (!(await takeResources(tx, resources, originalFile?.key))) {
        return { status: 'filesGone' };
      }
      await insertVersion(tx, {
        id: lineageId,
        lineageId,
        versionNumber: 1,
        protocol: document,
        hash,
        name,
        lastModified: new Date(document.lastModified ?? Date.now()),
        publishedById: userId,
        originalFile,
        assets: [...connect, ...create].map(({ key }) => key),
      });
      return { status: 'imported', lineageId, name };
    },
    { maxWait: 10_000, timeout: 20_000 },
  );
}

/**
 * Makes the draft equal to the imported protocol. Its changes are copied to a
 * new protocol first, because nothing can undo this.
 *
 * Without a draft, one is made from the imported protocol alone. The live
 * version is not read, so it does not matter whether it can be upgraded.
 */
async function importNextVersion(
  { resources, missing }: Imported,
  target: Extract<ImportProtocolRequest['target'], { kind: 'nextVersion' }>,
  { userId, username, savedCopyName }: Importer,
): Promise<ImportOutcome> {
  const { lineageId, tabId, fence, requestId, authoringLocale } = target;
  const { document, connect, create } = resources;
  const assets = [...connect, ...create];

  let current: CurrentProtocol;
  if (document.schemaVersion === LEGACY_SCHEMA_VERSION) {
    const migrated = await migrateForEditing(
      { document: asStored(document), assets },
      authoringLocale ?? 'en',
    );
    if (migrated.status !== 'ok') return migrated;
    if (authoringLocale === undefined) {
      return { status: 'needsMigration', preview: migrated.preview };
    }
    current = migrated.document;
  } else {
    current = document;
  }

  if (fence === undefined) {
    return withLineageLock<ImportOutcome>(lineageId, async (tx) => {
      const { holder } = await readLease(lineageId, { userId, tabId }, tx);
      if (holder || (await readDraft(lineageId, tx))) {
        return { status: 'draftInUse' };
      }
      const live = await resolveLiveVersion(lineageId, tx);
      if (live?.lineageId !== lineageId) return { status: 'noDraft' };
      if (!(await takeResources(tx, resources))) return { status: 'filesGone' };

      await createDraft(tx, lineageId, current, live.id, {
        assets: assets.map(({ key }) => key),
      });
      const draft = await readDraft(lineageId, tx);
      if (!draft) throw new Error('The draft was not created');
      // The event makes the draft count as changed, and a repeat do nothing.
      await store(
        tx,
        draft,
        // There is no lease, and an event does not record its number.
        {
          lineageId,
          editor: { userId, username, tabId, fence: 0n },
          requestId,
        },
        { operation: 'replace', writes: [], resultWith: { savedCopy: null } },
      );
      return { status: 'draftReplaced', lineageId, missing, savedCopy: null };
    });
  }

  const request = {
    lineageId,
    editor: { userId, username, tabId, fence },
    requestId,
  };
  const outcome = await writeOnce(request, 'replace', async (tx, draft) => {
    if (!(await takeResources(tx, resources))) {
      return { status: 'filesGone' as const };
    }
    let savedCopy: DraftReplaced['savedCopy'] = null;
    if (draft.sequence > draft.cleanSequence) {
      const name = savedCopyName(draft.name ?? '');
      savedCopy = { lineageId: await storeCopy(tx, draft, name), name };
    }
    const result = await store(tx, draft, request, {
      operation: 'replace',
      writes: writesToReplace(draft, current),
      assets: assets.map(({ key }) => key),
      resultWith: { savedCopy },
    });
    return { status: 'draftReplaced' as const, result };
  });
  return outcome.status === 'draftReplaced' || outcome.status === 'repeated'
    ? {
        status: outcome.status,
        lineageId,
        missing,
        ...DraftReplacedSchema.parse(outcome.result),
      }
    : outcome;
}

/** An attempt can fail because another import finishes at the same time. */
const MAX_ATTEMPTS = 3;

/** Two imports can store a resource with the same id at the same time. */
const isResourceIdTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

/** Tries again when another import stored something first. */
export async function retryImport<T>(run: () => Promise<T | null>): Promise<T> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const outcome = await run();
      if (outcome !== null) return outcome;
    } catch (error) {
      if (attempt === MAX_ATTEMPTS || !isResourceIdTaken(error)) throw error;
    }
  }
  throw new Error('Other imports of the same protocol kept finishing first');
}

/**
 * Imports a protocol as a new one, or as the draft of the next version of a
 * stored one, which is then published like any other draft. It believes
 * nothing that the browser says about the protocol or about its uploads.
 *
 * The caller records the activity, updates the cached queries and starts a
 * sweep.
 */
export async function importProtocol(
  request: ImportProtocolRequest,
  importer: Importer,
): Promise<ImportOutcome> {
  const parsed = importProtocolSchema.safeParse(request);
  if (!parsed.success) return { status: 'invalid' };
  const { protocol, files, target } = parsed.data;
  const read = await readImportedDocument(protocol, files);
  if (!read) return { status: 'invalid' };

  const originalFileKey =
    target.kind === 'separate' ? target.originalFileKey : undefined;
  const uploads = await findUploads(files, originalFileKey);
  if (!uploads) return { status: 'filesGone' };
  const hasUploads =
    originalFileKey !== undefined ||
    files.some(({ source }) => source === 'uploaded');
  // Only an upload has an address, and there is none without file storage.
  const fileUrl = hasUploads
    ? await createFileUrlBuilder()
    : (key: string) => key;
  const contents = await readFiles(files, uploads, fileUrl);
  // One that is in use already has no other key. It cannot be claimed again.
  const originalKey =
    originalFileKey && (uploads.unused.get(originalFileKey) ?? originalFileKey);
  const originalFile =
    originalKey === undefined
      ? undefined
      : { key: originalKey, url: fileUrl(originalKey) };

  return retryImport(async () => {
    const resources = await resolveResources(read.document, contents);
    if (
      resources.missing.length > 0 &&
      resources.document.schemaVersion === LEGACY_SCHEMA_VERSION
    ) {
      return { status: 'filesMissing', files: resources.missing };
    }
    const imported = {
      resources,
      missing: { files: resources.missing, issues: read.issues },
    };
    return target.kind === 'separate'
      ? importSeparate(imported, target, originalFile, importer)
      : importNextVersion(imported, target, importer);
  });
}
