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
  dynamicValueNameFor,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import { makeGetEntityWithUsage } from '~/components/Codebook/helpers';
import { actionCreators as protocolActions } from '~/ducks/modules/activeProtocol';
import { rootReducer } from '~/ducks/modules/root';
import { getEdgeIndex, getNodeIndex } from '~/selectors/indexes';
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

  const attribute = (role: 'node' | 'edge', variableId: string) =>
    dynamicValueNameFor({ kind: 'attribute', role, variableId });
  const sumOf = (value: string) => ({
    function: 'add' as const,
    values: [{ value }, { number: 1 }],
  });

  type Stage = CurrentProtocol['stages'][number];
  type Functions = NonNullable<Stage['functions']>;
  type Read = Readonly<{
    entity: 'node' | 'edge';
    type: string;
    use: Functions[string];
    compared: { operator: 'GREATER_THAN' | 'EXACTLY'; value: number | string };
  }>;

  const READS: Readonly<Record<string, Read>> = {
    'an attribute of an edge type': {
      entity: 'edge',
      type: KNOWS,
      use: sumOf(attribute('edge', DURATION)),
      compared: { operator: 'GREATER_THAN', value: 3 },
    },
    'a dynamic attribute of an edge type': {
      entity: 'edge',
      type: KNOWS,
      use: sumOf(
        dynamicValueNameFor({
          kind: 'dynamicAttribute',
          role: 'edge',
          id: YEARS,
        }),
      ),
      compared: { operator: 'GREATER_THAN', value: 3 },
    },
    'an attribute of another node type': {
      entity: 'node',
      type: COLLEAGUE,
      use: {
        function: 'firstLetters',
        from: { value: attribute('node', DEPARTMENT) },
        count: { number: 1 },
      },
      compared: { operator: 'EXACTLY', value: 'A' },
    },
    'a dynamic attribute of another node type': {
      entity: 'node',
      type: COLLEAGUE,
      use: {
        function: 'firstLetters',
        from: {
          value: dynamicValueNameFor({
            kind: 'dynamicAttribute',
            role: 'node',
            id: UNIT,
          }),
        },
        count: { number: 1 },
      },
      compared: { operator: 'EXACTLY', value: 'A' },
    },
  };

  const filterOf = ({ compared }: Read) => ({
    rules: [
      {
        type: 'function' as const,
        id: testId('rule'),
        options: { function: FUNCTION, ...compared },
      },
    ],
  });
  const about = { entity: 'node' as const, types: [PERSON] };

  const SITES: Readonly<Record<string, (read: Read) => Stage>> = {
    'a stage filter': (read) => ({
      id: testId('reader'),
      type: 'Sociogram',
      label: 'Reader',
      subject: about,
      layout: LAYOUT,
      background: { concentricCircles: 4 },
      functions: { [FUNCTION]: read.use },
      prompts: [{ id: testId('prompt'), text: { 'en-US': 'Place them' } }],
      filter: filterOf(read),
    }),
    'a side panel filter': (read) => ({
      id: testId('reader'),
      type: 'NameGeneratorQuickAdd',
      label: 'Reader',
      subject: about,
      quickAdd: asEntityAttributeReference(NAME),
      functions: { [FUNCTION]: read.use },
      prompts: [{ id: testId('prompt'), text: { 'en-US': 'Who?' } }],
      panels: [
        {
          id: testId('panel'),
          title: { 'en-US': 'People you named' },
          dataSource: 'existing',
          filter: filterOf(read),
        },
      ],
    }),
    'a preset filter': (read) => ({
      id: testId('reader'),
      type: 'Narrative',
      label: 'Reader',
      subject: about,
      background: { concentricCircles: 4 },
      functions: { [FUNCTION]: read.use },
      presets: [
        {
          id: testId('preset'),
          label: { 'en-US': 'Everyone' },
          layout: LAYOUT,
          filter: filterOf(read),
        },
      ],
    }),
  };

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
              label: { 'en-US': `{${attribute('node', DEPARTMENT)}}` },
              dynamicAttributes: {
                [UNIT]: {
                  name: 'unit',
                  type: 'text',
                  value: { value: attribute('node', DEPARTMENT) },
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
                  value: { value: attribute('edge', DURATION) },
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

  const usageOf = (
    store: ReturnType<typeof storeWith>,
    { entity, type }: Pick<Read, 'entity' | 'type'>,
  ) => {
    const state = store.getState();
    const index = entity === 'node' ? getNodeIndex(state) : getEdgeIndex(state);
    return makeGetEntityWithUsage(index, {})(state)(undefined, type);
  };

  it.each(
    Object.keys(SITES).flatMap((site) =>
      Object.entries(READS)
        // A side panel lists nodes, so its filter reads no edge.
        .filter(
          ([, { entity }]) =>
            site !== 'a side panel filter' || entity === 'node',
        )
        .map(([what]) => [what, site] as const),
    ),
  )(
    'cannot be deleted while %s is read in %s, and names the stage',
    async (what, site) => {
      const read = READS[what];
      const stage = read && SITES[site]?.(read);
      if (!read || !stage) throw new Error('no such case');
      const { entity, type } = read;
      const store = storeWith([stage]);

      expect(usageOf(store, read)).toMatchObject({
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

      expect(usageOf(store, { entity, type })).toMatchObject({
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
