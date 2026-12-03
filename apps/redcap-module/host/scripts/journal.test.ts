/*
 * The encrypted browser copy of the interview (host/src/journal.ts).
 *
 *   node --test host/scripts/journal.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { HostAdapter, Progress } from '../src/adapter.ts';
import { type JournalEntry, openJournal } from '../src/journal.ts';
import { chooseCopy, ProgressSync } from '../src/progressSync.ts';

// localStorage, as a browser has it.
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

const key = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
  'base64',
);

function entry(size: number): JournalEntry {
  return {
    sessionId: 'session',
    writer: 'page',
    seq: 1,
    baseRevision: 0,
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only its size matters here
    progress: {
      notes: 'x'.repeat(size),
    } as unknown as JournalEntry['progress'],
    savedAt: '2026-01-01T00:00:00.000Z',
  };
}

for (const size of [1_000, 300_000, 3_000_000]) {
  test(`a ${size}-character interview is written and read back`, async () => {
    store.clear();
    const journal = await openJournal(key);
    assert.ok(journal);
    const written = entry(size);
    journal.write(written);
    await journal.settled();
    assert.ok(store.has(journal.storageKey), 'nothing was written');
    assert.deepEqual(await journal.read(), written);
  });
}

test('a copy written by the earlier encoding is read', async () => {
  store.clear();
  const journal = await openJournal(key);
  assert.ok(journal);
  const written = entry(1_000);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    Buffer.from(key, 'base64'),
    'AES-GCM',
    false,
    ['encrypt'],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      new TextEncoder().encode(JSON.stringify(written)),
    ),
  );
  // The encoding before it was built in pieces.
  const old = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
  store.set(
    journal.storageKey,
    JSON.stringify({ v: 1, writer: 'page', seq: 1, iv: old(iv), ct: old(ct) }),
  );
  assert.deepEqual(await journal.read(), written);
});

test('a page that loses a conflict keeps the copy of the page that won', async () => {
  store.clear();
  // Two pages of the same interview share one key, so one stored copy.
  const stale = new ProgressSync(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- saving is not used here
    {} as HostAdapter,
    await openJournal(key),
    1,
    { rowsFor: () => ({ rows: [], warnings: [] }), protocolLabel: 'test' },
  );
  const active = await openJournal(key);
  assert.ok(active);
  const newer = { ...entry(1_000), writer: 'active page', seq: 3 };
  active.write(newer);
  await active.settled();
  stale.markConflict(2);
  assert.deepEqual(await active.read(), newer);
});

test('a page that loses a conflict removes its own copy', async () => {
  store.clear();
  const journal = await openJournal(key);
  assert.ok(journal);
  const sync = new ProgressSync(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- saving is not used here
    {} as HostAdapter,
    journal,
    1,
    { rowsFor: () => ({ rows: [], warnings: [] }), protocolLabel: 'test' },
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only the session ID is read
  sync.record({ snapshot: { id: 'session' } } as unknown as Progress);
  await journal.settled();
  assert.ok(store.has(journal.storageKey));
  sync.markConflict(2);
  await journal.settled();
  assert.equal(store.has(journal.storageKey), false);
});

test('a copy for a record that was deleted and created again is not recovered', () => {
  const copy = { ...entry(10), sessionId: 'old', baseRevision: 0 };
  const server = {
    status: '0',
    progress: null,
    revision: 0,
    writer: null,
    seq: 0,
  };
  const hash = copy.progress.protocolHash;
  assert.deepEqual(chooseCopy({ ...server, sessionId: 'new' }, copy, hash), {
    use: 'server',
    reason: 'other-record',
  });
  assert.equal(
    chooseCopy({ ...server, sessionId: 'old' }, copy, hash).use,
    'journal',
  );
});
