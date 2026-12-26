import {
  type LocaleTag,
  type LocalizationDeclaration,
  resolveProtocolLocale,
} from '@codaco/protocol-validation';

import { readStoredLocalePreference } from './localePreferenceStorage';

/** What decides the language in which an interview opens. */
type OpeningLanguage = Readonly<{
  interviewId: string;
  localization: LocalizationDeclaration;
  /** The browser's languages, most preferred first. */
  requestedLocales: readonly string[];
  /** The language that the host states for the participant (`statedLocale`). */
  statedLocale?: string | undefined;
}>;

/**
 * The preference that an interview opens with: the language that the host
 * states, and otherwise the choice that the participant made for this interview
 * earlier in this tab. A language that the protocol does not declare is not a
 * preference that the interview can have.
 */
export const openingLocalePreference = ({
  interviewId,
  localization,
  statedLocale,
}: Omit<OpeningLanguage, 'requestedLocales'>): LocaleTag | null =>
  statedLocale !== undefined && localization.locales.includes(statedLocale)
    ? statedLocale
    : readStoredLocalePreference(interviewId, localization.locales);

/**
 * The language in which an interview opens in this tab. Rules can compare the
 * language, so whatever works out the route of an interview that is not on
 * screen (the step at which a finished interview is reviewed or reopened) takes
 * it from here, and the route is then the one that the participant sees.
 */
export const interviewLanguageAtOpening = ({
  requestedLocales,
  ...opening
}: OpeningLanguage): LocaleTag =>
  resolveProtocolLocale(
    openingLocalePreference(opening),
    requestedLocales,
    opening.localization,
  );
