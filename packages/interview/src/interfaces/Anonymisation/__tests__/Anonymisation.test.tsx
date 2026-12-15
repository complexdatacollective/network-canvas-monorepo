import { Toast } from '@base-ui/react/toast';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { NcNode } from '@codaco/shared-consts';

import { testId } from '../../../__tests__/testIds';
import { AnalyticsContext } from '../../../analytics/AnalyticsContext';
import type { Tracker } from '../../../analytics/tracker';
import { CurrentStepProvider } from '../../../contexts/CurrentStepContext';
import { StageMetadataProvider } from '../../../contexts/StageMetadataContext';
import useInterviewNavigation from '../../../hooks/useInterviewNavigation';
import { InterviewI18nProvider } from '../../../i18n/InterviewI18nProvider';
import {
  InterviewToastProvider,
  InterviewToastViewport,
} from '../../../toast/InterviewToast';
import type { StageProps } from '../../../types';
import { TestProtocolLocalization } from '../../__tests__/TestProtocolLocalization';
import Anonymisation from '../Anonymisation';
import { unlockEncryption } from '../unlockEncryption';
import {
  createEncryptionStore,
  makeEncryptedPerson,
  unlockWith,
} from './encryptionFixtures';

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class ImmediateIntersectionObserver implements IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds: readonly number[] = [];
  private callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
  }

  // Reported after mount, as a real observer would.
  observe(target: Element) {
    const bounds = target.getBoundingClientRect();
    queueMicrotask(() =>
      this.callback(
        [
          {
            target,
            isIntersecting: true,
            intersectionRatio: 1,
            boundingClientRect: bounds,
            intersectionRect: bounds,
            rootBounds: null,
            time: 0,
          },
        ],
        this,
      ),
    );
  }

  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver);
  vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver);
});

afterEach(() => {
  vi.restoreAllMocks();
});

type AnonymisationStage = StageProps<'Anonymisation'>['stage'];

// Shown above the field when the passphrase chosen earlier is asked for again.
const VERIFY_LINE =
  'Some answers here are protected by your passphrase. Enter your passphrase to see and change them.';

// The advice given while a passphrase is chosen in the passphrase dialog. The
// stage never shows it: it gives the protocol's explanation instead.
const CHOOSING_ADVICE = /Keep it safe/;

/**
 * Holds every key derivation until released, so the check of a passphrase
 * can be observed while it is under way. Counts the derivations started.
 */
function holdKeyDerivation() {
  const derive = crypto.subtle.deriveKey.bind(crypto.subtle);
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  const deriveKey = vi
    .spyOn(crypto.subtle, 'deriveKey')
    .mockImplementation(async (...args) => {
      await released;
      return derive(...args);
    });
  return { deriveKey, release };
}

function renderStage({
  nodes = [],
  validation,
}: {
  nodes?: NcNode[];
  validation?: AnonymisationStage['validation'];
} = {}) {
  const stage: AnonymisationStage = {
    id: testId('anonymisation'),
    type: 'Anonymisation',
    label: { en: 'Protect your answers' },
    explanationText: {
      en: '# Protect your answers\n\nSome of your answers are protected by a passphrase.',
    },
    validation,
  };
  const store = createEncryptionStore(nodes, [
    stage,
    {
      id: testId('next-screen'),
      type: 'Information',
      label: { en: 'Next screen' },
      content: { en: '# Next screen' },
    },
  ]);

  const onStepChange = vi.fn();
  let moveForward: () => Promise<void> = () => Promise.resolve();
  let setStageShown: (shown: boolean) => void = () => {};

  // The stage, and the Shell's toast stack, which outlasts it.
  function Harness() {
    const navigation = useInterviewNavigation(0);
    moveForward = navigation.moveForward;
    const [stageShown, setShown] = useState(true);
    setStageShown = setShown;
    return (
      <StageMetadataProvider value={navigation.registerBeforeNext}>
        {stageShown && (
          <Anonymisation
            stage={stage}
            getNavigationHelpers={() => ({
              moveForward: () => void navigation.moveForward(),
              moveBackward: () => void navigation.moveBackward(),
            })}
          />
        )}
      </StageMetadataProvider>
    );
  }

  const toastManager = Toast.createToastManager();

  const captureException = vi.fn<Tracker['captureException']>();
  const tracker: Tracker = { track: vi.fn(), captureException };

  const { unmount } = render(
    <AnalyticsContext.Provider value={tracker}>
      <Provider store={store}>
        <TestProtocolLocalization>
          <InterviewI18nProvider>
            <CurrentStepProvider currentStep={0} onStepChange={onStepChange}>
              <InterviewToastProvider toastManager={toastManager}>
                <Harness />
                <Toast.Provider toastManager={toastManager}>
                  <InterviewToastViewport />
                </Toast.Provider>
              </InterviewToastProvider>
            </CurrentStepProvider>
          </InterviewI18nProvider>
        </TestProtocolLocalization>
      </Provider>
    </AnalyticsContext.Provider>,
  );

  /** Presses Next, and resolves once the stage has decided. */
  const next = () =>
    act(async () => {
      await moveForward();
    });

  /** Presses Next, without waiting for the stage to decide. */
  const startNext = () => {
    let leaving: Promise<void> = Promise.resolve();
    act(() => {
      leaving = moveForward();
    });
    return leaving;
  };

  /** Takes the stage away, as leaving it does, and keeps the toast stack. */
  const leaveStage = () => act(() => setStageShown(false));

  return {
    store,
    onStepChange,
    next,
    startNext,
    leaveStage,
    unmount,
    captureException,
    user: userEvent.setup(),
  };
}

// Each label also carries a visual required marker.
const passphraseField = () =>
  screen.findByLabelText(/^Passphrase/, { selector: 'input' });
const confirmField = () =>
  screen.queryByLabelText(/^Confirm Passphrase/, { selector: 'input' });
const submitButton = () => screen.getByRole('button', { name: 'Submit' });
const PASSPHRASE_ACCEPTED = 'Passphrase accepted! Click "Next" to continue.';

/** The toast that says the passphrase was accepted. */
const acceptedToast = () =>
  screen.findByRole('dialog', { description: PASSPHRASE_ACCEPTED });
const anySuccessMessage = () =>
  screen.queryByText((content) => content === PASSPHRASE_ACCEPTED);

async function enter(
  user: ReturnType<typeof userEvent.setup>,
  passphrase: string,
  confirmation = passphrase,
) {
  const first = await passphraseField();
  await user.clear(first);
  await user.type(first, passphrase);
  const second = confirmField();
  if (second) {
    await user.clear(second);
    await user.type(second, confirmation);
  }
  return { first, second };
}

/** An answer encrypted with the passphrase `pw`, as an earlier visit left it. */
const protectedAnswers = async () => [
  await makeEncryptedPerson('n1', 'Alice', 'pw'),
];

describe('Anonymisation in an interview without a passphrase', () => {
  it('has the participant choose one of at least eight characters, confirmed, and puts it in force', async () => {
    const { store, user } = renderStage();

    expect(confirmField()).toHaveAttribute('type', 'password');
    // Kept out of the browser's password manager, as Interviewer's own
    // unlock screen keeps its passphrase.
    expect(await passphraseField()).toHaveAttribute('autocomplete', 'off');
    expect(confirmField()).toHaveAttribute('autocomplete', 'off');
    expect(screen.queryByText(VERIFY_LINE)).not.toBeInTheDocument();
    expect(screen.queryByText(CHOOSING_ADVICE)).not.toBeInTheDocument();

    const deriveKey = vi.spyOn(crypto.subtle, 'deriveKey');
    const { first } = await enter(user, 'seven77');
    await user.click(submitButton());

    await waitFor(() => expect(first).toHaveAttribute('aria-invalid', 'true'));
    expect(first).toHaveAccessibleDescription(
      expect.stringContaining('Enter at least 8 characters.'),
    );
    expect(deriveKey).not.toHaveBeenCalled();

    await enter(user, 'eight888');
    await user.click(submitButton());

    // A toast says so; it does not take focus.
    const toast = await acceptedToast();
    expect(toast).not.toContainElement(document.activeElement as HTMLElement);
    expect(store.getState().ui.encryptionKeyId).not.toBeNull();
    expect(store.getState().ui.FORM_IS_READY).toBe(true);
    expect(deriveKey).toHaveBeenCalledTimes(1);
  });

  it('refuses a passphrase whose confirmation does not match it', async () => {
    const { store, user } = renderStage();
    const deriveKey = vi.spyOn(crypto.subtle, 'deriveKey');

    const { second } = await enter(user, 'passphrase', 'passphrasf');
    await user.click(submitButton());

    await waitFor(() => expect(second).toHaveAttribute('aria-invalid', 'true'));
    expect(second).toHaveAccessibleDescription(
      expect.stringContaining('must be the same as'),
    );
    expect(deriveKey).not.toHaveBeenCalled();
    expect(store.getState().ui.encryptionKeyId).toBeNull();
  });

  it('holds the passphrase to the stage’s own minimum length when it is below the default', async () => {
    const { store, user } = renderStage({ validation: { minLength: 4 } });

    const { first } = await enter(user, 'abc');
    await user.click(submitButton());
    await waitFor(() => expect(first).toHaveAttribute('aria-invalid', 'true'));
    expect(first).toHaveAccessibleDescription(
      expect.stringContaining('Enter at least 4 characters.'),
    );

    await enter(user, 'abcd');
    await user.click(submitButton());

    expect(await acceptedToast()).toBeInTheDocument();
    expect(store.getState().ui.encryptionKeyId).not.toBeNull();
  });

  it('holds the passphrase to the stage’s own minimum length when it is above the default', async () => {
    const { store, user } = renderStage({ validation: { minLength: 10 } });
    const deriveKey = vi.spyOn(crypto.subtle, 'deriveKey');

    const { first } = await enter(user, 'nine99999');
    await user.click(submitButton());

    await waitFor(() => expect(first).toHaveAttribute('aria-invalid', 'true'));
    expect(first).toHaveAccessibleDescription(
      expect.stringContaining('Enter at least 10 characters.'),
    );
    expect(deriveKey).not.toHaveBeenCalled();
    expect(store.getState().ui.encryptionKeyId).toBeNull();
  });

  it('checks the passphrase when Next is pressed, says so while it does, and moves on once it is in force', async () => {
    const { store, onStepChange, next, startNext, user } = renderStage();

    await enter(user, 'seven77');
    await next();

    const first = await passphraseField();
    await waitFor(() => expect(first).toHaveAttribute('aria-invalid', 'true'));
    expect(first).toHaveAccessibleDescription(
      expect.stringContaining('Enter at least 8 characters.'),
    );
    expect(onStepChange).not.toHaveBeenCalled();

    await enter(user, 'eight888');
    const { deriveKey, release } = holdKeyDerivation();
    const leaving = startNext();

    await waitFor(() => expect(deriveKey).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Checking your passphrase…',
      ),
    );
    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveAttribute('aria-busy', 'true');
    expect(onStepChange).not.toHaveBeenCalled();

    await act(async () => {
      release();
      await leaving;
    });

    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());
    expect(store.getState().ui.encryptionKeyId).not.toBeNull();
    expect(deriveKey).toHaveBeenCalledTimes(1);
  });
});

describe('Anonymisation in an interview whose passphrase has been chosen', () => {
  it('asks for it once, without length rules, turns away any other that does not decrypt its answers, and lets the participant try again', async () => {
    const { store, onStepChange, next, leaveStage, user } = renderStage({
      nodes: await protectedAnswers(),
      validation: { minLength: 12 },
    });

    expect(await screen.findByText(VERIFY_LINE)).toBeInTheDocument();
    expect(screen.queryByText(CHOOSING_ADVICE)).not.toBeInTheDocument();
    const field = await passphraseField();
    expect(field).toHaveAttribute('type', 'password');
    expect(field).toHaveAttribute('autocomplete', 'off');
    expect(confirmField()).not.toBeInTheDocument();
    expect(field).not.toHaveAccessibleDescription(
      expect.stringContaining('Enter at least'),
    );

    await user.type(field, 'no');
    await user.click(submitButton());

    await waitFor(() => expect(field).toHaveAttribute('aria-invalid', 'true'));
    expect(field).toHaveAccessibleDescription(
      expect.stringContaining(
        'This passphrase does not match the one used earlier in this interview.',
      ),
    );
    expect(field).not.toHaveAccessibleDescription(
      expect.stringContaining('Too short'),
    );
    expect(store.getState().ui.encryptionKeyId).toBeNull();

    // Turned away on Next, the participant stays here, with the field
    // focused to try again.
    act(() => submitButton().focus());
    await next();
    expect(onStepChange).not.toHaveBeenCalled();
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toBeEnabled();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(store.getState().ui.encryptionKeyId).toBeNull();
    expect(store.getState().ui.FORM_IS_READY).toBe(false);
    expect(anySuccessMessage()).toBeNull();

    // The key is in force before the check resolves; the stage must not say
    // in between that the passphrase was entered on an earlier visit.
    const shown = new Set<string>();
    const observer = new MutationObserver(() => {
      const message = anySuccessMessage();
      if (message?.textContent) shown.add(message.textContent);
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });

    await user.clear(field);
    await user.type(field, 'pw');
    await user.click(submitButton());

    expect(await acceptedToast()).toBeInTheDocument();
    observer.disconnect();
    expect([...shown]).toEqual([PASSPHRASE_ACCEPTED]);
    expect(store.getState().ui.encryptionKeyId).not.toBeNull();

    await next();
    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());

    // It tells the participant to press Next, so it goes with the stage.
    expect(await acceptedToast()).toBeInTheDocument();
    leaveStage();
    expect(anySuccessMessage()).toBeNull();
  });

  it('says it is checking the passphrase, and checks it once when Next is pressed during the check', async () => {
    const { store, onStepChange, startNext, user } = renderStage({
      nodes: await protectedAnswers(),
    });
    const field = await passphraseField();
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    const { deriveKey, release } = holdKeyDerivation();
    await user.type(field, 'pw');
    await user.click(submitButton());

    await waitFor(() => expect(deriveKey).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(status).toHaveTextContent('Checking your passphrase…'),
    );
    // The same live region, mounted throughout, so the change is announced.
    // Not a paragraph: the spinner it shows is a block, which a paragraph
    // cannot hold.
    expect(screen.getByRole('status')).toBe(status);
    expect(status.closest('p')).toBeNull();
    expect(submitButton()).toBeDisabled();
    expect(submitButton()).toHaveAttribute('aria-busy', 'true');

    const leaving = startNext();
    await act(async () => {
      release();
      await leaving;
    });

    // Next takes the participant on, so no toast says to press it.
    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());
    expect(store.getState().ui.encryptionKeyId).not.toBeNull();
    expect(anySuccessMessage()).toBeNull();

    // Attempts on one store run one after another, so this one settles only
    // after any the stage started; it derives the key once itself.
    await unlockEncryption(store, 'pw');
    expect(deriveKey).toHaveBeenCalledTimes(2);
  });
});

describe('Anonymisation once the passphrase is in force', () => {
  it('neither asks for the passphrase nor says again that it was accepted, on a return visit', async () => {
    const { store, onStepChange, next } = renderStage({
      nodes: await protectedAnswers(),
    });
    await act(() => unlockWith(store, 'pw'));

    await waitFor(() => expect(store.getState().ui.FORM_IS_READY).toBe(true));
    // The form leaves with an exit animation, which a loaded machine slows.
    await waitFor(() =>
      expect(
        screen.queryByLabelText(/^Passphrase/, { selector: 'input' }),
      ).toBeNull(),
    );
    expect(screen.queryByText(VERIFY_LINE)).toBeNull();
    expect(anySuccessMessage()).toBeNull();

    await next();
    expect(onStepChange).toHaveBeenCalledWith(1, expect.anything());
  });
});

describe('Anonymisation left while the passphrase is being checked', () => {
  it('does not mark the next stage ready once the check ends', async () => {
    const { store, unmount, user } = renderStage({
      nodes: await protectedAnswers(),
    });
    const field = await passphraseField();

    const { deriveKey, release } = holdKeyDerivation();
    await user.type(field, 'pw');
    await user.click(submitButton());
    await waitFor(() => expect(deriveKey).toHaveBeenCalledTimes(1));

    unmount();
    expect(store.getState().ui.FORM_IS_READY).toBe(false);

    release();
    // Attempts on one store run one after another, so this settles only once
    // the stage's own check has.
    await unlockEncryption(store, 'pw');

    expect(store.getState().ui.encryptionKeyId).not.toBeNull();
    expect(store.getState().ui.FORM_IS_READY).toBe(false);
  });

  it('does not say that the passphrase was accepted once the participant has gone back', async () => {
    const { store, leaveStage, user } = renderStage({
      nodes: await protectedAnswers(),
    });
    const field = await passphraseField();

    const { deriveKey, release } = holdKeyDerivation();
    await user.type(field, 'pw');
    await user.click(submitButton());
    await waitFor(() => expect(deriveKey).toHaveBeenCalledTimes(1));

    // The toast stack stays, as the Shell's does when the stage changes.
    leaveStage();

    // Attempts on one store run one after another, so this settles only once
    // the stage's own check has, and the stage has had its chance to show
    // the toast.
    await act(async () => {
      release();
      await unlockEncryption(store, 'pw');
    });

    expect(store.getState().ui.encryptionKeyId).not.toBeNull();
    expect(anySuccessMessage()).toBeNull();
  });

  it('moves focus from the form to the stage when the passphrase is accepted', async () => {
    const { user } = renderStage({ nodes: await protectedAnswers() });
    const field = await passphraseField();

    await user.type(field, 'pw');
    await user.click(submitButton());
    await acceptedToast();

    // The form has gone; focus is on the stage, not on the page.
    await waitFor(() => expect(submitButton).toThrow());
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(
      screen
        .getByRole('heading', { name: 'Protect your answers' })
        .closest('[tabindex="-1"]'),
    );
  });
});
