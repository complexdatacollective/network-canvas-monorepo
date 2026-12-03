import type { SessionSnapshot, SyncOptions } from '@codaco/interview';

import type {
  HostAdapter,
  LoadedProgress,
  Progress,
  WriterState,
} from './adapter';
import type { Journal, JournalEntry } from './journal';
import type { RecordRow } from './redcap/dictionary';

/** The storage design's rows for a network, and the design's warnings. */
export type RowsFor = (snapshot: SessionSnapshot) => {
  rows: RecordRow[];
  warnings: string[];
};

/**
 * Saving for one page load.
 *
 * - Every change is numbered (`seq`) and written to the browser's encrypted
 *   write-ahead copy at once (journal.ts).
 * - At a save point (see SavePoints) the whole interview is written into the
 *   record: the session in the network file, and the storage design's rows.
 *   The save sent while the page is closing uses fetch's `keepalive`, so it
 *   outlives the page (host.js).
 * - The record's network file has a revision number. This page may overwrite
 *   it if it wrote it last, or if it has seen the latest revision. Otherwise
 *   another window or device saved after this page was opened, and this
 *   page's saves are refused: `conflict` is set and the page stops saving
 *   rather than overwrite newer answers.
 */
export class ProgressSync {
  readonly writer = crypto.randomUUID();
  seq = 0;
  revision: number;
  conflict = false;
  saves = 0;
  onConflict: (() => void) | undefined;

  private readonly adapter: HostAdapter;
  readonly journal: Journal | null;
  private readonly rowsFor: RowsFor;
  private readonly protocolLabel: string;

  constructor(
    adapter: HostAdapter,
    journal: Journal | null,
    initialRevision: number,
    { rowsFor, protocolLabel }: { rowsFor: RowsFor; protocolLabel: string },
  ) {
    this.adapter = adapter;
    this.journal = journal;
    this.revision = initialRevision;
    this.rowsFor = rowsFor;
    this.protocolLabel = protocolLabel;
  }

  state(): WriterState {
    return { revision: this.revision, writer: this.writer, seq: this.seq };
  }

  /** A change happened: number it and keep the write-ahead copy. */
  record(progress: Progress) {
    if (this.conflict) return;
    this.seq += 1;
    this.journal?.write({
      sessionId: progress.snapshot.id,
      writer: this.writer,
      seq: this.seq,
      baseRevision: this.revision,
      progress,
      savedAt: new Date().toISOString(),
    });
  }

  async send(progress: Progress, unloading: boolean) {
    if (this.conflict) return;
    if (this.seq === 0) this.record(progress);
    const sent = this.state();
    const { rows, warnings } = this.rowsFor(progress.snapshot);
    const res = await this.adapter.saveProgress({
      ...sent,
      progress,
      rows,
      warnings,
      protocolLabel: this.protocolLabel,
      unloading,
    });
    if (res.conflict) {
      this.markConflict(res.revision);
      return;
    }
    this.saves += 1;
    this.revision = res.revision;
    this.journal?.confirmed(this.writer, sent.seq);
  }

  markConflict(revision: number) {
    this.conflict = true;
    this.revision = revision;
    // This page's unsaved changes lost to a newer save: never replay them.
    // The copy of the page that saved the newer answers is kept.
    this.journal?.discard(this.writer);
    this.onConflict?.();
  }
}

/** How long the interview waits, after its last change, before it saves. */
const IDLE_SAVE_MS = 60_000;

type Waiter = { resolve: () => void; reject: (error: unknown) => void };
type Saved = { snapshot: SessionSnapshot; step: number };

/**
 * Whether two snapshots have different answers. Moving to another stage
 * changes the session too (its update time and prompt), but keeps the
 * network and the stage metadata, so only these two are compared.
 */
const answersDiffer = (a: SessionSnapshot, b: SessionSnapshot | undefined) =>
  !b || a.network !== b.network || a.stageMetadata !== b.stageMetadata;

/**
 * When the interview is saved into the record. Like the pages of a
 * multi-page survey, the interview is saved when the participant moves to
 * another stage after changing something, not on every change:
 *
 * - at the end of a stage whose answers changed (the step changes). A change
 *   that only comes from moving between stages waits for the next save point;
 * - when the page is hidden or closed, when the participant exits, and when
 *   the interview finishes. The host calls save() for these itself (see
 *   App.tsx), because the interview's own flush writes only a changed
 *   session and does not know about a change of step alone;
 * - after IDLE_SAVE_MS without a change, if anything is not saved yet (the
 *   step alone, or answers on a stage that the participant has stopped
 *   working on).
 *
 * Between save points, the browser's encrypted write-ahead copy keeps every
 * change. The promise returned for a change (the interview's onSync)
 * resolves when a save that includes it has reached REDCap, so the
 * interview's own flush (before an exit or the finish) waits for it.
 * Saves run one at a time, in order; a save while the page closes is sent
 * at once, beside any save on the wire (the server ignores the older one).
 */
export class SavePoints {
  private snapshot: SessionSnapshot;
  private step: number;
  /** The step at which the snapshot was taken: its prompt index belongs to that stage. */
  private snapshotStep: number;
  /** What the record contains (or what the latest save sent); null: unknown. */
  private saved: Saved | null;
  private waiters: Waiter[] = [];
  private idle: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<void> = Promise.resolve();
  /**
   * The save on the wire, so that the same state is not sent twice. Only a
   * save sent while the page closes has `keepalive` (see host.js), so a save
   * while the page closes does not wait for an ordinary one: the page could
   * cancel it.
   */
  private sending:
    | (Saved & { unloading: boolean; done: Promise<void> })
    | null = null;

  private readonly sync: ProgressSync;
  private readonly progressOf: (
    snapshot: SessionSnapshot,
    step: number,
  ) => Progress;
  private readonly idleMs: number;

  constructor(
    sync: ProgressSync,
    progressOf: (snapshot: SessionSnapshot, step: number) => Progress,
    current: Saved,
    {
      savedInRecord,
      idleMs = IDLE_SAVE_MS,
    }: { savedInRecord: boolean; idleMs?: number },
  ) {
    this.sync = sync;
    this.progressOf = progressOf;
    this.snapshot = current.snapshot;
    this.step = current.step;
    this.snapshotStep = current.step;
    this.saved = savedInRecord ? current : null;
    this.idleMs = idleMs;
  }

  /** The interview's onSync: a change to the session. */
  change(snapshot: SessionSnapshot, options: SyncOptions): Promise<void> {
    if (snapshot !== this.snapshot) {
      this.snapshot = snapshot;
      this.snapshotStep = this.step;
    }
    // A save while the page closes has no time to encrypt a copy.
    if (!options.unloading) this.sync.record(this.progressNow());
    const settled = new Promise<void>((resolve, reject) => {
      this.waiters.push({ resolve, reject });
    });
    if (options.immediate) void this.save(options.unloading).catch(() => {});
    else this.armIdle();
    return settled;
  }

  /** The participant moved to another stage. */
  stepChanged(step: number) {
    if (step === this.step) return;
    this.step = step;
    this.sync.record(this.progressNow());
    if (answersDiffer(this.snapshot, this.saved?.snapshot))
      void this.save(false).catch(() => {});
    else this.armIdle();
  }

  /** Nothing more is saved by the timer (the interview is finishing). */
  stop() {
    this.clearIdle();
  }

  /** Save now, unless the record already has this snapshot and step. */
  save(unloading: boolean): Promise<void> {
    this.clearIdle();
    const run = async () => {
      const { snapshot, step } = this;
      const progress = this.progressNow();
      const waiting = this.waiters;
      this.waiters = [];
      if (snapshot === this.saved?.snapshot && step === this.saved.step) {
        for (const w of waiting) w.resolve();
        return;
      }
      // The page hide and the interview's own flush can both ask for the
      // same state: the second waits for the first, unless the first can be
      // cancelled by the closing page. The server ignores the second of two
      // saves with the same seq.
      const same =
        this.sending?.snapshot === snapshot &&
        this.sending.step === step &&
        (this.sending.unloading || !unloading)
          ? this.sending.done
          : null;
      const done = same ?? this.sync.send(progress, unloading);
      if (!same) this.sending = { snapshot, step, unloading, done };
      try {
        await done;
        this.saved = { snapshot, step };
        for (const w of waiting) w.resolve();
      } catch (error) {
        for (const w of waiting) w.reject(error);
        // Try again after the next quiet period.
        this.armIdle();
        throw error;
      } finally {
        if (this.sending?.done === done) this.sending = null;
      }
    };
    // The page may be gone before a queued save could start.
    if (unloading) return run();
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }

  /**
   * The progress to save. The session's prompt index is the one of the stage
   * where the session last changed; at a later stage it would name a prompt
   * that the stage may not have, so the interview resumes at that stage's
   * first prompt.
   */
  private progressNow(): Progress {
    const snapshot =
      this.snapshotStep === this.step
        ? this.snapshot
        : { ...this.snapshot, promptIndex: 0 };
    return this.progressOf(snapshot, this.step);
  }

  private armIdle() {
    this.clearIdle();
    this.idle = setTimeout(() => {
      this.idle = undefined;
      void this.save(false).catch(() => {});
    }, this.idleMs);
  }

  private clearIdle() {
    if (this.idle !== undefined) clearTimeout(this.idle);
    this.idle = undefined;
  }
}

/**
 * The session to open, and the finish stage that ended it. A finished
 * interview opens in its completed state, which the interview takes from the
 * session's finish time. An interview finished by an earlier version of the
 * module has a session without one, so it comes from the record. A finished
 * interview is never opened as an unfinished one, so it is never finished
 * again.
 */
export function completedState(
  session: SessionSnapshot,
  server: Pick<LoadedProgress, 'status' | 'finished'>,
): { session: SessionSnapshot; finishStageId: string | null } {
  if (server.status !== '2') return { session, finishStageId: null };
  return {
    session: session.finishTime
      ? session
      : {
          ...session,
          finishTime: server.finished?.finishTime ?? session.lastUpdated,
        },
    finishStageId: server.finished?.stageId ?? null,
  };
}

export type JournalDecision =
  | { use: 'server'; reason: string }
  | { use: 'journal'; entry: JournalEntry; reason: string };

/**
 * Which copy to resume from when the page opens: the record's, or the
 * browser's write-ahead copy (only when it is newer than the record's and no
 * other writer saved in between).
 */
export function chooseCopy(
  server: LoadedProgress,
  entry: JournalEntry | null,
  protocolHash: string,
): JournalDecision {
  if (!entry) return { use: 'server', reason: 'no-local-copy' };
  if (server.status === '2') return { use: 'server', reason: 'finished' };
  if (entry.progress.protocolHash !== protocolHash)
    return { use: 'server', reason: 'other-protocol' };
  // The copy names another session than the one that the record has: the
  // record was deleted and created again (with the same record ID) after the
  // copy was written. Its answers belong to the deleted record.
  if (!server.progress && entry.sessionId !== server.sessionId)
    return { use: 'server', reason: 'other-record' };
  // The record's interview was cleared on purpose (restarted, or the record
  // was created again): do not bring the old session back.
  if (!server.progress && server.revision > 0)
    return { use: 'server', reason: 'server-reset' };
  if (server.progress && server.progress.snapshot.id !== entry.sessionId)
    return { use: 'server', reason: 'other-session' };
  if (entry.writer === server.writer) {
    return entry.seq > server.seq
      ? { use: 'journal', entry, reason: 'newer-than-server' }
      : { use: 'server', reason: 'already-saved' };
  }
  if (entry.baseRevision === server.revision)
    return { use: 'journal', entry, reason: 'not-saved-yet' };
  return { use: 'server', reason: 'saved-elsewhere-since' };
}
