import { prisma, type TransactionClient } from '~/lib/db';

type LiveVersion = { id: string; lineageId: string; versionNumber: number };

/**
 * The version that new interviews use, given the id of any version of the same
 * protocol: the one that became live last.
 */
export async function resolveLiveVersion(
  idOfAnyVersion: string,
  client: TransactionClient = prisma,
): Promise<LiveVersion | null> {
  const [live] = await client.$queryRaw<LiveVersion[]>`
    SELECT p.id,
           COALESCE(p."lineageId", p.id) AS "lineageId",
           COALESCE(p."versionNumber", 1) AS "versionNumber"
    FROM "Protocol" p,
         (SELECT COALESCE("lineageId", id) AS id
          FROM "Protocol" WHERE id = ${idOfAnyVersion}) target
    WHERE p.id = target.id OR p."lineageId" = target.id
    ORDER BY COALESCE(p."liveSince", p."importedAt") DESC,
             COALESCE(p."versionNumber", 1) DESC
    LIMIT 1`;
  return live ?? null;
}
