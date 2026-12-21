import {
  createMessageError,
  formatListItems,
  type IntlShape,
  type MessageErrorValues,
} from '@codaco/app-i18n/messages';

import { stageNameMessages } from './stageNameInternals.ts';

type QuotedList = Extract<
  MessageErrorValues[string],
  Readonly<{ list: readonly unknown[] }>
>;

/**
 * `names` (the researcher's own names, or values that the researcher typed),
 * each in the quotation marks of `intl`'s language and isolated in its own
 * direction, joined as that language joins a list: `"Family" and
 * "Household"` in English, `„Familie“ und „Haushalt“` in German. The words
 * that join the list are chosen by the names, not by their quotation marks:
 * Spanish writes `«Ana» e «Isabel»`.
 */
export const quotedNameList = (
  intl: Pick<IntlShape, 'formatMessage' | 'formatListToParts'>,
  names: readonly string[],
): string =>
  formatListItems(
    intl,
    names,
    (stageName) =>
      intl.formatMessage(stageNameMessages.quotedName, { stageName }),
    { type: 'conjunction' },
  );

/**
 * The same list as a value of an encoded message (`createMessageError`), so
 * that the quotation marks and the words that join the names are chosen when
 * the message is shown, in the language it is shown in.
 */
export const quotedNameListValue = (
  names: readonly (string | number)[],
): QuotedList => ({
  list: names.map((name) =>
    typeof name === 'number'
      ? String(name)
      : {
          messageError: createMessageError(stageNameMessages.quotedName, {
            stageName: name,
          }),
          // The list's words are chosen by the name, not its quotation marks.
          words: name,
        },
  ),
});
