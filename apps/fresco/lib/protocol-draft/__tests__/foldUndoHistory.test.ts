import { describe, expect, it } from 'vitest';

import { foldUndoHistory } from '../foldUndoHistory';
import type { DraftOperation } from '../types';

const fold = (...operations: DraftOperation[]) =>
  foldUndoHistory(
    operations.map((operation, index) => ({
      sequence: BigInt(index + 1),
      operation,
    })),
  );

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
