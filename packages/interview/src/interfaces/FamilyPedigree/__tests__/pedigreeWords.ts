import type {
  ContextualValues,
  LocalizedString,
} from '@codaco/protocol-validation';

import {
  type DynamicValueFormatters,
  resolveDynamicText,
} from '../../../dynamicValues/resolveDynamicText';
import { contentFormatFor } from '../../../localization/contentFormat';
import { createLocalizedMessageFormatter } from '../../../localization/messageFormatter';
import {
  pedigreeWordingOf,
  type PedigreeWords,
  pipedOf,
} from '../pedigreeWords';

/** How values are written in `locale`, with no protocol to word them. */
const formattersIn = (locale: string): DynamicValueFormatters => ({
  format: contentFormatFor(locale),
  resolveLabel: (label: LocalizedString) => Object.values(label)[0] ?? '',
  booleanWords: { yes: 'Yes', no: 'No' },
  translationOf: (text) => {
    const [found] = Object.entries(text);
    return { message: found?.[1] ?? '', locale: found?.[0] ?? locale };
  },
  encryptedValue: () => '🔒',
  defaultNodeLabel: () => undefined,
});

/**
 * The Family Pedigree's words in `locale`, as a stage that contains none of
 * its own shows them there (Network Canvas's wording), resolved for that
 * locale as the interview resolves them, with the contextual values given
 * and no other values.
 */
export const pedigreeWordsIn = (locale = 'en'): PedigreeWords => {
  const format = createLocalizedMessageFormatter();
  const formatters = formattersIn(locale);
  const wording = pedigreeWordingOf(
    { type: 'FamilyPedigree' },
    { locales: [locale], defaultLocale: locale },
  );
  const resolve = (value: LocalizedString, values?: ContextualValues) => {
    const message = value[locale] ?? '';
    const dynamic = resolveDynamicText(
      message,
      locale,
      {
        attributes: {},
        intrinsics: {},
        variablesFor: () => undefined,
        contextual: values ?? {},
      },
      formatters,
    );
    return dynamic ?? { text: format(locale, message) };
  };
  return {
    wording,
    text: (value, values) => resolve(value, values).text,
    piped: (value, values) => pipedOf(resolve(value, values)),
    you: format(locale, wording.you[locale] ?? ''),
    locale,
  };
};

/**
 * Finds a sentence of the stage's words as shown, whose values are each in
 * an element of their own (`showPiped`): the innermost element whose text is
 * the whole sentence.
 */
export const shownSentence =
  (sentence: string | RegExp) => (_: string, element: Element | null) => {
    const matches = (node: Element) =>
      typeof sentence === 'string'
        ? node.textContent === sentence
        : sentence.test(node.textContent);
    return (
      element !== null &&
      matches(element) &&
      ![...element.children].some((child) => matches(child))
    );
  };
