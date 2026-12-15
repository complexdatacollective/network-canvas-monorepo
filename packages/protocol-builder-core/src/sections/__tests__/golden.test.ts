// Golden-transcript hash: a fixed command log replayed through the apply
// engine must reach a fixed content hash. A host's authoritative commit and a
// client's optimistic echo run this same engine, so drift in its semantics or
// in the canonical serialization fails here first.
import { describe, expect, it } from 'vitest';

import {
  applyCommands,
  canonicalize,
  type Command,
  contentHash,
  type SectionDoc,
} from '../apply.ts';

// A fixed transcript with its expected hashes. If the apply engine's
// semantics or the canonical serialization ever drift, these literals fail.
const GOLDEN_BASE: SectionDoc = {
  type: 'NameGenerator',
  label: 'People',
  prompts: [],
};
const GOLDEN_TRANSCRIPT: Command[][] = [
  [{ op: 'set', key: 'label', value: 'People you know' }],
  [
    {
      op: 'insertItem',
      key: 'prompts',
      index: 0,
      item: { id: 'p1', text: 'Who?' },
    },
    {
      op: 'insertItem',
      key: 'prompts',
      index: 1,
      item: { id: 'p2', text: 'Anyone else?' },
    },
  ],
  [{ op: 'moveItem', key: 'prompts', from: 1, to: 0 }],
  [{ op: 'set', key: 'quickAdd', value: true }],
  [{ op: 'removeItem', key: 'prompts', index: 1 }],
  [{ op: 'unset', key: 'quickAdd' }],
];
const GOLDEN_HASH =
  '9122d05802737249001bedf452380e663a8c90dd3eeedb9731788b169306b28d';

describe('golden transcript', () => {
  it('replays to the recorded content hash', () => {
    const doc = GOLDEN_TRANSCRIPT.reduce(applyCommands, GOLDEN_BASE);
    expect(contentHash(doc)).toBe(GOLDEN_HASH);
  });
});

describe('canonical serialization', () => {
  it('is key-order independent', () => {
    const a: SectionDoc = { x: 1, y: { b: 2, a: [1, 2, 3] }, z: null };
    const b: SectionDoc = { z: null, y: { a: [1, 2, 3], b: 2 }, x: 1 };
    expect(contentHash(a)).toBe(contentHash(b));
  });

  it('follows JSON array semantics for non-JSON elements', () => {
    // JSONB stores [undefined] as [null]; the hash must agree, and must not
    // collide with a genuinely empty array (which would let ON CONFLICT
    // DO NOTHING silently retain the wrong document).
    expect(contentHash({ list: [undefined] })).toBe(
      contentHash({ list: [null] }),
    );
    expect(contentHash({ list: [undefined] })).not.toBe(
      contentHash({ list: [] }),
    );
    expect(contentHash({ list: [1, undefined, 2] })).toBe(
      contentHash({ list: [1, null, 2] }),
    );
  });

  it('renders sparse array slots as null, like JSON', () => {
    // A hole is not an absent element: JSON.stringify(Array(1)) is "[null]",
    // and node-postgres stores the same. Hashing it as an empty array would
    // both disagree with the stored row and collide with a genuinely empty
    // list.
    // oxlint-disable-next-line no-sparse-arrays -- the case under test
    const sparse = [1, , 3];
    expect(contentHash({ list: sparse })).toBe(
      contentHash({ list: [1, null, 3] }),
    );
    expect(contentHash({ list: Array(2) })).toBe(
      contentHash({ list: [null, null] }),
    );
    expect(contentHash({ list: Array(1) })).not.toBe(contentHash({ list: [] }));
    expect(canonicalize({ list: sparse })).toBe(
      JSON.stringify({ list: sparse }),
    );
  });

  it('follows JSON object semantics for non-JSON values', () => {
    // JSON.stringify drops undefined-valued properties entirely.
    expect(contentHash({ a: 1, b: undefined })).toBe(contentHash({ a: 1 }));
  });
});
