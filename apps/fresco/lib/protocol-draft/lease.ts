import type { ProtocolSectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { prisma, type TransactionClient } from '~/lib/db';
import { Prisma } from '~/lib/db/generated/client';
import type { Editor, Person } from '~/lib/protocol-draft/types';
import { withLineageLock } from '~/lib/protocol/lineageLock';
import { DATABASE_NOW } from '~/lib/storage/sweepFiles';

/** How long a lease lasts after the last contact with the editor's tab. */
export const LEASE_MS = 120_000;

/** How long an editor must be inactive before somebody else can take over. */
export const IDLE_MS = 600_000;

/**
 * Who can edit a draft, as one viewer sees it. The times are durations, because
 * the clock of a browser can be wrong.
 */
export type LeaseState = Readonly<{
  holder: Readonly<{
    userId: string;
    username: string;
    isYou: boolean;
    sameTab: boolean;
  }> | null;
  expiresInMs: number;
  idleMs: number;
  openSectionId: string | null;
  /** When the draft last changed. `null` while nobody has the lease. */
  savedAt: Date | null;
  /** Whether `acquireLease` with `takeOver` gives this viewer the lease. */
  canStartNow: boolean;
  request: Readonly<{
    userId: string;
    username: string;
    isYou: boolean;
    state: 'waiting' | 'kept';
    requestedAt: Date;
  }> | null;
}>;

const FREE: LeaseState = {
  holder: null,
  expiresInMs: 0,
  idleMs: 0,
  openSectionId: null,
  savedAt: null,
  canStartNow: true,
  request: null,
};

const milliseconds = (duration: number) =>
  Prisma.sql`${duration} * interval '1 millisecond'`;

const NEW_EXPIRY = Prisma.sql`${DATABASE_NOW} + ${milliseconds(LEASE_MS)}`;

const heldBy = (lineageId: string, editor: Editor) => Prisma.sql`
  "lineageId" = ${lineageId}
  AND "userId" = ${editor.userId}
  AND "tabId" = ${editor.tabId}
  AND fence = ${editor.fence}
  AND "expiresAt" > ${DATABASE_NOW}`;

type LeaseRow = {
  userId: string;
  username: string;
  tabId: string;
  openSectionId: string | null;
  requestedById: string | null;
  requestedByName: string | null;
  requestedAt: Date | null;
  savedAt: Date;
  requestDeclinedAt: Date | null;
  expiresInMs: number;
  idleMs: number;
};

/** A lease that expired, or whose holder's account was deleted, is free. */
export async function readLease(
  lineageId: string,
  viewer: Pick<Person, 'userId' | 'tabId'>,
  client: TransactionClient = prisma,
): Promise<LeaseState> {
  const [lease] = await client.$queryRaw<LeaseRow[]>`
    SELECT "userId", username, "tabId", "openSectionId", "requestedById",
           "requestedByName", "requestedAt", "requestDeclinedAt",
           d."updatedAt" AS "savedAt",
           (extract(epoch FROM "expiresAt" - ${DATABASE_NOW}) * 1000)::float8
             AS "expiresInMs",
           (extract(epoch FROM ${DATABASE_NOW} - "lastActivityAt") * 1000)::float8
             AS "idleMs"
    FROM "ProtocolEditLease"
    JOIN "ProtocolDraft" d USING ("lineageId")
    WHERE "lineageId" = ${lineageId}
      AND "userId" IS NOT NULL
      AND "expiresAt" > ${DATABASE_NOW}`;
  if (!lease) return FREE;

  const isYou = lease.userId === viewer.userId;
  return {
    holder: {
      userId: lease.userId,
      username: lease.username,
      isYou,
      sameTab: isYou && lease.tabId === viewer.tabId,
    },
    expiresInMs: Math.round(lease.expiresInMs),
    idleMs: Math.round(lease.idleMs),
    openSectionId: lease.openSectionId,
    savedAt: lease.savedAt,
    canStartNow: isYou || lease.idleMs >= IDLE_MS,
    request:
      lease.requestedById === null ||
      lease.requestedByName === null ||
      lease.requestedAt === null
        ? null
        : {
            userId: lease.requestedById,
            requestedAt: lease.requestedAt,
            username: lease.requestedByName,
            isYou: lease.requestedById === viewer.userId,
            state: lease.requestDeclinedAt === null ? 'waiting' : 'kept',
          },
  };
}

export type LeaseHolder = Editor & Readonly<{ openSectionId: string | null }>;

/** Who has the lease now, with its number. Only for code on the server. */
export async function readHolder(
  lineageId: string,
): Promise<LeaseHolder | null> {
  const [holder] = await prisma.$queryRaw<LeaseHolder[]>`
    SELECT "userId", username, "tabId", fence, "openSectionId"
    FROM "ProtocolEditLease"
    WHERE "lineageId" = ${lineageId}
      AND "userId" IS NOT NULL
      AND "expiresAt" > ${DATABASE_NOW}`;
  return holder ?? null;
}

/** The sequence after which this tab can undo, while it has the lease. */
export async function readUndoFrom(
  lineageId: string,
  viewer: Pick<Person, 'userId' | 'tabId'>,
  client: TransactionClient = prisma,
): Promise<bigint | null> {
  const [lease] = await client.$queryRaw<{ undoFrom: bigint }[]>`
    SELECT "undoFrom" FROM "ProtocolEditLease"
    WHERE "lineageId" = ${lineageId}
      AND "userId" = ${viewer.userId}
      AND "tabId" = ${viewer.tabId}
      AND "expiresAt" > ${DATABASE_NOW}`;
  return lease?.undoFrom ?? null;
}

/**
 * Gives this tab the lease when it is free, and again when the tab has it
 * already. `takeOver` also takes it from another tab of the same person, or
 * from a person who has been inactive for `IDLE_MS`.
 *
 * The undo history starts anew for another person and after an expiry. A waiting
 * request stays while the same person keeps the lease.
 */
export function acquireLease(
  lineageId: string,
  person: Person,
  { takeOver }: { takeOver: boolean },
): Promise<
  | { status: 'acquired'; editor: Editor; undoFrom: bigint }
  | { status: 'held'; lease: LeaseState }
  | { status: 'noDraft' }
> {
  const { userId, username, tabId } = person;
  return withLineageLock(lineageId, async (tx) => {
    const [acquired] = await tx.$queryRaw<
      { fence: bigint; undoFrom: bigint }[]
    >`
      INSERT INTO "ProtocolEditLease" AS l
        ("lineageId", "userId", username, "tabId", "expiresAt",
         "lastActivityAt", "undoFrom")
      SELECT d."lineageId", ${userId}, ${username}, ${tabId}, ${NEW_EXPIRY},
             ${DATABASE_NOW}, d.sequence
      FROM "ProtocolDraft" d
      WHERE d."lineageId" = ${lineageId} AND d.sections IS NOT NULL
      ON CONFLICT ("lineageId") DO UPDATE SET
        fence = CASE
          WHEN l."userId" = excluded."userId" AND l."tabId" = excluded."tabId"
               AND l."expiresAt" > ${DATABASE_NOW}
          THEN l.fence ELSE l.fence + 1 END,
        "undoFrom" = CASE
          WHEN l."userId" = excluded."userId" AND l."expiresAt" > ${DATABASE_NOW}
          THEN l."undoFrom" ELSE excluded."undoFrom" END,
        "userId" = excluded."userId",
        username = excluded.username,
        "tabId" = excluded."tabId",
        "expiresAt" = excluded."expiresAt",
        "lastActivityAt" = excluded."lastActivityAt",
        "openSectionId" = NULL,
        ("requestedById", "requestedByName", "requestedTabId", "requestedAt",
         "requestDeclinedAt") = (
          SELECT l."requestedById", l."requestedByName", l."requestedTabId",
                 l."requestedAt", l."requestDeclinedAt"
          WHERE l."userId" = excluded."userId"
            AND l."expiresAt" > ${DATABASE_NOW}
            AND l."requestedTabId" <> excluded."tabId")
      WHERE l."userId" IS NULL
         OR l."expiresAt" <= ${DATABASE_NOW}
         OR (l."userId" = excluded."userId"
             AND (l."tabId" = excluded."tabId" OR ${takeOver}))
         OR (${takeOver}
             AND l."lastActivityAt" <= ${DATABASE_NOW} - ${milliseconds(IDLE_MS)})
      RETURNING l.fence, l."undoFrom"`;
    if (acquired) {
      const { fence, undoFrom } = acquired;
      const editor = { userId, username, tabId, fence };
      return { status: 'acquired', editor, undoFrom };
    }
    const lease = await readLease(lineageId, person, tx);
    return lease.holder ? { status: 'held', lease } : { status: 'noDraft' };
  });
}

/**
 * Whether the editor still has the lease, which then lasts for another
 * `LEASE_MS`. Call it in the transaction of every write, under the lineage lock.
 */
export async function checkLease(
  tx: TransactionClient,
  lineageId: string,
  editor: Editor,
): Promise<boolean> {
  const updated = await tx.$executeRaw`
    UPDATE "ProtocolEditLease"
    SET "expiresAt" = ${NEW_EXPIRY}, "lastActivityAt" = ${DATABASE_NOW}
    WHERE ${heldBy(lineageId, editor)}`;
  return updated === 1;
}

/**
 * Keeps the lease of an open tab. `active` says whether the person did anything
 * since the last call. `openSectionId` is left as it is when it is not given.
 *
 * It takes no lineage lock: it is one statement, and it changes no draft.
 */
export async function renewLease(
  lineageId: string,
  editor: Editor,
  {
    active,
    openSectionId,
  }: { active: boolean; openSectionId?: ProtocolSectionId | null },
): Promise<{ status: 'renewed' | 'leaseLost'; lease: LeaseState }> {
  const activity = active
    ? Prisma.sql`, "lastActivityAt" = ${DATABASE_NOW}`
    : Prisma.empty;
  const openSection =
    openSectionId === undefined
      ? Prisma.empty
      : Prisma.sql`, "openSectionId" = ${openSectionId}`;
  const updated = await prisma.$executeRaw`
    UPDATE "ProtocolEditLease"
    SET "expiresAt" = ${NEW_EXPIRY}${activity}${openSection}
    WHERE ${heldBy(lineageId, editor)}`;
  return {
    status: updated === 1 ? 'renewed' : 'leaseLost',
    lease: await readLease(lineageId, editor),
  };
}

/** Frees the lease. The row stays, so that its number is never used again. */
export function releaseLease(lineageId: string, editor: Editor): Promise<void> {
  return withLineageLock(lineageId, async (tx) => {
    await tx.$executeRaw`
      UPDATE "ProtocolEditLease" SET "userId" = NULL
      WHERE ${heldBy(lineageId, editor)}`;
  });
}

/**
 * Asks the editor for the lease. The latest request replaces an earlier one,
 * whose tab may be closed. A request has no effect while the lease is free.
 */
export function requestLease(
  lineageId: string,
  person: Person,
): Promise<LeaseState> {
  const { userId, username, tabId } = person;
  return withLineageLock(lineageId, async (tx) => {
    await tx.$executeRaw`
      UPDATE "ProtocolEditLease"
      SET "requestedById" = ${userId}, "requestedByName" = ${username},
          "requestedTabId" = ${tabId}, "requestedAt" = ${DATABASE_NOW},
          "requestDeclinedAt" = NULL
      WHERE "lineageId" = ${lineageId}
        AND NOT ("userId" = ${userId} AND "tabId" = ${tabId})`;
    return readLease(lineageId, person, tx);
  });
}

/** Which request is answered: the one that the editor saw. */
type AnsweredRequest = Readonly<{ userId: string; requestedAt: Date }>;

/**
 * Gives the lease to the tab that asked for it, or tells that person that the
 * editor keeps it. `noRequest` means that this request is not waiting any more,
 * for example because another person has asked since.
 */
export function answerLeaseRequest(
  lineageId: string,
  editor: Editor,
  request: AnsweredRequest,
  answer: 'handOver' | 'keep',
): Promise<{
  status: 'answered' | 'noRequest' | 'leaseLost';
  lease: LeaseState;
}> {
  return withLineageLock(lineageId, async (tx) => {
    const held = await checkLease(tx, lineageId, editor);
    const changes =
      answer === 'keep'
        ? Prisma.sql`"requestDeclinedAt" = ${DATABASE_NOW}`
        : Prisma.sql`
            fence = l.fence + 1,
            "undoFrom" = CASE WHEN l."userId" = l."requestedById"
              THEN l."undoFrom" ELSE d.sequence END,
            "userId" = l."requestedById",
            username = l."requestedByName",
            "tabId" = l."requestedTabId",
            "openSectionId" = NULL,
            "requestedById" = NULL, "requestedByName" = NULL,
            "requestedTabId" = NULL, "requestedAt" = NULL,
            "requestDeclinedAt" = NULL`;
    const answered =
      held &&
      (await tx.$executeRaw`
        UPDATE "ProtocolEditLease" l SET ${changes}
        FROM "ProtocolDraft" d
        WHERE l."lineageId" = ${lineageId}
          AND d."lineageId" = l."lineageId"
          AND l."requestedById" = ${request.userId}
          AND l."requestedAt" = timezone(
            'utc', ${request.requestedAt.toISOString()}::timestamptz)`) === 1;
    return {
      status: answered ? 'answered' : held ? 'noRequest' : 'leaseLost',
      lease: await readLease(lineageId, editor, tx),
    };
  });
}
