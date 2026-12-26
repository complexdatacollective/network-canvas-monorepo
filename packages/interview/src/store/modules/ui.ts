import {
  createAction,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';

import type { LocaleTag } from '@codaco/protocol-validation';

import { interviewDate } from '../../utils/interviewDate';
import { transitionStage } from './session';

type UIState = {
  FORM_IS_READY: boolean;
  /**
   * Names the decryption scope holding the interview's encryption key, while
   * one is in force. Only this opaque id is kept here: the key and the
   * passphrase it came from are never put in Redux state.
   */
  encryptionKeyId: string | null;
  showPassphrasePrompter: boolean;
  /**
   * Whether the participant has closed the toast that asks for the
   * passphrase, which leaves the key button beside Exit in its place. It
   * lasts for the whole interview, until the participant tries to give an
   * answer that needs the passphrase.
   */
  passphrasePrompterDismissed: boolean;
  /**
   * The language the participant chose on a language chooser stage (or the
   * host stated for them), or `null` to negotiate one from the browser's
   * languages and the protocol's. It is
   * not interview data: never part of the session handed to the host, and
   * kept only in the tab's sessionStorage (see
   * `localization/localePreferenceStorage`).
   */
  localePreference: LocaleTag | null;
  /**
   * The browser's languages, most preferred first, as the host gives them. With
   * `localePreference` they decide the language of the interview, which rules can
   * compare (`getInterviewLanguage`).
   */
  requestedLocales: readonly string[];
  /**
   * The device's date (`YYYY-MM-DD`), as it was when the interview opened or
   * at the latest navigation: what the route is read by. Kept here rather than
   * read by a selector, which would keep yesterday's result until something
   * else in the state changed.
   */
  today: string;
  /**
   * `today` as it was when the stage on screen was reached: what that stage
   * reads as today's date. A stage that is being left still shows its own.
   */
  stageDate: string;
};

// A function, so that the date is read each time a store is made.
const initialState = (): UIState => {
  const today = interviewDate();
  return {
    today,
    stageDate: today,
    FORM_IS_READY: false,
    encryptionKeyId: null,
    showPassphrasePrompter: false,
    passphrasePrompterDismissed: false,
    localePreference: null,
    requestedLocales: [],
  };
};

/** A passphrase was turned away because it does not open the interview. */
export const passphraseRejected = createAction('ui/passphraseRejected');

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setFormIsReady: (state, action: PayloadAction<boolean>) => ({
      ...state,
      FORM_IS_READY: action.payload,
    }),
    encryptionUnlocked: (state, action: PayloadAction<string>) => ({
      ...state,
      encryptionKeyId: action.payload,
    }),
    setShowPassphrasePrompter: (state, action: PayloadAction<boolean>) => ({
      ...state,
      showPassphrasePrompter: action.payload,
    }),
    dismissPassphrasePrompter: (state) => ({
      ...state,
      passphrasePrompterDismissed: true,
    }),
    // The participant tried to give an answer that needs the passphrase, so
    // the toast that asks for it comes back.
    remindPassphrase: (state) => ({
      ...state,
      passphrasePrompterDismissed: false,
    }),
    setLocalePreference: (state, action: PayloadAction<LocaleTag>) =>
      state.localePreference === action.payload
        ? state
        : { ...state, localePreference: action.payload },
    // What the tab's sessionStorage held for this interview when it mounted,
    // or `null` when it held nothing the protocol still declares.
    localePreferenceRestored: (
      state,
      action: PayloadAction<LocaleTag | null>,
    ) => ({
      ...state,
      localePreference: action.payload ?? state.localePreference,
    }),
    requestedLocalesStated: (
      state,
      action: PayloadAction<readonly string[]>,
    ) => ({ ...state, requestedLocales: action.payload }),
    // The participant is about to reach a stage, so the date is read again.
    dateRead: {
      prepare: () => ({ payload: interviewDate() }),
      reducer: (state, action: PayloadAction<string>) =>
        state.today === action.payload
          ? state
          : { ...state, today: action.payload },
    },
  },
  extraReducers: (builder) => {
    // The stage has been left: reset showPassphrasePrompter, and let the stage
    // that was reached read the date that its route was read by.
    builder.addCase(transitionStage, (state) => ({
      ...state,
      showPassphrasePrompter: false,
      stageDate: state.today,
    }));
  },
  selectors: {
    formIsReady: (state) => state.FORM_IS_READY,
    showPassphrasePrompter: (state) => state.showPassphrasePrompter,
    passphrasePrompterDismissed: (state) => state.passphrasePrompterDismissed,
    getLocalePreference: (state) => state.localePreference,
  },
});

// Export the reducer
export default uiSlice.reducer;

// Export the action creators
export const {
  setFormIsReady,
  encryptionUnlocked,
  setShowPassphrasePrompter,
  dismissPassphrasePrompter,
  remindPassphrase,
  setLocalePreference,
  localePreferenceRestored,
  requestedLocalesStated,
  dateRead,
} = uiSlice.actions;

// Export the selectors
export const {
  formIsReady,
  showPassphrasePrompter,
  passphrasePrompterDismissed,
  getLocalePreference,
} = uiSlice.selectors;
