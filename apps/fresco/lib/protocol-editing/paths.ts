import type { Route } from 'next';

import { codebookLinkParams } from '@codaco/protocol-builder/display/codebookLinks';
import type { MissingFilter } from '@codaco/protocol-builder/host/editorHost';
import type { StageType } from '@codaco/protocol-validation';

import type { FrescoPlace, SourceId } from './viewModels';

/** What an address has after `#` when it leads to the skip logic of a stage. */
export const SKIP_LOGIC_PART = 'skip-logic';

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

/** The address of the skip logic of a stage, in the editor of the stage. */
export const skipLogicPath = (
  lineageId: string,
  source: SourceId,
  stageId: string,
): Route => {
  const path = `${protocolPath(lineageId, source, { page: 'stage', stageId })}#${SKIP_LOGIC_PART}`;
  if (!isRoute(path)) throw new Error(`${path} is not an address`);
  return path;
};

/** The address of the review by a model of the person. */
export const reviewPath = (lineageId: string, source: SourceId): Route => {
  const path = `/dashboard/protocols/${encodeURIComponent(lineageId)}/${source}/review`;
  if (!isRoute(path)) throw new Error(`${path} is not an address`);
  return path;
};

/** The address where a person chooses the interface of a stage to add. */
export const chooseInterfacePath = (lineageId: string, at: number): Route => {
  const path = `/dashboard/protocols/${encodeURIComponent(lineageId)}/draft/stages/new?at=${at}`;
  if (!isRoute(path)) throw new Error(`${path} is not an address`);
  return path;
};

/** The address that adds a stage to the draft at a position. */
export const newStagePath = (
  lineageId: string,
  { type, at }: Readonly<{ type: StageType; at: number }>,
): Route =>
  protocolPath(lineageId, 'draft', { page: 'newStage', type, position: at });

/** The address that leads to the draft of a protocol, or to its live version. */
export const protocolHomePath = (lineageId: string): Route => {
  const path = `/dashboard/protocols/${encodeURIComponent(lineageId)}`;
  if (!isRoute(path)) throw new Error(`${path} is not an address`);
  return path;
};

/** The address that offers to upgrade a schema 8 version, to edit it. */
export const upgradePath = (
  lineageId: string,
  versionNumber: number,
): Route => {
  const path = `${protocolPath(lineageId, `v${versionNumber}`, { page: 'stages' })}?dialog=upgrade`;
  if (!isRoute(path)) throw new Error(`${path} is not an address`);
  return path;
};

/** The page with the templates for a new protocol. */
export const TEMPLATES_PATH = '/dashboard/protocols/templates' satisfies Route;
