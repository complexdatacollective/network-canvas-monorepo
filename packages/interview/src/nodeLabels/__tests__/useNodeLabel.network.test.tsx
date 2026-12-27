import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Codebook,
  dynamicValueNameFor,
  getLocaleMetadata,
  type Label,
  type NodeDefinition,
} from '@codaco/protocol-validation';
import {
  conditionName,
  dynamicAttributeName,
  formOf,
  functionName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { createInitialNetwork } from '../../contract/network';
import type { InterviewPayload } from '../../contract/types';
import { TestProtocolLocalization } from '../../interfaces/__tests__/TestProtocolLocalization';
import {
  useNodeLabel,
  useNodeLabeller,
} from '../../interfaces/Anonymisation/useNodeLabel';
import {
  addEdge,
  addNode,
  deleteEdge,
  deleteNode,
} from '../../store/modules/session';
import { store as createStore } from '../../store/store';

const PLACE = testTypeId('place');
const ROAD = testTypeId('road');
const NEAR = testTypeId('near');
const FAR = testTypeId('far');
const NAME_VAR = testVariableId('nameVar');
const NOTE_VAR = testVariableId('note');

const NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: NAME_VAR,
});

const conditionId = (label: string) => testId(`condition ${label}`);

const place = (
  id: string,
  attributes: NcNode[typeof entityAttributesProperty],
  type = PLACE,
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: attributes,
  type,
});

const edge = (id: string, from: string, to: string, type = NEAR): NcEdge => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: {},
  type,
  from,
  to,
});

const variables = {
  [NAME_VAR]: { name: 'name', type: 'text' },
  [NOTE_VAR]: { name: 'note', type: 'text' },
} as const;

/**
 * A store whose place type has `own` over the starting Label (none: the
 * starting Label), and whose road type has the starting Label.
 */
function storeWith(
  own: Partial<NodeDefinition>,
  nodes: NcNode[],
  edges: NcEdge[] = [],
  interview?: Codebook['interview'],
) {
  const codebook: Codebook = {
    ...(interview && { interview }),
    node: {
      [PLACE]: { ...nodeTypeFixture({ name: 'Place', variables }), ...own },
      [ROAD]: nodeTypeFixture({ name: 'Road', variables }),
    },
    edge: {
      [NEAR]: { name: 'Near', color: 'edge-color-seq-1' },
      [FAR]: { name: 'Far', color: 'edge-color-seq-2' },
    },
  };
  const payload: InterviewPayload = {
    session: {
      id: 'session-1',
      startTime: '2026-01-01T00:00:00.000Z',
      finishTime: null,
      exportTime: null,
      lastUpdated: '2026-01-01T00:00:00.000Z',
      localeOptions: [getLocaleMetadata('en')],
      network: { ...createInitialNetwork(), nodes, edges },
    },
    protocol: {
      id: 'protocol-1',
      hash: 'hash',
      importedAt: '2026-01-01T00:00:00.000Z',
      name: 'Labels',
      schemaVersion: 9,
      localization: { defaultLocale: 'en', locales: ['en'] },
      assets: [],
      codebook,
      stages: [
        {
          id: testId('stage-1'),
          type: 'NameGenerator',
          label: 'Name generator',
          subject: { entity: 'node', types: [PLACE] },
          form: {
            title: { en: 'Add a place' },
            ...formOf([
              {
                id: testId('field-1'),
                variable: asEntityAttributeReference(NAME_VAR),
                prompt: { en: 'Name' },
              },
            ]),
          },
          prompts: [{ id: testId('prompt-1'), text: { en: 'Name a place' } }],
        },
      ],
    },
  };
  return createStore(payload, { onSync: () => Promise.resolve() });
}

type TestStore = ReturnType<typeof storeWith>;

const wrapperFor =
  (store: TestStore) =>
  ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <TestProtocolLocalization>{children}</TestProtocolLocalization>
    </Provider>
  );

/** Renders `node`'s label, counting the renders. */
function renderLabel(store: TestStore, node: NcNode) {
  let renders = 0;
  const rendered = renderHook(
    () => {
      renders += 1;
      return useNodeLabel(node);
    },
    { wrapper: wrapperFor(store) },
  );
  return { ...rendered, renders: () => renders };
}

const edgeRule = (id: string, options: Record<string, unknown>) => ({
  about: 'node' as const,
  rules: [{ type: 'edge' as const, id: testId(id), options }],
});

const EDGES = testId('function edges');

/**
 * A Label that marks a place with an edge with 🔗, and a place with an edge
 * of the near type with 📍, before its name.
 */
const CONNECTED_LABEL = {
  label: {
    en: `{${conditionName(conditionId('near'))}, select, true {📍 {${NAME}}} other {{${conditionName(conditionId('linked'))}, select, true {🔗 {${NAME}}} other {{${NAME}}}}}}`,
  } satisfies Label,
  functions: { [EDGES]: { function: 'numberOfEdges', about: 'node' } },
  conditions: {
    [conditionId('linked')]: {
      rules: [
        {
          type: 'function',
          id: testId('r1'),
          options: { function: EDGES, operator: 'GREATER_THAN', value: 0 },
        },
      ],
    },
    [conditionId('near')]: edgeRule('r2', { type: NEAR, operator: 'EXISTS' }),
  },
} as unknown as Partial<NodeDefinition>;

describe('a label that reads the order of the nodes', () => {
  it('numbers a node without a name among the nodes of its type', () => {
    const a = place('a', { [NAME_VAR]: 'Harbour' });
    const b = place('b', {});
    const road = place('r', {}, ROAD);
    const c = place('c', { [NOTE_VAR]: 'a note' });
    const store = storeWith({}, [a, road, b, c]);
    expect(renderLabel(store, b).result.current).toBe('Node 2');
    expect(renderLabel(store, c).result.current).toBe('Node 3');
    expect(renderLabel(store, road).result.current).toBe('Node 1');
  });

  it('numbers the nodes again when an earlier one is deleted, and redraws only those it renumbers', async () => {
    const a = place('a', {});
    const b = place('b', {});
    const c = place('c', {});
    const store = storeWith({}, [a, b, c]);
    const labelOfA = renderLabel(store, a);
    const labelOfC = renderLabel(store, c);
    expect(labelOfC.result.current).toBe('Node 3');
    const rendersOfA = labelOfA.renders();

    // A node of another type, and a node added after them, leave every
    // number as it was.
    await act(async () => {
      await store.dispatch(
        addNode({
          type: ROAD,
          modelData: { [entityPrimaryKeyProperty]: 'r' },
          currentStep: 0,
        }),
      );
      await store.dispatch(
        addNode({
          type: PLACE,
          modelData: { [entityPrimaryKeyProperty]: 'd' },
          currentStep: 0,
        }),
      );
    });
    expect(labelOfA.renders()).toBe(rendersOfA);

    act(() => {
      store.dispatch(deleteNode('b'));
    });
    expect(labelOfC.result.current).toBe('Node 2');
    expect(labelOfA.result.current).toBe('Node 1');
    expect(labelOfA.renders()).toBe(rendersOfA);
  });

  it('gives a node that is not in the network the number it is given', () => {
    const store = storeWith({}, []);
    const { result } = renderHook(
      () => useNodeLabel(place('new', {}), { nodeNumber: 4 }),
      { wrapper: wrapperFor(store) },
    );
    expect(result.current).toBe('Node 4');
  });
});

describe('a label that shows a number that the interview counts', () => {
  const ROADS = testId('dynamic roads');
  const NUMBER_OF_ROADS = testId('function number of roads');
  const roads = dynamicValueNameFor({
    kind: 'interviewDynamicAttribute',
    id: ROADS,
  });
  const interview: Codebook['interview'] = {
    functions: {
      [NUMBER_OF_ROADS]: { function: 'numberOfNodes', nodeType: ROAD },
    },
    dynamicAttributes: {
      [ROADS]: {
        name: 'roads',
        type: 'number',
        value: {
          value: functionName(NUMBER_OF_ROADS),
        },
      },
    },
  };
  const a = place('a', { [NAME_VAR]: 'Harbour' });
  const addNodeOfType = async (store: TestStore, type: string, id: string) =>
    act(async () => {
      await store.dispatch(
        addNode({
          type,
          modelData: { [entityPrimaryKeyProperty]: id },
          currentStep: 0,
        }),
      );
    });

  it('follows the number, and is not redrawn for a node that it does not count', async () => {
    const store = storeWith(
      { label: { en: `{${NAME}}, {${roads}} roads` } },
      [a],
      [],
      interview,
    );
    const label = renderLabel(store, a);
    expect(label.result.current).toBe('Harbour, 0 roads');
    const before = label.renders();

    await addNodeOfType(store, PLACE, 'b');
    expect(label.renders()).toBe(before);

    await addNodeOfType(store, ROAD, 'r');
    expect(label.result.current).toBe('Harbour, 1 roads');
  });

  it('follows the number in something that labels many nodes at once', async () => {
    const store = storeWith(
      { label: { en: `{${NAME}}, {${roads}} roads` } },
      [a],
      [],
      interview,
    );
    const { result } = renderHook(() => useNodeLabeller(() => undefined), {
      wrapper: wrapperFor(store),
    });
    expect(result.current(a)).toBe('Harbour, 0 roads');

    await addNodeOfType(store, ROAD, 'r');
    expect(result.current(a)).toBe('Harbour, 1 roads');
  });
});

describe('a label that follows how its node is connected', () => {
  const a = place('a', { [NAME_VAR]: 'A' });
  const b = place('b', { [NAME_VAR]: 'B' });
  const c = place('c', { [NAME_VAR]: 'C' });
  const d = place('d', { [NAME_VAR]: 'D' });

  it('shows whether it has any edge, and an edge of one type', () => {
    const store = storeWith(
      CONNECTED_LABEL,
      [a, b, c, d],
      [edge('1', 'a', 'b', FAR), edge('2', 'a', 'c', NEAR)],
    );
    expect(renderLabel(store, a).result.current).toBe('📍 A');
    expect(renderLabel(store, b).result.current).toBe('🔗 B');
    expect(renderLabel(store, d).result.current).toBe('D');
  });

  it('follows an edge added to the node, and is not redrawn for one added elsewhere', async () => {
    const store = storeWith(CONNECTED_LABEL, [a, b, c, d]);
    const labelOfA = renderLabel(store, a);
    const before = labelOfA.renders();
    await act(async () => {
      await store.dispatch(
        addEdge({ from: 'c', to: 'd', type: NEAR, currentStep: 0 }),
      );
    });
    expect(labelOfA.result.current).toBe('A');
    expect(labelOfA.renders()).toBe(before);

    await act(async () => {
      await store.dispatch(
        addEdge({ from: 'a', to: 'd', type: FAR, currentStep: 0 }),
      );
    });
    expect(labelOfA.result.current).toBe('🔗 A');
  });

  it('gives the same labels to something that labels many nodes at once', () => {
    const roadNode = place('r', {}, ROAD);
    const store = storeWith(
      CONNECTED_LABEL,
      [a, b, c, d, roadNode],
      [edge('1', 'a', 'b', FAR), edge('2', 'a', 'c', NEAR)],
    );
    const { result } = renderHook(() => useNodeLabeller(() => undefined), {
      wrapper: wrapperFor(store),
    });
    expect([a, b, c, d, roadNode].map((node) => result.current(node))).toEqual([
      '📍 A',
      '🔗 B',
      '📍 C',
      'D',
      'Node 1',
    ]);
  });
});

describe('a label that shows how many edges its node has', () => {
  const TIES = testId('dynamic ties');
  const NEAR_EDGES = testId('function near edges');
  const a = place('a', { [NAME_VAR]: 'A' });
  const b = place('b', { [NAME_VAR]: 'B' });
  const c = place('c', { [NAME_VAR]: 'C' });

  /** A place type that counts edges of the near type and of any type. */
  const counting = (label: string): Partial<NodeDefinition> => ({
    label: { en: label },
    functions: {
      [EDGES]: { function: 'numberOfEdges', about: 'node' },
      [NEAR_EDGES]: {
        function: 'numberOfEdges',
        about: 'node',
        edgeType: NEAR,
      },
    },
    dynamicAttributes: {
      [TIES]: {
        name: 'ties',
        type: 'number',
        value: { value: functionName(NEAR_EDGES) },
      },
    },
  });
  const join = (store: TestStore, from: string, to: string, type: string) =>
    act(async () => {
      await store.dispatch(addEdge({ from, to, type, currentStep: 0 }));
    });

  it.each([
    ['itself', `{${functionName(NEAR_EDGES)}}`],
    ['through a dynamic attribute', `{${dynamicAttributeName('node', TIES)}}`],
  ])(
    'follows the edges that it counts, and is not redrawn for any other: %s',
    async (_how, shown) => {
      const store = storeWith(counting(`{${NAME}} ${shown}`), [a, b, c]);
      const labelOfA = renderLabel(store, a);
      expect(labelOfA.result.current).toBe('A 0');

      const before = labelOfA.renders();
      await join(store, 'b', 'c', NEAR);
      await join(store, 'a', 'c', FAR);
      expect(labelOfA.renders()).toBe(before);

      await join(store, 'b', 'a', NEAR);
      expect(labelOfA.result.current).toBe('A 1');
    },
  );

  it('follows an edge that is deleted, and one of any type', () => {
    const store = storeWith(
      counting(`{${functionName(EDGES)}} {${functionName(NEAR_EDGES)}}`),
      [a, b, c],
      [edge('1', 'a', 'b', FAR), edge('2', 'c', 'a', NEAR)],
    );
    const labelOfA = renderLabel(store, a);
    expect(labelOfA.result.current).toBe('2 1');
    act(() => {
      store.dispatch(deleteEdge('1'));
    });
    expect(labelOfA.result.current).toBe('1 1');
    act(() => {
      store.dispatch(deleteEdge('2'));
    });
    expect(labelOfA.result.current).toBe('0 0');
  });
});
