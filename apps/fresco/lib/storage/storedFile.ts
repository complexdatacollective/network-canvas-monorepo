import { Prisma } from '~/lib/db/generated/client';

// `scripts/setup-database.ts` uses this module, so it must not import anything
// that only runs inside Next.js.

/**
 * An API key is an asset without a file. Its key is its asset id, which comes
 * from the imported protocol and can equal the name of any object in storage.
 */
export const hasFile = ({ type }: { type: string }) => type !== 'apikey';

/** `hasFile`, as the condition of a query. */
export const HAS_FILE = {
  type: { not: 'apikey' },
} satisfies Prisma.AssetWhereInput;

/** Whether an asset or a protocol uses the file with this key. */
export const isFileInUse = (key: Prisma.Sql) => Prisma.sql`(
  EXISTS (
    SELECT 1 FROM "Asset" a
    WHERE a.key = ${key} AND a.type <> ${HAS_FILE.type.not}
  )
  OR EXISTS (SELECT 1 FROM "Protocol" p WHERE p."originalFileKey" = ${key})
)`;
