import { v4 as uuid } from 'uuid';

import {
  getInterviewProgress,
  getLastAvailableAuthoredStageIndex,
  interviewDate,
  interviewLanguageAtOpening,
  type SessionFinish,
} from '@codaco/interview';
import { COMPATIBLE_PROTOCOL_SCHEMA_VERSION } from '@codaco/interview/protocol-schema-version';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { NcNetwork } from '@codaco/shared-consts';
import { browserLanguages } from '~/i18n/preference';

import { db } from './db';
import {
  assertPlaintextStillAllowed,
  decryptSession,
  decryptSessionForExport,
  decryptSessionRecord,
  encryptSession,
  type ExportedSessionRecord,
  preparingPlaintext,
  type StoredSessionRow,
  prepareSessionFinish,
  withoutSessionFinish,
  withSessionFinish,
} from './recordCrypto';
import type {
  SessionQueryParams,
  SessionQueryResult,
  SessionStatusKind,
  StoredSession,
  StoredSessionLite,
} from './types';

// Status reflects interview *completion*, not export. `finishedAt` is the
// authoritative completion signal; export is tracked separately (exportedAt,
// surfaced by the dedicated Export status column) so an exported but unfinished
// session still reads in-progress and keeps its Resume affordance.
function deriveStatusKind(session: StoredSessionRow): SessionStatusKind {
  if (session.finishedAt) return 'complete';
  return 'in-progress';
}

// The interview engine reports participant-facing progress via onStepChange; we persist it on the session and
// read it straight back here. A finished session is always 100% — `progress`
// may not have been persisted for the finish step, so `finishedAt` is the
// authoritative completion signal.
export function deriveProgressPercent(session: StoredSessionRow): number {
  if (session.finishedAt) return 100;
  return Math.min(100, Math.max(0, session.progress ?? 0));
}

function toLite(session: StoredSessionRow): StoredSessionLite {
  return {
    id: session.id,
    protocolHash: session.protocolHash,
    protocolName: session.protocolName,
    caseId: session.caseId,
    startedAt: session.startedAt,
    lastUpdatedAt: session.lastUpdatedAt,
    finishedAt: session.finishedAt,
    exportedAt: session.exportedAt,
    currentStep: session.currentStep,
    isSynthetic: session.isSynthetic,
    statusKind: deriveStatusKind(session),
    progressPercent: deriveProgressPercent(session),
  };
}

export async function listSessions(): Promise<StoredSessionLite[]> {
  const rows = await db.sessions
    .orderBy('lastUpdatedAt')
    // Dexie Collection.reverse() returns a descending Collection, not an Array.
    // oxlint-disable-next-line unicorn/no-array-reverse
    .reverse()
    .toArray();
  return rows.map((session) => toLite(session));
}

// The filter bounds arrive as local 'YYYY-MM-DD' calendar dates, but row
// timestamps are true instants. `new Date('YYYY-MM-DD')` parses as UTC
// midnight, so we must build the bounds in the local frame explicitly:
// otherwise a same-day session west of UTC (or a late-evening one east of it)
// falls outside the range. Returns the local start (00:00:00.000) or end
// (23:59:59.999) instant for a calendar date, or null if malformed.
function parseLocalDayBound(day: string, edge: 'start' | 'end'): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const bound =
    edge === 'start'
      ? new Date(year, month - 1, date, 0, 0, 0, 0)
      : new Date(year, month - 1, date, 23, 59, 59, 999);
  // Reject calendar overflow: `new Date(2026, 1, 31)` silently rolls over to
  // March, so a shape-valid but out-of-range date (e.g. 2026-02-31, 2026-13-01)
  // must not become a real filter bound. The constructed date has to still
  // represent the requested Y-M-D.
  if (
    bound.getFullYear() !== year ||
    bound.getMonth() !== month - 1 ||
    bound.getDate() !== date
  ) {
    return null;
  }
  return bound;
}

function inDateRange(
  isoDate: string | null,
  range: { from: string; to: string },
): boolean {
  if (!isoDate) return false;
  const rowDate = new Date(isoDate);
  if (Number.isNaN(rowDate.getTime())) return false;
  const fromDate = parseLocalDayBound(range.from, 'start');
  const toDate = parseLocalDayBound(range.to, 'end');
  if (!fromDate || !toDate) return false;
  return rowDate >= fromDate && rowDate <= toDate;
}

function matchesNonStatusFilters(
  session: StoredSessionRow,
  params: SessionQueryParams,
): boolean {
  const search = params.search?.trim().toLowerCase() ?? '';
  if (search.length > 0) {
    if (
      !session.caseId.toLowerCase().includes(search) &&
      !session.protocolName.toLowerCase().includes(search)
    ) {
      return false;
    }
  }

  const caseIdFilter = params.caseId?.trim().toLowerCase() ?? '';
  if (caseIdFilter.length > 0) {
    if (!session.caseId.toLowerCase().includes(caseIdFilter)) return false;
  }

  if (params.protocolNames && params.protocolNames.length > 0) {
    if (!params.protocolNames.includes(session.protocolName)) return false;
  }

  if (params.startedRange) {
    if (!inDateRange(session.startedAt, params.startedRange)) return false;
  }

  if (params.updatedRange) {
    if (!inDateRange(session.lastUpdatedAt, params.updatedRange)) return false;
  }

  if (params.exported !== undefined) {
    const hasExport = session.exportedAt !== null;
    if (hasExport !== params.exported) return false;
  }

  return true;
}

function compareLite(
  a: StoredSessionLite,
  b: StoredSessionLite,
  column: SessionQueryParams['sort']['column'],
  collator: Intl.Collator,
): number {
  if (column === 'caseId') return collator.compare(a.caseId, b.caseId);
  if (column === 'protocolName') {
    return collator.compare(a.protocolName, b.protocolName);
  }
  if (column === 'startedAt') return a.startedAt.localeCompare(b.startedAt);
  if (column === 'updatedAt') {
    return a.lastUpdatedAt.localeCompare(b.lastUpdatedAt);
  }
  if (column === 'progress') return a.progressPercent - b.progressPercent;
  // column === 'exportedAt'. Null positioning is symmetric with direction:
  // nulls last on ASC, first on DESC. Returning +1 for null `a` here pushes
  // it to the end on ASC; the direction flip in sortLite pulls it to the
  // start on DESC.
  if (a.exportedAt === null && b.exportedAt === null) return 0;
  if (a.exportedAt === null) return 1;
  if (b.exportedAt === null) return -1;
  return a.exportedAt.localeCompare(b.exportedAt);
}

function sortLite(
  rows: StoredSessionLite[],
  sort: SessionQueryParams['sort'],
  locale: string,
): StoredSessionLite[] {
  const directionMultiplier = sort.direction === 'asc' ? 1 : -1;
  const collator = new Intl.Collator(locale);
  return rows.toSorted((a, b) => {
    const primary =
      compareLite(a, b, sort.column, collator) * directionMultiplier;
    if (primary !== 0) return primary;
    return a.id.localeCompare(b.id);
  });
}

export async function querySessions(
  params: SessionQueryParams,
): Promise<SessionQueryResult> {
  const allSessions = await db.sessions.toArray();

  // Status counts use all filters except `statuses` so the chip counts
  // reflect totals within the rest of the active filter set.
  const preStatusLite: StoredSessionLite[] = [];
  for (const session of allSessions) {
    if (!matchesNonStatusFilters(session, params)) continue;
    preStatusLite.push(toLite(session));
  }

  let inProgress = 0;
  let complete = 0;
  for (const lite of preStatusLite) {
    if (lite.statusKind === 'in-progress') inProgress += 1;
    else complete += 1;
  }
  const statusCounts = { all: preStatusLite.length, inProgress, complete };

  const statusFilter = params.statuses;
  const filtered =
    statusFilter && statusFilter.length > 0
      ? preStatusLite.filter((lite) => statusFilter.includes(lite.statusKind))
      : preStatusLite;

  const sorted = sortLite(filtered, params.sort, params.locale ?? 'en');
  const start = params.page * params.pageSize;
  const rows = sorted.slice(start, start + params.pageSize);

  return { rows, totalCount: filtered.length, statusCounts };
}

export async function queryMatchingSessionIds(
  params: SessionQueryParams,
): Promise<string[]> {
  const allSessions = await db.sessions.toArray();
  const ids: string[] = [];
  const statusFilter = params.statuses;
  for (const session of allSessions) {
    if (!matchesNonStatusFilters(session, params)) continue;
    if (statusFilter && statusFilter.length > 0) {
      const statusKind = deriveStatusKind(session);
      if (!statusFilter.includes(statusKind)) continue;
    }
    ids.push(session.id);
  }
  return ids;
}

export function getSession(id: string): Promise<StoredSession | undefined> {
  // This read joins the per-id mutation chain (below) so it can never overtake
  // a write already enqueued in this tab. The interview Shell hands its final
  // autosave to updateSession while unmounting on exit; a prompt resume's
  // hydration read must wait for that write — hydrating from the pre-write row
  // would render without the participant's latest answers, and the engine's
  // next autosave would persist that stale network back over the newer stored
  // record, silently destroying data.
  return enqueueSessionMutation(id, async () => {
    const row = await db.sessions.get(id);
    return row ? decryptSession(row) : undefined;
  });
}

/**
 * Session `id`'s plaintext fields: its protocol, whether it is finished, and
 * the schema version that protocol was recorded with (`undefined` when the
 * protocol is not stored). Nothing is decrypted, so this is how the interview
 * engine that runs it is chosen. `undefined` when the session is not stored.
 */
export async function getSessionHeader(id: string): Promise<
  | {
      protocolHash: string;
      finishedAt: string | null;
      schemaVersion: number | undefined;
    }
  | undefined
> {
  return db.transaction('r', db.sessions, db.protocols, async () => {
    const session = await db.sessions.get(id);
    if (!session) return undefined;
    const protocol = await db.protocols
      .where('hash')
      .equals(session.protocolHash)
      .first();
    return {
      protocolHash: session.protocolHash,
      finishedAt: session.finishedAt,
      schemaVersion: protocol?.schemaVersion,
    };
  });
}

/** The sessions `ids`, of any schema, as the exporter reads them. */
export async function getSessionsForExport(
  ids: readonly string[],
): Promise<ExportedSessionRecord[]> {
  const rows = await db.sessions.bulkGet([...ids]);
  const present = rows.filter((r): r is StoredSessionRow => Boolean(r));
  return Promise.all(present.map((row) => decryptSessionForExport(row)));
}

export async function createSession(args: {
  /** The session's ID, for a caller that already used it. */
  id?: string;
  protocolHash: string;
  protocolName: string;
  caseId: string;
  initialNetwork: NcNetwork;
  isSynthetic?: boolean;
}): Promise<StoredSession> {
  const now = new Date().toISOString();
  const session: StoredSession = {
    id: args.id ?? uuid(),
    protocolHash: args.protocolHash,
    protocolName: args.protocolName,
    caseId: args.caseId,
    startedAt: now,
    lastUpdatedAt: now,
    finishedAt: null,
    exportedAt: null,
    currentStep: 0,
    network: args.initialNetwork,
    stageMetadata: undefined,
    isSynthetic: args.isSynthetic ?? false,
  };
  const plaintext = preparingPlaintext();
  const row = await encryptSession(session);
  await db.transaction('rw', db.sessions, db.settings, async () => {
    await assertPlaintextStillAllowed(plaintext);
    await db.sessions.put(row);
  });
  return session;
}

// Row mutations that read-modify-write a session (get → [decrypt] → merge →
// [encrypt] → put) span async work, so overlapping calls for the same id would
// otherwise each read the pre-update row and the last writer would clobber the
// others — silently dropping network data, or reverting `finishedAt`/
// `exportedAt` set by a mark that landed in the gap. A Dexie 'rw' transaction
// can't safely hold across the crypto awaits (it auto-commits once the
// microtask queue drains with no live IndexedDB request), so instead every
// per-id mutation goes through one promise chain keyed by id: each waits for
// the previous one on the same id to settle before it reads. This serialises
// updateSession against markSessionFinished/markSessionsExported too, so a
// trailing sync can't clobber a completion/export marker. getSession joins
// the same chain so a single-session read observes every write this tab has
// already enqueued (read-your-writes; see the comment on getSession).
const updateChains = new Map<string, Promise<unknown>>();

function enqueueSessionMutation<T>(
  id: string,
  run: () => Promise<T>,
): Promise<T> {
  const previous = updateChains.get(id) ?? Promise.resolve();
  const next = previous.then(run, run);
  updateChains.set(id, next);
  // Once this is the tail of the chain, drop the entry so the map doesn't grow
  // without bound; a newer mutation replaces the entry before this runs. The
  // trailing `.catch` keeps a rejected `run` from surfacing as an unhandled
  // rejection here — the caller still receives (and handles) it via `next`.
  void next
    .finally(() => {
      if (updateChains.get(id) === next) updateChains.delete(id);
    })
    .catch(() => {});
  return next;
}

/**
 * Resolve once every session mutation enqueued so far has settled.
 *
 * These mutations read the vault key when they RUN, not when they are queued:
 * `updateSession` waits its turn on the chain above, reads the stored row and
 * decrypts it, and only then reaches `encryptSession`. Clearing the key while
 * any of that is outstanding makes it fail closed and loses the answers it was
 * carrying, so the idle lock waits for this first — see `AuthContext`.
 *
 * An empty queue is not the same as a quiet pipeline. The route's sync handler
 * batches (`createDebouncedSyncHandler`), so while one write is in flight a
 * newer answer is held in the handler rather than queued here — and released on
 * a zero-delay timer once that write lands. For an instant the queue is empty
 * with an answer still one tick from entering it, and concluding "quiet" there
 * clears the key out from under it. So yield a macrotask before believing an
 * empty queue: the handler's timer was scheduled first and therefore runs
 * first. This holds because that handler's window is zero; a host that held
 * answers for longer would need the lock to wait on the handler itself.
 *
 * Bounded: a mutation already in flight can land while we wait, so re-check,
 * but never indefinitely. The caller is entitled to proceed, and puts its own
 * deadline around this as well.
 */
export async function whenSessionWritesSettle(): Promise<void> {
  for (let pass = 0; pass < 3; pass += 1) {
    // allSettled: a failed write is still a settled one, and this is a wait,
    // not a retry.
    await Promise.allSettled(updateChains.values());
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    if (updateChains.size === 0) return;
  }
}

/**
 * Apply `patch` to a stored session, stamping a fresh `lastUpdatedAt`.
 * Resolves to `undefined`, writing nothing, when the session no longer exists.
 */
export function updateSession(
  id: string,
  patch: Partial<StoredSession>,
): Promise<StoredSession | undefined> {
  return enqueueSessionMutation(id, async () => {
    const existingRow = await db.sessions.get(id);
    if (!existingRow) return undefined;
    const updated: StoredSession = {
      ...(await decryptSession(existingRow)),
      ...patch,
      lastUpdatedAt: new Date().toISOString(),
    };
    const plaintext = preparingPlaintext();
    const row = await encryptSession(updated);
    // The read above happened before the crypto awaits, and the per-id chain
    // only serialises THIS tab. In the gap the session may have been deleted
    // in another tab: drop the write entirely rather than resurrect it. A
    // plaintext row is refused if the device was secured meanwhile.
    return db.transaction('rw', db.sessions, db.settings, async () => {
      await assertPlaintextStillAllowed(plaintext);
      const latest = await db.sessions.get(id);
      if (!latest) return undefined;
      await db.sessions.put(row);
      return updated;
    });
  });
}

// Records the finish the participant confirmed: when, at which finish stage,
// and that stage's outcome. The stage id and outcome are encrypted with the
// network, so this needs the key, like any write of answers.
//
// The finish is encrypted before the write and then applied to the row as it
// stands inside the transaction, changing nothing else, so a write another tab
// made in the meantime is kept.
//
// `signal` aborts when the interview recording the finish is torn down. It is
// checked again inside the transaction that writes the finish, after every
// wait for the queue, the key and the database, so an interview that will
// never show its completed state is never stored as finished; an aborted
// finish rejects with the signal's reason and writes nothing.
export function markSessionFinished(
  id: string,
  finish: SessionFinish,
  signal?: AbortSignal,
): Promise<void> {
  return enqueueSessionMutation(id, async () => {
    // A row whose storage changed between encrypted and plaintext while the
    // finish was being prepared is prepared again.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      signal?.throwIfAborted();
      const existingRow = await db.sessions.get(id);
      if (!existingRow) return;
      const prepared = await prepareSessionFinish(existingRow, finish);
      const recorded = await db.transaction(
        'rw',
        db.sessions,
        db.settings,
        async () => {
          // Throwing anywhere in here, before the callback resolves, aborts
          // the transaction and rolls back anything it put; the signal is
          // checked after each of its waits, as teardown can land in any.
          signal?.throwIfAborted();
          // A plaintext finish is refused once another tab has secured the
          // device: its re-encryption sweep may already hold this row, and
          // would write back its unfinished copy over the finish.
          await assertPlaintextStillAllowed(prepared.kind === 'plaintext');
          signal?.throwIfAborted();
          const latest = await db.sessions.get(id);
          signal?.throwIfAborted();
          // A session deleted in the gap stays deleted.
          if (!latest) return true;
          const updated = withSessionFinish(latest, prepared);
          if (!updated) return false;
          const now = new Date().toISOString();
          await db.sessions.put({
            ...updated,
            finishedAt: now,
            lastUpdatedAt: now,
          });
          signal?.throwIfAborted();
          return true;
        },
      );
      if (recorded) return;
    }
    throw new Error(`Could not record the finish of interview ${id}`);
  });
}

/**
 * Reopen a finished session at its last available stage of `protocol`, the
 * session's protocol. Only a session of this app's own schema: where a
 * schema 8 interview resumes is Interviewer 8's to work out, so its session is
 * refused, unchanged.
 */
export function markSessionUnfinished(
  id: string,
  protocol: Pick<CurrentProtocol, 'stages' | 'codebook' | 'localization'>,
): Promise<void> {
  return enqueueSessionMutation(id, async () => {
    const existingRow = await db.sessions.get(id);
    if (!existingRow?.finishedAt) return;
    const schemaVersion = (await getSessionHeader(id))?.schemaVersion;
    if (
      schemaVersion !== undefined &&
      schemaVersion !== COMPATIBLE_PROTOCOL_SCHEMA_VERSION
    ) {
      throw new Error(
        `Interview ${id} is not at schema ${COMPATIBLE_PROTOCOL_SCHEMA_VERSION}, so it cannot be marked unfinished here`,
      );
    }

    const existing = await decryptSession(existingRow);
    const lastAvailableStage = getLastAvailableAuthoredStageIndex(
      protocol,
      existing.network,
      // The finish is being undone, so the interview reads today's date again.
      interviewDate(null),
      {
        interviewId: id,
        protocolName: existing.protocolName,
        interviewLanguage: interviewLanguageAtOpening({
          interviewId: id,
          localization: protocol.localization,
          requestedLocales: browserLanguages(),
        }),
      },
    );
    const currentStep = lastAvailableStage ?? 0;
    const { progress } = getInterviewProgress(protocol.stages, currentStep);

    await db.transaction('rw', db.sessions, async () => {
      const latest = await db.sessions.get(id);
      if (!latest?.finishedAt) return;

      const now = new Date().toISOString();
      // The finish stage and outcome belong to the finish being undone, so
      // they go with it.
      await db.sessions.put({
        ...withoutSessionFinish(latest),
        finishedAt: null,
        currentStep,
        progress,
        resumeStageOverrideIndex:
          lastAvailableStage === undefined && protocol.stages.length > 0
            ? 0
            : undefined,
        lastUpdatedAt: now,
      });
    });
  });
}

export async function markSessionsExported(ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id) =>
      enqueueSessionMutation(id, async () => {
        // Stamp inside the queued mutation, not before: if this is queued behind
        // an in-flight updateSession, a timestamp captured earlier could write an
        // older lastUpdatedAt than the mutation that actually ran first.
        // `update` reads and writes in one transaction, so it cannot write
        // back a plaintext copy over a row another tab has just encrypted.
        const now = new Date().toISOString();
        await db.sessions.update(id, { exportedAt: now, lastUpdatedAt: now });
      }),
    ),
  );
}

// Re-encrypt every session row under the currently-held DEK, preserving every
// field value exactly (this is a re-encryption, not an update — no timestamp is
// stamped). Plaintext rows written while unconfigured gain `_enc`; rows already
// encrypted under this DEK round-trip unchanged. Each row is processed inside
// the per-id serializer so a concurrent writer can't clobber (or be clobbered
// by) the sweep, and a failure on one row rejects only that row's promise —
// callers can decide whether to continue. Precondition: a DEK must be held
// (encryptSession throws for a locked secured vault); under mode `none` this is
// a plaintext-preserving no-op and callers should not invoke it.
//
// The answers are re-wrapped exactly as stored, never parsed: a schema 8
// session's are Interviewer 8's, and come out in Interviewer 8's own row
// format.
//
// Interviewer 8, running a schema 8 interview in a frame or another tab, does
// not share the per-id serializer, so the row is replaced only if no write
// has stamped it since it was read; otherwise it is read and re-wrapped
// again. Every write stamps `lastUpdatedAt`; a re-encryption does not.
const REENCRYPT_ATTEMPTS = 5;

export async function reencryptSession(id: string): Promise<void> {
  await enqueueSessionMutation(id, async () => {
    for (let attempt = 0; attempt < REENCRYPT_ATTEMPTS; attempt += 1) {
      const existingRow = await db.sessions.get(id);
      if (!existingRow) return;
      const existing = await decryptSessionRecord(existingRow);
      const row = await encryptSession(existing);
      const replaced = await db.transaction('rw', db.sessions, async () => {
        const latest = await db.sessions.get(id);
        if (!latest) return true;
        if (latest.lastUpdatedAt !== existingRow.lastUpdatedAt) return false;
        await db.sessions.put(row);
        return true;
      });
      if (replaced) return;
    }
    throw new Error(
      `Interview ${id} kept changing while it was being re-encrypted`,
    );
  });
}

export async function listSessionIds(): Promise<string[]> {
  return db.sessions.orderBy('id').primaryKeys();
}

export async function deleteSessions(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.sessions.bulkDelete([...ids]);
}

export async function countSyntheticSessions(): Promise<number> {
  // IndexedDB does not accept booleans as keys, so we filter rather than
  // .where('isSynthetic').equals(true). The isSynthetic index still helps
  // Dexie restrict the scan to rows where the field is defined.
  return db.sessions.filter((s) => s.isSynthetic === true).count();
}

export async function deleteSyntheticSessions(): Promise<number> {
  return db.sessions.filter((s) => s.isSynthetic === true).delete();
}
