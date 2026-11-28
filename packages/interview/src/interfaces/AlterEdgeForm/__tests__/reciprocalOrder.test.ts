import { describe, expect, it } from 'vitest';

import { withReciprocalPairsTogether } from '../reciprocalOrder';

const edge = (id: string, from: string, to: string) => ({ id, from, to });

describe('AlterEdgeForm item order', () => {
  it('orders a reciprocal pair back to back', () => {
    const ordered = withReciprocalPairsTogether([
      edge('ab', 'a', 'b'),
      edge('ac', 'a', 'c'),
      edge('cd', 'c', 'd'),
      edge('ba', 'b', 'a'),
      edge('dc', 'd', 'c'),
      edge('ca', 'c', 'a'),
    ]);
    expect(ordered.map(({ id }) => id)).toEqual([
      'ab',
      'ba',
      'ac',
      'ca',
      'cd',
      'dc',
    ]);
  });

  it('orders the pairs by where each first appears in the network, not by node id', () => {
    const ordered = withReciprocalPairsTogether([
      edge('cd', 'c', 'd'),
      edge('ab', 'a', 'b'),
      edge('dc', 'd', 'c'),
    ]);
    expect(ordered.map(({ id }) => id)).toEqual(['cd', 'dc', 'ab']);
  });

  it('keeps network order when no edge has a reciprocal', () => {
    const edges = [edge('ba', 'b', 'a'), edge('ac', 'a', 'c')];
    expect(withReciprocalPairsTogether(edges)).toEqual(edges);
  });

  it('does not take node ids that join into one string for the same pair', () => {
    const ordered = withReciprocalPairsTogether([
      edge('first', 'a b', 'c'),
      edge('second', 'a', 'b c'),
      edge('third', 'c', 'a b'),
    ]);
    expect(ordered.map(({ id }) => id)).toEqual(['first', 'third', 'second']);
  });
});
