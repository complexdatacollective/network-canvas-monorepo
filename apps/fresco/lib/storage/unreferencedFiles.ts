import { Effect } from 'effect';
import { after } from 'next/server';

import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { getStorageConfig } from '~/lib/storage/config';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { generateS3Key } from '~/lib/storage/s3';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';
import { isStorageShared } from '~/lib/storage/sharedStorage';
import { isFileInUse } from '~/lib/storage/storedFile';
import { DATABASE_NOW, sweepFiles } from '~/lib/storage/sweepFiles';

/**
 * An `UnreferencedFile` row is a file in storage that no asset and no protocol
 * uses: an upload that is not used yet, or a file whose protocol was deleted.
 *
 * A sweep marks a row (`claimedAt`) before it deletes the file. Whoever wants
 * to use the file deletes the row, which is possible only while it has no mark.
 * One of the two therefore always sees the other.
 */

const uniqueKeys = (keys: string[]) => [
  ...new Set(keys.filter((key) => key.length > 0)),
];

const isStaged = (key: Prisma.Sql) => Prisma.sql`EXISTS (
  SELECT 1 FROM "StagedResource" s WHERE s.key = ${key}
)`;

/** Records uploads that must be used within 24 hours, or are deleted. */
export async function recordUpload(keys: string[]): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "UnreferencedFile" (key, "deleteAfter")
    SELECT key, ${DATABASE_NOW} + interval '24 hours'
    FROM unnest(${uniqueKeys(keys)}::text[]) AS key
    ON CONFLICT (key) DO NOTHING`;
}

/**
 * Gives the key under which each of these uploads is to be read and used. Until
 * the address that a browser got for an upload expires, S3 lets the browser
 * replace the file, so there each file is copied to a key that no browser has
 * an address for. The upload itself stays until a sweep deletes it, so that the
 * request can be repeated. An upload that cannot be copied is left out.
 *
 * Check first that this server issued the keys.
 */
export async function secureUploads(
  keys: string[],
): Promise<ReadonlyMap<string, string>> {
  // Without file storage, there is no configuration to read.
  if (keys.length === 0) return new Map();
  const { provider } = await getStorageConfig();
  if (provider !== 's3') return new Map(keys.map((key) => [key, key]));

  const copies = keys.map((key) => [key, generateS3Key(key)] as const);
  await recordUpload(copies.map(([, copy]) => copy));
  const storageLayer = await getStorageLayer();
  const copied = await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    return yield* Effect.forEach(
      copies,
      ([key, copy]) =>
        assetStorage.copyAsset(key, copy).pipe(
          Effect.as([[key, copy] as const]),
          Effect.catch((error) =>
            Effect.sync(() => {
              // eslint-disable-next-line no-console
              console.error('Could not copy an uploaded file:', error);
              return [];
            }),
          ),
        ),
      { concurrency: 5 },
    );
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);
  return new Map(copied.flat());
}

/**
 * Takes uploads into use. Call it in the transaction that stores what refers to
 * them. When any of them has been deleted, or is about to be, it claims none.
 */
export async function claimUploads(
  tx: TransactionClient,
  keys: string[],
): Promise<{ status: 'ok' } | { status: 'expired'; keys: string[] }> {
  const wanted = uniqueKeys(keys);
  if (wanted.length === 0) return { status: 'ok' };

  const available = await tx.$queryRaw<{ key: string }[]>`
    SELECT key FROM "UnreferencedFile"
    WHERE key = ANY(${wanted}::text[]) AND "claimedAt" IS NULL
    ORDER BY key
    FOR UPDATE`;
  const found = new Set(available.map(({ key }) => key));
  const expired = wanted.filter((key) => !found.has(key));
  if (expired.length > 0) return { status: 'expired', keys: expired };

  await tx.unreferencedFile.deleteMany({ where: { key: { in: wanted } } });
  return { status: 'ok' };
}

/**
 * Lets the next sweep delete these files. A file that an asset or a protocol
 * still uses is left alone, so call it after deleting the rows that used it. So
 * is a file that somebody has chosen in a dialog which is still open.
 */
export async function releaseFiles(
  tx: TransactionClient,
  keys: string[],
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "UnreferencedFile" (key, "deleteAfter")
    SELECT released.key, ${DATABASE_NOW}
    FROM unnest(${uniqueKeys(keys)}::text[]) AS released(key)
    WHERE NOT ${isFileInUse(Prisma.sql`released.key`)}
      AND NOT ${isStaged(Prisma.sql`released.key`)}
    ORDER BY released.key
    ON CONFLICT (key) DO UPDATE SET "deleteAfter" = EXCLUDED."deleteAfter"`;
}

/**
 * Lets the next sweep delete these uploads, which a browser no longer needs. A
 * key without a row is ignored, because it can be any object in the storage. So
 * is a file that somebody has chosen in a dialog which is still open.
 */
export async function expireUploads(keys: string[]): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "UnreferencedFile" SET "deleteAfter" = ${DATABASE_NOW}
    WHERE key = ANY(${uniqueKeys(keys)}::text[])
      AND NOT ${isStaged(Prisma.sql`"UnreferencedFile".key`)}`;
}

async function deleteFromCurrentStorage(keys: string[]) {
  const storageLayer = await getStorageLayer();
  await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    yield* assetStorage.deleteAssets(keys);
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);
}

/** `sweepFiles`, with the storage that Fresco is set up to use. */
export function sweepUnreferencedFiles(): Promise<number> {
  return sweepFiles(prisma, deleteFromCurrentStorage);
}

/**
 * Deletes every file that nothing uses, including the uploads that still have
 * time left. Call it before Fresco is set up to use another storage, where a
 * later sweep would not find them. Returns false when a file remains, and the
 * storage must then not be changed.
 */
export async function emptyCurrentStorage(): Promise<boolean> {
  if (isStorageShared()) return true;
  try {
    await sweepFiles(prisma, deleteFromCurrentStorage, {
      includeWaiting: true,
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Could not delete files that nothing uses:', error);
    return false;
  }
  return (await prisma.unreferencedFile.count({ take: 1 })) === 0;
}

/** Sweeps once the response has been sent, so that nobody waits for storage. */
export function sweepAfterResponse(): void {
  after(async () => {
    try {
      await sweepUnreferencedFiles();
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error('Could not delete files that nothing uses:', error);
    }
  });
}
