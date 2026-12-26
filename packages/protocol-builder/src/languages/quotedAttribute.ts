import {
  defineMessage,
  formatListItems,
  type IntlShape,
} from '@codaco/app-i18n/messages';

/**
 * The name of an attribute in the quotation marks of the interface's
 * language, as an item of a list of attributes in a sentence. The name is in
 * the protocol's language, so the message isolates it from the words around
 * it.
 */
export const quotedAttributeMessage = defineMessage({
  id: 'protocolBuilder.languages.languageActions.quotedAttribute',
  defaultMessage: '“{attribute}”',
  description:
    'The name of an attribute in quotation marks, in a list of attributes in a sentence: the attributes whose fields are deleted when a language is removed, or the attributes whose fields are no longer in the form in any language. attribute is the name of the attribute.',
});

/**
 * The names of attributes, each in quotation marks (`quotedAttributeMessage`),
 * joined as the interface's language joins a list: “age” and “gender”. The
 * words that join the list are chosen by the names, not their quotation
 * marks: Spanish writes «edad» e «ingresos».
 */
export const quotedAttributeList = (
  intl: Pick<IntlShape, 'formatMessage' | 'formatListToParts'>,
  names: readonly string[],
): string =>
  formatListItems(
    intl,
    names,
    (attribute) => intl.formatMessage(quotedAttributeMessage, { attribute }),
    { type: 'conjunction' },
  );
