import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type FilterRule,
  type FunctionNodeRole,
  type FunctionRuleOperator,
  type Functions,
  type FunctionUse,
  type ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  dynamicAttributeName,
  functionName,
} from '@codaco/protocol-validation/testing';
import type { NcEdge, NcNetwork, NcNode } from '@codaco/shared-consts';

import filter from '../filter.ts';
import { evaluateNodeLabel } from '../label.ts';
import { networkPanelNodes } from '../panelNodes.ts';
import type { LogicSources } from '../sources.ts';
import { functionReading, holds, readsOf, stageSourcesOf } from './helpers.ts';
import {
  formattersIn,
  named,
  testId,
  testTypeId,
  testVariableId,
  valueOf,
} from './textFixtures.ts';

const PERSON = testTypeId('person');
const PET = testTypeId('pet');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const LIKES = testTypeId('likes');
const HELPS = testTypeId('helps');
const NAME = testVariableId('name');

const node = (id: string, type = PERSON): NcNode => ({
  _uid: id,
  type,
  attributes: { [NAME]: id },
});
const edge = (from: string, to: string, type: string): NcEdge => ({
  _uid: `${from} ${to} ${type}`,
  type,
  from,
  to,
  attributes: {},
});

// Ada has the most edges of anyone; Rex has the most of the pets, and his one
// edge joins him to himself. Nobody has an edge of the type "helps".
const network: NcNetwork = {
  ego: { _uid: 'ego', attributes: {} },
  nodes: [
    node('ada'),
    node('ben'),
    node('cat'),
    node('dan'),
    node('rex', PET),
    node('tom', PET),
    node('park', PLACE),
  ],
  edges: [
    edge('ada', 'ben', KNOWS),
    edge('cat', 'ada', KNOWS),
    edge('dan', 'ada', LIKES),
    edge('rex', 'rex', KNOWS),
  ],
};
const EVERYONE = network.nodes.map(({ _uid }) => _uid);

const edgesOf = (about: FunctionNodeRole, edgeType?: string): FunctionUse => ({
  function: 'numberOfEdges',
  about,
  ...(edgeType !== undefined && { edgeType }),
});

const EDGES = testId('function edges');
const NODE_COUNT = testId('function number of nodes');

const edgesRule = (
  operator: FunctionRuleOperator,
  value?: number,
  id: string = EDGES,
): FilterRule => ({
  type: 'function',
  id: testId(`rule ${id} ${operator}`),
  options: { function: id, operator, ...(value !== undefined && { value }) },
});

/** The nodes that match `rule` in a condition whose function is about `about`. */
const metOn = (
  about: FunctionNodeRole,
  edgeType: string | undefined,
  rule: FilterRule,
) => {
  const reads = readsOf(network, undefined, {
    [EDGES]: edgesOf(about, edgeType),
  });
  return network.nodes
    .filter((of) =>
      holds(
        { rules: [rule] },
        stageSourcesOf(reads, {
          attributes: { [about]: of.attributes },
          ids: { [about]: of._uid },
        }),
      ),
    )
    .map(({ _uid }) => _uid);
};

/** The nodes that a filter with `rules` keeps. */
const kept = (edgeType: string | undefined, rules: FilterRule[]) =>
  filter(
    { rules, join: 'AND' },
    readsOf(network, undefined, { [EDGES]: edgesOf('node', edgeType) }),
  )(network).nodes.map(({ _uid }) => _uid);

describe('Number of edges', () => {
  const { connectivity } = readsOf(network).interview;
  const onScreen = (
    id: string | undefined,
    extra: Partial<LogicSources> = {},
  ): LogicSources => ({
    attributes: { node: {} },
    entityIds: id === undefined ? {} : { node: id },
    connectivity,
    ...extra,
  });
  const count = (id: string | undefined, edgeType?: string) =>
    valueOf(functionReading(edgesOf('node', edgeType), onScreen(id)));

  it('counts the edges in both directions, of one type or of every type', () => {
    expect([count('ada'), count('ada', KNOWS), count('ada', LIKES)]).toEqual([
      3, 2, 1,
    ]);
    expect([count('dan'), count('dan', KNOWS)]).toEqual([1, 0]);
    // An edge from a node to itself is one edge.
    expect(count('rex')).toBe(1);
  });

  it('is 0 for a node that is not saved yet, and has no result where no node is on screen', () => {
    expect(count(undefined)).toBe(0);
    expect(
      functionReading(edgesOf('node'), { ...onScreen('ada'), attributes: {} }),
    ).toEqual({ missing: true });
    expect(functionReading(edgesOf('focal'), onScreen('ada'))).toEqual({
      missing: true,
    });
  });

  it('is a number that another function can calculate with', () => {
    expect(
      valueOf(
        functionReading(
          {
            function: 'multiply',
            values: [named(functionName(EDGES)), { number: 10 }],
          },
          onScreen('ada', { functions: { [EDGES]: edgesOf('node') } }),
        ),
      ),
    ).toBe(30);
  });
});

describe('a rule about Number of edges', () => {
  // MOST and FEWEST compare a node with those of its own type, so a pet can have
  // the most though a person has more. No node matches in a type whose nodes all
  // have the same number, as the one place does.
  it.each<
    [string, string | undefined, FunctionRuleOperator, number?, string[]?]
  >([
    ['the most, of any type', undefined, 'MOST', undefined, ['ada', 'rex']],
    [
      'the fewest, where several tie',
      undefined,
      'FEWEST',
      undefined,
      ['ben', 'cat', 'dan', 'tom'],
    ],
    ['the most of one type', KNOWS, 'MOST', undefined, ['ada', 'rex']],
    ['the fewest of one type', KNOWS, 'FEWEST', undefined, ['dan', 'tom']],
    ['the most, where two tie', LIKES, 'MOST', undefined, ['ada', 'dan']],
    ['the most, where all are equal', HELPS, 'MOST', undefined, []],
    ['the fewest, where all are equal', HELPS, 'FEWEST', undefined, []],
    ['none', undefined, 'EXACTLY', 0, ['tom', 'park']],
    ['exactly one', undefined, 'EXACTLY', 1, ['ben', 'cat', 'dan', 'rex']],
    ['more than one', KNOWS, 'GREATER_THAN', 1, ['ada']],
    ['an answer', KNOWS, 'EXISTS', undefined, EVERYONE],
    ['no answer', KNOWS, 'NOT_EXISTS', undefined, []],
  ])(
    'finds the same nodes in a condition and in a filter: %s',
    (_name, edgeType, operator, value, expected) => {
      const rule = edgesRule(operator, value);
      expect(metOn('node', edgeType, rule)).toEqual(expected);
      expect(metOn('dyadSource', edgeType, rule)).toEqual(expected);
      expect(kept(edgeType, [rule])).toEqual(expected);
    },
  );

  it('compares a node that is not saved yet with the nodes of its type', () => {
    const met = (type: string, operator: FunctionRuleOperator) =>
      holds(
        { rules: [edgesRule(operator)] },
        stageSourcesOf(
          readsOf(network, undefined, { [EDGES]: edgesOf('node', KNOWS) }),
          { attributes: { node: {} }, types: { node: type } },
        ),
      );
    expect(met(PERSON, 'FEWEST')).toBe(true);
    expect(met(PERSON, 'MOST')).toBe(false);
    // The only place has as many edges as any other, so none stands out.
    expect(met(PLACE, 'FEWEST')).toBe(false);
    // Nobody of the type is saved.
    expect(met(testTypeId('nobody'), 'FEWEST')).toBe(false);
  });

  it('gives a node that is not saved yet the result that it has once it is saved', () => {
    // Everyone who is saved has an edge, so nobody saved has the lowest number
    // that a new person has.
    const joined = {
      ...network,
      nodes: [node('ada'), node('ben'), node('cat')],
      edges: [edge('ada', 'ben', KNOWS), edge('cat', 'ada', KNOWS)],
    };
    // Everyone who is saved has the same number.
    const pair = {
      ...network,
      nodes: [node('ada'), node('ben')],
      edges: [edge('ada', 'ben', KNOWS)],
    };
    const met = (
      { nodes, edges }: NcNetwork,
      operator: FunctionRuleOperator,
      id?: string,
    ) =>
      holds(
        { rules: [edgesRule(operator)] },
        stageSourcesOf(
          readsOf({ ...network, nodes, edges }, undefined, {
            [EDGES]: edgesOf('node', KNOWS),
          }),
          {
            attributes: { node: {} },
            types: { node: PERSON },
            ...(id !== undefined && { ids: { node: id } }),
          },
        ),
      );
    for (const saved of [joined, pair]) {
      const withDan = { ...saved, nodes: [...saved.nodes, node('dan')] };
      for (const [operator, expected] of [
        ['FEWEST', true],
        ['MOST', false],
      ] as const) {
        expect(met(saved, operator)).toBe(expected);
        expect(met(saved, operator, 'dan')).toBe(expected);
        expect(met(withDan, operator, 'dan')).toBe(expected);
      }
    }
  });

  it('matches nothing where no node is on screen, and for a function that does not compare nodes', () => {
    const met = (
      id: string,
      functions: Functions,
      attributes: Partial<Record<'node', Record<string, unknown>>>,
    ) =>
      holds(
        { rules: [edgesRule('FEWEST', undefined, id)] },
        stageSourcesOf(readsOf(network, undefined, functions), {
          attributes,
          ids: { node: 'dan' },
          types: { node: PERSON },
        }),
      );
    const edges = { [EDGES]: edgesOf('node', KNOWS) };
    expect(met(EDGES, edges, { node: {} })).toBe(true);
    expect(met(EDGES, edges, {})).toBe(false);
    expect(met(EDGES, {}, { node: {} })).toBe(false);
    expect(
      met(
        NODE_COUNT,
        { [NODE_COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
        { node: {} },
      ),
    ).toBe(false);
  });

  it('compares with the whole interview, whatever a filter or a panel leaves out', () => {
    const notAda: FilterRule = {
      type: 'node',
      id: testId('rule not ada'),
      options: {
        type: PERSON,
        attribute: asEntityAttributeReference(NAME),
        operator: 'NOT',
        value: 'ada',
      },
    };
    // Without Ada, Ben and Cat would have the most.
    expect(kept(KNOWS, [notAda])).toEqual(['ben', 'cat', 'dan']);
    expect(kept(KNOWS, [edgesRule('MOST'), notAda])).toEqual([]);

    const listed = (operator: FunctionRuleOperator) =>
      networkPanelNodes(
        {
          nodes: network.nodes.map((of) =>
            of._uid === 'ada' ? { ...of, promptIDs: ['prompt'] } : of,
          ),
          edges: network.edges,
        },
        'prompt',
        { rules: [edgesRule(operator)] },
        readsOf(network, undefined, { [EDGES]: edgesOf('node', KNOWS) }),
      ).map(({ _uid }) => _uid);
    expect(listed('MOST')).toEqual(['rex']);
    expect(listed('FEWEST')).toEqual(['dan', 'tom']);
  });
});

describe('the definitions of a node type that count edges', () => {
  const TIES = testId('dynamic ties');
  const BEST_KNOWN = testId('dynamic best known');
  const HAS_MOST = testId('condition has the most');
  const codebook: ValuesCodebook = {
    node: {
      [PERSON]: {
        variables: { [NAME]: { name: 'name', type: 'text' } },
        functions: { [EDGES]: edgesOf('node', KNOWS) },
        conditions: { [HAS_MOST]: { rules: [edgesRule('MOST')] } },
        dynamicAttributes: {
          [TIES]: {
            name: 'ties',
            type: 'number',
            value: named(functionName(EDGES)),
          },
          [BEST_KNOWN]: {
            name: 'best known',
            type: 'boolean',
            conditionId: HAS_MOST,
          },
        },
        label: {
          en: `{${functionName(EDGES)}} / {${dynamicAttributeName('node', TIES)}} / {${dynamicAttributeName('node', BEST_KNOWN)}}`,
        },
      },
    },
  };

  it('give the number to a Label', () => {
    const { connectivity } = readsOf(network, codebook).interview;
    const labelOf = (id: string) =>
      evaluateNodeLabel({
        node: node(id),
        codebook,
        connectivity,
        locale: 'en',
        formatters: formattersIn(),
      }).text;
    expect(labelOf('ada')).toBe('2 / 2 / Yes');
    expect(labelOf('ben')).toBe('1 / 1 / No');
  });

  it('give it to a filter that tests their dynamic attributes', () => {
    const keptBy = (attribute: string, value: number | boolean) =>
      filter(
        {
          rules: [
            {
              type: 'node',
              id: testId('rule attribute'),
              options: {
                type: PERSON,
                attribute: asEntityAttributeReference(attribute),
                operator: 'EXACTLY',
                value,
              },
            },
          ],
        },
        readsOf(network, codebook),
      )(network).nodes.map(({ _uid }) => _uid);
    expect(keptBy(TIES, 1)).toEqual(['ben', 'cat']);
    expect(keptBy(BEST_KNOWN, true)).toEqual(['ada']);
  });
});
