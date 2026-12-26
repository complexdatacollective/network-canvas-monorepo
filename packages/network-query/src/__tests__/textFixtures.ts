import {
  deterministicEntityTypeId,
  deterministicProtocolObjectId,
  deterministicVariableId,
  type LocalizedString,
  type ProtocolObjectId,
  type ValuesOwner,
} from '@codaco/protocol-validation';
import { functionName } from '@codaco/protocol-validation/testing';

import type { DynamicValueFormatters, ValueFormat } from '../entityText.ts';
import type { DynamicValueReading, LogicSources } from '../sources.ts';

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

/** A parameter or a dynamic attribute that takes the value `name`. */
export const named = (name: string) => ({ value: name });

/** What a reading gives, or undefined where it is missing. */
export const valueOf = (reading: DynamicValueReading): unknown =>
  reading.missing ? undefined : reading.value;

/** The function of `countingOwner`. */
export const COUNT: ProtocolObjectId = testId('function count');

/** The dynamic attribute of `countingOwner`. */
export const SIZE: ProtocolObjectId = testId('dynamic size');

/** An owner whose dynamic attribute `SIZE` is how many nodes are of `nodeType`. */
export const countingOwner = (nodeType: string) =>
  ({
    functions: { [COUNT]: { function: 'numberOfNodes', nodeType } },
    dynamicAttributes: {
      [SIZE]: {
        name: 'size',
        type: 'number',
        value: named(functionName(COUNT)),
      },
    },
  }) satisfies ValuesOwner;

const DESCRIBED_TYPE = testTypeId('described');

/**
 * The type of the node on screen and a codebook, in which the variables `node`
 * describe that node's attributes, and `ego` the participant's.
 */
export const describedBy = ({
  node = {},
  ego = {},
}: Readonly<{
  node?: ValuesOwner['variables'];
  ego?: ValuesOwner['variables'];
}>): Pick<LogicSources, 'types' | 'codebook'> => ({
  types: { node: DESCRIBED_TYPE },
  codebook: {
    node: { [DESCRIBED_TYPE]: { variables: node } },
    ego: { variables: ego },
  },
});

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
 * read as the words they show), "Yes" and "No", a translation in the
 * language of the text, else the first, and `Encrypted` for an answer that
 * is not decrypted.
 */
export const formattersIn = (locale = 'en'): DynamicValueFormatters => ({
  format: formatIn(locale),
  resolveLabel: (label: LocalizedString) =>
    (label[locale] ?? Object.values(label)[0] ?? '').replaceAll('**', ''),
  booleanWords: { yes: 'Yes', no: 'No' },
  translationOf: (text, textLocale) => {
    const own = text[textLocale];
    if (own !== undefined) return { message: own, locale: textLocale };
    const [found] = Object.entries(text);
    return { message: found?.[1] ?? '', locale: found?.[0] ?? textLocale };
  },
  encryptedValue: () => 'Encrypted',
});
