import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { ItemProps, Key } from '@codaco/fresco-ui/collection/types';
import type { NodeDefinition } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageMetadataContext } from '../../../contexts/StageMetadataContext';
import type { ProtocolPayload } from '../../../contract/types';
import protocol from '../../../store/modules/protocol';
import session, { type SessionState } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type {
  BeforeNextFunction,
  BeforeNextResult,
  RegisterBeforeNext,
  StageProps,
} from '../../../types';
import { navigateAsShell } from '../../__tests__/navigateAsShell';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import OneToManyDyadCensus from '../OneToManyDyadCensus';

// The real list draws its items through a virtualised collection that lays
// out nothing under jsdom, so this draws each listed person directly, as an
// option that a press selects or deselects, as the collection does.
vi.mock('../../../components/NodeList', () => ({
  default: ({
    items,
    renderItem,
    selectedKeys,
    onSelectionChange,
    'aria-labelledby': ariaLabelledBy,
  }: {
    'items': NcNode[];
    'renderItem': (node: NcNode, itemProps: ItemProps) => ReactNode;
    'selectedKeys'?: ReadonlySet<Key>;
    'onSelectionChange'?: (keys: Set<Key>) => void;
    'aria-labelledby'?: string;
  }) => {
    const toggle = (key: string) => () => {
      const next = new Set(selectedKeys);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      onSelectionChange?.(next);
    };
    return (
      <div data-testid="targets" aria-labelledby={ariaLabelledBy}>
        {items.map((item) => (
          <div key={item._uid}>
            {renderItem(item, {
              'ref': () => undefined,
              'role': 'option',
              'aria-selected': selectedKeys?.has(item._uid) ?? false,
              'onClick': toggle(item._uid),
            })}
          </div>
        ))}
      </div>
    );
  },
}));

// jsdom has neither observer, nor matchMedia; the stage uses them to join the
// focal node to the list and to size it by the width of the screen.
class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterAll(() => {
  vi.unstubAllGlobals();
});

const PERSON = testTypeId('person');
const VENUE = testTypeId('venue');
const EDGE_TYPE = testTypeId('visits');
const NAME_VAR = testVariableId('name');
const VENUE_NAME_VAR = testVariableId('venue name');

type Prompt = StageProps<'OneToManyDyadCensus'>['stage']['prompts'][number];

const stageWith = ({
  types = [PERSON],
  removeAfterConsideration = false,
  prompt = {},
}: {
  types?: string[];
  removeAfterConsideration?: boolean;
  prompt?: Partial<Prompt>;
}): StageProps<'OneToManyDyadCensus'>['stage'] => ({
  id: testId('otm1'),
  type: 'OneToManyDyadCensus',
  label: { en: 'One to Many' },
  prompts: [
    {
      id: testId('p1'),
      text: { en: 'Prompt one' },
      createEdge: EDGE_TYPE,
      focalTypes: types,
      listedTypes: types,
      ...(removeAfterConsideration && { removeAfterConsideration }),
      ...prompt,
    },
  ],
});

const codebookWith = (
  edgeRules: Record<string, unknown> = {},
): ProtocolPayload['codebook'] => ({
  node: {
    [PERSON]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: { [NAME_VAR]: { name: 'name', type: 'text' } },
    }),
    [VENUE]: withDefaultNodeLabel<Omit<NodeDefinition, 'label'>>({
      name: 'Venue',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: { [VENUE_NAME_VAR]: { name: 'name', type: 'text' } },
    }),
  },
  edge: {
    [EDGE_TYPE]: {
      name: 'Visits',
      color: 'edge-color-seq-1',
      variables: {},
      directed: true,
      ...edgeRules,
    },
  },
  ego: { variables: {} },
});

const PERSON_TO_VENUE = {
  endpointRules: [{ sourceType: PERSON, targetType: VENUE }],
};

const person = (id: string, name: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: PERSON,
  [entityAttributesProperty]: { [NAME_VAR]: name },
});
const venue = (id: string, name: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: VENUE,
  [entityAttributesProperty]: { [VENUE_NAME_VAR]: name },
});
const alice = person('n1', 'Alice');
const bob = person('n2', 'Bob');
const carol = person('n3', 'Carol');
const cafe = venue('v1', 'Cafe');

const edge = (from: string, to: string): NcEdge => ({
  [entityPrimaryKeyProperty]: `${from}-${to}`,
  type: EDGE_TYPE,
  from,
  to,
  [entityAttributesProperty]: {},
});

function renderInterface({
  stage,
  codebook = codebookWith(),
  nodes = [alice, bob],
  edges = [],
}: {
  stage: StageProps<'OneToManyDyadCensus'>['stage'];
  codebook?: ProtocolPayload['codebook'];
  nodes?: NcNode[];
  edges?: NcEdge[];
}) {
  const sessionState: SessionState = {
    id: 's',
    startTime: '2024-01-01T00:00:00.000Z',
    finishTime: null,
    exportTime: null,
    lastUpdated: '2024-01-01T00:00:00.000Z',
    promptIndex: 0,
    network: {
      nodes,
      edges,
      ego: {
        [entityPrimaryKeyProperty]: 'ego',
        [entityAttributesProperty]: {},
      },
    },
  };
  const protocolPayload: ProtocolPayload = {
    id: 'p',
    hash: 'h',
    importedAt: '2024-01-01T00:00:00.000Z',
    assets: [],
    name: 'Test protocol',
    schemaVersion: 9,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook,
    stages: [stage],
  };
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: { session: sessionState, protocol: protocolPayload },
    middleware: (g) => g({ serializableCheck: false }),
  });

  const handlers = new Map<string, BeforeNextFunction>();
  const registerBeforeNext: RegisterBeforeNext = (
    keyOrFn: string | BeforeNextFunction | null,
    maybeFn?: BeforeNextFunction | null,
  ) => {
    const key = typeof keyOrFn === 'string' ? keyOrFn : '__default__';
    const fn = typeof keyOrFn === 'string' ? (maybeFn ?? null) : keyOrFn;
    if (fn === null) handlers.delete(key);
    else handlers.set(key, fn);
  };

  const { container, unmount } = render(
    <TestProtocolLocalization>
      <Provider store={store}>
        <TestInterviewAssets>
          <CurrentStepProvider currentStep={0} onStepChange={() => undefined}>
            <StageMetadataContext.Provider value={registerBeforeNext}>
              <OneToManyDyadCensus
                stage={stage}
                getNavigationHelpers={() => ({
                  moveForward: vi.fn(),
                  moveBackward: vi.fn(),
                })}
              />
            </StageMetadataContext.Provider>
          </CurrentStepProvider>
        </TestInterviewAssets>
      </Provider>
    </TestProtocolLocalization>,
  );

  const listItem = (name: string) =>
    container.querySelector(`[data-testid="targets"] [aria-label="${name}"]`);
  const listed = () =>
    [...container.querySelectorAll('[data-testid="targets"] [aria-label]')].map(
      (element) => element.getAttribute('aria-label'),
    );
  const focal = () =>
    [...container.querySelectorAll('[aria-label]')]
      .filter((element) => !element.closest('[data-testid="targets"]'))
      .map((element) => element.getAttribute('aria-label'))
      .find((label) => label !== null && listed().every((l) => l !== label));
  const forwards = async () => {
    const results: BeforeNextResult[] = [];
    await act(async () => {
      for (const fn of handlers.values()) {
        results.push(await fn('forwards', 'step'));
      }
    });
    return results;
  };
  const edgePairs = () =>
    store.getState().session.network.edges.map(({ from, to }) => [from, to]);
  const shell = (direction: 'forwards' | 'backwards') =>
    navigateAsShell(handlers.values(), store, stage.prompts.length, direction);

  return {
    store,
    listItem,
    listed,
    focal,
    forwards,
    edgePairs,
    shell,
    unmount,
  };
}

describe('OneToManyDyadCensus with a directed edge type', () => {
  it('focal-as-target selects and deselects the edge from the listed node to the focal node', async () => {
    const { listItem, edgePairs } = renderInterface({
      stage: stageWith({ prompt: { focalRole: 'target' } }),
      edges: [edge('n2', 'n1')],
    });
    // Alice is focal and the target; Bob is listed as the source.
    await waitFor(() =>
      expect(listItem('Bob')?.getAttribute('aria-selected')).toBe('true'),
    );

    fireEvent.click(listItem('Bob')!);
    await waitFor(() => expect(edgePairs()).toEqual([]));

    fireEvent.click(listItem('Bob')!);
    await waitFor(() => expect(edgePairs()).toEqual([['n2', 'n1']]));
  });

  it('names the list after the end of the edge its people are', async () => {
    // The list's name, and the language it is marked with, from the
    // element that names it.
    const listName = () => {
      const list = screen.getByTestId('targets');
      const naming = document.getElementById(
        list.getAttribute('aria-labelledby') ?? '',
      );
      return [naming?.textContent, naming?.getAttribute('lang')];
    };

    const asSources = renderInterface({
      stage: stageWith({ prompt: { focalRole: 'target' } }),
    });
    await waitFor(() => expect(asSources.listed()).toEqual(['Bob']));
    expect(listName()).toEqual(['Source nodes', 'en']);
    asSources.unmount();

    const asTargets = renderInterface({ stage: stageWith({}) });
    await waitFor(() => expect(asTargets.listed()).toEqual(['Bob']));
    expect(listName()).toEqual(['Target nodes', 'en']);
  });

  it('deselecting removes only the asked direction of a reciprocal pair', async () => {
    const { listItem, edgePairs } = renderInterface({
      stage: stageWith({}),
      edges: [edge('n1', 'n2'), edge('n2', 'n1')],
    });
    await waitFor(() =>
      expect(listItem('Bob')?.getAttribute('aria-selected')).toBe('true'),
    );

    fireEvent.click(listItem('Bob')!);
    await waitFor(() => expect(edgePairs()).toEqual([['n2', 'n1']]));
  });

  it('never removes a node on a directed type whose focal nodes are all at the same end', async () => {
    // Each person is the source of the edges on their own turn, so a later
    // turn asks about the other direction of each pair.
    const { listed, focal, forwards } = renderInterface({
      stage: stageWith({ removeAfterConsideration: true }),
      nodes: [alice, bob, carol],
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(listed()).toEqual(['Bob', 'Carol']);

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(listed()).toEqual(['Alice', 'Carol']);

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Carol'));
    expect(listed()).toEqual(['Alice', 'Bob']);
    expect(await forwards()).toEqual([true]);
  });
});

// Edges go from a person to a venue only, and both types are focal and listed.
describe('OneToManyDyadCensus with a directed edge type allowed in one direction', () => {
  const stage = (prompt: Partial<Prompt> = {}) =>
    stageWith({ types: [PERSON, VENUE], prompt });

  it('puts every focal node at the source end on a prompt with no focal role', async () => {
    const { listed, focal, forwards, listItem, edgePairs } = renderInterface({
      stage: stage(),
      codebook: codebookWith(PERSON_TO_VENUE),
      nodes: [alice, cafe, bob],
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(listed()).toEqual(['Cafe']);
    expect(
      document.getElementById(
        screen.getByTestId('targets').getAttribute('aria-labelledby') ?? '',
      )?.textContent,
    ).toBe('Target nodes');
    fireEvent.click(listItem('Cafe')!);
    await waitFor(() => expect(edgePairs()).toEqual([['n1', 'v1']]));

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(listed()).toEqual(['Cafe']);
    // A venue cannot be the source of a visit, so the cafe gets no turn.
    expect(await forwards()).toEqual([true]);
  });

  it('puts every focal node at the target end on a prompt whose focal role is the target', async () => {
    const { listed, focal, forwards, listItem, edgePairs } = renderInterface({
      stage: stage({ focalRole: 'target' }),
      codebook: codebookWith(PERSON_TO_VENUE),
      nodes: [alice, cafe, bob],
    });
    // A person cannot be the target of a visit, so only the cafe gets a turn.
    await waitFor(() => expect(focal()).toBe('Cafe'));
    expect(listed()).toEqual(['Alice', 'Bob']);
    expect(
      document.getElementById(
        screen.getByTestId('targets').getAttribute('aria-labelledby') ?? '',
      )?.textContent,
    ).toBe('Source nodes');
    fireEvent.click(listItem('Bob')!);
    await waitFor(() => expect(edgePairs()).toEqual([['n2', 'v1']]));
    expect(await forwards()).toEqual([true]);
  });

  it("shows an edge created on a person's turn as selected on the venue's turn of a later prompt", async () => {
    const twoPrompts: StageProps<'OneToManyDyadCensus'>['stage'] = {
      ...stage(),
      prompts: [
        {
          id: testId('p1'),
          text: { en: 'Question 1' },
          createEdge: EDGE_TYPE,
          focalTypes: [PERSON],
          listedTypes: [VENUE],
        },
        {
          id: testId('p2'),
          text: { en: 'Question 2' },
          createEdge: EDGE_TYPE,
          focalTypes: [VENUE],
          listedTypes: [PERSON],
          focalRole: 'target',
        },
      ],
    };
    const { focal, shell, listItem, edgePairs } = renderInterface({
      stage: twoPrompts,
      codebook: codebookWith(PERSON_TO_VENUE),
      nodes: [alice, cafe, bob],
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    fireEvent.click(listItem('Cafe')!);
    await waitFor(() => expect(edgePairs()).toEqual([['n1', 'v1']]));

    expect(await shell('forwards')).toEqual({ promptIndex: 0 });
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(await shell('forwards')).toEqual({ promptIndex: 1 });
    await waitFor(() => expect(screen.getByText('Question 2')).toBeTruthy());
    await waitFor(() => expect(focal()).toBe('Cafe'));
    expect(listItem('Alice')?.getAttribute('aria-selected')).toBe('true');
    expect(listItem('Bob')?.getAttribute('aria-selected')).toBe('false');

    // Deselecting it on the venue's turn removes the same edge.
    fireEvent.click(listItem('Alice')!);
    await waitFor(() => expect(edgePairs()).toEqual([]));
  });
});

// People may know each other, and may visit venues; nobody has named a venue,
// so a prompt about visits has nothing to ask.
describe('OneToManyDyadCensus with a prompt that has nothing to ask', () => {
  const KNOWS = testTypeId('knows');
  const visitsOnly = codebookWith(PERSON_TO_VENUE);
  const knowsAndVisits: ProtocolPayload['codebook'] = {
    ...visitsOnly,
    edge: {
      ...visitsOnly.edge,
      [KNOWS]: { name: 'Knows', color: 'edge-color-seq-2', variables: {} },
    },
  };
  const censusStage = (
    edgeTypes: string[],
  ): StageProps<'OneToManyDyadCensus'>['stage'] => ({
    ...stageWith({ types: [PERSON, VENUE] }),
    prompts: edgeTypes.map((createEdge, index) => ({
      id: testId(`p${index + 1}`),
      text: { en: `Question ${index + 1}` },
      createEdge,
      focalTypes: [PERSON, VENUE],
      listedTypes: [PERSON, VENUE],
    })),
  });

  it('passes a prompt with nothing to ask in both directions', async () => {
    const { focal, shell } = renderInterface({
      stage: censusStage([KNOWS, EDGE_TYPE, KNOWS]),
      codebook: knowsAndVisits,
      nodes: [alice, bob, carol],
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(screen.getByText('Question 1')).toBeTruthy();

    expect(await shell('forwards')).toEqual({ promptIndex: 0 });
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(await shell('forwards')).toEqual({ promptIndex: 0 });
    await waitFor(() => expect(focal()).toBe('Carol'));
    expect(await shell('forwards')).toEqual({ promptIndex: 2 });
    await waitFor(() => expect(screen.getByText('Question 3')).toBeTruthy());
    await waitFor(() => expect(focal()).toBe('Alice'));

    // Back from the first focal node of Question 3 is the last of Question 1.
    expect(await shell('backwards')).toEqual({ promptIndex: 0 });
    await waitFor(() => expect(screen.getByText('Question 1')).toBeTruthy());
    await waitFor(() => expect(focal()).toBe('Carol'));

    expect(await shell('forwards')).toEqual({ promptIndex: 2 });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(await shell('forwards')).toEqual({ promptIndex: 2 });
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(await shell('forwards')).toEqual({ promptIndex: 2 });
    await waitFor(() => expect(focal()).toBe('Carol'));
    expect(await shell('forwards')).toBe('left the stage');
  });

  it('opens on the first prompt that has something to ask', async () => {
    const { store, focal, shell } = renderInterface({
      stage: censusStage([EDGE_TYPE, KNOWS]),
      codebook: knowsAndVisits,
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(store.getState().session.promptIndex).toBe(1);
    expect(screen.getByText('Question 2')).toBeTruthy();

    // Nothing before it has anything to ask either.
    expect(await shell('backwards')).toBe('left the stage');
  });

  it("lists each type's nodes in the order of the prompt's node type rule", async () => {
    const { focal, listed } = renderInterface({
      stage: {
        ...censusStage([KNOWS]),
        prompts: [
          {
            id: testId('p1'),
            text: { en: 'Question 1' },
            createEdge: KNOWS,
            focalTypes: [PERSON, VENUE],
            listedTypes: [PERSON, VENUE],
            binSortOrder: [
              {
                id: testId('sort-by-type'),
                property: '@type',
                order: [VENUE, PERSON],
              },
            ],
          },
        ],
      },
      codebook: knowsAndVisits,
      nodes: [alice, bob, cafe],
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(listed()).toEqual(['Cafe', 'Bob']);
  });

  it('leaves the stage when no later prompt has anything to ask', async () => {
    const { focal, shell } = renderInterface({
      stage: censusStage([KNOWS, EDGE_TYPE, EDGE_TYPE]),
      codebook: knowsAndVisits,
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(await shell('forwards')).toEqual({ promptIndex: 0 });
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(await shell('forwards')).toBe('left the stage');
  });
});

describe('OneToManyDyadCensus with focal node types', () => {
  it('gives only nodes of the focal types a turn as the focal node', async () => {
    const { listed, focal, forwards } = renderInterface({
      stage: stageWith({
        types: [VENUE, PERSON],
        prompt: { focalTypes: [PERSON] },
      }),
      nodes: [alice, cafe, bob],
    });
    // The venue comes first, and could be asked about the people, but it is
    // not focal on this prompt. It is still listed for each person.
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(listed()).toEqual(['Cafe', 'Bob']);

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(listed()).toEqual(['Cafe', 'Alice']);
    expect(await forwards()).toEqual([true]);
  });

  it('gives a turn to the nodes of every focal type', async () => {
    const { focal, forwards } = renderInterface({
      stage: stageWith({
        types: [VENUE, PERSON],
        prompt: { focalTypes: [VENUE, PERSON] },
      }),
      nodes: [alice, cafe],
    });
    await waitFor(() => expect(focal()).toBe('Cafe'));
    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(await forwards()).toEqual([true]);
  });

  it('passes a prompt whose focal types have no nodes', async () => {
    const stage = stageWith({ types: [PERSON, VENUE] });
    const { store, focal } = renderInterface({
      stage: {
        ...stage,
        prompts: [
          {
            id: testId('p1'),
            text: { en: 'Question 1' },
            createEdge: EDGE_TYPE,
            focalTypes: [VENUE],
            listedTypes: [PERSON, VENUE],
          },
          {
            id: testId('p2'),
            text: { en: 'Question 2' },
            createEdge: EDGE_TYPE,
            focalTypes: [PERSON, VENUE],
            listedTypes: [PERSON, VENUE],
          },
        ],
      },
      nodes: [alice, bob],
    });
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(store.getState().session.promptIndex).toBe(1);
    expect(screen.getByText('Question 2')).toBeTruthy();
  });
});

describe('OneToManyDyadCensus with listed node types', () => {
  it('lists only nodes of the listed types', async () => {
    const { listed, focal, forwards } = renderInterface({
      stage: stageWith({
        types: [VENUE, PERSON],
        prompt: { focalTypes: [PERSON], listedTypes: [VENUE] },
      }),
      nodes: [alice, cafe, bob],
    });
    // The edge type allows a person to visit a person, but only venues are
    // listed on this prompt.
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(listed()).toEqual(['Cafe']);

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(listed()).toEqual(['Cafe']);
    expect(await forwards()).toEqual([true]);
  });
});

describe('OneToManyDyadCensus with focal node types and removeAfterConsideration', () => {
  const park = venue('v2', 'Park');
  const undirectedWith = (
    endpointRules: { sourceType: string; targetType: string }[],
  ): ProtocolPayload['codebook'] => ({
    ...codebookWith(),
    edge: {
      [EDGE_TYPE]: {
        name: 'Visits',
        color: 'edge-color-seq-1',
        variables: {},
        endpointRules,
      },
    },
  });

  it('still lists a node that comes earlier but never takes a turn', async () => {
    const { listed, focal, forwards } = renderInterface({
      stage: stageWith({
        types: [VENUE, PERSON],
        removeAfterConsideration: true,
        prompt: { focalTypes: [PERSON] },
      }),
      codebook: undirectedWith([
        { sourceType: PERSON, targetType: VENUE },
        { sourceType: PERSON, targetType: PERSON },
      ]),
      nodes: [alice, cafe, bob],
    });
    // The venue comes first but is not focal, so nobody has been asked
    // about it yet.
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(listed()).toEqual(['Cafe', 'Bob']);

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Bob'));
    // Alice has been considered with Bob on her own turn.
    expect(listed()).toEqual(['Cafe']);
    expect(await forwards()).toEqual([true]);
  });

  it('gives a turn to each focal node whose partners all come earlier but never take a turn', async () => {
    const { listed, focal, forwards } = renderInterface({
      stage: stageWith({
        types: [PERSON, VENUE],
        removeAfterConsideration: true,
        prompt: { focalTypes: [VENUE] },
      }),
      codebook: undirectedWith([{ sourceType: PERSON, targetType: VENUE }]),
      nodes: [alice, cafe, bob, park],
    });
    await waitFor(() => expect(focal()).toBe('Cafe'));
    expect(listed()).toEqual(['Alice', 'Bob']);

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Park'));
    expect(listed()).toEqual(['Alice', 'Bob']);
    expect(await forwards()).toEqual([true]);
  });
});
