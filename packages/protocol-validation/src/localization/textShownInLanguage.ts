import { isBlankMessage } from './blankText.ts';
import { matchLocalePreferences } from './localePreferences.ts';
import type { LocaleTag } from './localeTag.ts';

/**
 * Whether a reader of `locale` would be shown no text for `value`. The
 * interview shows them the text in their own language or, where it has none,
 * in its closest related language (`resolveLocalizedString`), so British
 * English readers are shown English text where there is no British English
 * text. Only when neither has text is there nothing in their language.
 *
 * This is the one rule for text required in the protocol's default language:
 * a protocol cannot be downloaded, and a stage editor will not save, while a
 * reader of that language would be shown nothing.
 */
export const lacksTextShownIn = (
  value: Readonly<Record<string, string | undefined>>,
  locale: LocaleTag,
): boolean => {
  const written = Object.entries(value)
    .filter(
      (entry): entry is [LocaleTag, string] =>
        entry[1] !== undefined && !isBlankMessage(entry[1]),
    )
    .map(([tag]) => tag);
  return matchLocalePreferences([locale], written) === undefined;
};
