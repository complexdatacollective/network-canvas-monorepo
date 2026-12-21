import { describe, expect, it } from 'vitest';

import { creationIndex } from '../timeline-structure.ts';

describe('creationIndex', () => {
  const stages = [
    { type: 'Information' },
    { type: 'NameGenerator' },
    { type: 'FinishSession' },
    { type: 'FinishSession' },
  ] as const;

  // The timeline's trailing add control asks for the very end.
  it('adds a finish stage asked for at the end after the existing endings', () => {
    expect(
      creationIndex(stages, { type: 'FinishSession' }, stages.length),
    ).toBe(4);
  });

  it('adds a finish stage given no position at the end', () => {
    expect(creationIndex(stages, { type: 'FinishSession' }, undefined)).toBe(4);
  });

  it('adds any other stage asked for at the end before the first ending', () => {
    expect(creationIndex(stages, { type: 'Information' }, stages.length)).toBe(
      2,
    );
    expect(creationIndex(stages, { type: 'Information' }, undefined)).toBe(2);
  });

  it('adds any other stage where it was asked for before the first ending', () => {
    expect(creationIndex(stages, { type: 'Information' }, 1)).toBe(1);
  });

  it('adds a finish stage where it was asked for among the endings', () => {
    expect(creationIndex(stages, { type: 'FinishSession' }, 3)).toBe(3);
  });

  // A finish stage put before the first one would cut off every stage
  // between the two, so it goes at the first finish stage's place instead.
  it('adds a finish stage asked for before the first ending at that ending’s place', () => {
    expect(creationIndex(stages, { type: 'FinishSession' }, 0)).toBe(2);
  });

  it('adds the first finish stage of a protocol that has none at the end', () => {
    const open = [{ type: 'Information' }, { type: 'NameGenerator' }];
    expect(creationIndex(open, { type: 'FinishSession' }, 0)).toBe(2);
  });

  it('keeps a position past the end at the end', () => {
    const open = [{ type: 'Information' }];
    expect(creationIndex(open, { type: 'NameGenerator' }, 9)).toBe(1);
  });
});
