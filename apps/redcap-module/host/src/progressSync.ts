import type {
  HostAdapter,
  LoadedProgress,
  Progress,
  WriterState,
} from './adapter';
import type { Journal, JournalEntry } from './journal';

/**
 * Progress saving for one page load.
 *
 * - Every change is numbered (`seq`) and written to the browser's encrypted
 *   write-ahead copy at once (journal.ts).
 * - Saves go to the server rate-limited (createDebouncedSyncHandler); the one
 *   sent while the page is closing uses fetch's `keepalive`, so it outlives
 *   the page (host.js).
 * - The server keeps one entry per record with a revision number. This page
 *   may overwrite it if it wrote the entry last, or if it has seen the latest
 *   revision. Otherwise another window or device saved after this page was
 *   opened, and this page's saves are refused: `conflict` is set and the page
 *   stops saving rather than overwrite newer answers.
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

  constructor(
    adapter: HostAdapter,
    journal: Journal | null,
    initialRevision: number,
  ) {
    this.adapter = adapter;
    this.journal = journal;
    this.revision = initialRevision;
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
    const res = await this.adapter.saveProgress({
      ...sent,
      progress,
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
    this.journal?.clear();
    this.onConflict?.();
  }
}

export type JournalDecision =
  | { use: 'server'; reason: string }
  | { use: 'journal'; entry: JournalEntry; reason: string };

/**
 * Which copy to resume from when the page opens: the server's, or the
 * browser's write-ahead copy (only when it is newer than the server's and no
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
  // The server dropped its progress on purpose (the interview was restarted,
  // or the record was created again): do not bring the old session back.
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
