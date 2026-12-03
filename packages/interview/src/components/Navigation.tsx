'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import { Drawer } from '@base-ui/react/drawer';
import {
  ChevronLeft,
  ChevronRight,
  Languages,
  List,
  LogOut,
} from 'lucide-react';
import { motion } from 'motion/react';
import { type Ref, useCallback, useId, useRef, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { springs } from '@codaco/fresco-ui/motion';
import LocaleSwitcher from '@codaco/fresco-ui/navigation/LocaleSwitcher';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import {
  defineToolbarChild,
  SegmentedToolbar,
  ToolbarGroup,
  ToolbarIconButton,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { navigationMessages as messages } from '../i18n/navigationMessages';
import { useProtocolLocale } from '../localization/ProtocolLocalizationProvider';
import type { UnavailableStage } from '../selectors/skip-logic';
import { useSyncFlush } from '../store/SyncFlushContext';
import PassphrasePrompter, {
  usePassphrasePrompter,
} from './PassphrasePrompter';
import ReadyToContinueAnnouncer from './ReadyToContinueAnnouncer';
import StagesMenu, { STAGES_MENU_LIST_ID } from './StagesMenu';
import TextSizeControl, { useTextSizeChoice } from './TextSizeControl';

const describeExitError = () => <AppMessage message={messages.exitFailed} />;

/**
 * Lets the participant change the interview language from any screen, with
 * the same choice a Language Chooser stage offers.
 */
const LanguageSwitcherControl = defineToolbarChild(
  function LanguageSwitcherControl({ ref }: { ref?: Ref<HTMLButtonElement> }) {
    const { locale, options, setLocale } = useProtocolLocale();
    const label = 'Interview language';
    const autonym = (
      options.find((option) => option.locale === locale) ?? options[0]
    )?.label;

    return (
      <LocaleSwitcher
        options={options}
        value={locale}
        onChange={(next) => {
          if (next !== null) setLocale(next);
        }}
        label={label}
        display="icon"
        icon={<Languages aria-hidden />}
        side="top"
        renderTrigger={
          <ToolbarIconButton
            ref={ref}
            icon={<Languages aria-hidden />}
            // The same name the switcher gives its trigger.
            aria-label={`${label}: ${autonym}`}
            lang="en"
            tooltip={false}
          />
        }
      />
    );
  },
);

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
  textScale?: number;
  onTextScaleChange?: (scale: number) => void;
  goToStage?: (
    targetIndex: number,
    confirmUnavailable?: (availability: UnavailableStage) => Promise<boolean>,
  ) => Promise<void>;
};

/**
 * The interview's progress, as a strip along the top of the screen, and its
 * controls, as a floating toolbar in the bottom corner at the end of the line
 * (bottom right, or bottom left in a right-to-left interview). Back, the list
 * of screens and Next form one group; Exit, the text size, the interview
 * language and the passphrase, when they are offered, form a second group
 * before it. Both are positioned over the stage, which fills the screen.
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

  const optionsShown =
    !!onExit || userScalingEnabled || showLanguageSwitcher || passphrase.shown;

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
  const textSize = useTextSizeChoice({
    scales: TEXT_SCALE_OPTIONS,
    value: shownTextScale,
    onChange: (scale) => onTextScaleChange?.(scale),
  });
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

  const handleCardsClosed = useCallback(() => setMenuOpen(false), []);

  const handleSelectStage = useCallback(
    (index: number) => {
      pendingStageRef.current = index;
      closeMenu(false);
    },
    [closeMenu],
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
      <motion.nav
        // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
        aria-label="Interview navigation"
        lang="en"
        // A band along the bottom of the screen, below the stage, with the
        // toolbar at its end.
        className="relative z-40 flex w-full shrink-0 justify-end p-4 pb-[calc(--spacing(4)+env(safe-area-inset-bottom))]"
        initial={shouldReduceMotion ? false : { opacity: 0, y: '100%' }}
        animate={{ opacity: 1, y: 0 }}
        transition={springs.glide}
      >
        <SegmentedToolbar
          // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
          aria-label="Interview controls"
          size="lg"
          // When the toolbar is too long for the screen, Next stays in view.
          restAt="end"
        >
          {optionsShown && (
            // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
            <ToolbarGroup key="options" aria-label="Interview options">
              {onExit && (
                <ToolbarIconButton
                  key="exit"
                  onClick={() => void handleExit()}
                  icon={<LogOut />}
                  // oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English
                  aria-label={reviewMode ? 'Exit review' : 'Exit interview'}
                  tooltip={false}
                  data-testid="exit-button"
                />
              )}
              {userScalingEnabled && (
                <TextSizeControl key="text-size" handle={textSize.handle} />
              )}
              {showLanguageSwitcher && (
                <LanguageSwitcherControl key="language" />
              )}
              {passphrase.shown && (
                <PassphrasePrompter
                  key="passphrase"
                  onOpen={passphrase.open}
                  descriptionId={passphrase.descriptionId}
                />
              )}
            </ToolbarGroup>
          )}
          {optionsShown && <ToolbarSeparator key="separator" />}
          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
          <ToolbarGroup key="steps" aria-label="Move through the interview">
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
            {stageNavigationEnabled && (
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
            )}
            <ToolbarIconButton
              key="next"
              ref={forwardButtonRef}
              // Filled, so Next stands out from Back; green once the
              // participant can continue. The glow stays inside the
              // toolbar's 5px of headroom.
              variant="default"
              className={cx(
                pulseNext &&
                  'bg-success ui-enabled:hover:bg-success outline-success',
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
          </ToolbarGroup>
        </SegmentedToolbar>
        <ReadyToContinueAnnouncer
          ready={pulseNext}
          screenId={screenId}
          descriptionId={readyDescriptionId}
        />
      </motion.nav>
      {userScalingEnabled && textSize.popover}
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
