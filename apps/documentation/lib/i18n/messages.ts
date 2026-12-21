import type { AbstractIntlMessages } from 'next-intl';

import type { Locale } from './locales';

// Puts each translated message in place of the English one with the same id.
function overlay(
  target: AbstractIntlMessages,
  translated: AbstractIntlMessages,
): void {
  for (const [key, value] of Object.entries(target)) {
    const translation = translated[key];
    if (typeof value === 'string') {
      if (typeof translation === 'string') target[key] = translation;
    } else if (typeof translation === 'object') {
      overlay(value, translation);
    }
  }
}

/**
 * The English catalog, with each message that the translation has put in its
 * place. A message that is not translated yet is shown in English rather than
 * as its id, and a message that English no longer has is dropped.
 */
export function withEnglishFallback<Messages extends AbstractIntlMessages>(
  english: Messages,
  translated: AbstractIntlMessages,
): Messages {
  const merged = structuredClone(english);
  overlay(merged, translated);
  return merged;
}

export async function loadMessages(
  locale: Locale,
): Promise<AbstractIntlMessages> {
  // The catalog is the JSON module's default export. The bundler also exposes
  // its top-level keys on the module itself, but the default export is the
  // catalog.
  const [{ default: english }, { default: translated }]: [
    { default: AbstractIntlMessages },
    { default: AbstractIntlMessages },
  ] = await Promise.all([
    import('~/messages/en.json'),
    import(`~/messages/${locale}.json`),
  ]);
  return withEnglishFallback(english, translated);
}
