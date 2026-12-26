import type { MissingFilter } from '@codaco/protocol-builder/host/editorHost';
import type { LocaleTag } from '@codaco/protocol-validation';

export const LANGUAGES_PATH = '/protocol/localization';
const TABLE_PARAM = 'table';
const TABLE_OPEN = 'open';
export const MISSING_PARAM = 'missing';
export const LANGUAGE_PARAM = 'language';
export const ANY_LANGUAGE = 'any';
const OPENED_FROM_LANGUAGES_KEY = 'translationTableOpenedFromLanguages';

const filterValue = (filter: MissingFilter) => {
  if (filter.kind === 'all') return null;
  return filter.kind === 'any' ? ANY_LANGUAGE : filter.locale;
};

/**
 * The Languages page with the translation table open over it, showing the
 * texts `filter` picks. With `language`, the table opens on that language's
 * column beside the default language's, with every other column hidden.
 */
export const translationTableHref = (
  filter: MissingFilter = { kind: 'all' },
  language?: LocaleTag,
) => {
  const params = new URLSearchParams({ [TABLE_PARAM]: TABLE_OPEN });
  const value = filterValue(filter);
  if (value !== null) params.set(MISSING_PARAM, value);
  if (language !== undefined) params.set(LANGUAGE_PARAM, language);
  return `${LANGUAGES_PATH}?${params.toString()}`;
};

export const isTranslationTableOpen = (params: URLSearchParams) =>
  params.get(TABLE_PARAM) === TABLE_OPEN;

/**
 * History state for an entry that opens the table over the Languages page it
 * was opened from, so closing it can return to that page's own entry instead
 * of adding another one after it.
 */
export const openedFromLanguagesState = {
  [OPENED_FROM_LANGUAGES_KEY]: true,
} as const;

export const wasOpenedFromLanguages = (state: unknown) =>
  typeof state === 'object' &&
  state !== null &&
  OPENED_FROM_LANGUAGES_KEY in state &&
  state[OPENED_FROM_LANGUAGES_KEY] === true;
