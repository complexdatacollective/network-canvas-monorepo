import {
  type AttributeDynamicValueRole,
  deterministicEntityTypeId,
  deterministicProtocolObjectId,
  deterministicVariableId,
  dynamicValueNameFor,
  type LocalizedString,
} from '@codaco/protocol-validation';

import type { DynamicValueFormatters, ValueFormat } from '../entityText.ts';

/** A protocol object id a test can name: the same UUID for the same label. */
export const testId = deterministicProtocolObjectId(
  '7b0e4c2a-61d8-4f3e-9a5b-2c8d1e6f4a90',
);

/** A node or edge type id a test can name. */
export const testTypeId = deterministicEntityTypeId(
  '4f9a2b7c-3e1d-4a6b-8c5e-0d7f2a9b1c3e',
);

/** A variable id a test can name. */
export const testVariableId = deterministicVariableId(
  'a2c4e6f8-1b3d-4f5a-9c7e-8d6b4a2c0e1f',
);

/** The name text gives an attribute of `role`. */
export const attributeName = (
  variableId: string,
  role: AttributeDynamicValueRole = 'ego',
) => dynamicValueNameFor({ kind: 'attribute', role, variableId });

/** The name text gives a use of a function. */
export const functionName = (id: string) =>
  dynamicValueNameFor({ kind: 'function', id });

/** Numbers and lists written in `locale`, as the interview writes them. */
const formatIn = (locale: string): ValueFormat => {
  const number = new Intl.NumberFormat(locale, {
    maximumSignificantDigits: 21,
  });
  const list = new Intl.ListFormat(locale, {
    type: 'conjunction',
    style: 'long',
  });
  return {
    locale,
    formatNumber: (value) => number.format(value),
    formatList: (items) => list.format(items),
  };
};

/**
 * Formatters in `locale`: an option's label in that language (bold marks
 * read as the words they show), "Yes" and "No", a version's first
 * translation, `Encrypted` for an answer that is not decrypted, and
 * "Node {number}".
 */
export const formattersIn = (locale = 'en'): DynamicValueFormatters => ({
  format: formatIn(locale),
  resolveLabel: (label: LocalizedString) =>
    (label[locale] ?? Object.values(label)[0] ?? '').replaceAll('**', ''),
  booleanWords: { yes: 'Yes', no: 'No' },
  versionOf: (wording, textLocale) => {
    const own = wording[textLocale];
    if (own !== undefined) return { message: own, locale: textLocale };
    const [found] = Object.entries(wording);
    return { message: found?.[1] ?? '', locale: found?.[0] ?? textLocale };
  },
  encryptedValue: () => 'Encrypted',
  interfaceText: (_name, textLocale, { number }) =>
    `Node ${formatIn(textLocale).formatNumber(number)}`,
});
