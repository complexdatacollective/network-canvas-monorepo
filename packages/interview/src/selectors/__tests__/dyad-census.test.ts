import { describe, expect, it } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { getCensusSteps, getOneToManyFocalNodes } from '../dyad-census';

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

describe('getOneToManyFocalNodes', () => {
  const cafe = node('cafe', 'place');
  const park = node('park', 'place');
  const ids = (nodes: readonly NcNode[]) =>
    nodes.map((focal) => focal[entityPrimaryKeyProperty]);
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

  it('with removeAfterConsideration, gives no turn to a node whose partners all took a turn before it', () => {
    expect(
      ids(
        getOneToManyFocalNodes(
          { edge: { knows: {} } },
          { createEdge: 'knows' },
          [a, b, c],
          true,
        ),
      ),
    ).toEqual(['a', 'b']);
  });

  it('with removeAfterConsideration, does not count a node that never takes a turn as considered', () => {
    expect(
      ids(
        getOneToManyFocalNodes(
          {
            edge: {
              knows: {
                endpointRules: [{ sourceType: 'person', targetType: 'place' }],
              },
            },
          },
          { createEdge: 'knows', focalTypes: ['place'] },
          [a, b, cafe, park],
          true,
        ),
      ),
    ).toEqual(['cafe', 'park']);
    expect(
      ids(
        getOneToManyFocalNodes(
          peopleAndPlaces,
          { createEdge: 'knows', focalTypes: ['person'] },
          [cafe, a, b],
          true,
        ),
      ),
    ).toEqual(['a', 'b']);
  });

  it('ignores removeAfterConsideration on a directed edge type', () => {
    expect(
      ids(
        getOneToManyFocalNodes(
          { edge: { knows: { directed: true } } },
          { createEdge: 'knows' },
          [a, b, c],
          true,
        ),
      ),
    ).toEqual(['a', 'b', 'c']);
  });
});
