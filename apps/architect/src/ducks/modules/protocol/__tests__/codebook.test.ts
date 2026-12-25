import { configureStore } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder/testing/testId';
import {
  asEntityAttributeReference,
  type Codebook,
  type CurrentProtocol,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { attributeName } from '@codaco/protocol-validation/testing';
import { makeGetEntityWithUsage } from '~/components/Codebook/helpers';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';
import { developmentProtocol } from '~/templates/development-protocol';

import reducer, { deleteLayout, deleteTypeAsync } from '../codebook';

const PERSON = testTypeId('person');
describe('deleteTypeAsync', () => {
  it('deleteTypeAsync refuses a node type that a Composer node entry names', async () => {
    const SPARE = testTypeId('spare');
    const SPARE_NAME = testVariableId('spare_name');
    const base = structuredClone(developmentProtocol);
    const [layoutId] = Object.keys(base.codebook.layouts ?? {});
    const protocol: CurrentProtocol = {
      ...base,
      codebook: {
        ...base.codebook,
        node: {
          ...base.codebook.node,
          [SPARE]: {
            name: 'Spare',
            color: 'node-color-seq-1',
            ...defaultNodeLabel(englishNodeLabelWording()),
            shape: { default: 'circle' },
            variables: { [SPARE_NAME]: { name: 'name', type: 'text' } },
          },
        },
      },
      stages: [
        {
          id: testId('composer'),
          type: 'NetworkComposer',
          label: 'Network',
          layout: layoutId ?? '',
          background: { concentricCircles: 4 },
          nodes: [
            {
              id: testId('spare-entry'),
              subject: { entity: 'node', type: SPARE },
              label: { 'en-US': 'Add a spare' },
              quickAdd: asEntityAttributeReference(SPARE_NAME),
            },
          ],
        },
      ],
    };
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefault) =>
        getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    store.dispatch(protocolActions.setActiveProtocol(protocol));

    await expect(
      store.dispatch(deleteTypeAsync({ entity: 'node', type: SPARE })).unwrap(),
    ).rejects.toThrow(/in use/i);
    expect(getProtocol(store.getState())?.codebook.node?.[SPARE]).toBeDefined();
  });
});

// A function that a filter compares can read what belongs to any type, so a
// stage of one type can use another type that it does not name.
describe('a type that only a function in a filter reads', () => {
  const COLLEAGUE = testTypeId('colleague');
  const KNOWS = testTypeId('knows');
  const NAME = testVariableId('name');
  const DEPARTMENT = testVariableId('department');
  const DURATION = testVariableId('duration');
  const LAYOUT = testVariableId('layout');
  const YEARS = testId('years');
  const UNIT = testId('unit');
  const FUNCTION = testId('function');

  type Stage = CurrentProtocol['stages'][number];
  type Compared = Readonly<{
    use: NonNullable<Stage['functions']>[string];
    operator: 'GREATER_THAN' | 'EXACTLY';
    value: number | string;
  }>;

  /** A stage of people, whose filter compares what a function gives. */
  const stageComparing = ({ use, ...compared }: Compared): Stage => ({
    id: testId('reader'),
    type: 'Sociogram',
    label: 'Reader',
    subject: { entity: 'node', types: [PERSON] },
    layout: LAYOUT,
    background: { concentricCircles: 4 },
    functions: { [FUNCTION]: use },
    prompts: [{ id: testId('prompt'), text: { 'en-US': 'Place them' } }],
    filter: {
      rules: [
        {
          type: 'function',
          id: testId('rule'),
          options: { function: FUNCTION, ...compared },
        },
      ],
    },
  });

  const nodeType = (name: string, variables: Record<string, string>) => ({
    name,
    color: 'node-color-seq-1' as const,
    ...defaultNodeLabel(englishNodeLabelWording()),
    shape: { default: 'circle' as const },
    variables: Object.fromEntries(
      Object.entries(variables).map(([id, variable]) => [
        id,
        { name: variable, type: 'text' as const },
      ]),
    ),
  });

  const storeWith = (stages: Stage[]) => {
    const store = configureStore({
      reducer: rootReducer,
      middleware: (getDefault) =>
        getDefault({ serializableCheck: false, immutableCheck: false }),
    });
    store.dispatch(
      protocolActions.setActiveProtocol({
        ...structuredClone(developmentProtocol),
        codebook: {
          layouts: { [LAYOUT]: { name: 'layout' } },
          node: {
            [PERSON]: nodeType('Person', { [NAME]: 'name' }),
            [COLLEAGUE]: {
              ...nodeType('Colleague', { [DEPARTMENT]: 'department' }),
              label: { 'en-US': `{${attributeName('node', DEPARTMENT)}}` },
              dynamicAttributes: {
                [UNIT]: {
                  name: 'unit',
                  type: 'text',
                  value: { value: attributeName('node', DEPARTMENT) },
                },
              },
            },
          },
          edge: {
            [KNOWS]: {
              name: 'Knows',
              color: 'edge-color-seq-1',
              variables: { [DURATION]: { name: 'duration', type: 'number' } },
              dynamicAttributes: {
                [YEARS]: {
                  name: 'years',
                  type: 'number',
                  value: { value: attributeName('edge', DURATION) },
                },
              },
            },
          },
        },
        stages,
      }),
    );
    return store;
  };

  const usageOf = (store: ReturnType<typeof storeWith>, type: string) =>
    makeGetEntityWithUsage()(store.getState())(type);

  // `collectEntityTypeUses` finds the uses, and its own test has every kind of
  // filter and of attribute.
  it.each<['node' | 'edge', string, Compared]>([
    [
      'node',
      COLLEAGUE,
      {
        use: {
          function: 'firstLetters',
          from: { value: attributeName('node', DEPARTMENT) },
          count: { number: 1 },
        },
        operator: 'EXACTLY',
        value: 'A',
      },
    ],
    [
      'edge',
      KNOWS,
      {
        use: {
          function: 'add',
          values: [{ value: attributeName('edge', DURATION) }, { number: 1 }],
        },
        operator: 'GREATER_THAN',
        value: 3,
      },
    ],
  ])(
    'cannot be deleted while the function reads an attribute of the %s type, and names the stage',
    async (entity, type, compared) => {
      const store = storeWith([stageComparing(compared)]);

      expect(usageOf(store, type)).toMatchObject({
        inUse: true,
        usage: [{ id: testId('reader'), label: 'Reader' }],
      });
      await expect(
        store.dispatch(deleteTypeAsync({ entity, type })).unwrap(),
      ).rejects.toThrow(/in use/i);
      expect(
        getProtocol(store.getState())?.codebook[entity]?.[type],
      ).toBeDefined();
    },
  );

  it.each([
    ['its own Label and dynamic attributes', 'node', COLLEAGUE],
    ['its own dynamic attributes', 'edge', KNOWS],
  ] as const)(
    'can be deleted when only %s read its attributes',
    async (_, entity, type) => {
      const store = storeWith([]);

      expect(usageOf(store, type)).toMatchObject({
        inUse: false,
        usage: [],
      });
      await store.dispatch(deleteTypeAsync({ entity, type })).unwrap();
      expect(
        getProtocol(store.getState())?.codebook[entity]?.[type],
      ).toBeUndefined();
    },
  );
});

describe('codebook.deleteLayout', () => {
  const MAP = testVariableId('map');
  const SPOT = testVariableId('spot');
  const PLACE = testTypeId('place');
  const nodeType = (
    name: string,
    rosterLayoutNames?: Record<string, string>,
  ): NonNullable<Codebook['node']>[string] => ({
    name,
    color: 'node-color-seq-1',
    ...defaultNodeLabel(englishNodeLabelWording()),
    shape: { default: 'circle' },
    ...(rosterLayoutNames === undefined ? {} : { rosterLayoutNames }),
  });

  it('removes the roster names that node types give the layout', () => {
    const next = reducer(
      {
        node: {
          [PERSON]: nodeType('Person', { Position: MAP }),
          [PLACE]: nodeType('Place', { Position: MAP, Spot: SPOT }),
        },
        layouts: { [MAP]: { name: 'map' }, [SPOT]: { name: 'spot' } },
      },
      deleteLayout({ layoutId: MAP }),
    );

    expect(next).toEqual({
      node: {
        [PERSON]: nodeType('Person'),
        [PLACE]: nodeType('Place', { Spot: SPOT }),
      },
      layouts: { [SPOT]: { name: 'spot' } },
    });
  });
});
