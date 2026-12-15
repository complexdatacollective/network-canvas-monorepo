import {
  createAction,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';

import type { LocaleTag } from '@codaco/protocol-validation';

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
};

const initialState: UIState = {
  FORM_IS_READY: false,
  encryptionKeyId: null,
  showPassphrasePrompter: false,
  passphrasePrompterDismissed: false,
  localePreference: null,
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
  },
  extraReducers: (builder) => {
    // Reset showPassphrasePrompter when the stage transitions
    builder.addCase(transitionStage, (state) => ({
      ...state,
      showPassphrasePrompter: false,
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
} = uiSlice.actions;

// Export the selectors
export const {
  formIsReady,
  showPassphrasePrompter,
  passphrasePrompterDismissed,
  getLocalePreference,
} = uiSlice.selectors;
