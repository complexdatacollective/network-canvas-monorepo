import { describe, expect, it } from 'vitest';

import { foldUndoHistory, isBackAt } from '../foldUndoHistory';
import type { DraftOperation } from '../types';

const eventsOf = (operations: readonly DraftOperation[]) =>
  operations.map((operation, index) => ({
    sequence: BigInt(index + 1),
    operation,
  }));

const fold = (...operations: DraftOperation[]) =>
  foldUndoHistory(eventsOf(operations));

describe('foldUndoHistory', () => {
  it('has nothing to undo or redo without events', () => {
    expect(fold()).toEqual({ undo: [], redo: [] });
  });

  it('names the events that made the changes, the next one last', () => {
    expect(fold('submit', 'create', 'apply', 'undo', 'undo')).toEqual({
      undo: [1n],
      redo: [3n, 2n],
    });
    expect(fold('submit', 'create', 'undo', 'undo', 'redo')).toEqual({
      undo: [1n],
      redo: [2n],
    });
  });

  it('forgets what could be redone after another change', () => {
    expect(fold('submit', 'submit', 'undo', 'undo', 'redo', 'submit')).toEqual({
      undo: [1n, 6n],
      redo: [],
    });
  });

  it('keeps both across a publication', () => {
    expect(fold('submit', 'submit', 'undo', 'publish')).toEqual({
      undo: [1n],
      redo: [2n],
    });
  });

  it.each(['open', 'replace', 'discard'] as const)(
    'has nothing after "%s"',
    (operation) => {
      expect(fold('submit', 'submit', 'undo', operation)).toEqual({
        undo: [],
        redo: [],
      });
    },
  );
});

describe('isBackAt', () => {
  const back = (sequence: bigint, ...operations: DraftOperation[]) =>
    isBackAt(eventsOf(operations), sequence);

  it('is true when every later change was undone', () => {
    expect(back(0n, 'submit', 'undo')).toBe(true);
    expect(back(0n, 'submit', 'apply', 'undo', 'undo')).toBe(true);
    expect(back(2n, 'submit', 'publish', 'submit', 'undo')).toBe(true);
  });

  it('is false while a later change is left', () => {
    expect(back(0n, 'submit', 'apply', 'undo')).toBe(false);
    expect(back(0n, 'submit', 'undo', 'redo')).toBe(false);
  });

  it('is false when a published change was undone, until it is made again', () => {
    expect(back(2n, 'submit', 'publish', 'undo')).toBe(false);
    expect(back(2n, 'submit', 'publish', 'undo', 'submit', 'undo')).toBe(false);
    expect(back(2n, 'submit', 'publish', 'undo', 'redo')).toBe(true);
  });

  it.each(['open', 'replace', 'discard'] as const)(
    'is false after "%s", which nobody can undo',
    (operation) => {
      expect(back(0n, operation, 'submit', 'undo')).toBe(false);
    },
  );
});
