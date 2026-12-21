import type {
  DynamicValueFormatters,
  ValueFormat,
} from '@codaco/network-query';
import {
  buildConnectivityIndex,
  createNetworkIndex,
  evaluateNodeLabel,
} from '@codaco/network-query/label-reading';
import type {
  InterfaceText,
  LocaleTag,
  LocalizationDeclaration,
  LocalizedString,
  SuppliedWordingCatalogues,
} from '@codaco/protocol-validation';
import {
  defaultNodeLabelMessage,
  inlineMarkdownText,
  isDefaultNodeLabel,
  resolveLocalizedString,
} from '@codaco/protocol-validation/label-reading';
import { entityAttributesProperty, type NcNode } from '@codaco/shared-consts';

import type { EdgeWithResequencedID, ExportCodebook } from '../../input';
import { interviewEdge } from '../../session/resequenceIds';
import { isEncryptedAttribute } from '../../utils/encryptedAttribute';
import { getOwn } from '../../utils/general';
import { ENCRYPTED_LABEL, schema8NodeLabel } from './schema8NodeLabel';

/**
 * What of a protocol a node's GraphML label is read from: its codebook (with
 * each layout's node types, for the layout columns), and for a current
 * protocol its languages and wording (`ProtocolExportInput`).
 */
export type LabelledProtocol = Readonly<{
  codebook: ExportCodebook;
  localization?: LocalizationDeclaration;
  interfaceText?: InterfaceText;
  suppliedWording?: SuppliedWordingCatalogues;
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
  protocol: LabelledProtocol,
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
    defaultNodeLabel: (textLocale) =>
      defaultNodeLabelMessage({
        interfaceText: protocol.interfaceText,
        localization,
        suppliedWording: protocol.suppliedWording,
        locale: textLocale,
      }),
  };
};

/**
 * The GraphML label of each node of a network: its type's Label
 * (`evaluateNodeLabel`) in the protocol's default language, read with the
 * network's nodes in the order they were added and its edges as the
 * interview recorded them (`interviewEdge`), not as the export renumbers
 * their ends. A Label that shows an encrypted answer is `Encrypted`, and one
 * that comes out blank is no label (undefined). A node of a type without a
 * Label, which only a schema 8 codebook lacks, is labelled as it was before
 * schema 9 (`schema8NodeLabel`), because a schema 8 interview is exported as
 * it was collected.
 *
 * A node whose type uses the default Label, read where neither the protocol
 * nor Network Canvas's wording (`suppliedWording`) words it, has no label,
 * and its type's name is passed to `reportUnworded`.
 */
export const nodeLabeller = (
  protocol: LabelledProtocol,
  network: Readonly<{
    nodes: readonly NcNode[];
    edges: readonly EdgeWithResequencedID[];
    /**
     * The date of the interview, which a Label's Today's date shows, as a
     * calendar date (`2025-01-02`), so that it is the same wherever the
     * export runs. Never the date of the export.
     */
    interviewDate?: string;
  }>,
  reportUnworded: (nodeTypeName: string) => void = () => undefined,
): ((node: NcNode) => string | undefined) => {
  const localization = protocol.localization ?? ENGLISH_ONLY;
  const locale = localization.defaultLocale;
  const formatters = formattersFor(protocol, localization, locale);
  const defaultLabelUnworded =
    formatters.defaultNodeLabel(locale) === undefined;
  const index = createNetworkIndex(network.nodes);
  const connectivity = buildConnectivityIndex(
    network.nodes,
    network.edges.map(interviewEdge),
  );
  const { codebook } = protocol;

  return (node) => {
    const definition = getOwn(codebook.node, node.type);
    if (definition?.label === undefined) {
      return schema8NodeLabel(definition, node);
    }
    if (defaultLabelUnworded && isDefaultNodeLabel(definition)) {
      reportUnworded(definition.name);
    }
    const { variables } = definition;
    const reading = evaluateNodeLabel({
      node,
      codebook,
      locale,
      formatters,
      network: index,
      connectivity,
      ...(network.interviewDate !== undefined && {
        now: network.interviewDate,
      }),
      readAttribute: (_role, variableId) =>
        isEncryptedAttribute(node, variableId, getOwn(variables, variableId))
          ? { kind: 'encrypted' }
          : {
              kind: 'value',
              value: getOwn(node[entityAttributesProperty], variableId),
            },
    });
    if (reading.showsEncrypted) return ENCRYPTED_LABEL;
    return reading.text === '' ? undefined : reading.text;
  };
};
