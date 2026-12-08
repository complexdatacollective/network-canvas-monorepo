'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import { Drawer } from '@base-ui/react/drawer';
import { ChevronLeft, ChevronRight, List, LogOut } from 'lucide-react';
import { AnimatePresence, LayoutGroup } from 'motion/react';
import { type Ref, useCallback, useId, useRef, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { AppMessage } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { springs } from '@codaco/fresco-ui/motion';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  SegmentedToolbar,
  ToolbarGroup,
  ToolbarIconButton,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@codaco/fresco-ui/Tooltip';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { navigationMessages as messages } from '../i18n/navigationMessages';
import type { UnavailableStage } from '../selectors/skip-logic';
import { useSyncFlush } from '../store/SyncFlushContext';
import DisplayOptionsButton, { useDisplayOptions } from './DisplayOptions';
import {
  PassphraseBanner,
  PassphraseKeyButton,
  usePassphrasePrompter,
} from './PassphrasePrompter';
import ReadyToContinueAnnouncer from './ReadyToContinueAnnouncer';
import {
  ClusterDynamicValues,
  StageChromeBottomRow,
  useChromeZone,
} from './StageChrome';
import StagesMenu, { STAGES_MENU_LIST_ID } from './StagesMenu';

const describeExitError = () => <AppMessage message={messages.exitFailed} />;

/**
 * Reports an element's height whenever it changes, so the Shell can give the
 * stage room for the controls that float over it.
 */
function useHeightReporter(report?: (height: number) => void) {
  return useCallback(
    (element: HTMLElement | null) => {
      if (!element || !report || typeof ResizeObserver === 'undefined') {
        return undefined;
      }
      const observer = new ResizeObserver(([entry]) => {
        if (entry) report(entry.borderBoxSize?.[0]?.blockSize ?? 0);
      });
      observer.observe(element);
      return () => observer.disconnect();
    },
    [report],
  );
}

/**
 * Reports an element's width whenever it changes, and 0 once it has gone.
 */
function useWidthReporter(report?: (width: number) => void) {
  return useCallback(
    (element: HTMLElement | null) => {
      if (!element || !report || typeof ResizeObserver === 'undefined') {
        return undefined;
      }
      const observer = new ResizeObserver(([entry]) => {
        if (entry) report(entry.borderBoxSize?.[0]?.inlineSize ?? 0);
      });
      observer.observe(element);
      return () => {
        observer.disconnect();
        report(0);
      };
    },
    [report],
  );
}

/**
 * Participant-selectable text-size multipliers. 1 is the Shell's responsive
 * default; the bounds mirror classic Interviewer's Interface Scale setting.
 * The Shell snaps a host's `initialTextScale` to this list so the stepped
 * control always presents one of these values.
 */
export const TEXT_SCALE_OPTIONS = [0.9, 1, 1.1, 1.2, 1.3];

type NavigationProps = {
  moveBackward: () => void;
  moveForward: () => void;
  disableMoveForward?: boolean;
  disableMoveBackward?: boolean;
  pulseNext: boolean;
  // Identifies the stage and prompt on screen, so the ready sentence is added
  // once for each screen.
  screenId: string;
  progress: number;
  forwardButtonRef?: Ref<HTMLButtonElement>;
  backButtonRef?: Ref<HTMLButtonElement>;
  onExit?: () => void;
  reviewMode?: boolean;
  allowStageNavigation?: boolean;
  allowUserScaling?: boolean;
  /**
   * Offer the interview's languages from the toolbar. Only for a protocol
   * that declares more than one; needs a `ProtocolLocalizationProvider`
   * around it.
   */
  showLanguageSwitcher?: boolean;
  /**
   * Told the heights of the rows of controls: the top row, the cluster alone,
   * and the whole bottom row, which grows with an open drawer or a tall
   * bottom-start control.
   */
  onTopRowHeightChange?: (height: number) => void;
  /** The width of the session controls at the top start: Exit and the rest. */
  onSessionControlsWidthChange?: (width: number) => void;
  onClusterHeightChange?: (height: number) => void;
  onBottomRowHeightChange?: (height: number) => void;
  textScale?: number;
  onTextScaleChange?: (scale: number) => void;
  goToStage?: (
    targetIndex: number,
    confirmUnavailable?: (availability: UnavailableStage) => Promise<boolean>,
  ) => Promise<void>;
};

/**
 * The interview's progress and controls, floating over the stage, which fills
 * the screen. Each kind of control has one place:
 *
 * - a progress strip along the top edge;
 * - at the top start, the session controls: Exit, Display options (text size
 *   and language), and the passphrase key once its banner is dismissed;
 * - at the top centre, the banner that asks for the passphrase;
 * - along the bottom, a row with the stage's controls at its start
 *   (`bottomStart`), one stage-level item at its centre (`bottomCentre`), and
 *   the navigation cluster at its end: the stage's own segments, then Back,
 *   the list of screens and Next.
 *
 * Start and end follow the interview's direction.
 */
const Navigation = ({
  moveBackward,
  moveForward,
  disableMoveForward,
  disableMoveBackward,
  pulseNext,
  screenId,
  progress,
  forwardButtonRef,
  backButtonRef,
  onExit,
  reviewMode,
  allowStageNavigation,
  allowUserScaling,
  showLanguageSwitcher = false,
  onTopRowHeightChange,
  onSessionControlsWidthChange,
  onClusterHeightChange,
  onBottomRowHeightChange,
  textScale = 1,
  onTextScaleChange,
  goToStage,
}: NavigationProps) => {
  // The Shell lays the navigation out in the interview's direction, so in a
  // right-to-left interview Back points right.
  const isRtl = useDirection() === 'rtl';
  /* oxlint-disable direction/inline-arrow-turns -- each arrow is chosen by the direction, so neither is turned as well */
  const BackIcon = isRtl ? ChevronRight : ChevronLeft;
  const ForwardIcon = isRtl ? ChevronLeft : ChevronRight;
  /* oxlint-enable direction/inline-arrow-turns */

  const shouldReduceMotion = usePrefersReducedMotion() ?? false;

  const stageNavigationEnabled = !!allowStageNavigation && !!goToStage;

  // The text-size control needs both the opt-in flag and a change handler —
  // one without the other would render a dead control.
  const userScalingEnabled = !!allowUserScaling && !!onTextScaleChange;

  const passphrase = usePassphrasePrompter();
  const stageSegments = useChromeZone('cluster');
  // A stage's main action set into the toolbar is a segment's size, so the
  // toolbar takes larger segments while there is one, to give it room.
  const hasClusterAction = useChromeZone('clusterAction').length > 0;
  const topRowRef = useHeightReporter(onTopRowHeightChange);
  const sessionControlsRef = useWidthReporter(onSessionControlsWidthChange);
  const clusterRef = useHeightReporter(onClusterHeightChange);
  const bottomRowRef = useHeightReporter(onBottomRowHeightChange);

  const matchedTextScaleIndex = TEXT_SCALE_OPTIONS.findIndex(
    (scale) => scale === textScale,
  );
  // Shell-provided values are snapped to TEXT_SCALE_OPTIONS. Keep Navigation
  // robust when rendered directly by falling back to the default multiplier.
  const textScaleIndex =
    matchedTextScaleIndex === -1
      ? TEXT_SCALE_OPTIONS.findIndex((scale) => scale === 1)
      : matchedTextScaleIndex;
  const shownTextScale = TEXT_SCALE_OPTIONS[textScaleIndex] ?? 1;
  const readyDescriptionId = useId();

  const { confirm } = useDialog();
  const portalContainer = usePortalContainer();
  const flushPendingSync = useSyncFlush();

  // `menuOpen` drives the drawer panel; `menuSettled` drives the staggered
  // enter/exit of the cards inside it. On open we flip `menuSettled` only once
  // the panel has finished sliding in; on close we flip it first and let the
  // StagesMenu report back (`handleCardsClosed`) once the cards have animated
  // out, so the panel slides away only after — never over — the stagger.
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuSettled, setMenuSettled] = useState(false);
  const pendingStageRef = useRef<number | null>(null);

  const confirmUnavailable = useCallback(
    async (availability: UnavailableStage) =>
      (await confirm({
        title: <AppMessage message={messages.showTitle} />,
        description: (
          <AppMessage
            message={
              availability.kind === 'bypassed'
                ? messages.outsidePath
                : messages.hiddenScreen
            }
          />
        ),
        confirmLabel: <AppMessage message={messages.showScreen} />,
        cancelLabel: <AppMessage message={commonMessages.cancel} />,
        intent: 'warning',
        onConfirm: () => {},
      })) === true,
    [confirm],
  );

  const handleExit = useCallback(async () => {
    if (!onExit) return;
    await confirm({
      title: (
        <AppMessage
          message={
            reviewMode ? messages.exitReviewTitle : messages.exitInterview
          }
        />
      ),
      description: (
        <AppMessage
          message={
            reviewMode
              ? messages.exitReviewDescription
              : messages.exitInterviewDescription
          }
        />
      ),
      confirmLabel: (
        <AppMessage
          message={reviewMode ? messages.exitReview : messages.exitInterview}
        />
      ),
      cancelLabel: <AppMessage message={commonMessages.cancel} />,
      intent: 'warning',
      // Hand control back to the host only after pending session state is
      // written. The Shell's unmount-cleanup flush alone cannot enqueue the
      // final snapshot synchronously when a write is already on the wire (it
      // must await that write first), so a host that navigates on exit —
      // unmounting the Shell — could re-read the session between the
      // in-flight write and the final one. Exit is the one teardown the
      // Shell controls, so wait out the full flush here; it never rejects
      // and typically resolves in milliseconds. It runs while the
      // confirmation is still open, so nothing more can be asked of the
      // interview between the flush and the hand-over. When the host refuses
      // an answer or the interview language, the confirmation stays open
      // with an error, so the participant sees why and can try again; when
      // they cancel while it is saved, the interview stays open. Cancelling
      // is safe while the flush runs: the answers it saves belong to the
      // interview either way, and the hand-over is what it stops.
      abortable: true,
      describeError: describeExitError,
      onConfirm: async (signal) => {
        const stored = await flushPendingSync();
        if (signal.aborted) return;
        if (!stored) throw new Error('The interview could not be saved');
        onExit();
      },
    });
  }, [confirm, onExit, reviewMode, flushPendingSync]);

  const closeMenu = useCallback(
    (immediate: boolean) => {
      setMenuSettled(false);
      // Defer the panel slide to `handleCardsClosed` when cards are on screen;
      // otherwise (still opening, or a swipe already carried it off) close now.
      if (immediate || !menuSettled) {
        setMenuOpen(false);
      }
    },
    [menuSettled],
  );

  const displayOptions = useDisplayOptions({
    textSize: userScalingEnabled
      ? {
          scales: TEXT_SCALE_OPTIONS,
          value: shownTextScale,
          onChange: (scale) => onTextScaleChange(scale),
        }
      : undefined,
    showLanguages: showLanguageSwitcher,
  });

  const handleCardsClosed = useCallback(() => setMenuOpen(false), []);

  const handleSelectStage = useCallback(
    (index: number) => {
      pendingStageRef.current = index;
      closeMenu(false);
    },
    [closeMenu],
  );

  const stageGroup = stageSegments.length > 0 && (
    // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
    <ToolbarGroup key="stage" aria-label="Screen controls">
      {stageSegments}
    </ToolbarGroup>
  );
  const backButton = (
    <ToolbarIconButton
      key="back"
      ref={backButtonRef}
      onClick={moveBackward}
      disabled={disableMoveBackward}
      icon={<BackIcon />}
      aria-label="Previous Step"
      tooltip={false}
      data-testid="previous-button"
    />
  );
  const displayOptionsButton = displayOptions.shown && (
    <DisplayOptionsButton options={displayOptions} />
  );
  const stagesButton = stageNavigationEnabled && (
    <ToolbarIconButton
      key="stages"
      onClick={() => setMenuOpen(true)}
      icon={<List />}
      aria-haspopup="dialog"
      aria-expanded={menuOpen}
      // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
      aria-label="Go to another screen"
      tooltip={false}
    />
  );
  const nextButton = (
    <ToolbarIconButton
      key="next"
      ref={forwardButtonRef}
      // Filled, so Next stands out from Back; green once the participant can
      // continue. The glow stays inside the toolbar's 5px of headroom.
      variant="default"
      className={cx(
        pulseNext && 'bg-success ui-enabled:hover:bg-success outline-success',
        pulseNext &&
          !shouldReduceMotion &&
          'animate-pulse-glow [--pulse-glow-spread:4px]',
      )}
      onClick={moveForward}
      disabled={disableMoveForward}
      icon={<ForwardIcon strokeWidth="3px" />}
      aria-label="Next Step"
      aria-describedby={pulseNext ? readyDescriptionId : undefined}
      tooltip={false}
      data-testid="next-button"
    />
  );

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-[env(safe-area-inset-top)] z-40 h-1.5">
        <ProgressBar
          percentProgress={progress}
          orientation="horizontal"
          tone="success"
          // The fill has a rounded leading end.
          className="size-full rounded-none *:*:rounded-e-full"
        />
      </div>
      {/* The banner shrinks into the key button when it is dismissed. */}
      <LayoutGroup id="interview-session-controls">
        <div
          ref={topRowRef}
          className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-start gap-2 p-4 pt-[calc(--spacing(4)+env(safe-area-inset-top))] *:pointer-events-auto"
        >
          <div ref={sessionControlsRef} className="flex items-start gap-2">
            {onExit && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <IconButton
                      variant="glass"
                      className="border-current/20"
                      onClick={() => void handleExit()}
                      icon={<LogOut />}
                      // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
                      aria-label={reviewMode ? 'Exit review' : 'Exit interview'}
                      lang="en"
                      data-testid="exit-button"
                    />
                  }
                />
                <TooltipContent>
                  <AppMessage
                    message={
                      reviewMode ? messages.exitReview : messages.exitInterview
                    }
                  />
                </TooltipContent>
              </Tooltip>
            )}
            {displayOptionsButton}
            <AnimatePresence initial={false}>
              {passphrase.keyShown && (
                <PassphraseKeyButton key="key" prompter={passphrase} />
              )}
            </AnimatePresence>
          </div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-[calc(--spacing(4)+env(safe-area-inset-top))] z-40 flex justify-center px-32">
          <AnimatePresence initial={false}>
            {passphrase.bannerShown && (
              <PassphraseBanner key="banner" prompter={passphrase} />
            )}
          </AnimatePresence>
        </div>
      </LayoutGroup>
      <StageChromeBottomRow
        ref={bottomRowRef}
        // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
        aria-label="Interview navigation"
        initial={shouldReduceMotion ? false : { opacity: 0, y: '100%' }}
        animate={{ opacity: 1, y: 0 }}
        transition={springs.glide}
      >
        <div ref={clusterRef} className="min-w-0" data-interview-toolbar>
          <ClusterDynamicValues>
            <SegmentedToolbar
              // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
              aria-label="Interview controls"
              size={hasClusterAction ? 'xl' : 'lg'}
              // When the toolbar is too long for the screen, Next stays in view.
              restAt="end"
              // Room at its start for a stage's main action set into it, and
              // above and below it for the badge on the action's top edge.
              className={cx(
                'ps-[calc(--spacing(1.5)+var(--cluster-action,0px))]',
                hasClusterAction && 'py-3',
              )}
            >
              {/* Divides the stage's main action, set into the start, from
                  the rest. */}
              {hasClusterAction && <ToolbarSeparator key="action-separator" />}
              {stageGroup}
              {stageGroup && <ToolbarSeparator key="separator" />}
              {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
              <ToolbarGroup key="steps" aria-label="Move through the interview">
                {backButton}
                {stagesButton}
                {nextButton}
              </ToolbarGroup>
            </SegmentedToolbar>
          </ClusterDynamicValues>
          <ReadyToContinueAnnouncer
            ready={pulseNext}
            screenId={screenId}
            descriptionId={readyDescriptionId}
          />
        </div>
      </StageChromeBottomRow>
      {displayOptions.popover}
      {passphrase.overlay}
      {stageNavigationEnabled && (
        <Drawer.Root
          open={menuOpen}
          onOpenChange={(next, details) => {
            if (next) {
              setMenuOpen(true);
              return;
            }
            // A swipe has already carried the panel off, so close immediately;
            // dismissals via the backdrop/Escape defer to the card exit.
            closeMenu(details.reason === 'swipe');
          }}
          onOpenChangeComplete={(next) => {
            if (next) {
              setMenuSettled(true);
              return;
            }
            const target = pendingStageRef.current;
            pendingStageRef.current = null;
            if (target !== null) {
              void goToStage?.(target, confirmUnavailable);
            }
          }}
          swipeDirection="down"
        >
          <Drawer.Portal container={portalContainer ?? undefined}>
            <Drawer.Backdrop className="bg-overlay publish-colors fixed inset-0 backdrop-blur-xs transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
            <Drawer.Viewport className="fixed inset-x-0 bottom-0">
              <Drawer.Popup
                aria-label="Go to another screen"
                initialFocus={() =>
                  document.getElementById(STAGES_MENU_LIST_ID)
                }
                className={cx(
                  'bg-surface elevation-medium flex flex-col overflow-hidden transition-transform duration-300 ease-out',
                  'data-swiping:duration-0 motion-reduce:transition-none',
                  'max-h-[85vh] w-full transform-[translateY(var(--drawer-swipe-movement-y,0px))] data-ending-style:transform-[translateY(100%)] data-starting-style:transform-[translateY(100%)]',
                )}
              >
                <StagesMenu
                  onSelect={handleSelectStage}
                  open={menuSettled}
                  onClosed={handleCardsClosed}
                />
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </>
  );
};

export default Navigation;
