import { IntlMessageFormat } from 'intl-messageformat';

import { type LocaleTag } from '@codaco/protocol-validation';

/**
 * Formats a protocol-authored ICU message that shows no values in the locale
 * its text is written in (text that shows values is resolved by
 * `resolveDynamicText`). Results are cached per (locale, message), so the
 * cache is bounded by the protocol's own strings.
 */
export type LocalizedMessageFormatter = (
  locale: LocaleTag,
  message: string,
) => string;

const joined = (formatted: string | readonly unknown[]): string =>
  typeof formatted === 'string' ? formatted : formatted.join('');

const cacheFor = <Value>(
  caches: Map<LocaleTag, Map<string, Value>>,
  locale: LocaleTag,
): Map<string, Value> => {
  let cache = caches.get(locale);
  if (cache === undefined) {
    cache = new Map();
    caches.set(locale, cache);
  }
  return cache;
};

// Tags stay literal text, matching how protocol validation parses the
// message: markdown text may hold `<` as a character.
const parse = (locale: LocaleTag, message: string) =>
  new IntlMessageFormat(message, locale, undefined, { ignoreTag: true });

export function createLocalizedMessageFormatter(): LocalizedMessageFormatter {
  const texts = new Map<LocaleTag, Map<string, string>>();
  return (locale, message) => {
    const cache = cacheFor(texts, locale);
    const cached = cache.get(message);
    if (cached !== undefined) return cached;
    const text = joined(parse(locale, message).format<string>());
    cache.set(message, text);
    return text;
  };
}
