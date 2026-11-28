import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import type { ItemProps } from '@codaco/fresco-ui/collection/types';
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
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import OneToManyDyadCensus from '../OneToManyDyadCensus';

// The real list draws its items through a virtualised collection that lays
// out nothing under jsdom, so this draws each listed person directly.
vi.mock('../../../components/NodeList', () => ({
  default: ({
    items,
    renderItem,
  }: {
    items: NcNode[];
    renderItem: (node: NcNode, itemProps: ItemProps) => ReactNode;
  }) => (
    <div data-testid="targets">
      {items.map((item) => (
        <div key={item._uid}>{renderItem(item, { ref: () => undefined })}</div>
      ))}
    </div>
  ),
}));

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
  subject: { entity: 'node', types },
  behaviours: { removeAfterConsideration },
  prompts: [
    {
      id: testId('p1'),
      text: { en: 'Prompt one' },
      createEdge: EDGE_TYPE,
      ...prompt,
    },
  ],
});

const codebookWith = (
  edgeRules: Record<string, unknown> = {},
): ProtocolPayload['codebook'] => ({
  node: {
    [PERSON]: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: { [NAME_VAR]: { name: 'name', type: 'text' } },
    },
    [VENUE]: {
      name: 'Venue',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: { [VENUE_NAME_VAR]: { name: 'name', type: 'text' } },
    },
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

  const { container } = render(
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

  return { listItem, listed, focal, forwards, edgePairs };
}

describe('OneToManyDyadCensus with a directed edge type', () => {
  it('focal-as-target selects and deselects the edge from the listed node to the focal node', async () => {
    const { listItem, edgePairs } = renderInterface({
      stage: stageWith({ prompt: { focalRole: 'target' } }),
      edges: [edge('n2', 'n1')],
    });
    // Alice is focal and the target; Bob is listed as the source.
    await waitFor(() =>
      expect(listItem('Bob')?.getAttribute('aria-pressed')).toBe('true'),
    );

    fireEvent.click(listItem('Bob')!);
    await waitFor(() => expect(edgePairs()).toEqual([]));

    fireEvent.click(listItem('Bob')!);
    await waitFor(() => expect(edgePairs()).toEqual([['n2', 'n1']]));
  });

  it('deselecting removes only the asked direction of a reciprocal pair', async () => {
    const { listItem, edgePairs } = renderInterface({
      stage: stageWith({}),
      edges: [edge('n1', 'n2'), edge('n2', 'n1')],
    });
    await waitFor(() =>
      expect(listItem('Bob')?.getAttribute('aria-pressed')).toBe('true'),
    );

    fireEvent.click(listItem('Bob')!);
    await waitFor(() => expect(edgePairs()).toEqual([['n2', 'n1']]));
  });

  it('with focalRole target the list holds only nodes the rules allow as sources of the focal node', async () => {
    const { listed, focal, forwards } = renderInterface({
      stage: stageWith({
        types: [VENUE, PERSON],
        prompt: { focalRole: 'target' },
      }),
      codebook: codebookWith(PERSON_TO_VENUE),
      nodes: [alice, cafe, bob],
    });
    await waitFor(() => expect(listed()).toEqual(['Alice', 'Bob']));
    expect(focal()).toBe('Cafe');
    // Nobody may be the source of an edge to a person, so neither person is
    // ever focal.
    expect(await forwards()).toEqual([true]);
  });

  it('a focal node with no valid partner is skipped', async () => {
    const { listed, focal, forwards } = renderInterface({
      stage: stageWith({ types: [VENUE, PERSON] }),
      codebook: codebookWith(PERSON_TO_VENUE),
      nodes: [alice, cafe, bob],
    });
    // The venue comes first but may not be the source of any edge.
    await waitFor(() => expect(focal()).toBe('Alice'));
    expect(listed()).toEqual(['Cafe']);

    expect(await forwards()).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() => expect(focal()).toBe('Bob'));
    expect(listed()).toEqual(['Cafe']);
    expect(await forwards()).toEqual([true]);
  });

  it('removeAfterConsideration is ignored on a directed prompt', async () => {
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
