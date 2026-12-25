import { createSelector } from '@reduxjs/toolkit';

import { suppliedWordingIn } from '@codaco/interview/supplied-wording';
import {
  analyzeProtocolLocalization,
  collectLocalizedStringFields,
  type ContextualBinding,
  expectedLocalesOf,
  type CurrentProtocol,
  type DynamicValueSite,
  findLabelCollisions,
  findUnreachableLayoutReads,
  findVariableRoleConflicts,
  type LocaleTag,
  type LocalizedString,
  type LocalizedStringField,
  type LocalizedStringFormat,
  type LocalizedTextLines,
  type ProtocolLocalizationWarning,
  type TextHeadingLevel,
  type TextPlace,
} from '@codaco/protocol-validation';
import {
  getMapboxTokenId,
  RETIRED_MAPBOX_TOKEN_IDS,
  TESTING_MAPBOX_TOKEN,
} from '~/templates/testingMapboxToken';
import { findDefaultLanguageTextProblem } from '~/utils/defaultLanguageText';
import { findFallbackLanguageMissing } from '~/utils/downloadRefusal';

import { getAllVariablesByUUID } from './codebook';
import {
  dynamicAttributeNames,
  getDynamicAttributeUses,
} from './codebook/dynamicAttributes';
import { getIsUsed } from './codebook/isUsed';
import { getAssetIndex, utils } from './indexes';
import {
  getAssetManifest,
  getCodebook,
  getProtocol,
  getProtocolAsShown,
} from './protocol';

/**
 * Selectors that surface protocol "issues" — things that are valid but
 * probably unintended — so the UI can warn the user and point them at a fix.
 *
 * Currently covers:
 *  - Unused resources (assets in the manifest that are never referenced)
 *  - Unused variables (codebook variables that are never referenced)
 *  - Missing translations (text with no translation in a protocol language)
 *  - A finish stage without its heading or text in the default language, or
 *    built-in wording without text there, which unlike the rest stops the
 *    protocol being downloaded
 *  - Two labels participants choose between that read the same in some
 *    language, which also stops it being downloaded
 *  - Several languages but no stage where participants choose one
 *  - A stage that shows positions from a layout in which no stage places
 *    nodes of some of its types
 */

export type UnusedSummary = {
  /** Number of unused items. */
  count: number;
  /** Human-readable names of the unused items, for use in alerts. */
  names: string[];
};

const EMPTY_SUMMARY: UnusedSummary = { count: 0, names: [] };

/**
 * Resources (assets) that exist in the manifest but are not referenced
 * anywhere in the protocol. Mirrors the per-asset "Unused" badge shown in the
 * Resource Library, but aggregated across the whole protocol.
 */
export const getUnusedAssets = createSelector(
  [getAssetManifest, getAssetIndex],
  (assetManifest, assetIndex): UnusedSummary => {
    const used = utils.buildSearch([assetIndex]);
    const names = Object.entries(assetManifest)
      .filter(([id]) => !used.has(id))
      .map(([id, asset]) => asset.name ?? id);

    return { count: names.length, names };
  },
);

export const getHasUnusedAssets = createSelector(
  [getUnusedAssets],
  (summary) => summary.count > 0,
);

/**
 * Codebook attributes that are defined but never referenced anywhere in the
 * protocol, dynamic attributes included. Uses the same usage detection as the
 * "Not used" badges and the filter for unused attributes on the Codebook
 * page, so that the two agree.
 */
export const getUnusedVariables = createSelector(
  [getCodebook, getIsUsed, getDynamicAttributeUses],
  (codebook, isUsed, dynamicAttributeUses): UnusedSummary => {
    if (!codebook) {
      return EMPTY_SUMMARY;
    }

    const variables = getAllVariablesByUUID(codebook);
    const names = [
      ...Object.entries(variables)
        .filter(([id]) => !isUsed[id])
        .map(([id, variable]) => variable.name ?? id),
      ...dynamicAttributeNames(codebook)
        .filter(({ id }) => !dynamicAttributeUses.has(id))
        .map(({ name }) => name),
    ];

    return { count: names.length, names };
  },
);

export const getHasUnusedVariables = createSelector(
  [getUnusedVariables],
  (summary) => summary.count > 0,
);

/**
 * Whether the protocol carries Network Canvas's shared Mapbox testing token —
 * embedded in templates that use the Geospatial interface so the map works out
 * of the box. Detected by value (asset ids are not stable across protocols) so
 * it also fires for protocols a researcher started from such a template. Drives
 * the timeline reminder to swap in their own token before fielding the study.
 */
export const getUsesTestingMapboxToken = createSelector(
  [getAssetManifest],
  (assetManifest): boolean =>
    Object.values(assetManifest).some(
      (asset) =>
        asset.type === 'apikey' && asset.value === TESTING_MAPBOX_TOKEN,
    ),
);

const retiredMapboxTokenIds = new Set<string>(RETIRED_MAPBOX_TOKEN_IDS);

/**
 * Whether the protocol still carries a Network Canvas testing token that has
 * since been revoked. It was the testing token when the protocol was created,
 * so it arrived the same way the current one does — but Mapbox now answers it
 * with 401 and every Geospatial map in the protocol is broken until the
 * researcher replaces it. Matched by the token's id (`RETIRED_MAPBOX_TOKEN_IDS`
 * via `getMapboxTokenId`) so the revoked value itself is stored nowhere.
 * Deliberately separate from `getUsesTestingMapboxToken` (an exact match on
 * the current token) so the timeline can show an error for this case and only
 * a reminder for that one.
 */
export const getUsesRetiredMapboxToken = createSelector(
  [getAssetManifest],
  (assetManifest): boolean =>
    Object.values(assetManifest).some((asset) => {
      if (asset.type !== 'apikey' || asset.value === undefined) {
        return false;
      }
      const id = getMapboxTokenId(asset.value);
      return id !== null && retiredMapboxTokenIds.has(id);
    }),
);

/**
 * Variables written both by a form (validated) and by a bin/highlight/census/
 * etc. (unvalidated) elsewhere in the same protocol. Values written outside a
 * form bypass the variable's validation rules, so a form collecting the same
 * variable can receive values it would otherwise reject.
 */
export const getVariableRoleConflicts = createSelector(
  [getProtocol],
  (protocol) => (protocol ? findVariableRoleConflicts(protocol) : []),
);

export const getHasVariableRoleConflicts = createSelector(
  [getVariableRoleConflicts],
  (conflicts) => conflicts.length > 0,
);

/**
 * Each stage (or Narrative preset) that shows positions from a layout in
 * which no stage places nodes of some of its types, with those types. Nodes
 * of those types are shown there only if a roster gives them positions. The
 * protocol is still valid.
 */
export const getUnreachableLayoutReads = createSelector(
  [getProtocol],
  (protocol) => (protocol ? findUnreachableLayoutReads(protocol) : []),
);

export const getDefaultLanguageTextProblem = createSelector(
  [getProtocol],
  (protocol) => (protocol ? findDefaultLanguageTextProblem(protocol) : null),
);

/**
 * The fallback language the protocol needs and has not been given
 * (`findFallbackLanguageMissing`): its default language is one Network Canvas
 * has no wording in. A protocol being written may lack it, but cannot be
 * downloaded until it is chosen (`findDownloadRefusal`).
 */
export const getFallbackLanguageMissing = createSelector(
  [getProtocol],
  (protocol) => (protocol ? findFallbackLanguageMissing(protocol) : null),
);

/**
 * Each pair of labels a participant chooses between that reads the same in
 * some language (`findLabelCollisions`): two options of one attribute, or two
 * diseases of one stage. A protocol being written may hold one — a change of
 * its languages can leave two labels reading the same through fallback, and
 * is made anyway — but cannot be downloaded until none is left
 * (`findDownloadRefusal`).
 */
export const getLabelCollisions = createSelector([getProtocol], (protocol) =>
  protocol ? findLabelCollisions(protocol) : [],
);

/**
 * True when the protocol offers more than one language but has no Language
 * Chooser stage. That is valid: each interview then opens in the protocol
 * language that best matches the participant's browser. It is worth a note
 * only because a researcher who added languages may expect participants to
 * be able to pick one.
 */
export const getLacksLanguageChooser = createSelector(
  [getProtocol],
  (protocol) =>
    protocol !== null &&
    protocol.localization.locales.length > 1 &&
    !protocol.stages.some((stage) => stage.type === 'LanguageChooser'),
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

const EMPTY_COVERAGE: LocalizationCoverage = {
  total: 0,
  locales: [],
  warnings: [],
};

/**
 * Every participant-facing string, in protocol order, with its field's
 * declaration, walked once per edit. Read from the protocol with the wording
 * it shows written out, so a text Network Canvas words is listed, with that
 * wording, whether or not the protocol holds any of its own for it.
 */
const getLocalizedStrings = createSelector([getProtocolAsShown], (protocol) =>
  protocol ? collectLocalizedStringFields(protocol) : [],
);

export const getLocalizationCoverage = createSelector(
  [getProtocolAsShown, getLocalizedStrings],
  (protocol, strings): LocalizationCoverage => {
    if (!protocol) return EMPTY_COVERAGE;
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

export const getHasMissingTranslations = createSelector(
  [getLocalizationCoverage],
  (coverage) => coverage.warnings.length > 0,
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
export const getTranslationGroups = createSelector(
  [getProtocolAsShown, getLocalizedStrings],
  (protocol, strings): readonly TranslationGroup[] => {
    if (!protocol) return [];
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
