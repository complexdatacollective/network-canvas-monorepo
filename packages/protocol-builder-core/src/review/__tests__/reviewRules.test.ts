import { describe, expect, it } from 'vitest';

import {
  makeProtocol,
  op,
  FREQ,
  PERSON,
} from '../../testing/reviewFixtures.ts';
import { testOptionId } from '../../testing/testId.ts';
import { applyOperations, fixFits, writtenHolds } from '../fixEngine.ts';
import { readPath } from '../fixPath.ts';
import { editProtocol, recordFix } from '../protocolFix.ts';

/**
 * The engine's rules, each checked at every place that has to keep it.
 * Architect checks the halves of the same rules that a review session keeps, in
 * `ducks/modules/__tests__/protocolReviewRules.test.ts`, and the half about the
 * preview of a fix is checked in `packages/protocol-builder`, in
 * `src/review/__tests__/describeFix.test.ts`.
 */

/** JSON nested deeper than a recursive walk of it can go. */
const DEEP = `${'['.repeat(100_000)}${']'.repeat(100_000)}`;

describe('A: a model-written fix never throws past the engine', () => {
  it('editProtocol answers invalid for a fix that breaks what normalisation reads', async () => {
    await expect(
      editProtocol(makeProtocol(), [op('set', '/stages', {})]),
    ).resolves.toEqual({ ok: false, reason: 'invalid' });
  });

  it('editProtocol answers, rather than throws, for a value too deep to walk', async () => {
    const result = await editProtocol(makeProtocol(), [
      { op: 'set', path: '/name', value: DEEP },
    ]);
    expect(result.ok).toBe(false);
  });

  it('applyOperations answers when a target already holds a value too deep to walk', () => {
    const written = applyOperations({ a: 1 }, [
      { op: 'set', path: '/a', value: DEEP },
    ]);
    if (!written.ok) throw new Error('setup');
    expect(() =>
      applyOperations(written.result, [op('set', '/a', 1)]),
    ).not.toThrow();
    expect(applyOperations(written.result, [op('set', '/a', 1)]).ok).toBe(
      false,
    );
  });

  it('fixFits answers when the targets it compares are too deep to walk', () => {
    const written = applyOperations({ a: 1 }, [
      { op: 'set', path: '/a', value: DEEP },
    ]);
    if (!written.ok) throw new Error('setup');
    const operations = [{ op: 'set' as const, path: '/a', value: DEEP }];
    expect(() =>
      fixFits(written.result, operations, [
        { op: 'set', present: true, value: written.result },
      ]),
    ).not.toThrow();
  });

  it('recordFix answers for edits that cannot be inverted', () => {
    const record = () =>
      recordFix(makeProtocol(), [
        { op: 'set', path: '/description', value: DEEP },
        op('set', '/description', 'plain'),
      ]);
    expect(record).not.toThrow();
    expect(record().targets).toBeNull();
  });
});

describe('C: an id-aware path reaches the member with that id, or nothing', () => {
  // Stages have ids, so `0` can only ever be a stage's id.
  const stages = () => ({
    stages: [
      { id: 'first', title: 'Hello' },
      { id: 'second', title: 'Hello' },
    ],
  });

  it('does not read an index in an array whose members have ids', () => {
    expect(readPath(stages(), ['stages', '0', 'title'])).toEqual({
      found: false,
    });
  });

  it('does not set, insert before or remove by index there either', () => {
    for (const operation of [
      op('set', '/stages/0/title', 'Changed'),
      op('insert', '/stages/0', { id: 'new' }),
      op('remove', '/stages/0'),
    ]) {
      expect(applyOperations(stages(), [operation])).toEqual({
        ok: false,
        failure: { kind: 'path_not_found', operation: 0 },
      });
    }
  });

  it('a fix recorded for the stage with id 0 no longer fits once that stage is gone', () => {
    const reviewed = {
      stages: [{ id: '0', title: 'Hello' }, ...stages().stages],
    };
    const operations = [op('set', '/stages/0/title', 'Better')];
    const recorded = applyOperations(reviewed, operations);
    if (!recorded.ok) throw new Error('setup');
    // The researcher deletes stage `0`; `first` is now at index 0, with the
    // same title the fix was recorded against.
    expect(fixFits(stages(), operations, recorded.targets)).toBe(false);
  });

  it('still reads indexes in arrays whose members have no ids', () => {
    expect(readPath({ options: ['x', 'y'] }, ['options', '1'])).toEqual({
      found: true,
      value: 'y',
    });
  });
});

describe('B on a real protocol (the family is in fixFamily.test.ts)', () => {
  it('sees an edit to the first of two options inserted at one place', async () => {
    const options = `/codebook/node/${PERSON}/variables/${FREQ}/options`;
    const first = testOptionId(FREQ, 1);
    const edit = await editProtocol(makeProtocol(), [
      op('insert', `${options}/${first}`, {
        id: testOptionId(FREQ, 3),
        label: { en: 'A', fr: 'A' },
        value: 3,
      }),
      op('insert', `${options}/${first}`, {
        id: testOptionId(FREQ, 4),
        label: { en: 'B', fr: 'B' },
        value: 4,
      }),
    ]);
    if (!edit.ok) throw new Error('setup');
    const changed = applyOperations(edit.protocol, [
      op('set', `${options}/${testOptionId(FREQ, 3)}/value`, 9),
    ]);
    if (!changed.ok) throw new Error('setup');
    expect(writtenHolds(changed.result, edit.written)).toBe(false);
  });

  it('undoes the removal of an optional top-level key, stored as undefined', async () => {
    const protocol = makeProtocol({ description: 'About' });
    const edit = await editProtocol(protocol, [op('remove', '/description')]);
    if (!edit.ok) throw new Error('setup');
    const stored = { ...edit.protocol, description: undefined };
    expect(Object.hasOwn(stored, 'description')).toBe(true);
    const undo = await editProtocol(stored, edit.inverse);
    expect(undo.ok && undo.protocol.description).toBe('About');
  });
});
