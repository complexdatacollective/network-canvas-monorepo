import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type NodeDefinition,
  getLocaleMetadata,
  type NodeTypeSortRule,
} from '@codaco/protocol-validation';
import {
  attributeName,
  functionName,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { createInitialNetwork } from '../../contract/network';
import type { InterviewPayload } from '../../contract/types';
import { store as createStore } from '../../store/store';
import createSorter from '../../utils/createSorter';
import useNodeTypeSortedList from '../useNodeTypeSortedList';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const COLOURS = testVariableId('colours');
const RANK = testVariableId('rank');
const TITLE = testVariableId('title');
const NEXT_AGE = testId('dynamic next age');
const AGE_PLUS_ONE = testId('function age plus one');
const EXISTING_ORDER = testId('function existing order');
const NODE_NUMBER = testId('function node number');

const option = (value: string | number) => ({
  id: testId(`option ${value}`),
  label: { en: String(value) },
  value,
});

const payloadWith = (nodes: NcNode[]): InterviewPayload => ({
  session: {
    id: 'session-1',
    startTime: '2026-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2026-01-01T00:00:00.000Z',
    localeOptions: [getLocaleMetadata('en')],
    network: { ...createInitialNetwork(), nodes },
  },
  protocol: {
    id: 'protocol-1',
    hash: 'hash',
    importedAt: '2026-01-01T00:00:00.000Z',
    name: 'Sorting protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    assets: [],
    codebook: {
      node: {
        [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [NAME]: { name: 'name', type: 'text', component: 'Text' },
            [AGE]: { name: 'age', type: 'number', component: 'Number' },
            [COLOURS]: {
              name: 'colours',
              type: 'categorical',
              component: 'CheckboxGroup',
              options: [option('red'), option('green'), option('blue')],
            },
            [RANK]: {
              name: 'rank',
              type: 'ordinal',
              component: 'LikertScale',
              options: [option(1), option(2), option(3)],
            },
          },
          functions: {
            [AGE_PLUS_ONE]: {
              function: 'add',
              values: [{ value: attributeName('node', AGE) }, { number: 1 }],
            },
          },
          dynamicAttributes: {
            [NEXT_AGE]: {
              name: 'next age',
              type: 'number',
              value: { value: functionName(AGE_PLUS_ONE) },
            },
          },
        }),
        [PLACE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
          name: 'Place',
          color: 'node-color-seq-2',
          shape: { default: 'square' },
          variables: {
            [TITLE]: { name: 'title', type: 'text', component: 'Text' },
          },
        }),
      },
    },
    stages: [
      {
        id: testId('stage'),
        type: 'Information',
        label: 'Information',
        content: { en: 'Hello' },
        functions: {
          [EXISTING_ORDER]: { function: 'existingOrder', about: 'node' },
          [NODE_NUMBER]: { function: 'nodeNumber', about: 'node' },
        },
      },
    ],
  },
});

const node = (
  id: string,
  type: string,
  attributes: Record<string, string | number | string[]>,
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type,
  [entityAttributesProperty]: attributes,
});

const rule = (
  type: string,
  property: string,
  direction: 'asc' | 'desc' = 'asc',
): NodeTypeSortRule => ({
  id: testId(`sort ${type} ${property}`),
  type,
  property: asEntityAttributeReference(property),
  direction,
});

const valueOrderRule = (
  type: string,
  property: string,
  order: (string | number)[],
): NodeTypeSortRule => ({
  id: testId(`order ${type} ${property}`),
  type,
  property: asEntityAttributeReference(property),
  order,
});

const nodeTypeRule = (order: string[]): NodeTypeSortRule => ({
  id: testId('sort by node type'),
  property: '@type',
  order,
});

const functionRule = (
  id: string,
  direction: 'asc' | 'desc',
): NodeTypeSortRule => ({
  id: testId(`sort by ${id}`),
  function: id,
  direction,
});

const ids = (nodes: readonly NcNode[]) =>
  nodes.map((each) => each[entityPrimaryKeyProperty]);

const nodes = [
  node('park', PLACE, { [TITLE]: 'Park' }),
  node('zoe', PERSON, { [NAME]: 'Zoe', [AGE]: 9 }),
  node('cafe', PLACE, { [TITLE]: 'Cafe' }),
  node('amir', PERSON, { [NAME]: 'Amir', [AGE]: 10 }),
];

/** The order in which `rules` put `list`, in an interview with `network`. */
const sorted = (
  rules: NodeTypeSortRule[] | undefined,
  list: NcNode[] = nodes,
  network: NcNode[] = list,
) => {
  const store = createStore(payloadWith(network), {
    onSync: () => Promise.resolve(),
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <CurrentStepProvider>{children}</CurrentStepProvider>
    </Provider>
  );
  return ids(
    renderHook(() => useNodeTypeSortedList(list, rules, [PERSON, PLACE]), {
      wrapper,
    }).result.current,
  );
};

describe('useNodeTypeSortedList by a contextual attribute', () => {
  const by = (
    contextual: 'nodeNumber' | 'existingOrder',
    direction: 'asc' | 'desc',
  ): NodeTypeSortRule => ({
    id: testId(`sort by ${contextual}`),
    contextual,
    direction,
  });

  it('puts the node types in the order that the rule gives', () => {
    expect(
      sorted([
        {
          id: testId('sort by contextual node type'),
          contextual: 'nodeType',
          order: [PERSON, PLACE],
        },
        rule(PERSON, NAME),
        rule(PLACE, TITLE),
      ]),
    ).toEqual(['amir', 'zoe', 'cafe', 'park']);
  });

  it('compares the nodes of every type by Existing order and by Node number', () => {
    const shown = nodes.toReversed();
    expect(sorted([by('existingOrder', 'asc')], shown, nodes)).toEqual([
      'park',
      'zoe',
      'cafe',
      'amir',
    ]);
    expect(sorted([by('existingOrder', 'desc')], shown, nodes)).toEqual([
      'amir',
      'cafe',
      'zoe',
      'park',
    ]);
    // Each node is numbered within its own type.
    expect(
      sorted(
        [by('nodeNumber', 'desc'), by('existingOrder', 'asc')],
        shown,
        nodes,
      ),
    ).toEqual(['cafe', 'amir', 'park', 'zoe']);
  });
});

describe('useNodeTypeSortedList', () => {
  it('applies the rules in list order, each breaking the ties the earlier ones leave', () => {
    // Both types arrive out of order, so each rule has to act.
    expect(
      sorted([
        nodeTypeRule([PLACE, PERSON]),
        rule(PERSON, NAME),
        rule(PLACE, TITLE),
      ]),
    ).toEqual(['cafe', 'park', 'amir', 'zoe']);
  });

  it("applies a type's later rules to break the ties its first rule leaves", () => {
    const people = [
      node('young-sam', PERSON, { [NAME]: 'Sam', [AGE]: 20 }),
      node('amir', PERSON, { [NAME]: 'Amir', [AGE]: 30 }),
      node('old-sam', PERSON, { [NAME]: 'Sam', [AGE]: 40 }),
    ];
    expect(
      sorted([rule(PERSON, NAME), rule(PERSON, AGE, 'desc')], people),
    ).toEqual(['amir', 'old-sam', 'young-sam']);
  });

  it('puts the nodes a rule about one type sorts before the nodes of every other type', () => {
    // The subject lists people first, but only places have a key for the
    // rule, in either direction.
    expect(sorted([rule(PLACE, TITLE)])).toEqual([
      'cafe',
      'park',
      'zoe',
      'amir',
    ]);
    expect(sorted([rule(PLACE, TITLE, 'desc')])).toEqual([
      'park',
      'cafe',
      'zoe',
      'amir',
    ]);
  });

  it('sorts every node by the existing order, whatever its type and its place in the list', () => {
    const list = nodes.toSorted((a, b) => a.type.localeCompare(b.type));
    expect(ids(list)).not.toEqual(ids(nodes));
    expect(sorted([functionRule(EXISTING_ORDER, 'desc')], list, nodes)).toEqual(
      ['amir', 'cafe', 'zoe', 'park'],
    );
    expect(sorted([functionRule(EXISTING_ORDER, 'asc')], list, nodes)).toEqual([
      'park',
      'zoe',
      'cafe',
      'amir',
    ]);
  });

  it('sorts the nodes of every type by a function, and leaves its ties to the next rule', () => {
    // Each type has a first and a second node.
    expect(
      sorted([
        functionRule(NODE_NUMBER, 'desc'),
        nodeTypeRule([PLACE, PERSON]),
      ]),
    ).toEqual(['cafe', 'amir', 'park', 'zoe']);
  });

  it('sorts only the nodes of its type by a dynamic attribute', () => {
    expect(sorted([rule(PERSON, NEXT_AGE, 'desc')])).toEqual([
      'amir',
      'zoe',
      'park',
      'cafe',
    ]);
  });

  it('puts the node types a node type rule leaves out after the ones it lists', () => {
    expect(sorted([nodeTypeRule([PLACE]), rule(PERSON, NAME)])).toEqual([
      'park',
      'cafe',
      'amir',
      'zoe',
    ]);
  });

  it('groups by subject order when no rule separates the nodes', () => {
    // People first, as the subject lists them; and with no rule for places
    // they keep the order they came in.
    expect(sorted([rule(PERSON, NAME)])).toEqual([
      'amir',
      'zoe',
      'park',
      'cafe',
    ]);
    expect(sorted(undefined)).toEqual(['zoe', 'amir', 'park', 'cafe']);
    expect(sorted([])).toEqual(['zoe', 'amir', 'park', 'cafe']);
  });

  it('orders a categorical attribute by the best-ranked value each node selected', () => {
    const people = [
      node('green', PERSON, { [COLOURS]: ['green'] }),
      node('red', PERSON, { [COLOURS]: ['red'] }),
      node('none', PERSON, {}),
      node('red-and-blue', PERSON, { [COLOURS]: ['red', 'blue'] }),
      node('cafe', PLACE, { [TITLE]: 'Cafe' }),
      node('empty', PERSON, { [COLOURS]: [] }),
      node('blue', PERSON, { [COLOURS]: ['blue'] }),
    ];
    // Green is not listed, so it sorts with the nodes that selected nothing,
    // in the order they came in, before nodes of other types.
    expect(
      sorted([valueOrderRule(PERSON, COLOURS, ['blue', 'red'])], people),
    ).toEqual([
      'red-and-blue',
      'blue',
      'red',
      'green',
      'none',
      'empty',
      'cafe',
    ]);
  });

  it('orders an ordinal attribute by the order of its values, compared as text', () => {
    const people = [
      node('two', PERSON, { [RANK]: 2 }),
      node('one', PERSON, { [RANK]: 1 }),
      node('missing', PERSON, {}),
      node('three', PERSON, { [RANK]: 3 }),
    ];
    // "1" in the order is the stored value 1.
    expect(sorted([valueOrderRule(PERSON, RANK, [3, '1'])], people)).toEqual([
      'three',
      'one',
      'two',
      'missing',
    ]);
  });

  it('a typed rule on a number variable sorts numerically', () => {
    const people = [
      node('ten', PERSON, { [AGE]: 10 }),
      node('nine', PERSON, { [AGE]: 9 }),
    ];
    // Compared as text, 10 comes before 9; the sorter compares numbers only
    // when it is told the variable is a number.
    expect(
      ids(
        createSorter<NcNode>([
          { property: [entityAttributesProperty, AGE], type: 'string' },
        ])(people),
      ),
    ).toEqual(['ten', 'nine']);
    expect(sorted([rule(PERSON, AGE)], people)).toEqual(['nine', 'ten']);
  });
});
