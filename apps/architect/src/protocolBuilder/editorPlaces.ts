import {
  codebookLinkParams,
  readCodebookLink,
} from '@codaco/protocol-builder/display/codebookLinks';
import type {
  EditorPlace,
  MissingFilter,
} from '@codaco/protocol-builder/host/editorHost';
import { isStageType } from '@codaco/protocol-builder/stage-types';
import { SKIP_LOGIC_PART } from '@codaco/protocol-builder/stagePage/skipLogicPart';
import {
  ANY_LANGUAGE,
  isTranslationTableOpen,
  LANGUAGE_PARAM,
  LANGUAGES_PATH,
  MISSING_PARAM,
  translationTableHref,
} from '~/components/Localization/translationTableLinks';

const STAGES_PATH = '/protocol';
const STAGE_PREFIX = '/protocol/stage/';
const NEW_STAGE_PATH = '/protocol/stage/new';
const CODEBOOK_PATH = '/protocol/codebook';
const RESOURCES_PATH = '/protocol/assets';
const SUMMARY_PATH = '/protocol/summary';
const EXPERIMENTS_PATH = '/protocol/experiments';

const STAGE_PARAM = 'stage';
const RESOURCE_PARAM = 'resource';
const DETAILS_PARAM = 'details';

const withParams = (path: string, params: Record<string, string>) =>
  `${path}?${new URLSearchParams(params).toString()}`;

/** The address of a page of the editor in Architect. */
export function placeToPath(place: EditorPlace): string {
  switch (place.page) {
    case 'stages':
      return place.stageId === undefined
        ? STAGES_PATH
        : withParams(STAGES_PATH, { [STAGE_PARAM]: place.stageId });
    case 'stage':
      return `${STAGE_PREFIX}${encodeURIComponent(place.stageId)}`;
    case 'newStage':
      return withParams(NEW_STAGE_PATH, {
        type: place.type,
        ...(place.position !== undefined && {
          insertAtIndex: String(place.position),
        }),
      });
    case 'codebook':
      return place.link === undefined
        ? CODEBOOK_PATH
        : `${CODEBOOK_PATH}?${codebookLinkParams(place.link).toString()}`;
    case 'resources':
      return place.resourceId === undefined
        ? RESOURCES_PATH
        : withParams(RESOURCES_PATH, { [RESOURCE_PARAM]: place.resourceId });
    case 'languages':
      return LANGUAGES_PATH;
    case 'translations':
      return translationTableHref(place.missing, place.focusedLocale);
    case 'summary':
      return SUMMARY_PATH;
    case 'details':
    default:
      return place.part === 'experiments'
        ? EXPERIMENTS_PATH
        : withParams(STAGES_PATH, { [DETAILS_PARAM]: place.part ?? 'all' });
  }
}

/** The address of the skip logic of a stage. */
export const skipLogicPath = (stageId: string) =>
  `${placeToPath({ page: 'stage', stageId })}#${SKIP_LOGIC_PART}`;

const readStagesPage = (params: URLSearchParams): EditorPlace => {
  const details = params.get(DETAILS_PARAM);
  if (details === 'name') return { page: 'details', part: 'name' };
  if (details !== null) return { page: 'details' };
  const stageId = params.get(STAGE_PARAM);
  return stageId === null ? { page: 'stages' } : { page: 'stages', stageId };
};

/**
 * The new stage that an address asks for, or null where it names no stage type.
 * A position that is not a number is left out.
 */
export const readNewStage = (
  params: URLSearchParams,
): Extract<EditorPlace, { page: 'newStage' }> | null => {
  const type = params.get('type');
  if (!isStageType(type)) return null;
  const position = params.get('insertAtIndex');
  return position !== null && /^\d+$/u.test(position)
    ? { page: 'newStage', type, position: Number(position) }
    : { page: 'newStage', type };
};

const readStage = (path: string): EditorPlace | null => {
  const segment = path.slice(STAGE_PREFIX.length);
  if (segment === '' || segment.includes('/')) return null;
  try {
    return { page: 'stage', stageId: decodeURIComponent(segment) };
  } catch {
    // An address that a person typed may not be encoded correctly.
    return null;
  }
};

const readMissing = (value: string | null): MissingFilter => {
  if (value === null) return { kind: 'all' };
  return value === ANY_LANGUAGE
    ? { kind: 'any' }
    : { kind: 'language', locale: value };
};

const readLanguagesPage = (params: URLSearchParams): EditorPlace => {
  if (!isTranslationTableOpen(params)) return { page: 'languages' };
  const focusedLocale = params.get(LANGUAGE_PARAM);
  return {
    page: 'translations',
    missing: readMissing(params.get(MISSING_PARAM)),
    ...(focusedLocale !== null && { focusedLocale }),
  };
};

/** The page of the editor at an address, or null for any other address. */
export function pathToPlace(path: string, search: string): EditorPlace | null {
  const params = new URLSearchParams(search);
  switch (path) {
    case STAGES_PATH:
      return readStagesPage(params);
    case NEW_STAGE_PATH:
      return readNewStage(params);
    case CODEBOOK_PATH: {
      const link = readCodebookLink(params);
      return link === undefined
        ? { page: 'codebook' }
        : { page: 'codebook', link };
    }
    case RESOURCES_PATH: {
      const resourceId = params.get(RESOURCE_PARAM);
      return resourceId === null
        ? { page: 'resources' }
        : { page: 'resources', resourceId };
    }
    case LANGUAGES_PATH:
      return readLanguagesPage(params);
    case SUMMARY_PATH:
      return { page: 'summary' };
    case EXPERIMENTS_PATH:
      return { page: 'details', part: 'experiments' };
    default:
      return path.startsWith(STAGE_PREFIX) ? readStage(path) : null;
  }
}
