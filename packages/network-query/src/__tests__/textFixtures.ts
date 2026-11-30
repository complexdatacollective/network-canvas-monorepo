import {
  type AttributeDynamicValueRole,
  defaultNodeLabelMessage,
  deterministicEntityTypeId,
  deterministicProtocolObjectId,
  deterministicVariableId,
  dynamicValueNameFor,
  type LocalizationDeclaration,
  type LocalizedString,
  type SuppliedWordingCatalogues,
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

/** Network Canvas's English wording of the default Label, as supplied. */
const DEFAULT_NODE_LABEL_WORDING =
  '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Node {number}}}}}';

/**
 * Network Canvas's wording of the default Label, as the interview's
 * catalogues supply it: in English, and in French.
 */
const SUPPLIED_WORDING: SuppliedWordingCatalogues = {
  en: { 'interview.runtime.defaultNodeLabel': DEFAULT_NODE_LABEL_WORDING },
  fr: {
    'interview.runtime.defaultNodeLabel':
      '{hasName, select, true {{name}} other {{hasLabel, select, true {{label}} other {Nœud {number}}}}}',
  },
};

/** The protocol that the default Label is worded for. */
export type DefaultLabelProtocol = Readonly<{
  interfaceText?: unknown;
  localization?: LocalizationDeclaration;
  suppliedWording?: SuppliedWordingCatalogues;
}>;

/**
 * Formatters in `locale`: an option's label in that language (bold marks
 * read as the words they show), "Yes" and "No", a translation in the
 * language of the text, else the first, `Encrypted` for an answer that is
 * not decrypted, and the default Label as `defaultNodeLabelMessage` words it
 * for `protocol` (by default, an English protocol that rewords nothing,
 * with Network Canvas's wording in `SUPPLIED_WORDING`).
 */
export const formattersIn = (
  locale = 'en',
  {
    interfaceText,
    localization = { defaultLocale: 'en', locales: ['en'] },
    suppliedWording = SUPPLIED_WORDING,
  }: DefaultLabelProtocol = {},
): DynamicValueFormatters => ({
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
  defaultNodeLabel: (textLocale) =>
    defaultNodeLabelMessage({
      interfaceText,
      localization,
      suppliedWording,
      locale: textLocale,
    }),
});
