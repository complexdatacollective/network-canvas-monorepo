import { prisma, type TransactionClient } from '~/lib/db';

/**
 * Makes other transactions of these lineages wait for this one. The locks are
 * taken in one order, so two transactions with several lineages cannot each
 * wait for the other.
 */
async function lockLineages(
  tx: TransactionClient,
  lineageIds: readonly string[],
): Promise<void> {
  for (const lineageId of [...new Set(lineageIds)].toSorted()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`fresco:lineage:${lineageId}`}, 0))`;
  }
}

/** How long a transaction may wait for a connection, and may take. */
export const TRANSACTION_LIMITS = { maxWait: 10_000, timeout: 20_000 };

/**
 * Runs `run` in a transaction that no other transaction of the same lineages
 * overlaps. The locks end with the transaction, so they also work through a
 * connection pooler, which may give each transaction another connection.
 */
export function withLineageLock<T>(
  lineageIds: string | readonly string[],
  run: (tx: TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await lockLineages(
      tx,
      typeof lineageIds === 'string' ? [lineageIds] : lineageIds,
    );
    return run(tx);
  }, TRANSACTION_LIMITS);
}

/**
 * Makes other transactions that store a protocol with this hash wait for this
 * one. Two rows may share a hash, so no constraint stops a double import.
 */
export async function lockProtocolHash(
  tx: TransactionClient,
  hash: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`fresco:hash:${hash}`}, 0))`;
}

/**
 * Writes the version columns of a first version that was stored without them,
 * which must happen before the lineage gets a second version.
 */
export async function fillInRoot(
  tx: TransactionClient,
  lineageId: string,
): Promise<void> {
  await tx.$executeRaw`
    UPDATE "Protocol"
    SET "lineageId" = id,
        "versionNumber" = 1,
        "publishedAt" = "importedAt",
        "liveSince" = "importedAt"
    WHERE id = ${lineageId} AND "lineageId" IS NULL`;
}
