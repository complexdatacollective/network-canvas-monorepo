import { createSelector } from '@reduxjs/toolkit';

import type { TranslationRow } from '@codaco/protocol-builder-core/derived/translationRows';
import { withTranslation } from '@codaco/protocol-builder-core/operations/localizedStrings';
import {
  translationText,
  withMessage,
} from '@codaco/protocol-builder/localization/localizedText';
import { textFieldPropsFor } from '@codaco/protocol-builder/localization/textShape';
import {
  isBlankMessage,
  isBlankText,
  type LocaleTag,
  type LocalizedString,
} from '@codaco/protocol-validation';
import type { RootState } from '~/ducks/store';
import {
  getLocalizationCoverage,
  getTranslationGroups,
} from '~/selectors/issues';

import { pathKey, type TextPath } from './cellNames';
import {
  hasUntranslatedVersion,
  isUnwrittenLogic,
  type MissingVersion,
  startingTranslation,
  withMissingVersions,
} from './sourceLogic';

/** The table's rows by path, made once for each set of rows. */
const getTranslationRows = createSelector(
  [getTranslationGroups],
  (groups): ReadonlyMap<string, TranslationRow> =>
    new Map(
      groups.flatMap((group) =>
        group.rows.map((row) => [pathKey(row.path), row] as const),
      ),
    ),
);

/** The row of the text at `path`, if the protocol has it. */
export const findRow = (
  state: RootState,
  path: TextPath,
): TranslationRow | undefined => getTranslationRows(state).get(pathKey(path));

/** How a cell's text is written into the protocol. */
type TextKind = 'text' | 'message';

// Text that can show values is kept as written: read as plain or formatted
// text, its values would be flattened away.
const kindOf = (row: TranslationRow): TextKind =>
  row.dynamicValues === undefined ? 'text' : 'message';

/**
 * The cell's translation as its field holds it: the text a researcher reads
 * for a plain or formatted text, the message as written for a localized
 * message. Empty where there is none.
 */
export const storedTranslation = (row: TranslationRow, locale: LocaleTag) =>
  kindOf(row) === 'message'
    ? (row.value[locale] ?? '')
    : translationText(row.value, locale);

/** Whether the row's text is text of several lines, read as a document. */
const isMultiLine = (row: TranslationRow) => {
  const { markdown, singleLine } = textFieldPropsFor(row);
  return markdown && !singleLine;
};

/**
 * Whether a cell's text is no translation at all, by the test the protocol
 * itself applies: blank, or only characters participants would not see. So
 * is logic that started from the source's logic and was given no words
 * (`isUnwrittenLogic`), with any form fields it keeps. Such a cell clears
 * its translation.
 */
export const isBlankTranslation = (row: TranslationRow, text: string) =>
  kindOf(row) === 'message'
    ? isBlankMessage(text) || isUnwrittenLogic(text, isMultiLine(row))
    : isBlankText(text);

const NO_MISSING_VERSIONS: readonly MissingVersion[] = [];

/**
 * The versions of its source's logic that each translation lacks, by the
 * key of the translation's path and language (`pathKey`), as validation
 * finds them in the protocol (`missing-version`).
 */
export const getMissingVersions = createSelector(
  [getLocalizationCoverage],
  (coverage): ReadonlyMap<string, readonly MissingVersion[]> =>
    new Map(
      coverage.warnings.flatMap((warning) =>
        warning.code === 'missing-version'
          ? [[pathKey([...warning.path, warning.locale]), warning.versions]]
          : [],
      ),
    ),
);

/** The versions of its source's logic that a translation lacks. */
export const missingVersionsOf = (
  missing: ReadonlyMap<string, readonly MissingVersion[]>,
  path: TextPath,
  locale: LocaleTag,
): readonly MissingVersion[] =>
  missing.get(pathKey([...path, locale])) ?? NO_MISSING_VERSIONS;

/**
 * The text that the row's translations translate: the row's text in the
 * protocol's default language, for a text that can contain logic, which only
 * text kept as a message can. Undefined in the default language itself.
 */
export const sourceOf = (
  row: TranslationRow,
  locale: LocaleTag,
  defaultLocale: LocaleTag,
): string | undefined =>
  kindOf(row) === 'message' && locale !== defaultLocale
    ? row.value[defaultLocale]
    : undefined;

/**
 * The message that a cell holding `text` shows and edits. A translation
 * with none of its own starts from the source's logic
 * (`startingTranslation`), and a translation that lacks versions of the
 * source's logic shows them empty (`withMissingVersions`). Otherwise `text`.
 */
export const cellMessage = (
  row: TranslationRow,
  locale: LocaleTag,
  defaultLocale: LocaleTag,
  text: string,
  missing: readonly MissingVersion[],
): string => {
  const source = sourceOf(row, locale, defaultLocale);
  if (source === undefined) return text;
  if (text !== '') return withMissingVersions(source, text, missing);
  return startingTranslation(source, locale, isMultiLine(row)) ?? '';
};

/**
 * Whether a cell's translation `text`, which is not blank, still needs
 * translating: it lacks a version of its source's logic, or leaves one
 * empty that the source has words in (`hasUntranslatedVersion`).
 */
export const hasUntranslatedVersions = (
  row: TranslationRow,
  locale: LocaleTag,
  defaultLocale: LocaleTag,
  text: string,
  missing: readonly MissingVersion[],
): boolean => {
  const source = sourceOf(row, locale, defaultLocale);
  return (
    source !== undefined &&
    !isBlankTranslation(row, text) &&
    hasUntranslatedVersion(source, text, missing)
  );
};

/**
 * Whether the row needs translating in `locale`, as the protocol has it: it
 * is used there and has no translation in it, or its translation still has
 * versions to translate (`hasUntranslatedVersions`).
 */
export const needsTranslation = (
  row: TranslationRow,
  locale: LocaleTag,
  defaultLocale: LocaleTag,
  missing: ReadonlyMap<string, readonly MissingVersion[]>,
): boolean => {
  if (!row.expectedLocales.includes(locale)) return false;
  const translation = row.value[locale];
  return (
    translation === undefined ||
    hasUntranslatedVersions(
      row,
      locale,
      defaultLocale,
      translation,
      missingVersionsOf(missing, row.path, locale),
    )
  );
};

/**
 * `value` with the cell's translation in `locale` replaced by `text`. An
 * emptied cell holds none of the researcher's wording, so a text Network
 * Canvas words reads as Network Canvas words it in that language, where it
 * has wording, and any other text has no translation in it.
 */
export const withCellText = (
  row: TranslationRow,
  value: LocalizedString,
  locale: LocaleTag,
  text: string,
): LocalizedString => {
  const blank = isBlankTranslation(row, text);
  const supplied = blank ? row.supplied?.[locale] : undefined;
  if (supplied !== undefined) return { ...value, [locale]: supplied };
  return (
    (kindOf(row) === 'message'
      ? withMessage(value, locale, blank ? undefined : text)
      : withTranslation(value, locale, blank ? '' : text)) ?? {}
  );
};

/**
 * The row's value with its cell in `locale` holding `text`: what an emptied
 * cell leaves participants reading in that language to see.
 */
export const rowValueWithCell = (
  row: TranslationRow,
  locale: LocaleTag,
  text: string,
): LocalizedString => withCellText(row, row.value, locale, text);

/**
 * The text a cell holds when it holds Network Canvas's own wording, for a
 * text Network Canvas words in `locale`.
 */
export const suppliedCellText = (row: TranslationRow, locale: LocaleTag) =>
  row.supplied?.[locale] === undefined
    ? undefined
    : storedTranslation({ ...row, value: row.supplied }, locale);
