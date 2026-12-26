import type {
  DynamicValueFormatters,
  ValueFormat,
} from '@codaco/network-query';
import {
  createInterviewReads,
  evaluateNodeLabel,
  type InterviewValues,
} from '@codaco/network-query/label-reading';
import type {
  LocaleTag,
  LocalizationDeclaration,
  LocalizedString,
} from '@codaco/protocol-validation';
import {
  inlineMarkdownText,
  resolveLocalizedString,
} from '@codaco/protocol-validation/label-reading';
import {
  entityAttributesProperty,
  type NcEgo,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

import type { EdgeWithResequencedID, ExportCodebook } from '../../input';
import { interviewEdge } from '../../session/resequenceIds';
import { isEncryptedAttribute } from '../../utils/encryptedAttribute';
import { ENCRYPTED_LABEL, schema8NodeLabel } from './schema8NodeLabel';

/**
 * What of a protocol a node's GraphML label is read from: its codebook (with
 * each layout's node types, for the layout columns), and for a current
 * protocol its languages (`ProtocolExportInput`).
 */
export type LabelledProtocol = Readonly<{
  codebook: ExportCodebook;
  localization?: LocalizationDeclaration;
}>;

/** The languages of a protocol whose export input names none. */
const ENGLISH_ONLY: LocalizationDeclaration = {
  defaultLocale: 'en',
  locales: ['en'],
};

/**
 * Magnitudes `String(number)` writes in exponent form. The interview shows a
 * number outside them in scientific notation rather than as a run of zeros,
 * and so does the export.
 */
const isExponentMagnitude = (value: number) => {
  const magnitude = Math.abs(value);
  return magnitude !== 0 && (magnitude < 1e-6 || magnitude >= 1e21);
};

/**
 * `Intl.NumberFormat` rounds to three fraction digits unless told otherwise,
 * so a number is written to as many significant digits as `Intl` accepts,
 * from the text of the stored value, as the interview writes it.
 */
const formatIn = (locale: LocaleTag): ValueFormat => {
  const number = new Intl.NumberFormat(locale, {
    maximumSignificantDigits: 21,
  });
  const scientific = new Intl.NumberFormat(locale, {
    notation: 'scientific',
    maximumSignificantDigits: 21,
  });
  const list = new Intl.ListFormat(locale, {
    type: 'conjunction',
    style: 'long',
  });
  return {
    locale,
    formatNumber: (value) =>
      (isExponentMagnitude(value) ? scientific : number).format(
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the text of a number is numeric text, which format() reads as an exact decimal
        String(value) as `${number}`,
      ),
    formatList: (items) => list.format(items),
  };
};

/**
 * `value` as a participant reading in `locale` is shown it: its translation
 * there, else as any protocol text falls back. A plain string (an option
 * label of a schema 8 codebook) is the same in every language. Undefined
 * where it has no translation at all.
 */
const translationOf = (
  value: LocalizedString,
  localization: LocalizationDeclaration,
  locale: LocaleTag,
): Readonly<{ text: string; locale: LocaleTag }> | undefined => {
  const held: unknown = value;
  if (typeof held === 'string') return { text: held, locale };
  const declared = localization.locales.some((tag) =>
    Object.hasOwn(value, tag),
  );
  if (declared) {
    const { text, locale: shownIn } = resolveLocalizedString(
      value,
      localization,
      [locale],
    );
    return { text, locale: shownIn };
  }
  // Validation refuses a translation in an undeclared language; one that
  // reaches an export anyway is shown rather than nothing.
  const [first] = Object.entries(value);
  return first === undefined ? undefined : { text: first[1], locale: first[0] };
};

/**
 * How values in a node's Label are written in `locale`, the protocol's
 * default language: as the interview writes them, with `Encrypted` in place
 * of an encrypted answer. "Yes" and "No" stay English: a valid protocol never
 * shows a Boolean answer without its own labels.
 */
const formattersFor = (
  localization: LocalizationDeclaration,
  locale: LocaleTag,
): DynamicValueFormatters => {
  const format = formatIn(locale);
  return {
    format,
    resolveLabel: (label) => {
      const shown = translationOf(label, localization, locale);
      return shown === undefined
        ? ''
        : inlineMarkdownText([shown.text]).join('');
    },
    booleanWords: { yes: 'Yes', no: 'No' },
    translationOf: (text, textLocale) => {
      const shown = translationOf(text, localization, textLocale);
      return shown === undefined
        ? { message: '', locale: textLocale }
        : { message: shown.text, locale: shown.locale };
    },
    encryptedValue: () => ENCRYPTED_LABEL,
  };
};

/**
 * The GraphML label of each node of a network: its type's Label
 * (`evaluateNodeLabel`) in the protocol's default language, read with the
 * protocol's own codebook and the whole network: its nodes in the order they
 * were added and its edges as the interview recorded them (`interviewEdge`),
 * not as the export renumbers their ends. A Label that shows an encrypted
 * answer is `Encrypted`, and one that comes out blank is no label (undefined).
 * A node of a type without a Label, which only a schema 8 codebook lacks, is
 * labelled as it was before schema 9 (`schema8NodeLabel`), because a schema 8
 * interview is exported as it was collected.
 */
export const nodeLabeller = (
  protocol: LabelledProtocol,
  network: Readonly<{
    nodes: NcNode[];
    edges: readonly EdgeWithResequencedID[];
    ego: NcEgo;
    /** What Today's date is in a Label (`exportedInterviewDate`). */
    date: string | undefined;
    /** The interview's ID and the protocol's name (`exportedInterviewValues`). */
    interviewValues: InterviewValues;
  }>,
): ((node: NcNode) => string | undefined) => {
  const localization = protocol.localization ?? ENGLISH_ONLY;
  const locale = localization.defaultLocale;
  const formatters = formattersFor(localization, locale);
  const { codebook } = protocol;
  const { networkIndex, connectivity, today, values } = createInterviewReads({
    network: {
      nodes: network.nodes,
      edges: network.edges.map(interviewEdge),
      ego: network.ego,
    },
    codebook,
    today: network.date,
    interviewValues: network.interviewValues,
  });

  return (node) => {
    const definition = readOwnProperty(codebook.node, node.type);
    if (definition?.label === undefined) {
      return schema8NodeLabel(definition, node);
    }
    const { variables } = definition;
    const reading = evaluateNodeLabel({
      node,
      codebook,
      locale,
      formatters,
      networkIndex,
      connectivity,
      today,
      interviewValues: network.interviewValues,
      values,
      readAttribute: (_role, variableId) =>
        isEncryptedAttribute(
          node,
          variableId,
          readOwnProperty(variables, variableId),
        )
          ? { kind: 'encrypted' }
          : {
              kind: 'value',
              value: readOwnProperty(
                node[entityAttributesProperty],
                variableId,
              ),
            },
    });
    if (reading.showsEncrypted) return ENCRYPTED_LABEL;
    return reading.text === '' ? undefined : reading.text;
  };
};
