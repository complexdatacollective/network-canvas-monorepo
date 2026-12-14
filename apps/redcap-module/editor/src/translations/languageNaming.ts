import type { LocaleTag } from '@codaco/protocol-validation';

import { describeLanguage } from './languageChoices.ts';

export const DISPLAY_LOCALE = 'en';

export const languageName = (locale: LocaleTag) =>
  describeLanguage(locale, DISPLAY_LOCALE).name;
