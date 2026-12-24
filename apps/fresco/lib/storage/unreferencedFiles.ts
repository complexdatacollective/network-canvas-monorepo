import { Effect } from 'effect';
import { after } from 'next/server';

import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import { getStorageLayer } from '~/lib/storage/layers/StorageLayer';
import { AssetStorage } from '~/lib/storage/services/AssetStorage';

/**
 * An `UnreferencedFile` row is a file in storage that no asset and no protocol
 * uses: an upload that is not used yet, or a file whose protocol was deleted.
 *
 * A sweep marks a row (`claimedAt`) before it deletes the file. Whoever wants
 * to use the file deletes the row, which is possible only while it has no mark.
 * One of the two therefore always sees the other.
 */

// PostgreSQL's own clock, in UTC as Prisma stores every date. A bare now()
// would be stored as the local time of the server's time zone.
const NOW = Prisma.sql`timezone('utc', clock_timestamp())`;

const uniqueKeys = (keys: string[]) => [
  ...new Set(keys.filter((key) => key.length > 0)),
];

/** Records uploads that must be used within 24 hours, or are deleted. */
export async function recordUpload(keys: string[]): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO "UnreferencedFile" (key, "deleteAfter")
    SELECT key, ${NOW} + interval '24 hours'
    FROM unnest(${uniqueKeys(keys)}::text[]) AS key
    ON CONFLICT (key) DO NOTHING`;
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
 * still uses is left alone, so call it after deleting the rows that used it.
 */
export async function releaseFiles(
  tx: TransactionClient,
  keys: string[],
): Promise<void> {
  await tx.$executeRaw`
    INSERT INTO "UnreferencedFile" (key, "deleteAfter")
    SELECT released.key, ${NOW}
    FROM unnest(${uniqueKeys(keys)}::text[]) AS released(key)
    WHERE NOT EXISTS (SELECT 1 FROM "Asset" a WHERE a.key = released.key)
      AND NOT EXISTS (
        SELECT 1 FROM "Protocol" p WHERE p."originalFileKey" = released.key
      )
    ORDER BY released.key
    ON CONFLICT (key) DO UPDATE SET "deleteAfter" = EXCLUDED."deleteAfter"`;
}

/**
 * Deletes the files that are due, and the changes of drafts that are older than
 * 30 days. Returns the number of files. When storage fails it throws, and the
 * files are tried again by the first sweep after 10 minutes.
 */
export async function sweepUnreferencedFiles(): Promise<number> {
  await prisma.$executeRaw`
    DELETE FROM "ProtocolDraftEvent"
    WHERE "createdAt" < ${NOW} - interval '30 days'`;

  const claimed = await prisma.$queryRaw<{ key: string }[]>`
    UPDATE "UnreferencedFile" SET "claimedAt" = ${NOW}
    WHERE key IN (
      SELECT f.key FROM "UnreferencedFile" f
      WHERE f."deleteAfter" <= ${NOW}
        AND (f."claimedAt" IS NULL
             OR f."claimedAt" < ${NOW} - interval '10 minutes')
        AND NOT EXISTS (SELECT 1 FROM "Asset" a WHERE a.key = f.key)
        AND NOT EXISTS (
          SELECT 1 FROM "Protocol" p WHERE p."originalFileKey" = f.key
        )
      FOR UPDATE OF f SKIP LOCKED
    )
    RETURNING key`;
  if (claimed.length === 0) return 0;

  const keys = claimed.map(({ key }) => key);
  const storageLayer = await getStorageLayer();
  await Effect.gen(function* () {
    const assetStorage = yield* AssetStorage;
    yield* assetStorage.deleteAssets(keys);
  }).pipe(Effect.provide(storageLayer), Effect.runPromise);

  await prisma.unreferencedFile.deleteMany({ where: { key: { in: keys } } });
  return keys.length;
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
