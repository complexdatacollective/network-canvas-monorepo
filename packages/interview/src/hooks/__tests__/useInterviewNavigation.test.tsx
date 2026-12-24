import { configureStore, type Middleware } from '@reduxjs/toolkit';
import { act, renderHook } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  type SkipLogic,
  type StageSubject,
} from '@codaco/protocol-validation';
import { entityAttributesProperty, type NcNode } from '@codaco/shared-consts';

import { testId, testTypeId, testVariableId } from '../../__tests__/testIds';
import { CurrentStepProvider } from '../../contexts/CurrentStepContext';
import { createSoundSpy } from '../../sounds/__tests__/soundSpy';
import { InteractionSoundsProvider } from '../../sounds/InteractionSounds';
import { createWritesInFlightMiddleware } from '../../store/middleware/writesInFlight';
import protocol from '../../store/modules/protocol';
import session, {
  deleteNode,
  updateEgo,
  updatePrompt,
} from '../../store/modules/session';
import ui from '../../store/modules/ui';
import { WritesInFlightProvider } from '../../store/WritesInFlightContext';
import useInterviewNavigation from '../useInterviewNavigation';

const AGREES = testVariableId('agrees');

type TestStage = {
  id: string;
  type: string;
  label: string;
  items: never[];
  skipLogic?: SkipLogic;
  prompts?: { id: string; text: string }[];
  subject?: StageSubject;
};

// `count` authored stages, followed by the finish stage every protocol ends
// at; its index is `count`.
const makeStages = (count: number): TestStage[] => [
  ...Array.from({ length: count }, (_, i) => ({
    id: `s${i}`,
    type: 'Information',
    label: `Stage ${i}`,
    items: [] as never[],
  })),
  { id: 'finish', type: 'FinishSession', label: 'Finish', items: [] },
];

const ALWAYS_SKIPPED = {
  action: 'SKIP' as const,
  filter: { join: 'AND' as const, rules: [] as never[] },
};

const skipTo = (destination: NonNullable<SkipLogic['destination']>) => ({
  ...ALWAYS_SKIPPED,
  destination,
});

const skipWhenDeclined = (
  destination: NonNullable<SkipLogic['destination']>,
): SkipLogic => ({
  action: 'SKIP',
  filter: {
    join: 'AND',
    rules: [
      {
        id: testId('does-not-agree'),
        type: 'ego',
        options: {
          attribute: asEntityAttributeReference(AGREES),
          operator: 'EXACTLY',
          value: false,
        },
      },
    ],
  },
  destination,
});

function makeStore(
  stages: TestStage[],
  extraMiddleware: Middleware[] = [],
  nodes: NcNode[] = [],
) {
  return configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes,
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        codebook: {
          node: {},
          edge: {},
          ego: {
            variables: {
              [AGREES]: { name: 'Agrees', type: 'boolean' },
            },
          },
        },
        stages,
      } as never,
    },
    middleware: (g) =>
      g({ serializableCheck: false }).concat(...extraMiddleware),
  });
}

function renderStatefulNavigation(
  stages: TestStage[],
  initialStep = 0,
  initialStageOverrideIndex?: number,
  reviewMode = false,
  nodes: NcNode[] = [],
) {
  const store = makeStore(stages, [], nodes);
  const onStepChange = vi.fn();

  // The host's own way to change the step, as browser Back or a link would.
  let hostSetStep: (step: number) => void = () => undefined;

  function Wrapper({ children }: { children: ReactNode }) {
    const [step, setStep] = useState(initialStep);
    hostSetStep = setStep;
    return (
      <Provider store={store}>
        <CurrentStepProvider
          currentStep={step}
          onStepChange={(nextStep, meta) => {
            onStepChange(nextStep, meta);
            setStep(nextStep);
          }}
        >
          {children}
        </CurrentStepProvider>
      </Provider>
    );
  }

  const { result } = renderHook(
    () => useInterviewNavigation(initialStageOverrideIndex, reviewMode),
    { wrapper: Wrapper },
  );
  /** The host moves to `step` itself, and the stage left finishes leaving. */
  const hostMovesTo = (step: number) => {
    act(() => hostSetStep(step));
    act(() => result.current.handleExitComplete());
  };
  return { result, onStepChange, store, hostMovesTo };
}

// Navigation in a store that tracks the session writes under way, as the
// interview's own store does.
function renderTrackingWrites(stages: TestStage[], initialStep = 0) {
  const { middleware, writesSettled, trackWrite } =
    createWritesInFlightMiddleware();
  const store = makeStore(stages, [middleware]);
  const onStepChange = vi.fn();

  function Wrapper({ children }: { children: ReactNode }) {
    const [step, setStep] = useState(initialStep);
    return (
      <Provider store={store}>
        <WritesInFlightProvider
          writesSettled={writesSettled}
          trackWrite={trackWrite}
        >
          <CurrentStepProvider
            currentStep={step}
            onStepChange={(nextStep, meta) => {
              onStepChange(nextStep, meta);
              setStep(nextStep);
            }}
          >
            {children}
          </CurrentStepProvider>
        </WritesInFlightProvider>
      </Provider>
    );
  }

  const { result } = renderHook(() => useInterviewNavigation(), {
    wrapper: Wrapper,
  });
  return { result, onStepChange, store };
}

function renderNavigation(
  stageCount: number,
  currentStep: number,
  reviewMode = false,
) {
  const store = configureStore({
    reducer: { session, protocol, ui },
    preloadedState: {
      session: {
        id: 's',
        promptIndex: 0,
        network: {
          nodes: [],
          edges: [],
          ego: { [entityAttributesProperty]: {} },
        },
      } as never,
      protocol: {
        id: 'p',
        hash: 'h',
        schemaVersion: 9,
        codebook: {
          node: {},
          edge: {},
          ego: {
            variables: {
              [AGREES]: { name: 'Agrees', type: 'boolean' },
            },
          },
        },
        stages: makeStages(stageCount),
      } as never,
    },
    middleware: (g) => g({ serializableCheck: false }),
  });

  const onStepChange = vi.fn();
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Provider store={store}>
        <CurrentStepProvider
          currentStep={currentStep}
          onStepChange={onStepChange}
        >
          {children}
        </CurrentStepProvider>
      </Provider>
    );
  }

  const { result } = renderHook(
    () => useInterviewNavigation(undefined, reviewMode),
    {
      wrapper: Wrapper,
    },
  );
  return { result, onStepChange, store };
}

describe('useInterviewNavigation step-change meta', () => {
  it('reports progress and the finish-inclusive total when advancing a stage', async () => {
    // Two authored stages and the finish stage ⇒ totalSteps is 3.
    const { result, onStepChange } = renderNavigation(2, 0);

    await act(async () => {
      await result.current.moveForward();
    });

    // Entering stage 1 (single-prompt): (1/3 + 1·1/3)·100 ≈ 66.67
    expect(onStepChange).toHaveBeenCalledWith(1, {
      progress: expect.closeTo(200 / 3),
      totalSteps: 3,
    });
  });

  it('reports 100% when advancing into the finish stage', async () => {
    // From the last protocol stage (index 1), forward lands on finish (index 2).
    const { result, onStepChange } = renderNavigation(2, 1);

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).toHaveBeenCalledWith(2, {
      progress: 100,
      totalSteps: 3,
    });
  });

  it('stops review mode at the final authored stage', async () => {
    const { result, onStepChange } = renderNavigation(2, 1, true);

    expect(result.current.disableMoveForward).toBe(true);

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('allows stage-local navigation on the final authored review stage', async () => {
    const { result, onStepChange } = renderNavigation(2, 1, true);
    const beforeNext = vi.fn(() => false);

    act(() => {
      result.current.registerBeforeNext(beforeNext);
    });

    expect(result.current.disableMoveForward).toBe(false);

    await act(async () => {
      await result.current.moveForward();
    });

    expect(beforeNext).toHaveBeenCalledWith('forwards', 'step');
    expect(onStepChange).not.toHaveBeenCalled();
  });
});

describe('useInterviewNavigation targeted skip routes', () => {
  it('advances directly to a configured later destination', async () => {
    const stages = makeStages(5);
    stages[1]!.skipLogic = skipTo({ type: 'stage', stageId: 's4' });
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).toHaveBeenLastCalledWith(4, expect.anything());
  });

  it('advances to the finish stage for a finish destination', async () => {
    const stages = makeStages(3);
    stages[1]!.skipLogic = skipTo({ type: 'finish' });
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).toHaveBeenLastCalledWith(3, {
      progress: 100,
      totalSteps: 4,
    });
  });

  it('continues past a destination that is itself hidden', async () => {
    const stages = makeStages(5);
    stages[1]!.skipLogic = skipTo({ type: 'stage', stageId: 's3' });
    stages[3]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).toHaveBeenLastCalledWith(4, expect.anything());
  });

  it('uses network changes saved by beforeNext when resolving the next screen', async () => {
    const stages = makeStages(3);
    stages[1]!.skipLogic = skipWhenDeclined({ type: 'finish' });
    const { result, onStepChange, store } = renderStatefulNavigation(stages, 0);

    act(() => {
      result.current.registerBeforeNext(async () => {
        await store.dispatch(
          updateEgo({ set: { [AGREES]: false }, unset: [] }),
        );
        return true;
      });
    });

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).toHaveBeenLastCalledWith(3, expect.anything());
  });

  it('keeps the current authored stage when a review edit changes its route to finish', async () => {
    const stages = makeStages(3);
    stages[0]!.skipLogic = skipWhenDeclined({ type: 'finish' });
    const { result, onStepChange, store } = renderStatefulNavigation(
      stages,
      0,
      undefined,
      true,
    );

    act(() => {
      result.current.registerBeforeNext(async () => {
        await store.dispatch(
          updateEgo({ set: { [AGREES]: false }, unset: [] }),
        );
        return true;
      });
    });

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).not.toHaveBeenCalled();
    expect(result.current.currentStep).toBe(0);
    expect(result.current.canRenderStage).toBe(true);
    expect(result.current.disableMoveForward).toBe(true);
  });

  it('goes backward when the host moves a review to an untargeted hidden stage', () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange, hostMovesTo } = renderStatefulNavigation(
      stages,
      0,
      undefined,
      true,
    );

    hostMovesTo(2);
    expect(onStepChange.mock.calls.map(([step]) => step)).toEqual([1]);
    expect(result.current.currentStep).toBe(1);
    expect(result.current.canRenderStage).toBe(true);
  });

  it('stays where the host moves a review when the route from there leads only to the finish stage', () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = skipTo({ type: 'finish' });
    const { result, onStepChange, hostMovesTo } = renderStatefulNavigation(
      stages,
      0,
      undefined,
      true,
    );

    hostMovesTo(2);
    expect(onStepChange).not.toHaveBeenCalled();
    expect(result.current.currentStep).toBe(2);
    expect(result.current.canRenderStage).toBe(true);
  });

  it('returns Back to the decision screen and reopens the range when the answer changes', async () => {
    const stages = makeStages(5);
    stages[1]!.skipLogic = skipWhenDeclined({
      type: 'stage',
      stageId: 's4',
    });
    const { result, onStepChange, store } = renderStatefulNavigation(stages, 0);

    act(() => {
      result.current.registerBeforeNext(async () => {
        await store.dispatch(
          updateEgo({ set: { [AGREES]: false }, unset: [] }),
        );
        return true;
      });
    });
    await act(async () => result.current.moveForward());
    act(() => result.current.handleExitComplete());

    await act(async () => result.current.moveBackward());
    act(() => result.current.handleExitComplete());

    act(() => {
      result.current.registerBeforeNext(async () => {
        await store.dispatch(updateEgo({ set: { [AGREES]: true }, unset: [] }));
        return true;
      });
    });
    await act(async () => result.current.moveForward());

    expect(onStepChange.mock.calls.map(([step]) => step)).toEqual([4, 0, 1]);
  });

  it('rechecks and confirms a menu target that becomes bypassed while the current screen saves', async () => {
    const stages = makeStages(5);
    stages[1]!.skipLogic = skipWhenDeclined({
      type: 'stage',
      stageId: 's4',
    });
    const { result, onStepChange, store } = renderStatefulNavigation(stages, 0);
    const confirmUnavailable = vi.fn().mockResolvedValue(true);

    act(() => {
      result.current.registerBeforeNext(async () => {
        await store.dispatch(
          updateEgo({ set: { [AGREES]: false }, unset: [] }),
        );
        return true;
      });
    });
    await act(async () => {
      await result.current.goToStage(2, confirmUnavailable);
    });

    expect(confirmUnavailable).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'bypassed' }),
    );
    expect(onStepChange).toHaveBeenLastCalledWith(2, expect.anything());
  });

  it('allows one confirmed bypassed screen, then returns Next and Back to the active route', async () => {
    const stages = makeStages(5);
    stages[1]!.skipLogic = skipTo({ type: 'stage', stageId: 's4' });
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);
    const confirmUnavailable = vi.fn().mockResolvedValue(true);

    await act(async () => {
      await result.current.goToStage(2, confirmUnavailable);
    });
    expect(confirmUnavailable).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'bypassed' }),
    );

    act(() => result.current.handleExitComplete());
    await act(async () => {
      await result.current.moveForward();
    });
    act(() => result.current.handleExitComplete());
    await act(async () => {
      await result.current.moveBackward();
    });

    expect(onStepChange.mock.calls.map(([step]) => step)).toEqual([2, 4, 0]);
  });

  it('uses an initial override for one hidden screen and clears it on navigation', async () => {
    const stages = makeStages(4);
    stages[0]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange, hostMovesTo } = renderStatefulNavigation(
      stages,
      0,
      0,
    );

    expect(result.current.canRenderStage).toBe(true);
    expect(onStepChange).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.moveForward();
    });

    expect(onStepChange).toHaveBeenLastCalledWith(1, expect.anything());
    act(() => result.current.handleExitComplete());

    // The host sends the participant back there: the override was for the
    // opening alone.
    hostMovesTo(0);
    expect(onStepChange).toHaveBeenCalledTimes(2);
    expect(onStepChange).toHaveBeenLastCalledWith(1, expect.anything());
  });

  it('opens again at an unavailable screen that was already reached, and stays', () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange } = renderStatefulNavigation(stages, 2);

    expect(result.current.canRenderStage).toBe(true);
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('starts past a first screen that is unavailable, without rendering it', () => {
    const stages = makeStages(3);
    stages[0]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    expect(result.current.canRenderStage).toBe(false);
    expect(onStepChange.mock.calls.map(([step]) => step)).toEqual([1]);
    act(() => result.current.handleExitComplete());
    expect(result.current.canRenderStage).toBe(true);
  });

  it('follows a targeted skip forward to its destination when the host moves the step to it', () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = skipTo({ type: 'finish' });
    const { onStepChange, hostMovesTo } = renderStatefulNavigation(stages, 0);

    hostMovesTo(2);
    expect(onStepChange.mock.calls.map(([step]) => step)).toEqual([4]);
  });

  it('follows the active route forward when the host moves the step to a bypassed screen', () => {
    const stages = makeStages(5);
    stages[1]!.skipLogic = skipTo({ type: 'stage', stageId: 's4' });
    const { onStepChange, hostMovesTo } = renderStatefulNavigation(stages, 0);

    hostMovesTo(2);
    expect(onStepChange.mock.calls.map(([step]) => step)).toEqual([4]);
  });

  it('disables Back when raw earlier screens exist but none are on the active route', () => {
    const stages = makeStages(3);
    stages[0]!.skipLogic = ALWAYS_SKIPPED;
    const { result } = renderStatefulNavigation(stages, 1);

    expect(result.current.disableMoveBackward).toBe(true);
  });
});

describe('useInterviewNavigation on a stage that comes off the route', () => {
  const PERSON = testTypeId('person');
  const decline = { set: { [AGREES]: false }, unset: [] };
  const steps = (onStepChange: ReturnType<typeof vi.fn>) =>
    onStepChange.mock.calls.map(([step]) => step);

  it.each<
    [
      string,
      SkipLogic['destination'],
      number,
      { jump: boolean; review: boolean },
    ]
  >([
    ['without a destination', undefined, 2, { jump: false, review: false }],
    [
      'with a destination',
      { type: 'stage', stageId: 's3' },
      3,
      { jump: false, review: false },
    ],
    ['reached by a jump', undefined, 2, { jump: true, review: false }],
    ['in a review', undefined, 2, { jump: false, review: true }],
  ])(
    'stays on a stage whose own skip logic an answer meets (%s), and passes it afterwards',
    async (_, destination, next, { jump, review }) => {
      const stages = makeStages(5);
      stages[1]!.skipLogic = {
        ...skipWhenDeclined({ type: 'finish' }),
        destination,
      };
      const { result, onStepChange, store } = renderStatefulNavigation(
        stages,
        0,
        undefined,
        review,
      );
      await act(async () => {
        await (jump
          ? result.current.goToStage(1)
          : result.current.moveForward());
      });
      act(() => result.current.handleExitComplete());

      await act(async () => {
        await store.dispatch(updateEgo(decline));
      });
      expect(result.current.canRenderStage).toBe(true);
      expect(result.current.currentStep).toBe(1);
      expect(steps(onStepChange)).toEqual([1]);

      await act(async () => {
        await result.current.moveForward();
      });
      act(() => result.current.handleExitComplete());
      expect(steps(onStepChange)).toEqual([1, next]);

      await act(async () => {
        await result.current.moveBackward();
      });
      expect(steps(onStepChange)).toEqual([1, next, 0]);
    },
  );

  it('stays on an unavailable stage that a jump was confirmed to, whatever is answered there', async () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange, store } = renderStatefulNavigation(stages);
    await act(async () => {
      await result.current.goToStage(2, () => Promise.resolve(true));
    });
    act(() => result.current.handleExitComplete());
    await act(async () => {
      await store.dispatch(updateEgo(decline));
    });
    expect(result.current.canRenderStage).toBe(true);
    expect(steps(onStepChange)).toEqual([2]);

    await act(async () => {
      await result.current.moveForward();
    });
    act(() => result.current.handleExitComplete());
    await act(async () => {
      await result.current.moveBackward();
    });
    expect(steps(onStepChange)).toEqual([2, 3, 1]);
  });

  it('stays on a stage that no longer has anybody to ask about, and passes it afterwards', async () => {
    const stages = makeStages(3);
    stages[1] = {
      ...stages[1]!,
      type: 'AlterForm',
      subject: { entity: 'node', types: [PERSON] },
    };
    const { result, onStepChange, store } = renderStatefulNavigation(
      stages,
      0,
      undefined,
      false,
      [{ _uid: 'ann', type: PERSON, attributes: {} }],
    );
    await act(async () => {
      await result.current.moveForward();
    });
    act(() => result.current.handleExitComplete());

    act(() => {
      store.dispatch(deleteNode('ann'));
    });
    expect(result.current.canRenderStage).toBe(true);
    expect(steps(onStepChange)).toEqual([1]);

    await act(async () => {
      await result.current.moveForward();
    });
    act(() => result.current.handleExitComplete());
    await act(async () => {
      await result.current.moveBackward();
    });
    expect(steps(onStepChange)).toEqual([1, 2, 0]);
  });

  it('reports one step change to a host that applies it some renders later', async () => {
    const stages = makeStages(3);
    stages[1]!.skipLogic = skipWhenDeclined({ type: 'finish' });
    const store = makeStore(stages);
    const onStepChange = vi.fn();
    let applyStep: () => void = () => undefined;
    let renderHost: () => void = () => undefined;
    function Wrapper({ children }: { children: ReactNode }) {
      const [step, setStep] = useState(1);
      const [, setRenders] = useState(0);
      renderHost = () => setRenders((renders) => renders + 1);
      return (
        <Provider store={store}>
          <CurrentStepProvider
            currentStep={step}
            onStepChange={(nextStep) => {
              onStepChange(nextStep);
              applyStep = () => setStep(nextStep);
            }}
          >
            {children}
          </CurrentStepProvider>
        </Provider>
      );
    }
    const { result } = renderHook(() => useInterviewNavigation(), {
      wrapper: Wrapper,
    });
    await act(async () => {
      await store.dispatch(updateEgo(decline));
    });
    await act(async () => {
      await result.current.moveForward();
    });
    act(() => renderHost());
    act(() => {
      store.dispatch(updatePrompt(0));
    });
    expect(steps(onStepChange)).toEqual([3]);

    act(() => applyStep());
    act(() => result.current.handleExitComplete());
    expect(result.current.currentStep).toBe(3);
    expect(result.current.canRenderStage).toBe(true);
    expect(steps(onStepChange)).toEqual([3]);
  });
});

describe('useInterviewNavigation Back at the interview start', () => {
  it('keeps Back disabled on a fresh first stage even when a beforeNext handler registers', () => {
    const { result } = renderStatefulNavigation(makeStages(2), 0);

    act(() => {
      result.current.registerBeforeNext(() => false);
    });

    expect(result.current.disableMoveBackward).toBe(true);
  });

  it('enables Back once a handler stage has moved within itself', async () => {
    const { result } = renderStatefulNavigation(makeStages(2), 0);

    act(() => {
      // Moves to its next pair, like a census.
      result.current.registerBeforeNext(() => 'MOVED_WITHIN_STAGE');
    });

    await act(async () => {
      await result.current.moveForward();
    });

    expect(result.current.disableMoveBackward).toBe(false);
  });

  it('disables Back again once a handler stage has moved back to where it started', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(2), 0);
    // A stage of slides, starting on the first, that leaves the stage when
    // Back is pressed there.
    let slide = 0;
    act(() => {
      result.current.registerBeforeNext((direction) => {
        if (direction === 'forwards') {
          slide += 1;
          return 'MOVED_WITHIN_STAGE';
        }
        if (slide === 0) return true;
        slide -= 1;
        return 'MOVED_WITHIN_STAGE';
      });
    });

    await act(async () => {
      await result.current.moveForward();
    });
    await act(async () => {
      await result.current.moveForward();
    });
    await act(async () => {
      await result.current.moveBackward();
    });
    expect(slide).toBe(1);
    expect(result.current.disableMoveBackward).toBe(false);

    await act(async () => {
      await result.current.moveBackward();
    });

    expect(slide).toBe(0);
    expect(onStepChange).not.toHaveBeenCalled();
    expect(result.current.disableMoveBackward).toBe(true);
  });

  it('keeps Back disabled when a handler stage refuses to move on', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(2), 0);
    const handler = vi.fn(() => false);

    act(() => {
      // An answer is missing, so the stage stays where it is.
      result.current.registerBeforeNext(handler);
    });

    await act(async () => {
      await result.current.moveForward();
    });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(onStepChange).not.toHaveBeenCalled();
    expect(result.current.disableMoveBackward).toBe(true);
  });

  it('keeps Back disabled on a handler stage when every earlier screen is off the active route', () => {
    const stages = makeStages(3);
    stages[0]!.skipLogic = ALWAYS_SKIPPED;
    const { result } = renderStatefulNavigation(stages, 1);

    act(() => {
      result.current.registerBeforeNext(() => false);
    });

    expect(result.current.disableMoveBackward).toBe(true);
  });

  it('leaves beforeNext handlers registered when Back has nowhere to go', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(2), 0);
    const handler = vi.fn(() => true);

    act(() => {
      result.current.registerBeforeNext(handler);
    });

    await act(async () => {
      await result.current.moveBackward();
    });

    // No previous stage: nothing to navigate to, and the stage's handler must
    // survive so it still intercepts the next Forward.
    expect(onStepChange).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.moveForward();
    });

    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('useInterviewNavigation goToStage (progress-bar jump)', () => {
  it('jumps directly to a non-skipped stage', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(4), 0);

    await act(async () => {
      await result.current.goToStage(2);
    });

    expect(onStepChange).toHaveBeenCalledWith(
      2,
      expect.objectContaining({ totalSteps: 5 }),
    );
  });

  it('never takes a review to the finish stage', async () => {
    const { result, onStepChange } = renderStatefulNavigation(
      makeStages(3),
      0,
      undefined,
      true,
    );

    await act(async () => {
      await result.current.goToStage(3);
    });
    expect(onStepChange).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.goToStage(2);
    });
    expect(onStepChange).toHaveBeenCalledWith(2, expect.anything());
  });

  it('does nothing when the target is the current step', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(4), 1);

    await act(async () => {
      await result.current.goToStage(1);
    });

    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('is blocked when a beforeNext handler returns false', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(4), 0);

    act(() => {
      result.current.registerBeforeNext(() => false);
    });

    await act(async () => {
      await result.current.goToStage(2);
    });

    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('passes forwards/backwards to beforeNext based on the target', async () => {
    const directions: string[] = [];
    const record = (direction: string) => {
      directions.push(direction);
      return true;
    };

    const forward = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      forward.result.current.registerBeforeNext(record);
    });
    await act(async () => {
      await forward.result.current.goToStage(4);
    });

    const backward = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      backward.result.current.registerBeforeNext(record);
    });
    await act(async () => {
      await backward.result.current.goToStage(0);
    });

    expect(directions).toEqual(['forwards', 'backwards']);
  });

  it("passes intent 'jump' to beforeNext, and 'step' for button navigation", async () => {
    const intents: string[] = [];
    const record = (_direction: string, intent: string) => {
      intents.push(intent);
      return true;
    };

    const jumped = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      jumped.result.current.registerBeforeNext(record);
    });
    await act(async () => {
      await jumped.result.current.goToStage(4);
    });

    const stepped = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      stepped.result.current.registerBeforeNext(record);
    });
    await act(async () => {
      await stepped.result.current.moveForward();
    });
    act(() => {
      stepped.result.current.handleExitComplete();
      stepped.result.current.registerBeforeNext(record);
    });
    await act(async () => {
      await stepped.result.current.moveBackward();
    });

    expect(intents).toEqual(['jump', 'step', 'step']);
  });

  it('lets a handler deny a jump while still allowing a step', async () => {
    const denyJumps = (_direction: string, intent: string) => intent !== 'jump';

    const jumped = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      jumped.result.current.registerBeforeNext(denyJumps);
    });
    await act(async () => {
      await jumped.result.current.goToStage(4);
    });

    expect(jumped.onStepChange).not.toHaveBeenCalled();

    const stepped = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      stepped.result.current.registerBeforeNext(denyJumps);
    });
    await act(async () => {
      await stepped.result.current.moveForward();
    });

    expect(stepped.onStepChange).toHaveBeenCalledWith(3, expect.anything());
  });

  it('lets a handler allow a jump while still blocking a step', async () => {
    const allowOnlyJumps = (_direction: string, intent: string) =>
      intent === 'jump';

    const jumped = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      jumped.result.current.registerBeforeNext(allowOnlyJumps);
    });
    await act(async () => {
      await jumped.result.current.goToStage(4);
    });

    expect(jumped.onStepChange).toHaveBeenCalledWith(4, expect.anything());

    const stepped = renderStatefulNavigation(makeStages(5), 2);
    act(() => {
      stepped.result.current.registerBeforeNext(allowOnlyJumps);
    });
    await act(async () => {
      await stepped.result.current.moveForward();
    });

    expect(stepped.onStepChange).not.toHaveBeenCalled();
  });

  it('still navigates when a beforeNext handler returns FORCE', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(4), 0);

    act(() => {
      result.current.registerBeforeNext(() => 'FORCE');
    });

    await act(async () => {
      await result.current.goToStage(2);
    });

    expect(onStepChange).toHaveBeenCalledWith(2, expect.anything());
  });

  it('asks for confirmation before jumping to a skipped stage and aborts if declined', async () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    const confirmSkip = vi.fn().mockResolvedValue(false);

    await act(async () => {
      await result.current.goToStage(2, confirmSkip);
    });

    expect(confirmSkip).toHaveBeenCalledTimes(1);
    expect(confirmSkip).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'local-skip' }),
    );
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('does not run beforeNext handlers when an unavailable target is declined', async () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    const beforeNext = vi.fn(() => true);
    act(() => {
      result.current.registerBeforeNext(beforeNext);
    });

    const confirmSkip = vi.fn().mockResolvedValue(false);
    await act(async () => {
      await result.current.goToStage(2, confirmSkip);
    });

    expect(confirmSkip).toHaveBeenCalledTimes(1);
    expect(beforeNext).not.toHaveBeenCalled();
    expect(onStepChange).not.toHaveBeenCalled();
  });

  it('confirms an unavailable target once when it is already unavailable', async () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    const confirmSkip = vi.fn().mockResolvedValue(true);
    await act(async () => {
      await result.current.goToStage(2, confirmSkip);
    });

    expect(confirmSkip).toHaveBeenCalledTimes(1);
    expect(onStepChange).toHaveBeenCalledWith(2, expect.anything());
  });

  it('lands on a confirmed skipped stage and stays there', async () => {
    const stages = makeStages(4);
    stages[2]!.skipLogic = ALWAYS_SKIPPED;
    const { result, onStepChange } = renderStatefulNavigation(stages, 0);

    const confirmSkip = vi.fn().mockResolvedValue(true);

    await act(async () => {
      await result.current.goToStage(2, confirmSkip);
    });

    await act(async () => {
      result.current.handleExitComplete();
    });

    expect(onStepChange).toHaveBeenCalledTimes(1);
    expect(onStepChange).toHaveBeenCalledWith(2, expect.anything());
  });
});

describe('useInterviewNavigation waiting for writes begun on the stage', () => {
  const declined = { set: { [AGREES]: false }, unset: [] };
  // Lets everything already queued run, so a navigation that did not wait
  // would have finished.
  const queuedWorkRuns = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  it('chooses the next screen with an answer still being stored', async () => {
    const stages = makeStages(3);
    stages[1]!.skipLogic = skipWhenDeclined({ type: 'finish' });
    const { result, onStepChange, store } = renderTrackingWrites(stages);
    store.dispatch(updateEgo.pending('w1', declined));

    let moving: Promise<unknown> = Promise.resolve();
    act(() => {
      moving = result.current.moveForward();
    });
    await queuedWorkRuns();
    expect(onStepChange).not.toHaveBeenCalled();

    await act(async () => {
      store.dispatch(updateEgo.fulfilled(declined, 'w1', declined));
      await moving;
    });
    expect(onStepChange).toHaveBeenLastCalledWith(3, expect.anything());
  });

  it('chooses the previous screen with an answer still being stored', async () => {
    const stages = makeStages(3);
    stages[1]!.skipLogic = {
      action: 'SKIP',
      filter: skipWhenDeclined({ type: 'finish' }).filter,
    };
    const { result, onStepChange, store } = renderTrackingWrites(stages, 2);
    store.dispatch(updateEgo.pending('w1', declined));

    let moving: Promise<unknown> = Promise.resolve();
    act(() => {
      moving = result.current.moveBackward();
    });
    await queuedWorkRuns();
    expect(onStepChange).not.toHaveBeenCalled();

    await act(async () => {
      store.dispatch(updateEgo.fulfilled(declined, 'w1', declined));
      await moving;
    });
    expect(onStepChange).toHaveBeenLastCalledWith(0, expect.anything());
  });

  it('rechecks a menu target with an answer still being stored', async () => {
    const stages = makeStages(5);
    stages[1]!.skipLogic = skipWhenDeclined({
      type: 'stage',
      stageId: 's4',
    });
    const { result, onStepChange, store } = renderTrackingWrites(stages);
    const confirmUnavailable = vi.fn().mockResolvedValue(true);
    store.dispatch(updateEgo.pending('w1', declined));

    let moving: Promise<unknown> = Promise.resolve();
    act(() => {
      moving = result.current.goToStage(2, confirmUnavailable);
    });
    await queuedWorkRuns();
    expect(onStepChange).not.toHaveBeenCalled();

    await act(async () => {
      store.dispatch(updateEgo.fulfilled(declined, 'w1', declined));
      await moving;
    });
    expect(confirmUnavailable).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'bypassed' }),
    );
    expect(onStepChange).toHaveBeenLastCalledWith(2, expect.anything());
  });

  type Navigation = ReturnType<typeof useInterviewNavigation>;
  it.each<
    [string, (navigation: Navigation) => Promise<unknown>, number, number]
  >([
    ['forward', (navigation) => navigation.moveForward(), 0, 1],
    ['back', (navigation) => navigation.moveBackward(), 2, 1],
    ['to a menu target', (navigation) => navigation.goToStage(2), 0, 2],
  ])(
    'stays when an answer still being stored is refused, going %s, and goes when asked again',
    async (_direction, navigate, from, to) => {
      const { result, onStepChange, store } = renderTrackingWrites(
        makeStages(3),
        from,
      );
      store.dispatch(updateEgo.pending('w1', declined));

      let moving: Promise<unknown> = Promise.resolve();
      act(() => {
        moving = navigate(result.current);
      });
      await act(async () => {
        store.dispatch(
          updateEgo.rejected(new Error('refused'), 'w1', declined),
        );
        await moving;
      });
      expect(onStepChange).not.toHaveBeenCalled();

      await act(async () => {
        await navigate(result.current);
      });
      expect(onStepChange).toHaveBeenLastCalledWith(to, expect.anything());
    },
  );

  it.each<[string, (navigation: Navigation) => Promise<unknown>]>([
    ['forward', (navigation) => navigation.moveForward()],
    ['to a menu target', (navigation) => navigation.goToStage(2)],
  ])(
    'stays, going %s, when an answer the stage begins storing as it is left is refused',
    async (_direction, navigate) => {
      const { result, onStepChange, store } = renderTrackingWrites(
        makeStages(3),
      );
      act(() => {
        result.current.registerBeforeNext(() => {
          store.dispatch(updateEgo.pending('w1', declined));
          return true;
        });
      });

      let moving: Promise<unknown> = Promise.resolve();
      act(() => {
        moving = navigate(result.current);
      });
      await queuedWorkRuns();
      await act(async () => {
        store.dispatch(
          updateEgo.rejected(new Error('refused'), 'w1', declined),
        );
        await moving;
      });

      expect(onStepChange).not.toHaveBeenCalled();
    },
  );

  // One stage asking two questions, then a second stage.
  const twoPrompts = () => {
    const stages = makeStages(2);
    stages[0]!.prompts = [
      { id: 'p1', text: 'First question' },
      { id: 'p2', text: 'Second question' },
    ];
    return stages;
  };

  it.each<
    [string, (navigation: Navigation) => Promise<unknown>, number, number]
  >([
    ['forward', (navigation) => navigation.moveForward(), 0, 1],
    ['back', (navigation) => navigation.moveBackward(), 1, 0],
  ])(
    'moves to the %s prompt only once an answer still being stored is stored',
    async (_direction, navigate, from, to) => {
      const { result, onStepChange, store } =
        renderTrackingWrites(twoPrompts());
      act(() => {
        store.dispatch(updatePrompt(from));
      });
      store.dispatch(updateEgo.pending('w1', declined));

      let moving: Promise<unknown> = Promise.resolve();
      act(() => {
        moving = navigate(result.current);
      });
      await queuedWorkRuns();
      expect(store.getState().session.promptIndex).toBe(from);

      await act(async () => {
        store.dispatch(updateEgo.fulfilled(declined, 'w1', declined));
        await moving;
      });
      expect(store.getState().session.promptIndex).toBe(to);
      expect(onStepChange).not.toHaveBeenCalled();
    },
  );

  it.each<
    [string, (navigation: Navigation) => Promise<unknown>, number, number]
  >([
    ['forward', (navigation) => navigation.moveForward(), 0, 1],
    ['back', (navigation) => navigation.moveBackward(), 1, 0],
  ])(
    'stays on the prompt when an answer still being stored is refused, going %s, and moves when asked again',
    async (_direction, navigate, from, to) => {
      const { result, store } = renderTrackingWrites(twoPrompts());
      act(() => {
        store.dispatch(updatePrompt(from));
      });
      store.dispatch(updateEgo.pending('w1', declined));

      let moving: Promise<unknown> = Promise.resolve();
      act(() => {
        moving = navigate(result.current);
      });
      await act(async () => {
        store.dispatch(
          updateEgo.rejected(new Error('refused'), 'w1', declined),
        );
        await moving;
      });
      expect(store.getState().session.promptIndex).toBe(from);

      await act(async () => {
        await navigate(result.current);
      });
      expect(store.getState().session.promptIndex).toBe(to);
    },
  );

  it.each<[string, (navigation: Navigation) => Promise<unknown>, number]>([
    ['forward', (navigation) => navigation.moveForward(), 0],
    ['back', (navigation) => navigation.moveBackward(), 1],
  ])(
    'stays on the prompt, going %s, when an answer the stage begins storing as it moves on is refused',
    async (_direction, navigate, from) => {
      const { result, store } = renderTrackingWrites(twoPrompts());
      act(() => {
        store.dispatch(updatePrompt(from));
        result.current.registerBeforeNext(() => {
          store.dispatch(updateEgo.pending('w1', declined));
          return true;
        });
      });

      let moving: Promise<unknown> = Promise.resolve();
      act(() => {
        moving = navigate(result.current);
      });
      await queuedWorkRuns();
      await act(async () => {
        store.dispatch(
          updateEgo.rejected(new Error('refused'), 'w1', declined),
        );
        await moving;
      });

      expect(store.getState().session.promptIndex).toBe(from);
    },
  );

  it.each<[string, (navigation: Navigation) => Promise<unknown>]>([
    ['forward', (navigation) => navigation.moveForward()],
    ['back', (navigation) => navigation.moveBackward()],
  ])(
    'takes no step within the stage, going %s, until an answer still being stored is stored, and none when it is refused',
    async (_direction, navigate) => {
      const { result, store } = renderTrackingWrites(makeStages(3), 1);
      // A stage that moves between its own steps, as the map moves from one
      // person to the next.
      const steps: string[] = [];
      act(() => {
        result.current.registerBeforeNext((direction) => {
          steps.push(direction);
          return false;
        });
      });
      store.dispatch(updateEgo.pending('w1', declined));
      store.dispatch(updateEgo.pending('w2', declined));

      let moving: Promise<unknown> = Promise.resolve();
      act(() => {
        moving = navigate(result.current);
      });
      await queuedWorkRuns();
      expect(steps).toEqual([]);

      await act(async () => {
        store.dispatch(updateEgo.fulfilled(declined, 'w1', declined));
        store.dispatch(
          updateEgo.rejected(new Error('refused'), 'w2', declined),
        );
        await moving;
      });
      expect(steps).toEqual([]);

      await act(async () => {
        await navigate(result.current);
      });
      expect(steps).toHaveLength(1);
    },
  );
});

// A stage that has been left stays mounted while its exit animation runs, and
// `handleExitComplete` is what ends that animation. Until a test calls it, the
// stage that was left is still the one on screen.
describe('useInterviewNavigation requests from a stage that has been left', () => {
  type Navigation = ReturnType<typeof useInterviewNavigation>;
  const steps = (onStepChange: ReturnType<typeof vi.fn>) =>
    onStepChange.mock.calls.map(([step]) => step);

  it('does not move forward again from a stage that is still leaving', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(3));

    await act(async () => result.current.moveForward());
    await act(async () => result.current.moveForward());
    expect(steps(onStepChange)).toEqual([1]);

    // The stage that was reached moves on as usual once it is shown.
    act(() => result.current.handleExitComplete());
    await act(async () => result.current.moveForward());
    expect(steps(onStepChange)).toEqual([1, 2]);
  });

  it('does not move back again from a stage that is still leaving', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(3), 2);

    await act(async () => result.current.moveBackward());
    await act(async () => result.current.moveBackward());
    expect(steps(onStepChange)).toEqual([1]);

    act(() => result.current.handleExitComplete());
    await act(async () => result.current.moveBackward());
    expect(steps(onStepChange)).toEqual([1, 0]);
  });

  it.each<[string, (navigation: Navigation) => Promise<unknown>, number]>([
    ['forward', (navigation) => navigation.moveForward(), 1],
    ['back', (navigation) => navigation.moveBackward(), 2],
  ])(
    'moves %s once when two requests to leave the stage are under way at once',
    async (_direction, navigate, from) => {
      const { result, onStepChange } = renderStatefulNavigation(
        makeStages(3),
        from,
      );
      // The stage saves before it lets the interview move on; each request
      // waits for its own save.
      const saves: ((allowed: boolean) => void)[] = [];
      act(() => {
        result.current.registerBeforeNext(
          () =>
            new Promise<boolean>((resolve) => {
              saves.push(resolve);
            }),
        );
      });

      // Next is pressed while the stage is already moving on by itself.
      let first: Promise<unknown> = Promise.resolve();
      let second: Promise<unknown> = Promise.resolve();
      act(() => {
        first = navigate(result.current);
        second = navigate(result.current);
      });
      await vi.waitFor(() => expect(saves).toHaveLength(2));

      await act(async () => {
        saves[0]?.(true);
        await first;
      });
      await act(async () => {
        saves[1]?.(true);
        await second;
      });

      expect(steps(onStepChange)).toHaveLength(1);
    },
  );

  it('does not jump from a stage that another navigation left while the jump waited', async () => {
    const { result, onStepChange } = renderStatefulNavigation(makeStages(4));
    const saves: ((allowed: boolean) => void)[] = [];
    act(() => {
      result.current.registerBeforeNext(
        () =>
          new Promise<boolean>((resolve) => {
            saves.push(resolve);
          }),
      );
    });

    let moving: Promise<unknown> = Promise.resolve();
    let jumping: Promise<unknown> = Promise.resolve();
    act(() => {
      moving = result.current.moveForward();
      jumping = result.current.goToStage(3);
    });
    await vi.waitFor(() => expect(saves).toHaveLength(2));

    await act(async () => {
      saves[0]?.(true);
      await moving;
    });
    await act(async () => {
      saves[1]?.(true);
      await jumping;
    });

    expect(steps(onStepChange)).toEqual([1]);
  });
});

describe('useInterviewNavigation button sound', () => {
  // Stage 0 has two prompts, so a move can be to another prompt or stage.
  const stages = (): TestStage[] => [
    {
      id: 's0',
      type: 'Information',
      label: 'Stage 0',
      items: [],
      prompts: [
        { id: 'p0', text: 'Prompt 0' },
        { id: 'p1', text: 'Prompt 1' },
      ],
    },
    ...makeStages(2).slice(1),
  ];

  function renderWithSounds(initialStep = 0) {
    const store = makeStore(stages());
    const sounds = createSoundSpy();
    const onStepChange = vi.fn();
    function Wrapper({ children }: { children: ReactNode }) {
      const [step, setStep] = useState(initialStep);
      return (
        <Provider store={store}>
          <InteractionSoundsProvider engine={sounds.engine}>
            <CurrentStepProvider
              currentStep={step}
              onStepChange={(nextStep) => {
                onStepChange(nextStep);
                setStep(nextStep);
              }}
            >
              {children}
            </CurrentStepProvider>
          </InteractionSoundsProvider>
        </Provider>
      );
    }
    const { result } = renderHook(() => useInterviewNavigation(), {
      wrapper: Wrapper,
    });
    const played = () => sounds.play.mock.calls.map(([name]) => name);
    return { result, store, onStepChange, played };
  }

  it('plays it when Next moves to the next prompt, and when Back moves back', async () => {
    const { result, store, played } = renderWithSounds();

    await act(async () => {
      await result.current.moveForward();
    });
    expect(store.getState().session.promptIndex).toBe(1);
    expect(played()).toEqual(['tap-button']);

    await act(async () => {
      await result.current.moveBackward();
    });
    expect(store.getState().session.promptIndex).toBe(0);
    expect(played()).toEqual(['tap-button', 'tap-button']);
  });

  it('plays it when Next moves to the next stage', async () => {
    const { result, store, onStepChange, played } = renderWithSounds();
    act(() => {
      store.dispatch(updatePrompt(1));
    });

    await act(async () => {
      await result.current.moveForward();
    });
    expect(onStepChange).toHaveBeenCalledWith(1);
    expect(played()).toEqual(['tap-button']);
  });

  it('does not play it when the stage refuses the move', async () => {
    const { result, store, onStepChange, played } = renderWithSounds();
    act(() => {
      result.current.registerBeforeNext(() => false);
    });

    await act(async () => {
      await result.current.moveForward();
    });
    expect(store.getState().session.promptIndex).toBe(0);
    expect(onStepChange).not.toHaveBeenCalled();
    expect(played()).toEqual([]);
  });

  it('plays it when the stage moves within itself, without moving the interview', async () => {
    const { result, store, onStepChange, played } = renderWithSounds();
    act(() => {
      result.current.registerBeforeNext(() => 'MOVED_WITHIN_STAGE');
    });

    await act(async () => {
      await result.current.moveForward();
    });
    expect(store.getState().session.promptIndex).toBe(0);
    expect(onStepChange).not.toHaveBeenCalled();
    expect(played()).toEqual(['tap-button']);
  });

  it('does not play it when Back has nowhere to go', async () => {
    const { result, onStepChange, played } = renderWithSounds();

    await act(async () => {
      await result.current.moveBackward();
    });
    expect(onStepChange).not.toHaveBeenCalled();
    expect(played()).toEqual([]);
  });

  it('does not play it for a move the stage makes by itself', async () => {
    const { result, store, onStepChange, played } = renderWithSounds();

    await act(async () => {
      await result.current.getNavigationHelpers().moveForward();
    });
    expect(store.getState().session.promptIndex).toBe(1);

    act(() => {
      result.current.registerBeforeNext(() => 'MOVED_WITHIN_STAGE');
    });
    await act(async () => {
      await result.current.getNavigationHelpers().moveBackward();
    });
    expect(onStepChange).not.toHaveBeenCalled();
    expect(played()).toEqual([]);
  });

  it('plays it when the list of screens moves the interview', async () => {
    const { result, onStepChange, played } = renderWithSounds();

    await act(async () => {
      await result.current.goToStage(2);
    });
    expect(onStepChange).toHaveBeenCalledWith(2);
    expect(played()).toEqual(['tap-button']);
  });
});
