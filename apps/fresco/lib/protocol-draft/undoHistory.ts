import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import {
  foldUndoHistory,
  isBackAt,
} from '~/lib/protocol-draft/foldUndoHistory';
import { DraftOperationSchema, type Person } from '~/lib/protocol-draft/types';
import { DATABASE_NOW } from '~/lib/storage/sweepFiles';

/**
 * The sequence after which this tab can undo, while it has the lease. Without
 * `viewer`, it is that of whoever has the lease.
 */
export async function readUndoFrom(
  lineageId: string,
  viewer: Pick<Person, 'userId' | 'tabId'> | null,
  client: TransactionClient = prisma,
): Promise<bigint | null> {
  const holder = viewer
    ? Prisma.sql`"userId" = ${viewer.userId} AND "tabId" = ${viewer.tabId}`
    : Prisma.sql`"userId" IS NOT NULL`;
  const [lease] = await client.$queryRaw<{ undoFrom: bigint }[]>`
    SELECT "undoFrom" FROM "ProtocolEditLease"
    WHERE "lineageId" = ${lineageId}
      AND ${holder}
      AND "expiresAt" > ${DATABASE_NOW}`;
  return lease?.undoFrom ?? null;
}

/** The events after `undoFrom`, or null when one of them is missing. */
async function readHistory(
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
  if (BigInt(events.length) !== sequence - undoFrom) return null;
  return events.map((event) => ({
    sequence: event.sequence,
    operation: DraftOperationSchema.parse(event.operation),
  }));
}

/**
 * What can be undone and redone after `undoFrom`. Nothing can when an event is
 * missing, because the events are then not the whole history.
 */
export const readUndoHistory = async (
  client: TransactionClient,
  lineageId: string,
  undoFrom: bigint,
) => foldUndoHistory((await readHistory(client, lineageId, undoFrom)) ?? []);

/**
 * Whether the undo history shows that the draft has the content again that it
 * had at `sequence`.
 */
export async function isUndoneTo(
  client: TransactionClient,
  lineageId: string,
  { undoFrom, sequence }: Readonly<{ undoFrom: bigint; sequence: bigint }>,
): Promise<boolean> {
  if (undoFrom > sequence) return false;
  const events = await readHistory(client, lineageId, undoFrom);
  return events !== null && isBackAt(events, sequence);
}
