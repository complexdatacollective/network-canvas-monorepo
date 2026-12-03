import type { Progress } from './adapter';

/**
 * A write-ahead copy of the interview in the browser's localStorage, written
 * on every change and removed as soon as the server confirms a save that
 * includes it. It only exists for changes that have not reached REDCap yet:
 * the last moments before a tab was closed, or a save that failed.
 *
 * Shared computers: the copy is encrypted (AES-GCM) with a per-record key that
 * the module derives on the server and hands only to a page that REDCap has
 * let into that record's interview. The key is kept in memory, never stored.
 * Someone who uses the browser later sees an opaque entry; only a person who
 * can open the same interview again (the survey link, a return code, or a
 * signed-in researcher) gets the key that decrypts it. The entry's name is
 * derived from the key, so it does not name the project or record either.
 */
export type JournalEntry = {
  sessionId: string;
  /** The page that wrote it, and its change number. */
  writer: string;
  seq: number;
  /** The server revision this page had seen when it made the change. */
  baseRevision: number;
  progress: Progress;
  savedAt: string;
};

type Stored = { v: 1; writer: string; seq: number; iv: string; ct: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;
const isStored = (v: unknown): v is Stored =>
  isRecord(v) &&
  typeof v.writer === 'string' &&
  typeof v.seq === 'number' &&
  typeof v.iv === 'string' &&
  typeof v.ct === 'string';
const isEntry = (v: unknown): v is JournalEntry =>
  isRecord(v) &&
  typeof v.sessionId === 'string' &&
  typeof v.writer === 'string' &&
  typeof v.seq === 'number' &&
  isRecord(v.progress);

/**
 * Base64 of the bytes. The binary string is built in pieces: spreading a
 * large array into one `String.fromCharCode` call exceeds the engine's limit
 * on the number of arguments. The result is the same as in one call.
 */
const b64 = (bytes: Uint8Array) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export type Journal = {
  readonly storageKey: string;
  write(entry: JournalEntry): void;
  read(): Promise<JournalEntry | null>;
  /** Remove the copy if it is no newer than a save the server confirmed. */
  confirmed(writer: string, seq: number): void;
  /**
   * This page's changes are never to be replayed (a newer save from another
   * window or device won): remove the copy only if this page wrote it, and
   * write none of its changes from now on. Another page's copy is kept.
   */
  discard(writer: string): void;
  clear(): void;
  /** Resolves when every write started so far has reached localStorage. */
  settled(): Promise<void>;
};

export async function openJournal(keyBase64: string): Promise<Journal | null> {
  if (!globalThis.crypto?.subtle || typeof localStorage === 'undefined')
    return null;
  const raw = unb64(keyBase64);
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  const storageKey = `nc-journal:${Array.from(digest.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('')}`;
  let chain: Promise<void> = Promise.resolve();
  // Highest change the server has confirmed for each writer: a write that
  // finishes encrypting after its confirmation must not resurrect the copy.
  const confirmedThrough = new Map<string, number>();

  const readStored = (): Stored | null => {
    try {
      const s = localStorage.getItem(storageKey);
      const parsed: unknown = s ? JSON.parse(s) : null;
      return isStored(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };

  return {
    storageKey,
    write(entry) {
      const persist = async (): Promise<void> => {
        if ((confirmedThrough.get(entry.writer) ?? 0) >= entry.seq) return;
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(
          await crypto.subtle.encrypt(
            { name: 'AES-GCM', iv },
            key,
            new TextEncoder().encode(JSON.stringify(entry)),
          ),
        );
        if ((confirmedThrough.get(entry.writer) ?? 0) >= entry.seq) return;
        const stored: Stored = {
          v: 1,
          writer: entry.writer,
          seq: entry.seq,
          iv: b64(iv),
          ct: b64(ct),
        };
        try {
          localStorage.setItem(storageKey, JSON.stringify(stored));
        } catch {
          // Storage full or blocked: the server copy is all there is.
        }
      };
      chain = chain.then(persist, persist);
    },
    async read() {
      const stored = readStored();
      if (!stored) return null;
      try {
        const pt = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: unb64(stored.iv) },
          key,
          unb64(stored.ct),
        );
        const parsed: unknown = JSON.parse(new TextDecoder().decode(pt));
        return isEntry(parsed) ? parsed : null;
      } catch {
        // Not ours (another key) or damaged.
        return null;
      }
    },
    confirmed(writer, seq) {
      confirmedThrough.set(
        writer,
        Math.max(seq, confirmedThrough.get(writer) ?? 0),
      );
      const stored = readStored();
      if (stored && stored.writer === writer && stored.seq <= seq)
        localStorage.removeItem(storageKey);
    },
    discard(writer) {
      confirmedThrough.set(writer, Number.POSITIVE_INFINITY);
      if (readStored()?.writer === writer) localStorage.removeItem(storageKey);
    },
    clear() {
      localStorage.removeItem(storageKey);
    },
    settled: () => chain,
  };
}
