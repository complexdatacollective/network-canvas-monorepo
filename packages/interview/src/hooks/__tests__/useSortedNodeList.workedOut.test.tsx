import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import { filter } from '@codaco/network-query';
import {
  asEntityAttributeReference,
  type Functions,
  migrateProtocol,
  type NodeDefinition,
  type SortRule,
  type Stage,
  type Variable,
} from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import {
  createEncryptionStore,
  NODE_TYPE,
} from '../../interfaces/Anonymisation/__tests__/encryptionFixtures';
import { getStageRuleReads } from '../../selectors/session';
import { addEdge, updateEgo } from '../../store/modules/session';
import useNodeTypeSortedList from '../useNodeTypeSortedList';
import useSortedNodeList, { useStepOrder } from '../useSortedNodeList';

const NAME = testVariableId('name');
const AGE = testVariableId('age');
const BORN = testVariableId('born');
const FACTOR = testVariableId('ego factor');

const FULL_NAME = testId('dynamic full name');
const YEARS = testId('dynamic years');
const BIRTHDAY = testId('dynamic birthday');
const ADULT = testId('dynamic adult');
const GROUP = testId('dynamic group');
const IS_ADULT = testId('condition adult');
const GROWN = testId('option grown');
const YOUNG = testId('option young');

const EXISTING_ORDER = testId('function existing order');
const INITIALS = testId('function initials');
const WEIGHTED = testId('function weighted age');
const EDGES = testId('function edges');
const KNOWS = testTypeId('knows');

const variables: Record<string, Variable> = {
  [NAME]: { name: 'name', type: 'text', component: 'Text' },
  [AGE]: { name: 'age', type: 'number', component: 'Number' },
  [BORN]: { name: 'born', type: 'datetime', component: 'DatePicker' },
};

/** A dynamic attribute of each type, most of which repeat an answer. */
const personType: Partial<NodeDefinition> = {
  conditions: {
    [IS_ADULT]: {
      about: 'node',
      rules: [
        {
          id: testId('rule adult'),
          type: 'node',
          options: {
            type: NODE_TYPE,
            attribute: asEntityAttributeReference(AGE),
            operator: 'GREATER_THAN_OR_EQUAL',
            value: 18,
          },
        },
      ],
    },
  },
  dynamicAttributes: {
    [FULL_NAME]: {
      name: 'full name',
      type: 'text',
      value: { value: attributeName('node', NAME) },
    },
    [YEARS]: {
      name: 'years',
      type: 'number',
      value: { value: attributeName('node', AGE) },
    },
    [BIRTHDAY]: {
      name: 'birthday',
      type: 'datetime',
      value: { value: attributeName('node', BORN) },
    },
    [ADULT]: { name: 'adult', type: 'boolean', conditionId: IS_ADULT },
    [GROUP]: {
      name: 'group',
      type: 'categorical',
      options: [
        { id: GROWN, label: { en: 'Grown' }, value: 'grown' },
        { id: YOUNG, label: { en: 'Young' }, value: 'young' },
      ],
      value: {
        cases: [
          {
            conditionId: IS_ADULT,
            when: 'met',
            value: { option: GROWN },
          },
        ],
        otherwise: { option: YOUNG },
      },
    },
  },
};

const functions: Functions = {
  [EXISTING_ORDER]: { function: 'existingOrder', about: 'node' },
  [INITIALS]: {
    function: 'initials',
    from: { value: attributeName('node', NAME) },
  },
  [EDGES]: { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
  // The age, or its negative where the participant's factor is -1.
  [WEIGHTED]: {
    function: 'multiply',
    values: [
      { value: attributeName('node', AGE) },
      { value: attributeName('ego', FACTOR) },
    ],
  },
};

const stageWith = (uses: Functions): Stage => ({
  id: testId('stage'),
  type: 'Information',
  label: 'Information',
  content: { en: 'Hello' },
  functions: uses,
});

const person = (
  id: string,
  attributes: Record<string, VariableValue> = {},
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: NODE_TYPE,
  [entityAttributesProperty]: attributes,
});

// The initials of Amir Kay come before those of Al Zed, but his name does not.
const unknown = person('unknown');
const zoe = person('zoe', {
  [NAME]: 'Zoe Ash',
  [AGE]: 9,
  [BORN]: '2017-01-01',
});
const al = person('al', { [NAME]: 'Al Zed', [AGE]: 40, [BORN]: '1986-01-01' });
const amir = person('amir', {
  [NAME]: 'Amir Kay',
  [AGE]: 20,
  [BORN]: '2006-01-01',
});
const people = [unknown, zoe, al, amir];

const ids = (nodes: readonly NcNode[] | undefined) =>
  nodes?.map((node) => node[entityPrimaryKeyProperty]);

const storeWith = (nodes: NcNode[] = people, uses: Functions = functions) =>
  createEncryptionStore(nodes, [stageWith(uses)], variables, {
    personType,
    edgeTypes: { [KNOWS]: { name: 'knows', color: 'edge-color-seq-1' } },
    ego: {
      variables: {
        [FACTOR]: { name: 'factor', type: 'number', component: 'Number' },
      },
    },
  });

type Store = ReturnType<typeof storeWith>;

const wrapperFor =
  (store: Store) =>
  ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <CurrentStepProvider>{children}</CurrentStepProvider>
    </Provider>
  );

const by = (
  property: string,
  how: { direction: 'asc' | 'desc' } | { order: string[] },
): SortRule => ({
  id: testId(`sort by ${property}`),
  property: asEntityAttributeReference(property),
  ...how,
});

const byFunction = (id: string, direction: 'asc' | 'desc') => ({
  id: testId(`sort by ${id}`),
  function: id,
  direction,
});

const sorted = (
  rules: SortRule[],
  nodes: NcNode[] = people,
  store: Store = storeWith(),
) =>
  ids(
    renderHook(() => useSortedNodeList(nodes, rules), {
      wrapper: wrapperFor(store),
    }).result.current,
  );

const answerFactor = (store: Store, factor: number) =>
  act(async () => {
    await store
      .dispatch(updateEgo({ set: { [FACTOR]: factor }, unset: [] }))
      .unwrap();
  });

describe('useSortedNodeList by a contextual attribute', () => {
  it.each(['nodeNumber', 'existingOrder'] as const)(
    'sorts by %s, counted in the whole network',
    (contextual) => {
      const byContextual = (direction: 'asc' | 'desc'): SortRule => ({
        id: testId(`sort by ${contextual}`),
        contextual,
        direction,
      });
      const shown = [amir, unknown, al];
      expect(sorted([byContextual('asc')], shown)).toEqual([
        'unknown',
        'al',
        'amir',
      ]);
      expect(sorted([byContextual('desc')], shown)).toEqual([
        'amir',
        'al',
        'unknown',
      ]);
    },
  );
});

describe('useSortedNodeList by a dynamic attribute', () => {
  it.each([
    ['text', FULL_NAME, ['al', 'amir', 'zoe'], ['zoe', 'amir', 'al']],
    ['number', YEARS, ['zoe', 'amir', 'al'], ['al', 'amir', 'zoe']],
    ['date', BIRTHDAY, ['al', 'amir', 'zoe'], ['zoe', 'amir', 'al']],
  ])(
    'sorts by a %s, with a node that has no value last',
    (_type, id, ascending, descending) => {
      expect(sorted([by(id, { direction: 'asc' })])).toEqual([
        ...ascending,
        'unknown',
      ]);
      expect(sorted([by(id, { direction: 'desc' })])).toEqual([
        ...descending,
        'unknown',
      ]);
    },
  );

  it('sorts by a Boolean, which every node has', () => {
    expect(sorted([by(ADULT, { direction: 'asc' })])).toEqual([
      'unknown',
      'zoe',
      'al',
      'amir',
    ]);
    expect(sorted([by(ADULT, { direction: 'desc' })])).toEqual([
      'al',
      'amir',
      'unknown',
      'zoe',
    ]);
  });

  it('sorts by the options of a categorical one, or by the order that the rule gives', () => {
    const grownFirst = ['al', 'amir', 'unknown', 'zoe'];
    expect(sorted([by(GROUP, { direction: 'asc' })])).toEqual(grownFirst);
    expect(sorted([by(GROUP, { order: ['grown', 'young'] })])).toEqual(
      grownFirst,
    );
    expect(sorted([by(GROUP, { order: ['young', 'grown'] })])).toEqual([
      'unknown',
      'zoe',
      'al',
      'amir',
    ]);
  });

  it('returns the nodes as they are stored', () => {
    const { result } = renderHook(
      () => useSortedNodeList(people, [by(YEARS, { direction: 'asc' })]),
      { wrapper: wrapperFor(storeWith()) },
    );
    expect(result.current[0]).toBe(zoe);
  });
});

describe('useSortedNodeList by a function', () => {
  it('sorts by its result', () => {
    expect(sorted([byFunction(INITIALS, 'asc')])).toEqual([
      'amir',
      'al',
      'zoe',
      'unknown',
    ]);
  });

  it('puts a list that a filter returned out of order into the existing order', () => {
    const store = storeWith();
    const ageIs = (value: number) => ({
      id: testId(`rule age ${value}`),
      type: 'node' as const,
      options: {
        type: NODE_TYPE,
        attribute: asEntityAttributeReference(AGE),
        operator: 'EXACTLY' as const,
        value,
      },
    });
    const { nodes } = filter(
      { join: 'OR', rules: [ageIs(20), ageIs(40), ageIs(9)] },
      getStageRuleReads(store.getState(), 0),
    )(store.getState().session.network);
    expect(ids(nodes)).toEqual(['amir', 'al', 'zoe']);

    expect(sorted([byFunction(EXISTING_ORDER, 'asc')], nodes, store)).toEqual([
      'zoe',
      'al',
      'amir',
    ]);
    expect(sorted([byFunction(EXISTING_ORDER, 'desc')], nodes, store)).toEqual([
      'amir',
      'al',
      'zoe',
    ]);
  });

  it('sorts again when an answer that it reads changes, though the nodes do not', async () => {
    const store = storeWith();
    await answerFactor(store, 1);
    const rules = [byFunction(WEIGHTED, 'asc')];
    const { result } = renderHook(() => useSortedNodeList(people, rules), {
      wrapper: wrapperFor(store),
    });
    expect(ids(result.current)).toEqual(['zoe', 'amir', 'al', 'unknown']);

    await answerFactor(store, -1);
    expect(ids(result.current)).toEqual(['al', 'amir', 'zoe', 'unknown']);
  });

  it('sorts again when an edge that it counts is added, though the nodes do not change', async () => {
    const store = storeWith();
    const rules = [byFunction(EDGES, 'desc')];
    const { result } = renderHook(() => useSortedNodeList(people, rules), {
      wrapper: wrapperFor(store),
    });
    // Everyone has no edges, so everyone ties.
    expect(ids(result.current)).toEqual(['unknown', 'zoe', 'al', 'amir']);

    for (const from of ['al', 'zoe']) {
      await act(async () => {
        await store.dispatch(
          addEdge({ from, to: 'amir', type: KNOWS, currentStep: 0 }),
        );
      });
    }
    expect(ids(result.current)).toEqual(['amir', 'zoe', 'al', 'unknown']);
  });

  it('does not sort a list again where no rule reads what changed', async () => {
    const store = storeWith();
    const rules = [by(AGE, { direction: 'asc' })];
    const { result } = renderHook(() => useSortedNodeList(people, rules), {
      wrapper: wrapperFor(store),
    });
    const before = result.current;
    await answerFactor(store, -1);
    expect(result.current).toBe(before);
  });

  it('keeps the order that a pass began with, and begins the next one anew', async () => {
    const store = storeWith();
    await answerFactor(store, 1);
    const rules = [byFunction(WEIGHTED, 'asc')];
    const { result, rerender } = renderHook(
      ({ pass }: { pass: number }) => useStepOrder(people, rules, pass),
      { wrapper: wrapperFor(store), initialProps: { pass: 0 } },
    );
    const first = ['zoe', 'amir', 'al', 'unknown'];
    expect(ids(result.current)).toEqual(first);

    await answerFactor(store, -1);
    expect(ids(result.current)).toEqual(first);

    rerender({ pass: 1 });
    expect(ids(result.current)).toEqual(['al', 'amir', 'zoe', 'unknown']);
  });
});

describe('a schema 8 sort rule by "*", after the migration', () => {
  /** The Sociogram of a schema 8 protocol whose prompt sorts by `*`. */
  const migratedSociogram = (direction: 'asc' | 'desc') => {
    const { stages } = migrateProtocol(
      {
        name: 'Order',
        schemaVersion: 8,
        codebook: {
          node: {
            [NODE_TYPE]: {
              name: 'Person',
              color: 'node-color-seq-1',
              shape: { default: 'circle' },
              variables: {
                [NAME]: { name: 'name', type: 'text', component: 'Text' },
                [BORN]: { name: 'layout', type: 'layout' },
              },
            },
          },
        },
        stages: [
          {
            id: 'sociogram',
            type: 'Sociogram',
            label: 'Sociogram',
            subject: { entity: 'node', type: NODE_TYPE },
            background: { concentricCircles: 3, skewedTowardCenter: true },
            prompts: [
              {
                id: 'prompt',
                text: 'Place the people',
                layout: { layoutVariable: BORN },
                sortOrder: [{ property: '*', direction }],
              },
            ],
          },
        ],
      },
      9,
    );
    const [stage] = stages;
    if (stage?.type !== 'Sociogram') throw new Error('No Sociogram');
    return stage;
  };

  it.each([
    ['asc', ['unknown', 'zoe', 'al', 'amir']],
    ['desc', ['amir', 'al', 'zoe', 'unknown']],
  ] as const)(
    'gives the nodes the order that it gave (%s)',
    (direction, expected) => {
      const stage = migratedSociogram(direction);
      const store = storeWith(people, stage.functions ?? {});
      const mixed = [al, unknown, amir, zoe];
      const { result } = renderHook(
        () =>
          useNodeTypeSortedList(mixed, stage.prompts[0]?.sortOrder, [
            NODE_TYPE,
          ]),
        { wrapper: wrapperFor(store) },
      );
      expect(ids(result.current)).toEqual(expected);
    },
  );
});
