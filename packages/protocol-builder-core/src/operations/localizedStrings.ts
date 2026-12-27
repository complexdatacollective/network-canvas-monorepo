import {
  escapeMessageText,
  isBlankText,
  type LocaleTag,
  type LocalizedString,
} from '@codaco/protocol-validation';

export function isLocalizedString(value: unknown): value is LocalizedString {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((text) => typeof text === 'string')
  );
}

/** A localized string holding at least one translation, else undefined. */
export function asLocalizedString(value: unknown): LocalizedString | undefined {
  return isLocalizedString(value) && Object.keys(value).length > 0
    ? value
    : undefined;
}

/**
 * `value` with one translation replaced. Blank text — empty, or only
 * whitespace or other characters that show nothing (`isBlankText`, the rule
 * the protocol schema holds every translation to) — removes that translation
 * rather than storing one a participant would see as nothing, and a string
 * left with no translation at all is absent. That is what lets a required
 * field refuse a blank answer: Fresco's check reads a map with any key in it
 * as answered.
 */
export function withTranslation(
  value: unknown,
  locale: LocaleTag,
  text: string,
): LocalizedString | undefined {
  const others = Object.entries(asLocalizedString(value) ?? {}).filter(
    ([key]) => key !== locale,
  );
  const next = Object.fromEntries(
    isBlankText(text) ? others : [...others, [locale, escapeMessageText(text)]],
  );
  return Object.keys(next).length === 0 ? undefined : next;
}
