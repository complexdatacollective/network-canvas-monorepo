import { describe, expect, it } from 'vitest';

import {
  censusQuestionCount,
  getCensusPairQuestions,
} from '@codaco/protocol-validation/edge-type-rules';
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
const PEOPLE = ['person'];
const PEOPLE_AND_ORGS = ['person', 'org'];

describe('getCensusSteps', () => {
  it('asks each pair once, in node order, for an undirected type', () => {
    const codebook: Codebook = { edge: { knows: {} } };
    expect(
      getCensusSteps(codebook, { createEdge: 'knows', nodeTypes: PEOPLE }, [
        a,
        b,
        c,
      ]),
    ).toEqual([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ]);
  });

  it('asks both directions of a pair back to back for a directed type', () => {
    const codebook: Codebook = { edge: { admires: { directed: true } } };
    expect(
      getCensusSteps(codebook, { createEdge: 'admires', nodeTypes: PEOPLE }, [
        a,
        b,
        c,
      ]),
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
      getCensusSteps(
        codebook,
        { createEdge: 'visits', nodeTypes: ['person', 'place'] },
        [cafe, a, park, b],
      ),
    ).toEqual([
      ['a', 'cafe'],
      ['b', 'cafe'],
      ['a', 'park'],
      ['b', 'park'],
    ]);
  });

  it("asks only about nodes of the prompt's node types", () => {
    const codebook: Codebook = { edge: { knows: {} } };
    const cafe = node('cafe', 'place');
    expect(
      getCensusSteps(codebook, { createEdge: 'knows', nodeTypes: PEOPLE }, [
        a,
        cafe,
        b,
      ]),
    ).toEqual([['a', 'b']]);
  });
});

/**
 * Architect describes a Dyad Census prompt by the questions it asks about a
 * pair of node types (`getCensusPairQuestions`). Each pair of nodes must be
 * asked exactly that many questions, in those directions.
 */
describe('getCensusSteps agrees with the description in Architect', () => {
  const codebook: Codebook = {
    edge: {
      knows: {},
      worksAt: { endpointRules: [{ sourceType: 'person', targetType: 'org' }] },
      follows: { directed: true },
      advice: {
        directed: true,
        endpointRules: [
          { sourceType: 'person', targetType: 'person' },
          { sourceType: 'person', targetType: 'org' },
        ],
      },
    },
  };
  const nodes = [
    node('p1', 'person'),
    node('o1', 'org'),
    node('p2', 'person'),
    node('o2', 'org'),
  ];

  // Directed or undirected, with or without endpoint rules, over one node
  // type or several.
  it.each([
    ['knows', PEOPLE],
    ['knows', PEOPLE_AND_ORGS],
    ['worksAt', PEOPLE],
    ['worksAt', PEOPLE_AND_ORGS],
    ['follows', PEOPLE],
    ['follows', PEOPLE_AND_ORGS],
    ['advice', PEOPLE],
    ['advice', PEOPLE_AND_ORGS],
  ])(
    'asks each pair of nodes what %s says about their types, over %j',
    (edgeType, nodeTypes) => {
      const steps = getCensusSteps(
        codebook,
        { createEdge: edgeType, nodeTypes },
        nodes,
      );
      nodes.forEach((first, index) => {
        for (const second of nodes.slice(index + 1)) {
          const ids = [
            first[entityPrimaryKeyProperty],
            second[entityPrimaryKeyProperty],
          ];
          const asked = steps.filter(
            ([from, to]) => ids.includes(from) && ids.includes(to),
          );
          if (
            !nodeTypes.includes(first.type) ||
            !nodeTypes.includes(second.type)
          ) {
            expect(asked).toEqual([]);
            continue;
          }
          const questions = getCensusPairQuestions(
            codebook,
            edgeType,
            first.type,
            second.type,
          );
          expect(asked).toHaveLength(censusQuestionCount(questions));
          const forward = [ids[0], ids[1]];
          const backward = [ids[1], ids[0]];
          if (questions === 'firstToSecond') expect(asked).toEqual([forward]);
          if (questions === 'secondToFirst') expect(asked).toEqual([backward]);
        }
      });
    },
  );
});

describe('getOneToManyTurns', () => {
  const cafe = node('cafe', 'place');
  const park = node('park', 'place');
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
  const knows: Codebook = { edge: { knows: {} } };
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
  const amongPeople = {
    createEdge: 'knows',
    focalTypes: PEOPLE,
    listedTypes: PEOPLE,
  };

  it('takes turns in the turn order and lists each turn in node order', () => {
    // Added to the network as c, a, b; the turns go a, b, c.
    expect(turnsOf(knows, amongPeople, [c, a, b], [a, b, c])).toEqual([
      ['a', 'source', ['c', 'b']],
      ['b', 'source', ['c', 'a']],
      ['c', 'source', ['a', 'b']],
    ]);
  });

  it('gives a turn only to nodes of the focal types', () => {
    expect(
      turnsOf(
        peopleAndPlaces,
        {
          createEdge: 'knows',
          focalTypes: ['place'],
          listedTypes: PEOPLE_AND_PLACES,
        },
        [a, cafe, b, park],
      ),
    ).toEqual([
      ['cafe', 'source', ['a', 'b']],
      ['park', 'source', ['a', 'b']],
    ]);
  });

  it('lists only nodes of the listed types', () => {
    expect(
      turnsOf(
        peopleAndPlaces,
        { createEdge: 'knows', focalTypes: PEOPLE, listedTypes: ['place'] },
        [a, cafe, b, park],
      ),
    ).toEqual([
      ['a', 'source', ['cafe', 'park']],
      ['b', 'source', ['cafe', 'park']],
    ]);
  });

  it('with removeAfterConsideration, gives no turn to a node whose partners all took a turn before it', () => {
    expect(
      turnsOf(knows, { ...amongPeople, removeAfterConsideration: true }, [
        a,
        b,
        c,
      ]),
    ).toEqual([
      ['a', 'source', ['b', 'c']],
      ['b', 'source', ['c']],
    ]);
    expect(turnsOf(knows, amongPeople, [a, b, c])).toEqual([
      ['a', 'source', ['b', 'c']],
      ['b', 'source', ['a', 'c']],
      ['c', 'source', ['a', 'b']],
    ]);
  });

  it('with removeAfterConsideration, does not count a node that never takes a turn as considered', () => {
    expect(
      turnsOf(
        peopleAndPlaces,
        {
          createEdge: 'knows',
          focalTypes: ['person'],
          listedTypes: PEOPLE_AND_PLACES,
          removeAfterConsideration: true,
        },
        [cafe, a, b],
      ),
    ).toEqual([
      ['a', 'source', ['cafe', 'b']],
      ['b', 'source', ['cafe']],
    ]);
  });

  it('with removeAfterConsideration, keeps listing a node whose turn did not list the focal node', () => {
    // A person's turn lists only people, so the cafe still asks about a.
    expect(
      turnsOf(
        peopleAndPlaces,
        {
          createEdge: 'knows',
          focalTypes: PEOPLE_AND_PLACES,
          listedTypes: PEOPLE,
          removeAfterConsideration: true,
        },
        [a, cafe, b],
      ),
    ).toEqual([
      ['a', 'source', ['b']],
      ['cafe', 'source', ['a', 'b']],
    ]);
  });

  it('ignores removeAfterConsideration when no pair is asked about on both of its turns', () => {
    // The focal places are never listed, so no place is asked about twice.
    expect(
      turnsOf(
        peopleAndPlaces,
        {
          createEdge: 'knows',
          focalTypes: ['place'],
          listedTypes: PEOPLE,
          removeAfterConsideration: true,
        },
        [a, b, cafe, park],
      ),
    ).toEqual([
      ['cafe', 'source', ['a', 'b']],
      ['park', 'source', ['a', 'b']],
    ]);
    // On a directed type every focal node is at the same end, so the two
    // turns of a pair ask about the two directions.
    expect(
      turnsOf(
        { edge: { knows: { directed: true } } },
        { ...amongPeople, removeAfterConsideration: true },
        [a, b, c],
      ),
    ).toEqual([
      ['a', 'source', ['b', 'c']],
      ['b', 'source', ['a', 'c']],
      ['c', 'source', ['a', 'b']],
    ]);
  });

  it('puts every focal node of a directed type at the end that the focal role names', () => {
    const everyone = {
      createEdge: 'visits',
      focalTypes: PEOPLE_AND_PLACES,
      listedTypes: PEOPLE_AND_PLACES,
    };
    // As the source, a person lists places, and a place has nobody to list.
    expect(turnsOf(visits, everyone, [a, cafe, b])).toEqual([
      ['a', 'source', ['cafe']],
      ['b', 'source', ['cafe']],
    ]);
    // As the target, a place lists people, and a person has nobody to list.
    expect(
      turnsOf(visits, { ...everyone, focalRole: 'target' }, [a, cafe, b]),
    ).toEqual([['cafe', 'target', ['a', 'b']]]);
    expect(
      turnsOf(
        { edge: { knows: { directed: true } } },
        { ...amongPeople, focalRole: 'target' },
        [a, b],
      ),
    ).toEqual([
      ['a', 'target', ['b']],
      ['b', 'target', ['a']],
    ]);
  });

  it('calls the focal node the source on an undirected type, whatever its focal role', () => {
    expect(
      turnsOf(knows, { ...amongPeople, focalRole: 'target' }, [a, b]),
    ).toEqual([
      ['a', 'source', ['b']],
      ['b', 'source', ['a']],
    ]);
  });
});
