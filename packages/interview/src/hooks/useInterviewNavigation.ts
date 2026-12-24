'use client';

import { invariant } from 'es-toolkit';
import {
  type ElementType,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';

import { useCurrentStep } from '../contexts/CurrentStepContext';
import getInterface from '../interfaces';
import {
  getCurrentStage,
  getNavigationInfo,
  getPromptCount,
  getProgressStageCount,
} from '../selectors/session';
import {
  getNavigableStages,
  getStageAvailabilityMap,
  resolveArrivalStep,
  type UnavailableStage,
} from '../selectors/skip-logic';
import { calculateProgress, getInterviewProgress } from '../selectors/utils';
import { useInteractionSound } from '../sounds/InteractionSounds';
import { getStages } from '../store/modules/protocol';
import { transitionStage, updatePrompt } from '../store/modules/session';
import { dateRead } from '../store/modules/ui';
import type { RootState } from '../store/store';
import { useWritesSettled } from '../store/WritesInFlightContext';
import type {
  BeforeNextFunction,
  BeforeNextResult,
  Direction,
  NavigationIntent,
  RegisterBeforeNext,
  StageProps,
} from '../types';
import useReadyForNextStage from './useReadyForNextStage';
import { useStageSelector } from './useStageSelector';

// A write the stage started without waiting for it, as protecting an answer
// can take a while, may be refused, and may decide what comes next. So the
// participant moves on from what they see, to another step of the stage,
// another prompt or another stage, only once the writes under way when they
// asked have been stored, and to another prompt or stage only once any the
// stage's handlers then began have been stored too. When one is refused they
// stay, so they see why and can try again.
const allStored = async (writes: Promise<boolean> | undefined) =>
  (await writes) ?? true;

/**
 * Runs one navigation attempt with the navigation controls held disabled, and
 * gives them back however the attempt ends.
 */
const whileNavigating = async (
  setNavigating: (navigating: boolean) => void,
  attempt: () => Promise<void>,
) => {
  setNavigating(true);
  try {
    await attempt();
  } finally {
    setNavigating(false);
  }
};

/**
 * Before navigation is allowed, we iterate all registered beforeNext handlers
 * in insertion order. If any returns false, navigation is blocked; if any
 * returns 'MOVED_WITHIN_STAGE', the stage has moved itself and the interview
 * stays on this prompt. Either way the handlers after it are not asked. If
 * any returns 'FORCE' (and every one allowed the move), the prompt boundary
 * is skipped.
 */
const canNavigate = async (
  handlers: ReadonlyMap<string, BeforeNextFunction>,
  direction: Direction,
  intent: NavigationIntent,
): Promise<BeforeNextResult> => {
  if (handlers.size === 0) {
    return true;
  }

  let hasForce = false;
  for (const fn of handlers.values()) {
    const result = await fn(direction, intent);

    invariant(
      result === true ||
        result === false ||
        result === 'FORCE' ||
        result === 'MOVED_WITHIN_STAGE',
      `beforeNextFunction must return a boolean, 'FORCE' or 'MOVED_WITHIN_STAGE'`,
    );

    if (result === false || result === 'MOVED_WITHIN_STAGE') {
      return result;
    }
    if (result === 'FORCE') {
      hasForce = true;
    }
  }

  return hasForce ? 'FORCE' : true;
};

type CurrentInterfaceProps = Omit<StageProps, 'stage'> & {
  stage: ReturnType<typeof getCurrentStage>;
};

export default function useInterviewNavigation(
  initialStageOverrideIndex?: number,
  reviewMode = false,
  storedStep?: number,
) {
  const dispatch = useDispatch();
  const interviewStore = useStore<RootState>();
  const writesSettled = useWritesSettled();
  const { play: playSound } = useInteractionSound();

  // `currentStep` is the latest navigation target (updated synchronously when
  // the user presses next). `displayedStep` lags during a stage exit
  // animation — see CurrentStepContext for the rationale. We use
  // `displayedStep` for the rendered stage's data and `currentStep` only
  // for navigation logic that needs the target.
  const {
    currentStep,
    displayedStep,
    setCurrentStep: setStep,
    commitDisplayedStep,
  } = useCurrentStep();
  const currentStepRef = useRef(currentStep);
  const displayedStepRef = useRef(displayedStep);
  useLayoutEffect(() => {
    currentStepRef.current = currentStep;
    displayedStepRef.current = displayedStep;
  });

  // Only the stage on screen can move the interview, and only while no other
  // navigation has left it. A stage that has been left stays mounted while its
  // exit animation runs, and something of its own, such as an answer that
  // moves on by itself after a short pause, can still ask to navigate from
  // there; and Next can be pressed while such a request is under way. If
  // either were allowed, it would move on from the stage that was just
  // reached, and the participant would never see that stage. So a navigation
  // checks this when it starts and again just before it acts, after every
  // wait.
  const isStillOnScreen = useCallback(
    (step: number) =>
      currentStepRef.current === step && displayedStepRef.current === step,
    [],
  );

  const [forceNavigationDisabled, setForceNavigationDisabled] = useState(false);
  const [beforeNextHandlerCount, setBeforeNextHandlerCount] = useState(0);
  const [reviewBoundaryReached, setReviewBoundaryReached] = useState(false);
  // How many steps the displayed stage has moved forwards within itself (to
  // another pair, person or slide) since it mounted, less those it has moved
  // back. Every stage moves within itself one step at a time. A registered
  // beforeNext handler only keeps Back enabled past the interview start while
  // this is above zero: a freshly-mounted stage is at its internal starting
  // position, as is one that has moved back to it, so stage-internal Back has
  // nothing to step back to, and a move the stage refused leaves it where it
  // was.
  const [stepsWithinStage, setStepsWithinStage] = useState(0);

  // `showStage` toggles the rendered stage in/out of the JSX entirely so that
  // AnimatePresence sees "no child" during a transition (rather than a child
  // with a different key) and *fully unmounts* the old stage before any new
  // data reaches it. Without this, the still-mounted old stage's components
  // would receive the new context value mid-exit and re-render with the
  // wrong stage data, often crashing.
  //
  // A transition is exactly the window in which the two steps disagree:
  // `setCurrentStep` opens it, and `commitDisplayedStep` (called from
  // AnimatePresence's `onExitComplete`, see `handleExitComplete` below) closes
  // it. So this is derived rather than an effect-driven flag.
  const showStage = currentStep === displayedStep;

  // Selectors
  const stage = useStageSelector(getCurrentStage);
  const CurrentInterface = stage
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- getInterface returns the component for this stage's own type, each typed with its own stage's props; the stage type picks the component, which TypeScript cannot follow through the switch
      (getInterface(stage.type) as ElementType<CurrentInterfaceProps>)
    : null;

  // The interview never moves forward from a finish stage: it ends there,
  // and a later finish stage is reached only by a route that passes this one.
  // An automatic finish stage cannot be left backwards either: it has
  // already started ending the interview.
  const finishMode = stage?.type === 'FinishSession' ? stage.mode : undefined;
  const blocksForward = finishMode !== undefined;
  const blocksBackward = finishMode === 'automatic';

  const { isReady: isReadyForNextStage } = useReadyForNextStage();
  const { isLastPrompt, isFirstPrompt, promptIndex } =
    useStageSelector(getNavigationInfo);
  const currentNavigation = useSelector((state: RootState) =>
    getNavigableStages(state, currentStep),
  );
  const stageCount = useSelector(getProgressStageCount);
  const promptCount = useStageSelector(getPromptCount);
  // Passed to getInterviewProgress to compute the participant-facing progress
  // meta handed back to the host via onStepChange.
  const protocolStages = useSelector(getStages);
  // A review stops before the interview's finish stage: finishing is not
  // something a review can do. Nothing follows a finish stage, so the first
  // one is where the reviewable stages end.
  const reviewEnd = useMemo(() => {
    const finishIndex = protocolStages.findIndex(
      (candidate) => candidate.type === 'FinishSession',
    );
    return finishIndex === -1 ? protocolStages.length : finishIndex;
  }, [protocolStages]);

  // Skip logic is read when the participant is about to reach a stage, and
  // never again while they are on it, so a stage can change an answer that its
  // own skip logic reads. The interview's own navigation reads the route when
  // it chooses a step (`requestedStep`), so only an arrival by other means is
  // judged here, once: a start at the first stage, a step that the host sets,
  // and an opening step that is not the one it stored. An interview that opens
  // again at the later step that the host stored stays there, because the
  // participant had already reached it.
  const [requestedStep, setRequestedStep] = useState<number | null>(null);
  // The step reached, and where the participant belongs: null until judged.
  // The step is compared, rather than the arrival being closed when a move is
  // asked for, because a host can apply a step some renders after it is asked
  // to, and the stage being left must not be judged again meanwhile.
  const [arrival, setArrival] = useState<{
    step: number;
    destination: number | null;
  }>(() => ({
    step: currentStep,
    destination:
      initialStageOverrideIndex === currentStep ||
      (currentStep !== 0 &&
        (storedStep === undefined || storedStep === currentStep))
        ? currentStep
        : null,
  }));
  if (arrival.step !== currentStep) {
    // Chosen by the interview: by its navigation, or as where the previous
    // arrival belonged.
    const chosen =
      requestedStep === currentStep || arrival.destination === currentStep;
    setArrival({
      step: currentStep,
      destination: chosen ? currentStep : null,
    });
    setRequestedStep(null);
  }
  // Judged before the browser paints, and after the date is read, which cannot
  // be done during render. The stage is not rendered until then.
  useLayoutEffect(() => {
    if (arrival.step !== currentStep || arrival.destination !== null) return;
    dispatch(dateRead());
    // oxlint-disable-next-line react/set-state-in-effect -- the route is known only once the date is read, which changes the store, and is judged before the stage is painted
    setArrival({
      step: currentStep,
      destination: resolveArrivalStep({
        step: currentStep,
        navigation: getNavigableStages(interviewStore.getState(), currentStep),
        ...(reviewMode && { end: reviewEnd }),
      }),
    });
  }, [arrival, currentStep, dispatch, interviewStore, reviewEnd, reviewMode]);
  // A participant who does not belong there moves on. A passive effect, so
  // that the step is reported to the host's current handler.
  useEffect(() => {
    const { step, destination } = arrival;
    if (step !== currentStep || destination === null || destination === step) {
      return;
    }
    setStep(destination, getInterviewProgress(protocolStages, destination));
  }, [arrival, currentStep, protocolStages, setStep]);

  // Progress has two sources: the session's own position (below), and the
  // optimistic value a navigation handler publishes for the step it is moving
  // to, before the session state has caught up. The session's value wins
  // whenever it changes — compared during render rather than reapplied by an
  // effect, which would paint the superseded figure for a frame first.
  // Every finish stage ends the interview, so each one is complete progress.
  const sessionProgress =
    stage?.type === 'FinishSession'
      ? 100
      : calculateProgress(currentStep, stageCount, promptIndex, promptCount);
  const [progress, setProgress] = useState(sessionProgress);
  const [appliedSessionProgress, setAppliedSessionProgress] =
    useState(sessionProgress);
  // `Object.is`, not `!==`: a stage carrying an empty `prompts` array makes
  // `calculateProgress` return NaN, and `NaN !== NaN` is always true, so a
  // plain inequality would never converge and React would throw "Too many
  // re-renders" — taking the whole interview down over a cosmetic value. A
  // validated protocol cannot produce that, but an unvalidated one handed in
  // by a host (Architect's live preview) can.
  if (!Object.is(appliedSessionProgress, sessionProgress)) {
    setAppliedSessionProgress(sessionProgress);
    setProgress(sessionProgress);
  }

  // beforeNext registration (multiple keyed handlers)
  const beforeNextHandlers = useRef(new Map<string, BeforeNextFunction>());
  const registerBeforeNext: RegisterBeforeNext = useCallback(
    (
      ...args: [BeforeNextFunction | null] | [string, BeforeNextFunction | null]
    ) => {
      if (args.length === 1) {
        const [fn] = args;
        if (fn === null) {
          beforeNextHandlers.current.clear();
        } else {
          beforeNextHandlers.current.set('default', fn);
        }
      } else {
        const [key, fn] = args;
        if (fn === null) {
          beforeNextHandlers.current.delete(key);
        } else {
          beforeNextHandlers.current.set(key, fn);
        }
      }
      setBeforeNextHandlerCount(beforeNextHandlers.current.size);
    },
    [],
  ) as RegisterBeforeNext;

  // A move the participant asked for with the Back or Next button (or the
  // key that presses it) is heard as the press of a button, once the
  // interview has actually moved: to another prompt or stage, or within the
  // stage (to the next pair, person or slide). A move that is refused (an
  // answer missing, a write refused) or has nowhere to go is not heard, and
  // neither is one a stage makes by itself (an answer that moves on after a
  // pause).
  const moveForwardFrom = useCallback(
    async (participantPressed: boolean) => {
      const fromStep = displayedStepRef.current;
      if (blocksForward || !isStillOnScreen(fromStep)) return;
      const moved = () => {
        if (participantPressed) playSound('tap-button');
      };

      await whileNavigating(setForceNavigationDisabled, async () => {
        if (!(await allStored(writesSettled()))) {
          setReviewBoundaryReached(false);
          return;
        }
        const stageAllowsNavigation = await canNavigate(
          beforeNextHandlers.current,
          'forwards',
          'step',
        );

        if (stageAllowsNavigation === 'MOVED_WITHIN_STAGE') {
          setReviewBoundaryReached(false);
          setStepsWithinStage((steps) => steps + 1);
          moved();
          return;
        }
        if (!stageAllowsNavigation) {
          setReviewBoundaryReached(false);
          return;
        }
        if (!(await allStored(writesSettled()))) {
          setReviewBoundaryReached(false);
          return;
        }
        if (!isStillOnScreen(fromStep)) return;

        // Advance the prompt if we're not at the last one.
        if (stageAllowsNavigation !== 'FORCE' && !isLastPrompt) {
          dispatch(updatePrompt(promptIndex + 1));
          moved();
          return;
        }

        // From this point on we are definitely navigating stages
        // Read after beforeNext handlers finish: form submission can update the
        // network, which can immediately change the active route.
        dispatch(dateRead());
        const navigation = getNavigableStages(
          interviewStore.getState(),
          currentStepRef.current,
        );
        const nextStep = navigation.nextValidStageIndex;
        if (reviewMode && nextStep >= reviewEnd) {
          setReviewBoundaryReached(true);
          return;
        }
        setReviewBoundaryReached(false);
        const meta = getInterviewProgress(protocolStages, nextStep);
        setProgress(meta.progress);
        registerBeforeNext(null);
        setRequestedStep(nextStep);

        setStep(nextStep, meta);
        moved();
      });
    },
    [
      blocksForward,
      dispatch,
      isLastPrompt,
      isStillOnScreen,
      playSound,
      promptIndex,
      registerBeforeNext,
      protocolStages,
      reviewEnd,
      reviewMode,
      setStep,
      interviewStore,
      writesSettled,
    ],
  );

  const moveBackwardFrom = useCallback(
    async (participantPressed: boolean) => {
      const fromStep = displayedStepRef.current;
      if (blocksBackward || !isStillOnScreen(fromStep)) return;
      const moved = () => {
        if (participantPressed) playSound('tap-button');
      };

      await whileNavigating(setForceNavigationDisabled, async () => {
        if (!(await allStored(writesSettled()))) {
          setReviewBoundaryReached(false);
          return;
        }
        const stageAllowsNavigation = await canNavigate(
          beforeNextHandlers.current,
          'backwards',
          'step',
        );

        if (stageAllowsNavigation === 'MOVED_WITHIN_STAGE') {
          setReviewBoundaryReached(false);
          setStepsWithinStage((steps) => Math.max(0, steps - 1));
          moved();
          return;
        }
        if (!stageAllowsNavigation) {
          setReviewBoundaryReached(false);
          return;
        }

        setReviewBoundaryReached(false);
        if (!(await allStored(writesSettled()))) return;
        if (!isStillOnScreen(fromStep)) return;
        if (stageAllowsNavigation !== 'FORCE' && !isFirstPrompt) {
          dispatch(updatePrompt(promptIndex - 1));
          moved();
          return;
        }

        dispatch(dateRead());
        const navigation = getNavigableStages(
          interviewStore.getState(),
          currentStepRef.current,
        );
        const previousStep = navigation.previousValidStageIndex;
        // No earlier stage on the active route: there is nowhere to go, so bail
        // out before clearing handlers — a same-step setStep never remounts the
        // stage, and clearing would permanently detach its beforeNext handlers.
        if (previousStep === currentStepRef.current) {
          return;
        }
        const meta = getInterviewProgress(protocolStages, previousStep);
        setProgress(meta.progress);
        registerBeforeNext(null);
        setRequestedStep(previousStep);
        setStep(previousStep, meta);
        moved();
      });
    },
    [
      blocksBackward,
      setStep,
      dispatch,
      isFirstPrompt,
      isStillOnScreen,
      playSound,
      promptIndex,
      registerBeforeNext,
      protocolStages,
      interviewStore,
      writesSettled,
    ],
  );

  // The Back and Next buttons. Their moves are heard.
  const moveForward = useCallback(
    () => moveForwardFrom(true),
    [moveForwardFrom],
  );
  const moveBackward = useCallback(
    () => moveBackwardFrom(true),
    [moveBackwardFrom],
  );

  const goToStage = useCallback(
    async (
      targetIndex: number,
      confirmUnavailable?: (availability: UnavailableStage) => Promise<boolean>,
    ): Promise<void> => {
      const fromStep = displayedStepRef.current;
      if (targetIndex === fromStep || !isStillOnScreen(fromStep)) return;
      // A review never reaches a finish stage: finishing is not something a
      // review can do.
      if (reviewMode && targetIndex >= reviewEnd) return;
      if (blocksForward && targetIndex > currentStep) return;
      if (blocksBackward && targetIndex < currentStep) return;

      const writesUnderWay = writesSettled();

      await whileNavigating(setForceNavigationDisabled, async () => {
        const direction: Direction =
          targetIndex > currentStep ? 'forwards' : 'backwards';

        // Confirm before running beforeNext handlers, so declining leaves the
        // current screen untouched rather than saving or resetting it first.
        dispatch(dateRead());
        const initialAvailability = getStageAvailabilityMap(
          interviewStore.getState(),
        )[targetIndex];
        let confirmedUnavailable = false;
        if (initialAvailability && initialAvailability.kind !== 'available') {
          confirmedUnavailable =
            (await confirmUnavailable?.(initialAvailability)) ?? false;
          if (!confirmedUnavailable) {
            return;
          }
        }

        if (!(await allStored(writesUnderWay))) return;
        const stageAllowsNavigation = await canNavigate(
          beforeNextHandlers.current,
          direction,
          'jump',
        );
        if (!stageAllowsNavigation) {
          return;
        }

        // Re-check after beforeNext handlers: saving the current screen may
        // have made this target locally hidden or bypassed by a new route.
        if (!(await allStored(writesSettled()))) return;
        dispatch(dateRead());
        const targetAvailability = getStageAvailabilityMap(
          interviewStore.getState(),
        )[targetIndex];
        const targetIsUnavailable =
          targetAvailability !== undefined &&
          targetAvailability.kind !== 'available';
        if (targetIsUnavailable) {
          const confirmed =
            confirmedUnavailable ||
            ((await confirmUnavailable?.(targetAvailability)) ?? false);
          if (!confirmed) {
            return;
          }
        }
        if (!isStillOnScreen(fromStep)) return;
        // Chosen here, on the route or confirmed off it.
        setRequestedStep(targetIndex);

        const meta = getInterviewProgress(protocolStages, targetIndex);
        setReviewBoundaryReached(false);
        setProgress(meta.progress);
        registerBeforeNext(null);
        setStep(targetIndex, meta);
        // Only the participant jumps, from the list of screens: heard as the
        // Back and Next buttons are.
        playSound('tap-button');
      });
    },
    [
      blocksBackward,
      blocksForward,
      currentStep,
      dispatch,
      isStillOnScreen,
      playSound,
      protocolStages,
      registerBeforeNext,
      reviewEnd,
      reviewMode,
      setStep,
      interviewStore,
      writesSettled,
    ],
  );

  // A stage's own moves (an answer that moves on after a pause, a form
  // submitted with Enter) are not presses of the Back or Next button, and are
  // not heard as one.
  const getNavigationHelpers = useCallback(
    () => ({
      moveForward: () => moveForwardFrom(false),
      moveBackward: () => moveBackwardFrom(false),
    }),
    [moveForwardFrom, moveBackwardFrom],
  );

  // AnimatePresence's onExitComplete callback. Runs synchronously after the
  // previous stage has fully exited and is about to be unmounted. We must
  // reset stage-local Redux state (`transitionStage` clears promptIndex,
  // stageRequiresEncryption, and the passphrase prompter) BEFORE the new
  // stage's first render — otherwise the new stage's components see a
  // stale promptIndex from the previous stage and may crash trying to
  // access a prompt that doesn't exist on the new stage type.
  const handleExitComplete = useCallback(() => {
    // The stage that was reached is on screen from here. Say so now rather
    // than in the layout effect above: the stage mounts in the same commit,
    // and its own layout effects run before this hook's, so a stage that
    // navigates as it mounts would otherwise be taken for the one that left.
    displayedStepRef.current = currentStepRef.current;
    commitDisplayedStep();
    dispatch(transitionStage());
    beforeNextHandlers.current.clear();
    setBeforeNextHandlerCount(0);
    setReviewBoundaryReached(false);
    setStepsWithinStage(0);
  }, [commitDisplayedStep, dispatch]);

  const { canMoveForward, canMoveBackward } =
    useStageSelector(getNavigationInfo);
  const isTransitioning = currentStep !== displayedStep;
  const hasPreviousAvailableStage =
    currentNavigation.previousValidStageIndex !== currentStep;
  const canRenderStage =
    arrival.step === displayedStep && arrival.destination === displayedStep;
  const isAtReviewEnd =
    reviewMode &&
    currentNavigation.nextValidStageIndex >= reviewEnd &&
    isLastPrompt;

  return {
    // Stage rendering
    stage,
    currentStep,
    displayedStep,
    showStage,
    canRenderStage,
    CurrentInterface,
    registerBeforeNext,
    getNavigationHelpers,
    handleExitComplete,

    // Navigation controls
    moveForward,
    moveBackward,
    goToStage,
    disableMoveForward:
      blocksForward ||
      forceNavigationDisabled ||
      isTransitioning ||
      !canMoveForward ||
      (isAtReviewEnd &&
        (beforeNextHandlerCount === 0 || reviewBoundaryReached)),
    disableMoveBackward:
      blocksBackward ||
      forceNavigationDisabled ||
      isTransitioning ||
      ((!canMoveBackward || (isFirstPrompt && !hasPreviousAvailableStage)) &&
        (beforeNextHandlerCount === 0 || stepsWithinStage === 0)),
    pulseNext:
      !blocksForward &&
      (!isAtReviewEnd ||
        (beforeNextHandlerCount > 0 && !reviewBoundaryReached)) &&
      isReadyForNextStage,
    progress,
  };
}
