import type { EditorPlace } from '../host/editorHost.ts';
import { isStageType } from '../stage-types.ts';

/*
 * The parts of an address of the editor that are the same in every host. The
 * host decides the path of each page.
 */

type PlaceOn<Page extends EditorPlace['page']> = Extract<
  EditorPlace,
  { page: Page }
>;

const ANY_LANGUAGE = 'any';

/** The search parameters that `readLanguagesPlace` reads the table back from. */
export const translationTableParams = ({
  missing,
  focusedLocale,
}: Omit<PlaceOn<'translations'>, 'page'>): URLSearchParams => {
  const params = new URLSearchParams({ table: 'open' });
  if (missing.kind === 'any') params.set('missing', ANY_LANGUAGE);
  if (missing.kind === 'language') params.set('missing', missing.locale);
  if (focusedLocale !== undefined) params.set('language', focusedLocale);
  return params;
};

const readMissing = (
  value: string | null,
): PlaceOn<'translations'>['missing'] => {
  if (value === null) return { kind: 'all' };
  return value === ANY_LANGUAGE
    ? { kind: 'any' }
    : { kind: 'language', locale: value };
};

/** The Languages page, or the translation table that is open over it. */
export const readLanguagesPlace = (
  params: URLSearchParams,
): PlaceOn<'languages' | 'translations'> => {
  if (params.get('table') !== 'open') return { page: 'languages' };
  const focusedLocale = params.get('language');
  return {
    page: 'translations',
    missing: readMissing(params.get('missing')),
    ...(focusedLocale !== null && { focusedLocale }),
  };
};

/** A new stage of the `type` in the address, or null when that is no type. */
export const readNewStagePlace = (
  params: URLSearchParams,
  positionParam: string,
): PlaceOn<'newStage'> | null => {
  const type = params.get('type');
  if (!isStageType(type)) return null;
  const position = params.get(positionParam);
  return position !== null && /^\d+$/u.test(position)
    ? { page: 'newStage', type, position: Number(position) }
    : { page: 'newStage', type };
};

/** The stage whose encoded id is a segment of a path. */
export const readStagePlace = (segment: string): PlaceOn<'stage'> | null => {
  try {
    return { page: 'stage', stageId: decodeURIComponent(segment) };
  } catch {
    // An address that a person typed may not be encoded correctly.
    return null;
  }
};
