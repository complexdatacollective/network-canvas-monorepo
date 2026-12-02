import {
  createMessageError,
  defineMessages,
  messageErrorValues,
} from '@codaco/app-i18n/messages';
import type { LocaleTag } from '@codaco/protocol-validation';

/**
 * The value of a refusal that names the language whose wording has the
 * problem. Carried as data, beside the language's name in the sentence, so
 * that whatever leads the researcher to a problem (a refused save, the list
 * of problems) switches the editor to that language first (`useGoToProblem`).
 */
const PROBLEM_LOCALE = 'problemLocale';

const messages = defineMessages({
  problemInLanguage: {
    id: 'protocolBuilder.problemLanguage.problemInLanguage',
    defaultMessage: '{problem} The problem is in the {language} wording.',
    description:
      'A problem that stops a stage from being saved, followed by the language whose wording has the problem. problem is a whole sentence that describes the problem, such as "This wording refers to an attribute that no longer exists."; language is the name of a language, such as "Spanish".',
  },
});

/**
 * The values that mark a refusal as one about the wording in `locale`, for
 * a refusal that already names the language in its own words.
 */
export const problemLanguageValues = (locale: LocaleTag) => ({
  [PROBLEM_LOCALE]: locale,
});

/**
 * `problem`, a whole sentence about the wording in `locale`, followed by the
 * name of that language (`language`), and marked as about that language.
 */
export const problemInLanguage = (
  problem: string,
  locale: LocaleTag,
  language: string,
): string =>
  createMessageError(messages.problemInLanguage, {
    problem: { messageError: problem },
    language,
    ...problemLanguageValues(locale),
  });

/** The language whose wording a refusal is about, when it is marked so. */
export const problemLocaleOf = (error: string): LocaleTag | undefined => {
  const value = messageErrorValues(error)?.[PROBLEM_LOCALE];
  return typeof value === 'string' ? value : undefined;
};
