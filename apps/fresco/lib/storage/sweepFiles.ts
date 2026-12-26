import { Prisma, type PrismaClient } from '~/lib/db/generated/client';
import { isStorageShared } from '~/lib/storage/sharedStorage';
import { isFileInUse } from '~/lib/storage/storedFile';

// PostgreSQL's own clock, in UTC as Prisma stores every date. A bare now()
// would be stored as the local time of the server's time zone.
export const DATABASE_NOW = Prisma.sql`timezone('utc', clock_timestamp())`;

/**
 * Deletes the files that are due, the changes of drafts that are older than 30
 * days, and the resources that were chosen a day ago but never used. Returns
 * the number of files. When storage fails it throws, and the files are tried
 * again by the first sweep after 10 minutes. A preview deletes no files, and
 * marks none.
 *
 * `includeWaiting` also takes the uploads that still have time left, and the
 * files that another sweep has marked.
 *
 * `scripts/setup-database.ts` uses this module, so it must not import anything
 * that only runs inside Next.js.
 */
export async function sweepFiles(
  client: Pick<PrismaClient, '$executeRaw' | '$queryRaw'>,
  deleteFiles: (keys: string[]) => Promise<void>,
  { includeWaiting = false }: { includeWaiting?: boolean } = {},
): Promise<number> {
  await client.$executeRaw`
    DELETE FROM "ProtocolDraftEvent"
    WHERE "createdAt" < ${DATABASE_NOW} - interval '30 days'`;
  await client.$executeRaw`
    DELETE FROM "StagedResource"
    WHERE id IN (
      SELECT id FROM "StagedResource"
      WHERE "createdAt" < ${DATABASE_NOW} - interval '24 hours'
      FOR UPDATE SKIP LOCKED
    )`;

  if (isStorageShared()) return 0;

  const claimed = await client.$queryRaw<{ key: string }[]>`
    UPDATE "UnreferencedFile" SET "claimedAt" = ${DATABASE_NOW}
    WHERE key IN (
      SELECT f.key FROM "UnreferencedFile" f
      WHERE (${includeWaiting}::boolean
             OR (f."deleteAfter" <= ${DATABASE_NOW}
                 AND (f."claimedAt" IS NULL
                      OR f."claimedAt"
                         < ${DATABASE_NOW} - interval '10 minutes')))
        AND NOT ${isFileInUse(Prisma.sql`f.key`)}
      FOR UPDATE OF f SKIP LOCKED
    )
    RETURNING key`;
  if (claimed.length === 0) return 0;

  const keys = claimed.map(({ key }) => key);
  await deleteFiles(keys);
  await client.$executeRaw`
    DELETE FROM "UnreferencedFile" WHERE key = ANY(${keys}::text[])`;
  return keys.length;
}
