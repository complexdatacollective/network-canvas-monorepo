'use client';
'use no memo';

import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Toast } from '@base-ui/react/toast';
import type { Store } from '@reduxjs/toolkit';
import { AnimatePresence, motion } from 'motion/react';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import { Provider, useSelector } from 'react-redux';

import { AppMessage } from '@codaco/app-i18n/react';
import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { ThemedRegion } from '@codaco/fresco-ui/ThemedRegion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { AnalyticsProvider } from './analytics/AnalyticsProvider';
import {
  type AnalyticsClient,
  NULL_TRACKER,
  type Tracker,
} from './analytics/tracker';
import { useStageNavigationAnalytics } from './analytics/useStageNavigationAnalytics';
import { GeospatialOfflineIndicator } from './components/GeospatialOfflineIndicator';
import Navigation, { TEXT_SCALE_OPTIONS } from './components/Navigation';
import RefusedWriteDialog from './components/RefusedWriteDialog';
import {
  StageChromeBottomRow,
  StageChromeProvider,
  stageFade,
} from './components/StageChrome';
import StageErrorBoundary from './components/StageErrorBoundary';
import { CurrentStepProvider } from './contexts/CurrentStepContext';
import {
  type InterviewCompletion,
  InterviewCompletionProvider,
  useInterviewCompletion,
} from './contexts/InterviewCompletionContext';
import { InterviewQueryClientProvider } from './contexts/InterviewQueryClientProvider';
import { StageMetadataProvider } from './contexts/StageMetadataContext';
import { ContractProvider } from './contract/context';
import type {
  AssetRequestHandler,
  CompletedAction,
  FinishHandler,
  InterviewAnalyticsMetadata,
  InterviewerFlags,
  InterviewPayload,
  StepChangeHandler,
  StepChangeMeta,
  SyncHandler,
} from './contract/types';
import { DecryptLockedAnswers } from './dynamicValues/DecryptLockedAnswers';
import { StageDynamicValues } from './dynamicValues/DynamicValueScope';
import useInterviewNavigation from './hooks/useInterviewNavigation';
import { InterviewI18nProvider } from './i18n/InterviewI18nProvider';
import { navigationMessages } from './i18n/navigationMessages';
import { CompletedInterview } from './interfaces/FinishSession/FinishSession';
import { InterfaceTextOverlay } from './localization/InterfaceTextOverlay';
import { storeLocalePreference } from './localization/localePreferenceStorage';
import {
  interviewLanguageAtOpening,
  openingLocalePreference,
} from './localization/openingLanguage';
import {
  ProtocolLocalizationProvider,
  useProtocolLocale,
} from './localization/ProtocolLocalizationProvider';
import { getInterviewId, getPromptIndex } from './selectors/session';
import { getLastAvailableAuthoredStageIndex } from './selectors/skip-logic';
import { getInterviewProgress } from './selectors/utils';
import { InteractionSoundsProvider } from './sounds/InteractionSounds';
import { createSoundEngine } from './sounds/soundEngine';
import {
  getInterfaceText,
  getProtocolLocalization,
  getStages,
} from './store/modules/protocol';
import {
  getLocalePreference,
  localePreferenceRestored,
  requestedLocalesStated,
  setLocalePreference,
} from './store/modules/ui';
import { store, useAppDispatch, type RootState } from './store/store';
import { SyncFlushProvider } from './store/SyncFlushContext';
import { WritesInFlightProvider } from './store/WritesInFlightContext';
import {
  InterviewToastProvider,
  InterviewToastViewport,
} from './toast/InterviewToast';
import { interviewDate } from './utils/interviewDate';

// `interface` is required (not `type`) so this declaration MERGES with the
// global Window from lib.dom.d.ts instead of replacing it. Exposes the live
// Redux store to Playwright e2e tests (see the effect below).
declare global {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- declaration merging with the global Window requires `interface`, not `type`
  interface Window {
    __interviewStore?: Store<RootState>;
  }
}

const variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
};

/**
 * Snap an arbitrary multiplier to the nearest selectable option so a
 * host-restored value always matches a menu radio item (and stray values
 * can't push the scale outside the supported range).
 */
function snapTextScale(scale: number | undefined): number {
  if (scale === undefined || !Number.isFinite(scale)) return 1;
  return TEXT_SCALE_OPTIONS.reduce((closest, option) =>
    Math.abs(option - scale) < Math.abs(closest - scale) ? option : closest,
  );
}

type InterviewProps = {
  onExit?: () => void;
  hideNavigation?: boolean;
  allowStageNavigation?: boolean;
  allowUserScaling?: boolean;
  initialTextScale?: number;
  onTextScaleChange?: (scale: number) => void;
  initialStageOverrideIndex?: number;
  storedStep?: number;
  reviewMode?: boolean;
};

type TextScaleStyle = CSSProperties & { '--interview-text-scale': number };
type ChromeStyle = TextScaleStyle & {
  '--interview-top-row': string;
  '--interview-top-start': string;
  '--interview-bottom-row': string;
  '--interview-bottom-row-full': string;
  '--interview-bottom-gap': string;
};

/**
 * A finished interview shows its completed state; a review of one shows its
 * stages, because reading them is what a review is for. A review of a
 * protocol with no stage before its finish stage has nothing to show, so it
 * shows the finish stage's closing text, read-only, without the Finish button.
 *
 * The participant's text size is held here, above both, so it carries from
 * the interview into its completed state.
 */
function Interview(props: InterviewProps) {
  const { initialTextScale, onTextScaleChange } = props;
  const { completion } = useInterviewCompletion();
  const stages = useSelector(getStages);
  const [textScale, setTextScale] = useState(() =>
    snapTextScale(initialTextScale),
  );
  const handleTextScaleChange = useCallback(
    (scale: number) => {
      setTextScale(scale);
      onTextScaleChange?.(scale);
    },
    [onTextScaleChange],
  );
  const textScaleStyle: TextScaleStyle = {
    '--interview-text-scale': textScale,
  };

  if (props.reviewMode === true) {
    const hasReviewableStage =
      stages.length > 0 && stages[0]?.type !== 'FinishSession';
    if (!hasReviewableStage) {
      // Nothing to review and no navigation: the host's exit is the only way
      // out, so it is offered here in place of the completed-state actions.
      const { onExit } = props;
      return (
        <CompletedShell
          // The first finish stage, the only one an interview with nothing
          // before its endings can reach.
          stageId={stages[0]?.id}
          focusOnMount={false}
          finished={false}
          textScaleStyle={textScaleStyle}
          actions={
            onExit
              ? [
                  {
                    label: (
                      <AppMessage message={navigationMessages.exitReview} />
                    ),
                    onAction: onExit,
                  },
                ]
              : undefined
          }
        />
      );
    }
  } else if (completion) {
    return (
      <CompletedShell
        stageId={completion.stageId}
        focusOnMount={completion.finishedHere}
        finished
        textScaleStyle={textScaleStyle}
      />
    );
  }
  return (
    <ActiveInterview
      {...props}
      textScale={textScale}
      onTextScaleChange={handleTextScaleChange}
    />
  );
}

/**
 * A finished interview, opened again or just finished: the finish stage it
 * ended at, in its completed state. There is no navigation, so there is no
 * way back into the interview.
 */
function CompletedShell({
  stageId,
  focusOnMount,
  finished,
  textScaleStyle,
  actions,
}: {
  stageId: string | null | undefined;
  focusOnMount: boolean;
  finished: boolean;
  textScaleStyle: TextScaleStyle;
  actions?: readonly CompletedAction[];
}) {
  const { metadata: interviewLocale } = useProtocolLocale();
  const stages = useSelector(getStages);
  const finishStages = stages.filter(
    (candidate) => candidate.type === 'FinishSession',
  );
  // The stage the host recorded, or, for an interview finished before finish
  // stages were recorded, the last one: where a linear interview ends.
  const stage =
    finishStages.find((candidate) => candidate.id === stageId) ??
    finishStages.at(-1);

  return (
    <ThemedRegion
      theme="interview"
      lang={interviewLocale.locale}
      dir={interviewLocale.direction}
      render={
        <main
          style={textScaleStyle}
          className="shell-type-ramp relative flex size-full flex-1 overflow-hidden"
        />
      }
    >
      <DirectionProvider direction={interviewLocale.direction}>
        <div
          className="relative flex size-full flex-col items-center justify-center pt-[env(safe-area-inset-top)]"
          id="stage"
          data-interview-completed=""
        >
          <DecryptLockedAnswers>
            <StageDynamicValues stage={stage}>
              <CompletedInterview
                stage={stage}
                focusOnMount={focusOnMount}
                finished={finished}
                actions={actions}
              />
            </StageDynamicValues>
          </DecryptLockedAnswers>
        </div>
      </DirectionProvider>
    </ThemedRegion>
  );
}

function ActiveInterview({
  onExit,
  hideNavigation = false,
  allowStageNavigation,
  allowUserScaling,
  textScale,
  onTextScaleChange,
  initialStageOverrideIndex,
  storedStep,
  reviewMode,
}: InterviewProps & {
  textScale: number;
  onTextScaleChange: (scale: number) => void;
}) {
  const { metadata: interviewLocale, options: localeOptions } =
    useProtocolLocale();
  const {
    stage,
    displayedStep,
    showStage,
    canRenderStage,
    CurrentInterface,
    registerBeforeNext,
    getNavigationHelpers,
    handleExitComplete,
    moveForward,
    moveBackward,
    goToStage,
    disableMoveForward,
    disableMoveBackward,
    pulseNext,
    progress,
  } = useInterviewNavigation(initialStageOverrideIndex, reviewMode, storedStep);
  const promptIndex = useSelector(getPromptIndex);

  useStageNavigationAnalytics({
    stage_index: displayedStep,
    stage_type: stage?.type,
    enabled: canRenderStage,
  });

  const [toastManager] = useState(() => Toast.createToastManager());

  // The participant-chosen multiplier, applied on top of the viewport ramp
  // below, is owned by `Interview` so it survives stage navigation and carries
  // into the completed state; hosts opt in via `allowUserScaling` and may
  // persist it across remounts (e.g. the Interviewer's lock screen) with
  // `initialTextScale`/`onTextScaleChange`.
  // The heights of the rows of controls that float over the stage, so a stage
  // can keep its content clear of them (`pb-(--interview-bottom-row)`).
  //
  // - `--interview-top-row`: the row with Exit.
  // - `--interview-top-start`: how far the session controls at the top start
  //   reach from the edge, with a gap after them, for a heading at the top
  //   that must clear them on both sides to stay centred.
  // - `--interview-bottom-row`: the row with the navigation cluster, the same
  //   on every screen, for content that must not move when a drawer opens.
  // - `--interview-bottom-row-full`: the whole bottom row, which grows with an
  //   open drawer or a tall bottom-start control, for content that moves
  //   up out of their way.
  // - `--interview-bottom-gap`: the space under that row, for a stage
  //   whose content ends level with the navigation cluster.
  const [topRowHeight, setTopRowHeight] = useState(0);
  const [sessionControlsWidth, setSessionControlsWidth] = useState(0);
  const [clusterHeight, setClusterHeight] = useState(0);
  const [bottomRowHeight, setBottomRowHeight] = useState(0);
  const chromeStyle: ChromeStyle = {
    '--interview-text-scale': textScale,
    '--interview-top-row': hideNavigation ? '0px' : `${topRowHeight}px`,
    '--interview-top-start':
      hideNavigation || sessionControlsWidth === 0
        ? '0px'
        : `calc(${sessionControlsWidth}px + var(--spacing) * 8)`,
    '--interview-bottom-row': hideNavigation
      ? '0px'
      : `calc(${clusterHeight}px + var(--spacing-base) * 4 + var(--interview-bottom-gap))`,
    '--interview-bottom-row-full': hideNavigation
      ? '0px'
      : `${bottomRowHeight}px`,
    '--interview-bottom-gap':
      'calc(var(--spacing-base) * 4 + env(safe-area-inset-bottom))',
  };

  // The interview's language boundary. Everything the Shell renders (stage,
  // navigation, dialogs and toasts alike) takes the interview language and
  // lays out in its direction from here; no text inside marks its own, apart
  // from the Language Chooser's language names, each written in itself.
  return (
    <ThemedRegion
      theme="interview"
      lang={interviewLocale.locale}
      dir={interviewLocale.direction}
      render={
        <main
          style={chromeStyle}
          className={cx(
            'relative flex size-full flex-1 overflow-hidden',
            // Fluid viewport ramp for the --theme-root-size type-scale
            // sentinel, scoped to the Shell so only the full-screen interview
            // scales (not other themed regions). Defined in interview.css:
            // phones hold a dense 0.9rem-floored curve (including landscape,
            // via its height/width media condition), tablets hold the full
            // 1rem base, large displays ramp to a 1.25rem cap. Spacing and
            // node sizes ramp with it via interview.css's --spacing-base
            // redeclaration. The ramp multiplies by the participant's
            // text-size preference (--interview-text-scale, set via the style
            // prop above), so one factor scales type, spacing, and touch
            // targets coherently.
            'shell-type-ramp',
          )}
        />
      }
    >
      <DirectionProvider direction={interviewLocale.direction}>
        <DialogProvider>
          <RefusedWriteDialog />
          <DndStoreProvider>
            {/* The stage and the navigation share the Shell's toasts and
                its hints on Back and Next. */}
            <InterviewToastProvider toastManager={toastManager}>
              <StageChromeProvider>
                <StageMetadataProvider value={registerBeforeNext}>
                  <AnimatePresence
                    mode="wait"
                    onExitComplete={handleExitComplete}
                  >
                    {showStage && stage && (
                      <motion.div
                        key={displayedStep}
                        data-stage-step={displayedStep}
                        // The stage fills the screen and the controls float over
                        // it. pt insets it below the device's top safe area
                        // (status bar/notch) so stage content never slides under
                        // it in an installed PWA; env() is 0 everywhere else.
                        // Below that sits the navigation's progress strip.
                        className={cx(
                          'flex min-h-0 min-w-0 flex-1',
                          hideNavigation
                            ? 'pt-[env(safe-area-inset-top)]'
                            : 'pt-[calc(env(safe-area-inset-top)+--spacing(1.5))]',
                        )}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                        variants={variants}
                        transition={stageFade}
                      >
                        <div
                          className="relative flex size-full flex-col items-center justify-center"
                          id="stage"
                          key={stage.id}
                        >
                          {canRenderStage && (
                            <GeospatialOfflineIndicator
                              onMapStage={stage.type === 'Geospatial'}
                            />
                          )}
                          <StageErrorBoundary>
                            {canRenderStage && CurrentInterface && (
                              <DecryptLockedAnswers key={stage.id}>
                                <StageDynamicValues stage={stage}>
                                  <CurrentInterface
                                    stage={stage}
                                    getNavigationHelpers={getNavigationHelpers}
                                  />
                                </StageDynamicValues>
                              </DecryptLockedAnswers>
                            )}
                          </StageErrorBoundary>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </StageMetadataProvider>
                {hideNavigation ? (
                  // Without the navigation, the stage's own controls still
                  // float in their places.
                  // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
                  <StageChromeBottomRow aria-label="Screen controls" />
                ) : (
                  <Navigation
                    moveBackward={moveBackward}
                    moveForward={moveForward}
                    goToStage={goToStage}
                    allowStageNavigation={allowStageNavigation}
                    disableMoveForward={disableMoveForward}
                    disableMoveBackward={disableMoveBackward}
                    pulseNext={pulseNext}
                    screenId={`${displayedStep}:${promptIndex}`}
                    progress={progress}
                    onExit={onExit}
                    reviewMode={reviewMode}
                    allowUserScaling={allowUserScaling}
                    // The Language Chooser offers the same choice on screen.
                    showLanguageSwitcher={
                      localeOptions.length > 1 &&
                      stage?.type !== 'LanguageChooser'
                    }
                    textScale={textScale}
                    onTextScaleChange={onTextScaleChange}
                    onTopRowHeightChange={setTopRowHeight}
                    onSessionControlsWidthChange={setSessionControlsWidth}
                    onClusterHeightChange={setClusterHeight}
                    onBottomRowHeightChange={setBottomRowHeight}
                  />
                )}
              </StageChromeProvider>
            </InterviewToastProvider>
            {/*
             * A stable manager belongs to this Shell alone. The
             * viewport's portal lands inside ThemedRegion (themed
             * surface + portal-container context) regardless of what the
             * host sets up. Hosts may still mount their own app-level
             * Toast.Provider for non-interview toasts; the two are
             * independent channels, as are other Shells on the same page.
             */}
            <Toast.Provider toastManager={toastManager}>
              <InterviewToastViewport />
            </Toast.Provider>
          </DndStoreProvider>
        </DialogProvider>
      </DirectionProvider>
    </ThemedRegion>
  );
}

/**
 * Puts what decides the interview's language into the store. Rules compare the
 * language, and the first arrival at a stage is judged by skip logic in a layout
 * effect, once. React runs the layout effects of an earlier sibling, and of
 * everything inside it, before those of a later one, so this is rendered before
 * the interview: its language is then in the store before anything in the
 * interview reads the route. It renders nothing.
 *
 * The participant's choice is not interview data, and no host stores it. A
 * choice made earlier in this tab (before a reload, or before leaving and
 * resuming) comes back from the tab's sessionStorage, if the protocol still
 * declares it. It is read after mount, so a server render and its hydration
 * agree, but before the browser paints, so the language does not visibly
 * change once the interview is on screen.
 */
function InterviewLanguageInputs({
  requestedLocales,
  statedLocale,
}: {
  requestedLocales: readonly string[];
  statedLocale: string | undefined;
}) {
  const dispatch = useAppDispatch();
  const localization = useSelector(getProtocolLocalization);
  const interviewId = useSelector(getInterviewId);

  useLayoutEffect(() => {
    dispatch(requestedLocalesStated(requestedLocales));
  }, [dispatch, requestedLocales]);

  // A language that the host states replaces the preference in the store, as a
  // language chooser stage does, so nothing remounts and unsaved input stays.
  // Only a change of the host's statement applies: the participant can still
  // state another in between.
  useLayoutEffect(() => {
    dispatch(
      localePreferenceRestored(
        openingLocalePreference({ interviewId, localization, statedLocale }),
      ),
    );
  }, [dispatch, interviewId, localization, statedLocale]);

  return null;
}

/**
 * Connects the interview's language to it: negotiated once, from the
 * protocol's languages, and changed through the store when the participant
 * (or the host) states another. The interview's built-in messages are
 * English, and the protocol's interface text stands in for each one the
 * interview shows. The choice is not interview data, so it never reaches the
 * host's session.
 */
function InterviewLocalization({
  requestedLocales,
  statedLocale,
  onLocalePreferenceChange,
  localeOptions,
  children,
}: {
  requestedLocales: readonly string[];
  statedLocale: string | undefined;
  onLocalePreferenceChange: ((locale: string) => void) | undefined;
  localeOptions: InterviewPayload['session']['localeOptions'];
  children: ReactNode;
}) {
  const dispatch = useAppDispatch();
  const localization = useSelector(getProtocolLocalization);
  const interfaceText = useSelector(getInterfaceText);
  const interviewId = useSelector(getInterviewId);
  const localePreference = useSelector(getLocalePreference);

  const reportLocalePreference = useEffectEvent((locale: string) => {
    onLocalePreferenceChange?.(locale);
  });
  useEffect(() => {
    if (localePreference === null) return;
    storeLocalePreference(interviewId, localePreference);
    reportLocalePreference(localePreference);
  }, [interviewId, localePreference]);

  const handleLocalePreferenceChange = useCallback(
    (locale: string) => dispatch(setLocalePreference(locale)),
    [dispatch],
  );

  return (
    <InterviewI18nProvider>
      <ProtocolLocalizationProvider
        localization={localization}
        localeOptions={localeOptions}
        requestedLocales={requestedLocales}
        localePreference={localePreference}
        onLocalePreferenceChange={handleLocalePreferenceChange}
      >
        <InterviewLanguageInputs
          requestedLocales={requestedLocales}
          statedLocale={statedLocale}
        />
        <StageDynamicValues stage={undefined}>
          <InterfaceTextOverlay interfaceText={interfaceText}>
            {children}
          </InterfaceTextOverlay>
        </StageDynamicValues>
      </ProtocolLocalizationProvider>
    </InterviewI18nProvider>
  );
}

/**
 * `currentStep` and `onStepChange` together implement the controlled-component
 * pattern for the rendered stage index. Provide both to drive the step from
 * the host (e.g. to persist it in the URL or session storage); omit both to
 * let the package own step state internally. Mixing the two (providing only
 * one) is unsupported.
 */
type ShellProps = {
  /**
   * The browser's languages, most preferred first: `navigator.languages` in a
   * browser host, the parsed `Accept-Language` header in a server-rendered one
   * (serialised to the client so both choose alike). Until the participant
   * states a preference, the first of them the protocol declares is the
   * interview's language, for everything it shows; with none, the protocol's
   * default. The package reads no browser language globals itself; the only
   * storage it touches is the tab's sessionStorage, where it keeps the
   * participant's language choice.
   */
  requestedLocales: readonly string[];
  /**
   * A language the host states on the participant's behalf, as a language
   * chooser stage would. Each time it changes it replaces the preference the
   * interview holds, in place: the step, the prompt and unsaved input stay. A
   * held preference outranks `requestedLocales`, so this is how a host changes the
   * language once one is held without re-creating the interview. Omit it to
   * leave the preference to the participant.
   */
  statedLocale?: string;
  /**
   * Told the language the interview now holds as the participant's
   * preference, whenever it changes: chosen on a language chooser stage,
   * stated through `statedLocale`, or restored from the tab's sessionStorage.
   * For a host whose own controls follow the interview's language. The
   * choice is not interview data: the interview keeps it itself, so a host
   * must not store it with the session or export it.
   */
  onLocalePreferenceChange?: (locale: string) => void;
  payload: InterviewPayload;
  onSync: SyncHandler;
  onFinish: FinishHandler;
  onRequestAsset: AssetRequestHandler;
  currentStep?: number;
  onStepChange?: StepChangeHandler;
  flags?: InterviewerFlags;
  analytics: InterviewAnalyticsMetadata;
  posthogClient?: AnalyticsClient;
  disableAnalytics?: boolean;
  /**
   * Host-specific explanation shown in the finish confirmation dialog.
   */
  finishConfirmationDescription?: ReactNode;
  onExit?: () => void;
  /**
   * The actions offered on the completed state of a finished interview, such
   * as Interviewer's "Exit", in order; the first is the primary one. The
   * completed state is shown when the payload's session is finished, and as
   * soon as the participant finishes.
   */
  completedActions?: readonly CompletedAction[];
  /**
   * Open a finished interview as an unfinished one, at its stages and open to
   * changes, instead of in its completed state, and keep recording a change of
   * its language. For a host that lets a finished interview be edited: Fresco
   * passes it when completed interviews are not frozen. The payload then has
   * to carry the interview's answers, which the completed state never needs.
   */
  openFinishedAsActive?: boolean;
  /**
   * Adapt the Shell for reviewing an existing interview: show its stages even
   * when it is finished, stop before its finish stage, use review-specific
   * exit messaging, and suppress interview analytics. The host remains responsible for supplying non-persisting sync
   * and finish handlers.
   */
  reviewMode?: boolean;
  /**
   * Render the interview without the navigation so the stage fills
   * the viewport. Not intended for production interviews.
   */
  hideNavigation?: boolean;
  allowStageNavigation?: boolean;
  /**
   * Let the participant adjust the interview's text size from a settings menu
   * in the Navigation. The chosen size multiplies the whole interview scale
   * (type, spacing, and touch targets together) and lasts for the current
   * session. A settings menu is shown when scaling or exiting is available.
   */
  allowUserScaling?: boolean;
  /**
   * Starting value for the participant text-size multiplier (snapped to the
   * nearest selectable option). Pair with `onTextScaleChange` to persist the
   * choice across Shell remounts — e.g. the Interviewer restores it after its
   * lock screen unmounts and remounts the interview.
   */
  initialTextScale?: number;
  /**
   * Called with the new multiplier whenever the participant changes the text
   * size.
   */
  onTextScaleChange?: (scale: number) => void;
  /**
   * Play short sounds when the participant changes the network (adding,
   * removing or connecting nodes, selecting them, placing them in bins), when
   * they pick a node up to drag it and when they drop it (the sound of a drop
   * depends on where it lands: deleting a node in the bin sounds different
   * from placing it; a drop that nothing accepts is silent), while a node is
   * waiting to be connected to another, when they choose or clear an answer
   * option, when Back, Next or the list of screens moves the interview (not
   * when the move is refused), when a form cannot be submitted, and when the
   * interview reaches its end. One action makes one sound. Off by default. The sound files (nine MP3 files, about
   * 150 KB in total) are downloaded the first time this is turned on, and
   * never while it is off; turning it off stops any sound that is playing.
   * A browser lets a page play sound only once the participant has
   * interacted with it, so no sound plays before their first tap, click or
   * key press. Can be changed at any time.
   */
  interactionSounds?: boolean;
  /**
   * Show this stage when the interview opens, even if its skip logic would
   * pass it, or it has nothing to ask. Needed only for the first stage, and
   * for a step that is not the `storedStep`: an interview that opens at a
   * later step otherwise stays there. Architect's preview uses this to show
   * the stage being edited without removing its skip logic.
   */
  initialStageOverrideIndex?: number;
  /**
   * The step that the host has stored for this interview, where that can
   * differ from the step that it opens at, as when an address names the step.
   * An interview that opens at the later step that is stored stays there, even
   * if that stage's skip logic is now met, because the participant had reached
   * it. One that opens at another step is checked against skip logic first, as
   * it is when the host changes the step. Without this, the opening step is
   * taken to be the stored one.
   */
  storedStep?: number;
};

/** For a store that never changes: only whether this is a hydration does. */
const subscribeToNothing = () => () => {};

const Shell = ({
  requestedLocales,
  statedLocale,
  onLocalePreferenceChange,
  payload,
  onSync,
  onFinish,
  onRequestAsset,
  currentStep,
  onStepChange,
  flags,
  analytics,
  posthogClient,
  disableAnalytics = false,
  finishConfirmationDescription,
  onExit,
  completedActions,
  openFinishedAsActive = false,
  reviewMode,
  hideNavigation,
  allowStageNavigation,
  allowUserScaling,
  initialTextScale,
  onTextScaleChange,
  interactionSounds = false,
  initialStageOverrideIndex,
  storedStep,
}: ShellProps) => {
  // The store factory receives a stable forwarder rather than onSync itself
  // (the sync middleware closes over it once at store creation). Hosts
  // commonly pass an inline arrow, which would otherwise force the store to
  // be recreated on every host re-render. The forwarder owns the host's
  // current handler and is told each new one after render.
  const [syncForwarder] = useState(() => {
    let current = onSync;
    const forward: SyncHandler = (...args) => current(...args);
    return {
      forward,
      setCurrent: (next: SyncHandler) => {
        current = next;
      },
    };
  });
  useLayoutEffect(() => {
    syncForwarder.setCurrent(onSync);
  });
  const stableOnSync = syncForwarder.forward;

  // Tracker holder. The AnalyticsProvider mounts asynchronously (dynamic
  // import of posthog-js) so we cannot pass the tracker directly into the
  // store factory. Instead we hand the listener middleware a stable forwarder
  // that delegates to whatever tracker is currently resolved. The middleware
  // keeps a static reference; AnalyticsProvider reports each tracker it
  // resolves through onTrackerChange, which retargets the forwarder.
  const [trackerForwarder] = useState(() => {
    let current: Tracker = NULL_TRACKER;
    const tracker: Tracker = {
      track: (e, ...p) => current.track(e, ...p),
      captureException: (err, p) => current.captureException(err, p),
    };
    return {
      tracker,
      setCurrent: (next: Tracker) => {
        current = next;
      },
    };
  });
  const trackerHolder = trackerForwarder.tracker;
  const onTrackerChange = trackerForwarder.setCurrent;

  // One sound engine for the life of the Shell. The store, created once per
  // payload, is handed the engine, and the engine decides at each change
  // whether sounds are on, so turning them on or off never recreates the
  // store.
  const [soundEngine] = useState(() => createSoundEngine());
  useEffect(() => {
    soundEngine.setEnabled(interactionSounds);
  }, [soundEngine, interactionSounds]);
  useEffect(() => () => soundEngine.dispose(), [soundEngine]);

  const reduxStore = useMemo(
    () =>
      store(payload, {
        onSync: stableOnSync,
        isDevelopment: flags?.isDevelopment,
        tracker: trackerHolder,
        interactionSounds: soundEngine,
      }),
    [payload, stableOnSync, flags?.isDevelopment, trackerHolder, soundEngine],
  );

  // A host that batches writes (see createDebouncedSyncHandler) may be holding
  // recent answers when the document goes away, and a hidden document is not
  // promised any more script at all — mobile browsers suspend a backgrounded
  // tab, and a suspended timer does not fire. Write now, while there is still a
  // page to write from. This is the moment that matters most for an installed
  // PWA: the device is put to sleep seconds after an answer, and whatever was
  // being held would otherwise wait on a timer that only resumes minutes later,
  // into a host that may by then have torn down what the write needed.
  //
  // pagehide covers the navigation/bfcache case the visibility change misses.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const flushIfHidden = () => {
      if (document.visibilityState === 'hidden') {
        void reduxStore.flushSync({ unloading: true });
      }
    };
    const flushNow = () => void reduxStore.flushSync({ unloading: true });
    document.addEventListener('visibilitychange', flushIfHidden);
    window.addEventListener('pagehide', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', flushIfHidden);
      window.removeEventListener('pagehide', flushNow);
    };
  }, [reduxStore]);

  // Teardown backstop. The host has navigated away — an interview exit, a lock
  // screen — so anything a batching host is still holding has to go now, before
  // whatever reads the stored session next: a prompt resume would otherwise
  // hydrate the pre-write snapshot and persist that stale network back over the
  // newer record. Its one limit is that a host whose onSync needs state the
  // teardown itself destroyed (an idle lock clearing its encryption key before
  // unmounting) still rejects the write — flushing here cannot resurrect
  // host-side preconditions. The user-facing exit path therefore awaits the
  // full flush before invoking onExit (Navigation.handleExit) rather than
  // relying on this.
  useEffect(() => {
    return () => {
      void reduxStore.flushSync();
    };
  }, [reduxStore]);

  // In e2e mode, expose the live Redux store to Playwright tests so they can
  // inspect the network/session state directly instead of waiting for a sync
  // round-trip. Mirrors the pattern used by `__e2eMap` in Geospatial.
  useEffect(() => {
    if (!flags?.isE2E || typeof window === 'undefined') return undefined;
    window.__interviewStore = reduxStore;
    return () => {
      if (window.__interviewStore === reduxStore) {
        window.__interviewStore = undefined;
      }
    };
  }, [reduxStore, flags?.isE2E]);

  // Whether this is past the hydration of a server render, which could not read
  // the choice that this tab keeps.
  const hydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  const stageAtStep =
    currentStep === undefined
      ? undefined
      : payload.protocol.stages[currentStep];
  const reentersBeforeFinish =
    openFinishedAsActive &&
    stageAtStep?.type === 'FinishSession' &&
    stageAtStep.mode === 'automatic';
  // A review stops before the finish stage, so a step at or past it enters
  // at the last stage the review can show.
  const finishIndex = payload.protocol.stages.findIndex(
    (stage) => stage.type === 'FinishSession',
  );
  const reviewEnd =
    finishIndex === -1 ? payload.protocol.stages.length : finishIndex;
  const reviewsFromPastEnd =
    reviewMode === true &&
    currentStep !== undefined &&
    currentStep >= reviewEnd;
  // Both enter at a step of the route, which can depend on the language, so
  // the interview is not shown until its language is known.
  const entryKnown = hydrated || !(reentersBeforeFinish || reviewsFromPastEnd);

  // What the route of the saved interview reads of the interview itself, in the
  // language that it opens in.
  const routeValues = useMemo(
    () => ({
      interviewId: payload.session.id,
      protocolName: payload.protocol.name,
      interviewLanguage: interviewLanguageAtOpening({
        interviewId: payload.session.id,
        localization: payload.protocol.localization,
        requestedLocales,
        statedLocale,
      }),
    }),
    [payload.session.id, payload.protocol, statedLocale, requestedLocales],
  );

  // A finished interview reopened to be changed would finish again at once
  // on an automatic finish stage, which also cannot be left backwards, so it
  // enters at the last stage before the interview ended instead. With no such
  // stage it has nothing to change, and stays finished.
  const automaticReentryStep = useMemo(() => {
    if (!entryKnown || !reentersBeforeFinish) return undefined;
    return (
      getLastAvailableAuthoredStageIndex(
        payload.protocol,
        payload.session.network,
        // The interview keeps its finish while it is changed, and the export
        // uses it.
        interviewDate(payload.session.finishTime),
        routeValues,
      ) ?? null
    );
  }, [
    entryKnown,
    reentersBeforeFinish,
    payload.protocol,
    payload.session.finishTime,
    payload.session.network,
    routeValues,
  ]);
  const opensAsActive = openFinishedAsActive && automaticReentryStep !== null;

  // A host that controls the step still holds the automatic finish stage, so
  // moving on from the stage entered instead would ask it for the step it
  // already has, and nothing would change. It is told where the interview
  // re-entered, once.
  const reportReentryStep = useEffectEvent(
    (step: number, meta: StepChangeMeta) => {
      onStepChange?.(step, meta);
    },
  );
  useEffect(() => {
    if (automaticReentryStep === undefined || automaticReentryStep === null) {
      return;
    }
    reportReentryStep(
      automaticReentryStep,
      getInterviewProgress(payload.protocol.stages, automaticReentryStep),
    );
  }, [automaticReentryStep, payload.protocol.stages]);

  // A finished session opens in its completed state, at the finish stage the
  // host recorded, unless the host opens it as an unfinished one.
  const initialCompletion = useMemo<InterviewCompletion | null>(
    () =>
      payload.session.finishTime === null || opensAsActive
        ? null
        : {
            stageId: payload.session.finishStageId ?? null,
            finishedHere: false,
          },
    [payload.session.finishTime, payload.session.finishStageId, opensAsActive],
  );

  const reviewEntry = useMemo(() => {
    if (automaticReentryStep !== undefined && automaticReentryStep !== null) {
      return { currentStep: automaticReentryStep, initialStageOverrideIndex };
    }
    if (!reviewsFromPastEnd) {
      return {
        currentStep,
        initialStageOverrideIndex,
      };
    }

    const lastAvailableStage = getLastAvailableAuthoredStageIndex(
      payload.protocol,
      payload.session.network,
      interviewDate(payload.session.finishTime),
      routeValues,
    );
    const hasAuthoredStage = reviewEnd > 0;

    return {
      currentStep: lastAvailableStage ?? 0,
      initialStageOverrideIndex:
        lastAvailableStage === undefined && hasAuthoredStage
          ? 0
          : initialStageOverrideIndex,
    };
  }, [
    automaticReentryStep,
    currentStep,
    initialStageOverrideIndex,
    payload.protocol,
    payload.session.finishTime,
    payload.session.network,
    reviewEnd,
    reviewsFromPastEnd,
    routeValues,
  ]);

  return (
    <AnalyticsProvider
      analytics={analytics}
      posthogClient={posthogClient}
      disableAnalytics={disableAnalytics || reviewMode === true}
      payload={payload}
      onTrackerChange={onTrackerChange}
    >
      <Provider store={reduxStore}>
        <InteractionSoundsProvider engine={soundEngine}>
          <InterviewLocalization
            requestedLocales={requestedLocales}
            statedLocale={statedLocale}
            onLocalePreferenceChange={onLocalePreferenceChange}
            localeOptions={payload.session.localeOptions}
          >
            <SyncFlushProvider flush={reduxStore.flushSync}>
              <WritesInFlightProvider
                writesSettled={reduxStore.writesSettled}
                trackWrite={reduxStore.trackWrite}
                onWriteRefused={reduxStore.onWriteRefused}
              >
                <ContractProvider
                  onFinish={onFinish}
                  onRequestAsset={onRequestAsset}
                  flags={flags}
                  finishConfirmationDescription={finishConfirmationDescription}
                >
                  <InterviewQueryClientProvider
                    protocolKey={`${payload.protocol.id}\n${payload.protocol.hash}\n${payload.protocol.importedAt}`}
                  >
                    {entryKnown && (
                      <InterviewCompletionProvider
                        // A new payload is a new interview.
                        key={payload.session.id}
                        initialCompletion={initialCompletion}
                        completedActions={completedActions}
                      >
                        <CurrentStepProvider
                          currentStep={reviewEntry.currentStep}
                          onStepChange={onStepChange}
                        >
                          <Interview
                            onExit={onExit}
                            hideNavigation={hideNavigation}
                            allowStageNavigation={
                              allowStageNavigation &&
                              (currentStep === undefined ||
                                onStepChange !== undefined)
                            }
                            allowUserScaling={allowUserScaling}
                            initialTextScale={initialTextScale}
                            onTextScaleChange={onTextScaleChange}
                            initialStageOverrideIndex={
                              reviewEntry.initialStageOverrideIndex
                            }
                            storedStep={storedStep}
                            reviewMode={reviewMode}
                          />
                        </CurrentStepProvider>
                      </InterviewCompletionProvider>
                    )}
                  </InterviewQueryClientProvider>
                </ContractProvider>
              </WritesInFlightProvider>
            </SyncFlushProvider>
          </InterviewLocalization>
        </InteractionSoundsProvider>
      </Provider>
    </AnalyticsProvider>
  );
};

export default Shell;
