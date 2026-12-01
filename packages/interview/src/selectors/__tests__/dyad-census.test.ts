import { describe, expect, it } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { getCensusSteps, getOneToManyTurns } from '../dyad-census';

type Codebook = Parameters<typeof getCensusSteps>[0];

const node = (id: string, type: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type,
  [entityAttributesProperty]: {},
});

const a = node('a', 'person');
const b = node('b', 'person');
const c = node('c', 'person');

describe('getCensusSteps', () => {
  it('asks each pair once, in node order, for an undirected type', () => {
    const codebook: Codebook = { edge: { knows: {} } };
    expect(
      getCensusSteps(codebook, { createEdge: 'knows' }, [a, b, c]),
    ).toEqual([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ]);
  });

  it('asks both directions of a pair back to back for a directed type', () => {
    const codebook: Codebook = { edge: { admires: { directed: true } } };
    expect(
      getCensusSteps(codebook, { createEdge: 'admires' }, [a, b, c]),
    ).toEqual([
      ['a', 'b'],
      ['b', 'a'],
      ['a', 'c'],
      ['c', 'a'],
      ['b', 'c'],
      ['c', 'b'],
    ]);
  });

  it('skips a direction and a pair the endpoint rules forbid', () => {
    const codebook: Codebook = {
      edge: {
        visits: {
          directed: true,
          endpointRules: [{ sourceType: 'person', targetType: 'place' }],
        },
      },
    };
    const cafe = node('cafe', 'place');
    const park = node('park', 'place');
    expect(
      getCensusSteps(codebook, { createEdge: 'visits' }, [cafe, a, park, b]),
    ).toEqual([
      ['a', 'cafe'],
      ['b', 'cafe'],
      ['a', 'park'],
      ['b', 'park'],
    ]);
  });
});

describe('getOneToManyTurns', () => {
  const cafe = node('cafe', 'place');
  const park = node('park', 'place');
  const PEOPLE = ['person'];
  const PEOPLE_AND_PLACES = ['person', 'place'];
  const ids = (nodes: readonly NcNode[]) =>
    nodes.map((focal) => focal[entityPrimaryKeyProperty]);
  const turnsOf = (
    ...args: Parameters<typeof getOneToManyTurns>
  ): [string, string, string[]][] =>
    getOneToManyTurns(...args).map(({ focal, focalRole, listed }) => [
      focal[entityPrimaryKeyProperty],
      focalRole,
      ids(listed),
    ]);
  const peopleAndPlaces: Codebook = {
    edge: {
      knows: {
        endpointRules: [
          { sourceType: 'person', targetType: 'place' },
          { sourceType: 'person', targetType: 'person' },
        ],
      },
    },
  };
  // Edges go from a person to a place, and never the other way.
  const visits: Codebook = {
    edge: {
      visits: {
        directed: true,
        endpointRules: [{ sourceType: 'person', targetType: 'place' }],
      },
    },
  };

  it('takes turns in the turn order and lists each turn in node order', () => {
    // Added to the network as c, a, b; the turns go a, b, c.
    expect(
      turnsOf(
        { edge: { knows: {} } },
        { createEdge: 'knows' },
        PEOPLE,
        [c, a, b],
        [a, b, c],
      ),
    ).toEqual([
      ['a', 'source', ['c', 'b']],
      ['b', 'source', ['c', 'a']],
      ['c', 'source', ['a', 'b']],
    ]);
  });

  it('with removeAfterConsideration, gives no turn to a node whose partners all took a turn before it', () => {
    expect(
      turnsOf(
        { edge: { knows: {} } },
        { createEdge: 'knows', removeAfterConsideration: true },
        PEOPLE,
        [a, b, c],
      ),
    ).toEqual([
      ['a', 'source', ['b', 'c']],
      ['b', 'source', ['c']],
    ]);
    expect(
      turnsOf({ edge: { knows: {} } }, { createEdge: 'knows' }, PEOPLE, [
        a,
        b,
        c,
      ]),
    ).toEqual([
      ['a', 'source', ['b', 'c']],
      ['b', 'source', ['a', 'c']],
      ['c', 'source', ['a', 'b']],
    ]);
  });

  it('with removeAfterConsideration, does not count a node that never takes a turn as considered', () => {
    expect(
      turnsOf(
        {
          edge: {
            knows: {
              endpointRules: [{ sourceType: 'person', targetType: 'place' }],
            },
          },
        },
        {
          createEdge: 'knows',
          focalTypes: ['place'],
          removeAfterConsideration: true,
        },
        PEOPLE_AND_PLACES,
        [a, b, cafe, park],
      ).map(([focal]) => focal),
    ).toEqual(['cafe', 'park']);
    expect(
      turnsOf(
        peopleAndPlaces,
        {
          createEdge: 'knows',
          focalTypes: ['person'],
          removeAfterConsideration: true,
        },
        PEOPLE_AND_PLACES,
        [cafe, a, b],
      ).map(([focal]) => focal),
    ).toEqual(['a', 'b']);
  });

  it('asks a directed type with one allowed direction from both ends', () => {
    // A person's turn lists places, and a place's turn lists people, but every
    // edge goes from a person to a place.
    expect(
      turnsOf(visits, { createEdge: 'visits' }, PEOPLE_AND_PLACES, [
        a,
        cafe,
        b,
      ]),
    ).toEqual([
      ['a', 'source', ['cafe']],
      ['cafe', 'target', ['a', 'b']],
      ['b', 'source', ['cafe']],
    ]);
  });

  it('with removeAfterConsideration, removes a node at the other end of a directed type once it has taken its turn', () => {
    expect(
      turnsOf(
        visits,
        { createEdge: 'visits', removeAfterConsideration: true },
        PEOPLE_AND_PLACES,
        [a, cafe, b, park],
      ),
    ).toEqual([
      ['a', 'source', ['cafe', 'park']],
      ['cafe', 'target', ['b']],
      ['b', 'source', ['park']],
    ]);
  });

  it('never removes a node at the same end of a directed type', () => {
    expect(
      turnsOf(
        { edge: { knows: { directed: true } } },
        { createEdge: 'knows', removeAfterConsideration: true },
        PEOPLE,
        [a, b, c],
      ),
    ).toEqual([
      ['a', 'source', ['b', 'c']],
      ['b', 'source', ['a', 'c']],
      ['c', 'source', ['a', 'b']],
    ]);
  });

  it('uses the stored focal role only for a focal type that works at both ends', () => {
    expect(
      turnsOf(
        visits,
        { createEdge: 'visits', focalRole: 'target' },
        PEOPLE_AND_PLACES,
        [a, cafe],
      ),
    ).toEqual([
      ['a', 'source', ['cafe']],
      ['cafe', 'target', ['a']],
    ]);
    expect(
      turnsOf(
        { edge: { knows: { directed: true } } },
        { createEdge: 'knows', focalRole: 'target' },
        PEOPLE,
        [a, b],
      ),
    ).toEqual([
      ['a', 'target', ['b']],
      ['b', 'target', ['a']],
    ]);
  });
});
