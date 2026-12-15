'use client';

import { KeyRound } from 'lucide-react';
import {
  type Ref,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useDispatch, useSelector } from 'react-redux';

import { AppMessage } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';

import { runtimeMessages as messages } from '../i18n/runtimeMessages';
import { usePassphrase } from '../interfaces/Anonymisation/usePassphrase';
import {
  dismissPassphrasePrompter,
  passphrasePrompterDismissed,
} from '../store/modules/ui';
import { NoticeIcon } from '../toast/noticeIcons';
import { useInterviewToast } from '../toast/useInterviewToast';
import PassphraseOverlay from './PassphraseOverlay';
import SessionControl from './SessionControl';

const PASSPHRASE_TOAST_ID = 'passphrase-prompter';

/** The passphrase toast's icon: a key that turns in its lock and back. */
export function PassphraseNoticeIcon() {
  return (
    <NoticeIcon
      icon={KeyRound}
      animate={{ rotate: [0, -50, -50, 0] }}
      transition={{
        duration: 1.1,
        times: [0, 0.35, 0.65, 1],
        ease: 'easeInOut',
      }}
    />
  );
}

/**
 * The interview's passphrase prompter. While the screen needs the
 * passphrase, a toast asks for it, and clicking the toast opens the dialog
 * that takes it. Once the participant closes the toast, the key button beside
 * Exit does the same. The toast comes back only when the participant tries to
 * give an answer that needs the passphrase (`requirePassphrase` with
 * `remind`).
 */
export function usePassphrasePrompter() {
  const dispatch = useDispatch();
  const { showPassphrasePrompter, passphraseChosen } = usePassphrase();
  const dismissed = useSelector(passphrasePrompterDismissed);
  const { showToast, closeToast } = useInterviewToast();
  // Whether the open dialog chooses the interview's passphrase or asks for
  // it, fixed when it opens so that it does not change while it closes.
  const [overlay, setOverlay] = useState({ show: false, choosing: false });
  const descriptionId = useId();

  // Closing the toast takes its focused close button away, so focus moves to
  // the key button that replaces it, once: not when the key button appears
  // again on a later screen.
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

  // The toast is added once each time it is shown, so its click reads the
  // current `open`.
  const openRef = useRef(open);
  useLayoutEffect(() => {
    openRef.current = open;
  });

  const toastShown = showPassphrasePrompter && !dismissed;

  useEffect(() => {
    if (!toastShown) return undefined;
    // The Shell's toast stack starts listening in an effect of its own, which
    // runs after this one when both mount together, so the toast is added a
    // moment later.
    const timeout = setTimeout(() => {
      showToast({
        id: PASSPHRASE_TOAST_ID,
        variant: 'warning',
        icon: PassphraseNoticeIcon,
        description: <AppMessage message={messages.protectedAnswersLocked} />,
        timeout: 0,
        onClick: () => openRef.current(),
        onClose: () => {
          setKeyButtonTakesFocus(true);
          dispatch(dismissPassphrasePrompter());
        },
        testId: 'passphrase-banner',
      });
    }, 0);
    return () => {
      clearTimeout(timeout);
      closeToast(PASSPHRASE_TOAST_ID);
    };
  }, [toastShown, showToast, closeToast, dispatch]);

  return {
    shown: showPassphrasePrompter,
    keyShown: showPassphrasePrompter && dismissed,
    keyButtonTakesFocus,
    keyButtonFocused,
    open,
    descriptionId,
    overlay: (
      <>
        {/* The key button's description, for screen readers. */}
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
 * The session control that asks for the passphrase once its toast has been
 * closed. Its dot says the screen still needs it.
 */
export function PassphraseKeyButton({
  ref,
  prompter,
}: {
  /** The shell's element, for `AnimatePresence`. */
  ref?: Ref<HTMLDivElement>;
  prompter: Prompter;
}) {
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
    <SessionControl ref={ref}>
      <IconButton
        variant="text"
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
        className="bg-warning pointer-events-none absolute inset-e-0 top-0 size-3 rounded-full ring-2 ring-(--published-bg)"
      />
    </SessionControl>
  );
}
