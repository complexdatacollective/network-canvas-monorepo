import type { Route } from 'next';

import { codebookLinkParams } from '@codaco/protocol-builder/display/codebookLinks';
import type { MissingFilter } from '@codaco/protocol-builder/host/editorHost';
import type { StageType } from '@codaco/protocol-validation';

import type { FrescoPlace, SourceId } from './viewModels';

const isSource = (value: string): value is SourceId =>
  value === 'draft' || /^v[1-9]\d*$/u.test(value);

/** The draft or the version that an address names, or null for neither. */
export const parseSource = (value: string): SourceId | null =>
  isSource(value) ? value : null;

const withParams = (
  page: string,
  params: Readonly<Record<string, string | undefined>>,
) => {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined) search.set(name, value);
  }
  return search.size === 0 ? page : `${page}?${search.toString()}`;
};

const missingParam = (missing: MissingFilter) => {
  if (missing.kind === 'all') return undefined;
  return missing.kind === 'any' ? 'any' : missing.locale;
};

const pagePath = (place: FrescoPlace): string => {
  switch (place.page) {
    case 'stages':
      return withParams('stages', { stage: place.stageId });
    case 'stage':
      return `stages/${encodeURIComponent(place.stageId)}`;
    case 'newStage':
      return withParams('stages/new', {
        type: place.type,
        at: place.position?.toString(),
      });
    case 'codebook':
      return place.link === undefined
        ? 'codebook'
        : `codebook?${codebookLinkParams(place.link).toString()}`;
    case 'resources':
      return withParams('resources', { resource: place.resourceId });
    case 'translations':
      return withParams('languages', {
        table: 'open',
        missing: missingParam(place.missing),
        language: place.focusedLocale,
      });
    case 'details':
      return place.part === undefined ? 'details' : `details#${place.part}`;
    case 'languages':
    case 'overview':
    case 'summary':
    default:
      return place.page;
  }
};

// `Route` lists only the addresses without parameters.
const isRoute = (path: string): path is Route => path.startsWith('/');

/** The address of a place in a protocol. */
export const protocolPath = (
  lineageId: string,
  source: SourceId,
  place: FrescoPlace,
): Route => {
  const path = `/dashboard/protocols/${encodeURIComponent(lineageId)}/${source}/${pagePath(place)}`;
  if (!isRoute(path)) throw new Error(`${path} is not an address`);
  return path;
};

/** The address that adds a stage to the draft at a position. */
export const newStagePath = (
  lineageId: string,
  { type, at }: Readonly<{ type: StageType; at: number }>,
): Route =>
  protocolPath(lineageId, 'draft', { page: 'newStage', type, position: at });
