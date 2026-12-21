import arabicMessages from '../../messages/ar.json';
import germanMessages from '../../messages/de.json';
import britishEnglishOverrides from '../../messages/en-GB.json';
import englishMessages from '../../messages/en.json';
import spanishMessages from '../../messages/es.json';
import frenchMessages from '../../messages/fr.json';
import italianMessages from '../../messages/it.json';
import dutchMessages from '../../messages/nl.json';
import brazilianPortugueseMessages from '../../messages/pt-BR.json';
import simplifiedChineseMessages from '../../messages/zh-Hans.json';
import traditionalChineseMessages from '../../messages/zh-Hant.json';
import type { Locale } from './locales';

type MessageCatalog = {
  [key: string]: string | MessageCatalog;
};

// British English contains only the messages that differ from American English.
const translations = {
  'en-US': {},
  'en-GB': britishEnglishOverrides,
  'es': spanishMessages,
  'zh-Hans': simplifiedChineseMessages,
  'zh-Hant': traditionalChineseMessages,
  'de': germanMessages,
  'nl': dutchMessages,
  'pt-BR': brazilianPortugueseMessages,
  'it': italianMessages,
  'fr': frenchMessages,
  'ar': arabicMessages,
} satisfies Record<Locale, MessageCatalog>;

function isMessageCatalog(
  value: string | MessageCatalog | undefined,
): value is MessageCatalog {
  return typeof value === 'object' && value !== null;
}

// The English messages, with each one replaced by its translation where the
// translation has it. Ordinary pull requests change only the English, so a
// message added since the last translation pass is shown in English, and a
// message that the English no longer has is left out.
function withEnglishFallback(
  english: MessageCatalog,
  translated: MessageCatalog,
): MessageCatalog {
  const merged: MessageCatalog = {};

  for (const [key, englishValue] of Object.entries(english)) {
    const translatedValue = translated[key];
    if (isMessageCatalog(englishValue)) {
      merged[key] = withEnglishFallback(
        englishValue,
        isMessageCatalog(translatedValue) ? translatedValue : {},
      );
    } else {
      merged[key] =
        typeof translatedValue === 'string' ? translatedValue : englishValue;
    }
  }

  return merged;
}

export function loadLocaleMessages(locale: Locale): MessageCatalog {
  return withEnglishFallback(englishMessages, translations[locale]);
}
