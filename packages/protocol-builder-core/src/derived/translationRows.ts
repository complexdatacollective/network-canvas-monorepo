import {
  suppliedWordingIn,
  withSuppliedWording,
} from '@codaco/interview/supplied-wording';
import {
  analyzeProtocolLocalization,
  collectLocalizedStringFields,
  type ContextualBinding,
  type CurrentProtocol,
  type DynamicValueSite,
  expectedLocalesOf,
  type LocaleTag,
  type LocalizedString,
  type LocalizedStringField,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  type ProtocolLocalizationWarning,
  type TextHeadingLevel,
  type TextPlace,
} from '@codaco/protocol-validation';

import { memoizeByProtocol } from './memoizeByProtocol.ts';

/**
 * The protocol with the wording a participant is shown written out (see
 * `withSuppliedWording`): each text Network Canvas words holds the protocol's
 * own translation where it has one and Network Canvas's where it does not.
 * The protocol itself holds only what its author changed, so this is what a
 * page that lists, translates or prints every text reads, and what is sent for
 * review. Never stored: a change is written through the protocol's own operations.
 */
export const protocolAsShown = memoizeByProtocol((protocol) =>
  withSuppliedWording(protocol),
);

export type LocaleCoverage = {
  locale: LocaleTag;
  isDefault: boolean;
  /**
   * The participant-facing strings used in this language: the question
   * and hint of a form field that the form in this language does not
   * include are not counted.
   */
  total: number;
  translated: number;
  missing: number;
};

export type LocalizationCoverage = {
  /**
   * Participant-facing strings with at least one declared translation. A
   * string with none is a validation error, not a coverage gap.
   */
  total: number;
  /**
   * One per declared language, in declaration order, which means nothing:
   * lists sort them by the names their reader sees.
   */
  locales: readonly LocaleCoverage[];
  warnings: readonly ProtocolLocalizationWarning[];
};

/**
 * Every participant-facing string, in protocol order, with its field's
 * declaration, walked once per edit. Read from the protocol with the wording
 * it shows written out, so a text Network Canvas words is listed, with that
 * wording, whether or not the protocol holds any of its own for it.
 */
const localizedStringsOf = memoizeByProtocol((protocol) =>
  collectLocalizedStringFields(protocolAsShown(protocol)),
);

export const localizationCoverageOf = memoizeByProtocol(
  (stored): LocalizationCoverage => {
    const protocol = protocolAsShown(stored);
    const strings = localizedStringsOf(stored);
    const { locales, defaultLocale } = protocol.localization;
    const counted = strings.filter((hit) =>
      locales.some((locale) => Object.hasOwn(hit.value, locale)),
    );
    const total = counted.length;
    const totalByLocale = new Map<LocaleTag, number>();
    for (const hit of counted) {
      for (const locale of expectedLocalesOf(hit.path, protocol)) {
        totalByLocale.set(locale, (totalByLocale.get(locale) ?? 0) + 1);
      }
    }
    const warnings = analyzeProtocolLocalization(protocol);
    const missingByLocale = new Map<LocaleTag, number>();
    for (const warning of warnings) {
      missingByLocale.set(
        warning.locale,
        (missingByLocale.get(warning.locale) ?? 0) + 1,
      );
    }
    return {
      total,
      locales: locales.map((locale) => {
        const missing = missingByLocale.get(locale) ?? 0;
        const used = totalByLocale.get(locale) ?? 0;
        return {
          locale,
          isDefault: locale === defaultLocale,
          total: used,
          translated: used - missing,
          missing,
        };
      }),
      warnings,
    };
  },
);

/** Where a localized string is edited. */
export type TranslationPlace =
  | { kind: 'stage'; stageId: string }
  | { kind: 'codebook'; entity: 'node' | 'edge'; entityType: string }
  | { kind: 'ego' }
  | { kind: 'interview' }
  | { kind: 'protocol' }
  /** The words the interview itself shows, such as its buttons. */
  | { kind: 'interface' };

/**
 * Where the text at `path`, or anything else the protocol holds there, is
 * edited, and its path below that place.
 */
export const locateTranslation = (
  protocol: CurrentProtocol,
  path: readonly (string | number)[],
): { key: string; place: TranslationPlace; field: (string | number)[] } => {
  const [root, first, second] = path;
  if (root === 'stages' && typeof first === 'number') {
    const stageId = protocol.stages[first]?.id;
    if (stageId !== undefined) {
      return {
        key: `stage:${stageId}`,
        place: { kind: 'stage', stageId },
        field: path.slice(2),
      };
    }
  }
  if (root === 'codebook' && (first === 'ego' || first === 'interview')) {
    return { key: first, place: { kind: first }, field: path.slice(2) };
  }
  if (
    root === 'codebook' &&
    (first === 'node' || first === 'edge') &&
    typeof second === 'string'
  ) {
    return {
      key: `${first}:${second}`,
      place: { kind: 'codebook', entity: first, entityType: second },
      field: path.slice(3),
    };
  }
  if (root === 'interfaceText') {
    return {
      key: 'interface',
      place: { kind: 'interface' },
      field: path.slice(1),
    };
  }
  return { key: 'protocol', place: { kind: 'protocol' }, field: [...path] };
};

/** One participant-facing string, as the translation table lists it. */
export type TranslationRow = {
  /** The string's path in the protocol, which `setProtocolLocalizedString` takes. */
  path: readonly (string | number)[];
  /** The string's path below its place, e.g. `['prompts', 0, 'text']`. */
  field: readonly (string | number)[];
  /**
   * What the string is, by where it sits (see `textPlaceOf`): a form's text,
   * a form field's question or hint, or any other text.
   */
  place: TextPlace;
  /** Whether participants see the string rendered as markdown. */
  format: LocalizedStringFormat;
  /** Whether the string is one line or several, as its field declares. */
  lines: LocalizedTextLines;
  /** Set when the string can hold files as blocks, as its field declares. */
  assetBlocks?: true;
  /**
   * The largest heading the string may contain, when its field limits its
   * headings (see `LocalizedTextShape`).
   */
  topHeadingLevel?: TextHeadingLevel;
  /** Every translation the string has. */
  value: LocalizedString;
  /**
   * Network Canvas's own wording for the string, in the protocol's languages
   * it has wording in, when it words the string: what a language reads as
   * once the researcher's wording in it is cleared.
   */
  supplied?: LocalizedString;
  /**
   * Where text that can show values the interview fills in sits, when it can
   * show them.
   */
  dynamicValues?: DynamicValueSite;
  /**
   * The contextual attributes of built-in wording, when it has some: the
   * values that Network Canvas supplies where the wording is shown, and
   * those that it must show (see `contextual-values.ts`).
   */
  contextualValues?: ContextualBinding;
  /**
   * The declaration of the field the string is in: a candidate value parsed
   * with it is held to every rule the field declares.
   */
  schema: LocalizedStringField['schema'];
  /**
   * The languages that the string is used in (see `expectedLocalesOf`): a
   * form field's question or hint in the languages whose form includes the
   * field, and every other string in all of the protocol's languages.
   */
  expectedLocales: readonly LocaleTag[];
};

export type TranslationGroup = {
  key: string;
  place: TranslationPlace;
  rows: readonly TranslationRow[];
};

const PLACE_ORDER: Record<TranslationPlace['kind'], number> = {
  stage: 0,
  codebook: 1,
  ego: 2,
  interview: 3,
  protocol: 4,
  interface: 5,
};

/**
 * Every participant-facing string grouped by the stage or codebook entry that
 * holds it: the stages in protocol order, then the codebook, then the
 * protocol's own texts, then the words the interview itself shows.
 */
export const translationGroupsOf = memoizeByProtocol(
  (stored): readonly TranslationGroup[] => {
    const protocol = protocolAsShown(stored);
    const strings = localizedStringsOf(stored);
    const groups = new Map<
      string,
      { place: TranslationPlace; rows: TranslationRow[] }
    >();
    const suppliedWording = suppliedWordingIn(protocol);
    for (const hit of strings) {
      const { key, place, field } = locateTranslation(protocol, hit.path);
      const group = groups.get(key) ?? { place, rows: [] };
      groups.set(key, group);
      const supplied = suppliedWording(hit.path);
      group.rows.push({
        path: hit.path,
        field,
        place: hit.place,
        format: hit.format,
        lines: hit.lines,
        ...(hit.assetBlocks === true && { assetBlocks: true as const }),
        ...(hit.topHeadingLevel === undefined
          ? {}
          : { topHeadingLevel: hit.topHeadingLevel }),
        value: hit.value,
        ...(supplied === undefined ? {} : { supplied }),
        schema: hit.schema,
        expectedLocales: expectedLocalesOf(hit.path, protocol),
        // Every text that can show values offers them in the table, as its
        // editor on the stage does, whether or not it shows any yet: built-in
        // wording too, with its contextual attributes.
        ...(hit.dynamicValues === undefined
          ? {}
          : { dynamicValues: hit.dynamicValues }),
        ...(hit.contextualValues === undefined
          ? {}
          : { contextualValues: hit.contextualValues }),
      });
    }
    return [...groups]
      .map(([key, group]) => ({ key, place: group.place, rows: group.rows }))
      .toSorted(
        (a, b) => PLACE_ORDER[a.place.kind] - PLACE_ORDER[b.place.kind],
      );
  },
);
