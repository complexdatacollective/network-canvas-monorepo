import { describe, expect, it } from 'vitest';

import type {
  CensusPairQuestions,
  CensusTypePair,
} from '@codaco/protocol-validation/edge-type-rules';

import { censusSummaryKind, drawnPair } from '../drawnCensusPairs.ts';

describe('a pair of node types as the Dyad Census diagram draws it', () => {
  it('draws a pair that is asked about in one direction from its source', () => {
    expect(
      drawnPair({ first: 'org', second: 'person', questions: 'secondToFirst' }),
    ).toEqual({
      start: 'person',
      end: 'org',
      arrows: 'end',
      questions: 'secondToFirst',
    });
    expect(
      drawnPair({ first: 'person', second: 'org', questions: 'firstToSecond' }),
    ).toEqual({
      start: 'person',
      end: 'org',
      arrows: 'end',
      questions: 'firstToSecond',
    });
  });

  it('puts an arrowhead at both ends of a pair asked in both directions, and none on an undirected pair', () => {
    expect(
      drawnPair({ first: 'a', second: 'a', questions: 'bothDirections' })
        .arrows,
    ).toBe('both');
    expect(
      drawnPair({ first: 'a', second: 'b', questions: 'once' }).arrows,
    ).toBe('none');
    expect(
      drawnPair({ first: 'a', second: 'b', questions: 'none' }).arrows,
    ).toBe('none');
  });
});

describe('the summary of a Dyad Census prompt', () => {
  const pair = (questions: CensusPairQuestions): CensusTypePair => ({
    first: 'a',
    second: 'b',
    questions,
  });

  it('says that each pair is asked once when an undirected type allows every pair', () => {
    expect(censusSummaryKind(false, [pair('once'), pair('once')])).toBe('once');
    expect(censusSummaryKind(false, [pair('once'), pair('none')])).toBe(
      'onceIfAllowed',
    );
  });

  it('says that each pair is asked in both directions only when a directed type allows every pair both ways', () => {
    expect(censusSummaryKind(true, [pair('bothDirections')])).toBe(
      'bothDirections',
    );
    expect(
      censusSummaryKind(true, [pair('bothDirections'), pair('firstToSecond')]),
    ).toBe('allowedDirections');
    expect(
      censusSummaryKind(true, [pair('bothDirections'), pair('none')]),
    ).toBe('allowedDirections');
  });
});
