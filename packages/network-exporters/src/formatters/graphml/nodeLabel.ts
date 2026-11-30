import {
  buildConnectivityIndex,
  createNetworkIndex,
  type DynamicValueFormatters,
  evaluateNodeLabel,
  type ValueFormat,
} from '@codaco/network-query';
import {
  dynamicMessageParts,
  inlineMarkdownText,
  type LocaleTag,
  type LocalizationDeclaration,
  type LocalizedString,
  resolveLocalizedString,
  suppliedWordingFrom,
  type SuppliedWordingCatalogues,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import type { ProtocolExportInput } from '../../input';
import { isEncryptedAttribute } from '../../utils/encryptedAttribute';
import { getOwn } from '../../utils/general';

/** What of a protocol a node's GraphML label is read from. */
export type LabelledProtocol = Pick<
  ProtocolExportInput,
  'codebook' | 'localization' | 'interfaceText' | 'suppliedWording'
>;

/** What the label of a node that shows an encrypted answer says. */
const ENCRYPTED_LABEL = 'Encrypted';

/** The languages of a protocol that declares none (schema 8). */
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

const wordingSources = new WeakMap<
  SuppliedWordingCatalogues,
  ReturnType<typeof suppliedWordingFrom>
>();

const wordingFrom = (catalogues: SuppliedWordingCatalogues) => {
  let source = wordingSources.get(catalogues);
  if (source === undefined) {
    source = suppliedWordingFrom(catalogues);
    wordingSources.set(catalogues, source);
  }
  return source;
};

/**
 * The message the protocol shows for a node's number ("Node {number}") in
 * `locale`: its own rewording, else Network Canvas's wording, falling back
 * as the interview's own text does. Undefined where there is neither.
 */
const nodeNumberMessage = (
  protocol: LabelledProtocol,
  localization: LocalizationDeclaration,
  locale: LocaleTag,
): Readonly<{ text: string; locale: LocaleTag }> | undefined => {
  const catalogues = protocol.suppliedWording;
  const shown =
    catalogues === undefined
      ? protocol.interfaceText?.messages?.nodeNumberLabel
      : wordingFrom(catalogues).interfaceTextShown(
          protocol.interfaceText,
          'messages',
          'nodeNumberLabel',
          localization,
        );
  const translated =
    shown === undefined
      ? undefined
      : translationOf(shown, localization, locale);
  if (translated !== undefined) return translated;
  const { fallbackLocale } = localization;
  if (catalogues === undefined || fallbackLocale === undefined) {
    return undefined;
  }
  const supplied = wordingFrom(catalogues).interfaceTextShown(
    undefined,
    'messages',
    'nodeNumberLabel',
    { defaultLocale: fallbackLocale, locales: [fallbackLocale] },
  )?.[fallbackLocale];
  return supplied === undefined
    ? undefined
    : { text: supplied, locale: fallbackLocale };
};

/**
 * `message` with its argument `number` filled in, as plain text: its words
 * without bold, italics or any other markup.
 */
const writeNodeNumber = (
  message: Readonly<{ text: string; locale: LocaleTag }>,
  number: number,
  format: ValueFormat,
): string =>
  inlineMarkdownText(
    dynamicMessageParts(message.text, message.locale, (name) =>
      name === 'number' ? { missing: false, count: number } : { missing: true },
    ).map((part) =>
      typeof part === 'string'
        ? part
        : {
            value:
              part.argument === 'number' ? format.formatNumber(number) : '',
          },
    ),
  )
    .map((part) => (typeof part === 'string' ? part : part.value))
    .join('');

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
    versionOf: (wording, textLocale) => {
      const shown = translationOf(wording, localization, textLocale);
      return shown === undefined
        ? { message: '', locale: textLocale }
        : { message: shown.text, locale: shown.locale };
    },
    encryptedValue: () => ENCRYPTED_LABEL,
    interfaceText: (_name, textLocale, { number }) => {
      const message = nodeNumberMessage(protocol, localization, textLocale);
      return message === undefined
        ? undefined
        : writeNodeNumber(message, number, format);
    },
  };
};

/**
 * The GraphML label of each node of a network: its type's Label
 * (`evaluateNodeLabel`) in the protocol's default language, read with the
 * network's nodes in the order they were added and its edges. A Label that
 * shows an encrypted answer is `Encrypted`, and one that comes out blank is
 * no label (undefined). A node type without a Label (a schema 8 codebook) is
 * labelled by the default Label.
 */
export const nodeLabeller = (
  protocol: LabelledProtocol,
  network: Readonly<{
    nodes: readonly NcNode[];
    edges: readonly NcEdge[];
    exportedAt?: Date;
  }>,
): ((node: NcNode) => string | undefined) => {
  const localization = protocol.localization ?? ENGLISH_ONLY;
  const locale = localization.defaultLocale;
  const formatters = formattersFor(protocol, localization, locale);
  const index = createNetworkIndex(network.nodes);
  const connectivity = buildConnectivityIndex(network.nodes, network.edges);
  const { codebook } = protocol;

  return (node) => {
    const variables = getOwn(codebook.node, node.type)?.variables;
    const reading = evaluateNodeLabel({
      node,
      codebook,
      locale,
      formatters,
      network: index,
      connectivity,
      ...(network.exportedAt !== undefined && { now: network.exportedAt }),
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
