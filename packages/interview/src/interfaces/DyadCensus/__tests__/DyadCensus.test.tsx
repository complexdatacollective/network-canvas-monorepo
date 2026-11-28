import { configureStore } from '@reduxjs/toolkit';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { MotionConfig } from 'motion/react';
import { type ReactNode } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
} from '@codaco/shared-consts';
import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import { testId, testTypeId } from '../../../__tests__/testIds';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageMetadataContext } from '../../../contexts/StageMetadataContext';
import protocol from '../../../store/modules/protocol';
import session, { updatePrompt } from '../../../store/modules/session';
import ui from '../../../store/modules/ui';
import type {
  BeforeNextFunction,
  BeforeNextResult,
  RegisterBeforeNext,
  StageProps,
} from '../../../types';
import { TestInterviewAssets } from '../../__tests__/TestInterviewAssets';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import DyadCensus from '../DyadCensus';

const NODE_TYPE = testTypeId('person');
const EDGE_TYPE = testTypeId('friend');

const twoPromptStage = {
  id: testId('dc1'),
  type: 'DyadCensus',
  label: { en: 'Dyad Census' },
  subject: { entity: 'node', types: [NODE_TYPE] },
  prompts: [
    {
      id: testId('p1'),
      text: { en: 'Are they friends (q1)?' },
      createEdge: EDGE_TYPE,
    },
    {
      id: testId('p2'),
      text: { en: 'Are they friends (q2)?' },
      createEdge: EDGE_TYPE,
    },
  ],
};

const onePromptStage = {
  id: testId('dc1'),
  type: 'DyadCensus',
  label: { en: 'Dyad Census' },
  subject: { entity: 'node', types: [NODE_TYPE] },
  prompts: [
    {
      id: testId('p1'),
      text: { en: 'Are they friends?' },
      createEdge: EDGE_TYPE,
    },
  ],
};

const codebook = {
  node: {
    [NODE_TYPE]: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {},
    },
  },
  edge: {
    [EDGE_TYPE]: {
      name: 'Friend',
      color: 'edge-color-seq-1',
      variables: {},
    },
  },
  ego: { variables: {} },
};

const directedCodebook = {
  ...codebook,
  edge: { [EDGE_TYPE]: { ...codebook.edge[EDGE_TYPE], directed: true } },
};

// The pair (n1, n2) joined by an edge drawn the other way, as an earlier
// Sociogram may have drawn it.
const reverseEdge: NcEdge = {
  [entityPrimaryKeyProperty]: 'e-n2-n1',
  type: EDGE_TYPE,
  from: 'n2',
  to: 'n1',
  [entityAttributesProperty]: {},
};

const VENUE_TYPE = testTypeId('venue');

// People may visit venues, and nothing else.
const visitsCodebook = {
  ...codebook,
  node: {
    ...codebook.node,
    [VENUE_TYPE]: {
      name: 'Venue',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: {},
    },
  },
  edge: {
    [EDGE_TYPE]: {
      ...codebook.edge[EDGE_TYPE],
      directed: true,
      endpointRules: [{ sourceType: NODE_TYPE, targetType: VENUE_TYPE }],
    },
  },
};

const twoTypeStage = {
  ...onePromptStage,
  subject: { entity: 'node', types: [NODE_TYPE, VENUE_TYPE] },
};

const forwardEdge: NcEdge = {
  [entityPrimaryKeyProperty]: 'e-n1-n2',
  type: EDGE_TYPE,
  from: 'n1',
  to: 'n2',
  [entityAttributesProperty]: {},
};

const makeNodes = () => [
  {
    [entityPrimaryKeyProperty]: 'n1',
    type: NODE_TYPE,
    [entityAttributesProperty]: {},
  },
  {
    [entityPrimaryKeyProperty]: 'n2',
    type: NODE_TYPE,
    [entityAttributesProperty]: {},
  },
];

function renderInterface(
  stage: typeof twoPromptStage | typeof onePromptStage,
  edges: NcEdge[] = [],
  skipAnimations = false,
  nodes = makeNodes(),
  stageCodebook: object = codebook,
) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes,
          edges,
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: stageCodebook,
        stages: [stage],
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  // Capture every registered beforeNext handler by key. The stage registers
  // two: 'stageValidation' (from useStageValidation) and a useId() key (from
  // useBeforeNext for navigation). The test needs the validation handler to
  // assert readiness, and the navigation handler to step through pairs.
  const handlers = new Map<string, BeforeNextFunction>();
  const registerBeforeNext: RegisterBeforeNext = (
    keyOrFn: string | BeforeNextFunction | null,
    maybeFn?: BeforeNextFunction | null,
  ) => {
    const key = typeof keyOrFn === 'string' ? keyOrFn : '__default__';
    const fn = typeof keyOrFn === 'string' ? (maybeFn ?? null) : keyOrFn;
    if (fn === null) {
      handlers.delete(key);
    } else {
      handlers.set(key, fn);
    }
  };

  const runValidation = async (
    direction: 'forwards' | 'backwards',
    intent: 'step' | 'jump' = 'step',
  ) => {
    let result: BeforeNextResult | undefined;
    await act(async () => {
      result = await handlers.get('stageValidation')?.(direction, intent);
    });
    return result;
  };

  const runNavigation = async (direction: 'forwards' | 'backwards') => {
    const results: BeforeNextResult[] = [];
    await act(async () => {
      for (const [key, fn] of handlers) {
        if (key === 'stageValidation') continue;
        results.push(await fn(direction, 'step'));
      }
    });
    return results;
  };

  const moveForward = vi.fn();
  const props: StageProps<'DyadCensus'> = {
    stage: stage as StageProps<'DyadCensus'>['stage'],
    getNavigationHelpers: () => ({ moveForward, moveBackward: vi.fn() }),
  };

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <TestProtocolLocalization>
        <Provider store={store}>
          <TestInterviewAssets>
            <MotionConfig reducedMotion="never" skipAnimations={skipAnimations}>
              <CurrentStepProvider
                currentStep={0}
                onStepChange={() => undefined}
              >
                <StageMetadataContext.Provider value={registerBeforeNext}>
                  {children}
                </StageMetadataContext.Provider>
              </CurrentStepProvider>
            </MotionConfig>
          </TestInterviewAssets>
        </Provider>
      </TestProtocolLocalization>
    );
  }

  render(<DyadCensus {...props} />, { wrapper: Wrapper });

  const waitForFirstPair = async () => {
    await waitFor(() =>
      expect(screen.getAllByRole('radio').length).toBeGreaterThan(0),
    );
  };

  const yesButton = () => screen.getByRole('radio', { name: 'Yes' });
  const noButton = () => screen.getByRole('radio', { name: 'No' });

  return {
    store,
    waitForFirstPair,
    runValidation,
    runNavigation,
    yesButton,
    noButton,
    moveForward,
  };
}

describe('DyadCensus interface', () => {
  it('pre-selects Yes for an undirected edge stored from the second node to the first', async () => {
    const { store, waitForFirstPair, yesButton } = renderInterface(
      onePromptStage,
      [reverseEdge],
    );
    await waitForFirstPair();
    await waitFor(() =>
      expect(yesButton().getAttribute('aria-checked')).toBe('true'),
    );

    fireEvent.click(yesButton());
    await waitFor(() =>
      expect(yesButton().getAttribute('aria-checked')).toBe('true'),
    );
    expect(store.getState().session.network.edges).toEqual([reverseEdge]);
  });

  it('does not pre-select for a directed type when only the reverse edge exists', async () => {
    const { waitForFirstPair, yesButton, noButton } = renderInterface(
      onePromptStage,
      [reverseEdge],
      false,
      makeNodes(),
      directedCodebook,
    );
    await waitForFirstPair();
    expect(yesButton().getAttribute('aria-checked')).toBe('false');
    expect(noButton().getAttribute('aria-checked')).toBe('false');
  });

  it('blocks stepping forwards on an unanswered pair but allows a direct jump', async () => {
    const { waitForFirstPair, runValidation } = renderInterface(onePromptStage);
    await waitForFirstPair();

    expect(await runValidation('forwards')).toBe(false);
    expect(await runValidation('forwards', 'jump')).toBe(true);
  });

  it('reflects a shared-graph edge on a later prompt but still requires a per-prompt answer', async () => {
    const { store, waitForFirstPair, runValidation, yesButton } =
      renderInterface(twoPromptStage);
    await waitForFirstPair();

    // Answer 'Yes' on prompt 0 for (n1, n2): creates the shared 'friend' edge.
    fireEvent.click(yesButton());
    await waitFor(() =>
      expect(store.getState().session.network.edges).toHaveLength(1),
    );

    // Move to prompt 1 (same pair, same createEdge) the way the orchestrator
    // does. The edge still exists on the shared graph.
    act(() => {
      store.dispatch(updatePrompt(1));
    });

    // (a) the network is the single source of truth: prompt 1 reflects the
    // shared edge by pre-selecting 'Yes'.
    await waitFor(() =>
      expect(yesButton().getAttribute('aria-checked')).toBe('true'),
    );

    // (b) but answered-state is scoped per prompt: prompt 1 has no per-prompt
    // record, so forward validation is still blocked until the participant
    // clicks through.
    expect(await runValidation('forwards')).toBe(false);
  });

  it('records a per-prompt negative answer in stage metadata', async () => {
    const { store, waitForFirstPair, noButton } =
      renderInterface(onePromptStage);
    await waitForFirstPair();

    fireEvent.click(noButton());

    await waitFor(() =>
      expect(store.getState().session.stageMetadata?.[0]).toBeTruthy(),
    );
    expect(store.getState().session.network.edges).toHaveLength(0);
    expect(store.getState().session.stageMetadata?.[0]).toContainEqual([
      0,
      'n1',
      'n2',
      false,
    ]);
  });

  it('does not append a duplicate edge when Yes is selected on an existing edge', async () => {
    const { store, waitForFirstPair, yesButton } =
      renderInterface(onePromptStage);
    await waitForFirstPair();

    fireEvent.click(yesButton());
    await waitFor(() =>
      expect(store.getState().session.network.edges).toHaveLength(1),
    );

    // Re-select 'Yes' (simulates a double-tap before auto-advance). This must
    // be a no-op on the shared graph: still exactly one 'friend' edge.
    fireEvent.click(yesButton());

    await act(async () => {
      await Promise.resolve();
    });

    expect(store.getState().session.network.edges).toHaveLength(1);
  });

  it('waits for the selection animation before advancing normally', async () => {
    await withAnimationsEnabled(async () => {
      const { waitForFirstPair, noButton, moveForward } =
        renderInterface(onePromptStage);
      await waitForFirstPair();

      fireEvent.click(noButton());

      expect(moveForward).not.toHaveBeenCalled();
      await waitFor(() => expect(moveForward).toHaveBeenCalledOnce());
    });
  });

  it('advances immediately when animations are disabled', async () => {
    const { waitForFirstPair, noButton, moveForward } = renderInterface(
      onePromptStage,
      [],
      true,
    );
    await waitForFirstPair();

    fireEvent.click(noButton());

    expect(moveForward).toHaveBeenCalledOnce();
  });

  it('opens on the first pair and leaves the stage going back from it', async () => {
    const { waitForFirstPair, runNavigation } = renderInterface(onePromptStage);
    await waitForFirstPair();

    expect(await runNavigation('backwards')).toEqual([true]);
  });

  it('shows nothing to answer and lets the participant move on when there are no pairs', async () => {
    const { runValidation, runNavigation } = renderInterface(
      twoPromptStage,
      [],
      false,
      [],
    );

    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(await runValidation('forwards')).toBe(true);
    // Skips the remaining prompts as well as this one.
    expect(await runNavigation('forwards')).toEqual(['FORCE']);
  });
});

describe('DyadCensus with a directed edge type', () => {
  const directed = (edges: NcEdge[] = []) =>
    renderInterface(onePromptStage, edges, true, makeNodes(), directedCodebook);

  it('asks each pair in both directions, back to back', async () => {
    const { waitForFirstPair, runNavigation, yesButton } = directed();
    await waitForFirstPair();
    expect(screen.getByText(/^From .+ to .+$/)).toBeTruthy();

    fireEvent.click(yesButton());
    expect(await runNavigation('forwards')).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() =>
      expect(yesButton().getAttribute('aria-checked')).toBe('false'),
    );
    fireEvent.click(yesButton());
    // The second direction was the last step.
    expect(await runNavigation('forwards')).toEqual([true]);
  });

  it("answering No to the second direction leaves the first direction's edge", async () => {
    const { store, waitForFirstPair, runNavigation, yesButton, noButton } =
      directed();
    await waitForFirstPair();

    fireEvent.click(yesButton());
    await runNavigation('forwards');
    await waitFor(() =>
      expect(noButton().getAttribute('aria-checked')).toBe('false'),
    );
    fireEvent.click(noButton());

    await waitFor(() =>
      expect(store.getState().session.stageMetadata?.[0]).toContainEqual([
        0,
        'n2',
        'n1',
        false,
      ]),
    );
    const edges = store.getState().session.network.edges;
    expect(edges.map(({ from, to }) => [from, to])).toEqual([['n1', 'n2']]);
    expect(store.getState().session.stageMetadata?.[0]).toContainEqual([
      0,
      'n1',
      'n2',
      true,
    ]);
  });

  it("going back from the second direction shows the first direction's own answer", async () => {
    const { store, waitForFirstPair, runNavigation, yesButton, noButton } =
      directed();
    await waitForFirstPair();

    fireEvent.click(noButton());
    await runNavigation('forwards');
    await waitFor(() =>
      expect(yesButton().getAttribute('aria-checked')).toBe('false'),
    );
    fireEvent.click(yesButton());

    expect(await runNavigation('backwards')).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() =>
      expect(noButton().getAttribute('aria-checked')).toBe('true'),
    );
    expect(yesButton().getAttribute('aria-checked')).toBe('false');
    // Each direction keeps its own record.
    expect(store.getState().session.stageMetadata?.[0]).toEqual([
      [0, 'n1', 'n2', false],
      [0, 'n2', 'n1', true],
    ]);
  });

  it('an existing direction shows as answered yes', async () => {
    const { waitForFirstPair, runNavigation, yesButton, noButton } = directed([
      forwardEdge,
    ]);
    await waitForFirstPair();
    expect(yesButton().getAttribute('aria-checked')).toBe('true');

    await runNavigation('forwards');
    await waitFor(() =>
      expect(yesButton().getAttribute('aria-checked')).toBe('false'),
    );
    expect(noButton().getAttribute('aria-checked')).toBe('false');
  });

  it('a direction the rules forbid is skipped', async () => {
    const nodes = [
      {
        [entityPrimaryKeyProperty]: 'v1',
        type: VENUE_TYPE,
        [entityAttributesProperty]: {},
      },
      {
        [entityPrimaryKeyProperty]: 'n1',
        type: NODE_TYPE,
        [entityAttributesProperty]: {},
      },
      {
        [entityPrimaryKeyProperty]: 'n2',
        type: NODE_TYPE,
        [entityAttributesProperty]: {},
      },
    ];
    const { store, waitForFirstPair, runNavigation, noButton } =
      renderInterface(twoTypeStage, [], true, nodes, visitsCodebook);
    await waitForFirstPair();

    // Only person to venue is asked: n1 to v1, then n2 to v1, and never a
    // venue to a person or a person to a person.
    fireEvent.click(noButton());
    expect(await runNavigation('forwards')).toEqual(['MOVED_WITHIN_STAGE']);
    await waitFor(() =>
      expect(noButton().getAttribute('aria-checked')).toBe('false'),
    );
    fireEvent.click(noButton());
    expect(await runNavigation('forwards')).toEqual([true]);
    expect(store.getState().session.stageMetadata?.[0]).toEqual([
      [0, 'n1', 'v1', false],
      [0, 'n2', 'v1', false],
    ]);
  });
});
