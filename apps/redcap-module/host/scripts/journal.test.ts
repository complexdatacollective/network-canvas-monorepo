/*
 * The encrypted browser copy of the interview (host/src/journal.ts).
 *
 *   node --test host/scripts/journal.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { type JournalEntry, openJournal } from '../src/journal.ts';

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
