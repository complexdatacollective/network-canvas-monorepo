// Properties of the apply engine, over hundreds of generated documents and
// command batches.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  applyCommand,
  applyCommands,
  ApplyError,
  canonicalize,
  type Command,
  contentHash,
  type SectionDoc,
} from '../apply.ts';

const jsonValue = fc.jsonValue({ maxDepth: 3 });
const key = fc.constantFrom('label', 'note', 'prompts', 'items', 'meta');
const command: fc.Arbitrary<Command> = fc.oneof(
  fc.record({ op: fc.constant('set' as const), key, value: jsonValue }),
  fc.record({ op: fc.constant('unset' as const), key }),
  fc.record({
    op: fc.constant('insertItem' as const),
    key: fc.constantFrom('prompts', 'items'),
    index: fc.nat({ max: 5 }),
    item: jsonValue,
  }),
  fc.record({
    op: fc.constant('removeItem' as const),
    key: fc.constantFrom('prompts', 'items'),
    index: fc.nat({ max: 5 }),
  }),
  fc.record({
    op: fc.constant('moveItem' as const),
    key: fc.constantFrom('prompts', 'items'),
    from: fc.nat({ max: 5 }),
    to: fc.nat({ max: 5 }),
  }),
);

const baseDoc: fc.Arbitrary<SectionDoc> = fc.record({
  label: fc.string(),
  prompts: fc.array(jsonValue, { maxLength: 4 }),
  items: fc.array(jsonValue, { maxLength: 4 }),
});

/** Apply a batch, treating out-of-range list ops as skipped (client would
 * never generate them against its own state; here we filter as we go). */
function applyLenient(
  doc: SectionDoc,
  commands: Command[],
): { doc: SectionDoc; applied: Command[] } {
  const applied: Command[] = [];
  for (const c of commands) {
    try {
      doc = applyCommand(doc, c);
      applied.push(c);
    } catch (err) {
      if (!(err instanceof ApplyError)) throw err;
    }
  }
  return { doc, applied };
}

describe('apply engine properties (pure, 300 cases each)', () => {
  it('is deterministic: same commands, same hash', () => {
    fc.assert(
      fc.property(
        baseDoc,
        fc.array(command, { maxLength: 20 }),
        (doc, cmds) => {
          const { doc: a, applied } = applyLenient(doc, cmds);
          const b = applyCommands(doc, applied);
          expect(contentHash(a)).toBe(contentHash(b));
        },
      ),
      { numRuns: 300 },
    );
  });

  it('never mutates its input document', () => {
    fc.assert(
      fc.property(
        baseDoc,
        fc.array(command, { maxLength: 10 }),
        (doc, cmds) => {
          const before = canonicalize(doc);
          applyLenient(doc, cmds);
          expect(canonicalize(doc)).toBe(before);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('hashes are insensitive to object key order', () => {
    fc.assert(
      fc.property(baseDoc, (doc) => {
        const reversed = Object.fromEntries(Object.entries(doc).toReversed());
        expect(contentHash(reversed)).toBe(contentHash(doc));
      }),
      { numRuns: 300 },
    );
  });
});
