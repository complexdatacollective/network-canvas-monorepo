'use client';

import { ChevronRight, KeyRound } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useId, useState } from 'react';

import { AppMessage } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

import { runtimeMessages as messages } from '../i18n/runtimeMessages';
import { usePassphrase } from '../interfaces/Anonymisation/usePassphrase';
import PassphraseOverlay from './PassphraseOverlay';

/**
 * The state of the interview's passphrase prompter: whether the screen needs
 * the passphrase, whether the participant has dismissed the banner that asks
 * for it, how to open the dialog that takes it, and the dialog itself.
 */
export function usePassphrasePrompter() {
  const { showPassphrasePrompter, passphraseChosen } = usePassphrase();
  // Whether the open dialog chooses the interview's passphrase or asks for
  // it, fixed when it opens so that it does not change while it closes.
  const [overlay, setOverlay] = useState({ show: false, choosing: false });
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const descriptionId = useId();

  // Dismissing the banner unmounts its focused close button, so focus moves
  // to the key button that replaces it, once: not when the key button
  // appears again on a later screen.
  const [keyButtonTakesFocus, setKeyButtonTakesFocus] = useState(false);
  const keyButtonFocused = useCallback(() => setKeyButtonTakesFocus(false), []);

  const open = useCallback(
    () => setOverlay({ show: true, choosing: !passphraseChosen }),
    [passphraseChosen],
  );
  const close = useCallback(
    () => setOverlay((current) => ({ ...current, show: false })),
    [],
  );

  return {
    shown: showPassphrasePrompter,
    bannerShown: showPassphrasePrompter && !bannerDismissed,
    keyShown: showPassphrasePrompter && bannerDismissed,
    dismissBanner: () => {
      setKeyButtonTakesFocus(true);
      setBannerDismissed(true);
    },
    keyButtonTakesFocus,
    keyButtonFocused,
    open,
    descriptionId,
    overlay: (
      <>
        {/* The tooltip opens only on hover or focus, so screen readers get
            the same explanation as the button's description. */}
        <span id={descriptionId} hidden>
          <AppMessage message={messages.protectedAnswersLocked} />
        </span>
        <PassphraseOverlay
          show={overlay.show}
          choosing={overlay.choosing}
          onAccepted={close}
          onClose={close}
        />
      </>
    ),
  };
}

type Prompter = ReturnType<typeof usePassphrasePrompter>;

/**
 * Floats at the top centre while the screen needs the interview's passphrase,
 * over the prompt heading without moving it. Selecting anywhere on it asks for
 * the passphrase; dismissing it leaves the key button beside Exit.
 */
export function PassphraseBanner({ prompter }: { prompter: Prompter }) {
  const reduceMotion = usePrefersReducedMotion() ?? false;

  return (
    <motion.div
      layoutId="passphrase-prompter"
      transition={reduceMotion ? { duration: 0 } : springs.snap}
      className="control-glass border-warning pointer-events-auto flex max-w-2xl items-center gap-2 rounded-full py-1 ps-1 pe-1"
    >
      <button
        type="button"
        onClick={prompter.open}
        className="focusable flex min-w-0 flex-1 items-center gap-4 rounded-full py-1 ps-1 pe-2 text-start text-sm"
        data-testid="passphrase-banner"
      >
        <span className="bg-warning text-warning-contrast grid size-10 shrink-0 place-items-center rounded-full">
          <KeyRound aria-hidden className="motion-safe:animate-shake size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <AppMessage message={messages.protectedAnswersLocked} />
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 rtl:rotate-180" />
      </button>
      <CloseButton size="sm" onClick={prompter.dismissBanner} />
    </motion.div>
  );
}

/**
 * The session control that asks for the passphrase once its banner has been
 * dismissed. Its dot says the screen still needs it.
 */
export function PassphraseKeyButton({ prompter }: { prompter: Prompter }) {
  const reduceMotion = usePrefersReducedMotion() ?? false;
  const { keyButtonTakesFocus, keyButtonFocused } = prompter;
  const focusOnMount = useCallback(
    (element: HTMLButtonElement | null) => {
      if (!element || !keyButtonTakesFocus) return;
      keyButtonFocused();
      element.focus();
    },
    [keyButtonTakesFocus, keyButtonFocused],
  );

  return (
    <motion.div
      layoutId="passphrase-prompter"
      transition={reduceMotion ? { duration: 0 } : springs.snap}
      className="relative rounded-full"
    >
      <IconButton
        variant="glass"
        className="border-current/20"
        icon={<KeyRound />}
        aria-label="Passphrase"
        aria-describedby={prompter.descriptionId}
        lang="en"
        onClick={prompter.open}
        ref={focusOnMount}
        data-testid="passphrase-button"
      />
      <span
        aria-hidden
        className="bg-warning ring-background pointer-events-none absolute inset-e-0 top-0 size-3 rounded-full ring-2"
      />
    </motion.div>
  );
}
