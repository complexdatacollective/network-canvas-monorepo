import type { Route } from 'next';

import {
  codebookLinkParams,
  readCodebookLink,
} from '@codaco/protocol-builder/display/codebookLinks';
import type { MissingFilter } from '@codaco/protocol-builder/host/editorHost';
import { isStageType } from '@codaco/protocol-builder/stage-types';
import type { StageType } from '@codaco/protocol-validation';

import type { FrescoPlace, ProtocolListItem, SourceId } from './viewModels';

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

const toRoute = (path: string): Route => {
  if (!isRoute(path)) throw new Error(`${path} is not an address`);
  return path;
};

/** The address that leads to the draft of a protocol, or to its live version. */
export const protocolHomePath = (lineageId: string): Route =>
  toRoute(`/dashboard/protocols/${encodeURIComponent(lineageId)}`);

/** The address of a place in a protocol. */
export const protocolPath = (
  lineageId: string,
  source: SourceId,
  place: FrescoPlace,
): Route =>
  toRoute(`${protocolHomePath(lineageId)}/${source}/${pagePath(place)}`);

/**
 * Where a protocol opens for a person who did not choose a source. Nobody edits
 * there. A link in a list needs this and not `protocolHomePath`, because the
 * browser can repeat an earlier redirect of that address.
 */
export const homeOf = ({
  lineageId,
  draft,
  live,
}: Pick<ProtocolListItem, 'lineageId' | 'draft' | 'live'>): Route =>
  protocolPath(
    lineageId,
    draft !== null || live === null ? 'draft' : `v${live.versionNumber}`,
    { page: 'overview' },
  );

/** The address of the skip logic of a stage, in the editor of the stage. */
export const skipLogicPath = (
  lineageId: string,
  source: SourceId,
  stageId: string,
): Route =>
  toRoute(
    `${protocolPath(lineageId, source, { page: 'stage', stageId })}#${SKIP_LOGIC_PART}`,
  );

/** The address of the draft with the dialog that publishes it. */
export const publishPath = (lineageId: string): Route =>
  toRoute(
    `${protocolPath(lineageId, 'draft', { page: 'overview' })}?dialog=publish`,
  );

/** The address that shows what is different between a source and another one. */
export const comparePath = (
  lineageId: string,
  source: SourceId,
  other: SourceId,
): Route =>
  toRoute(`${protocolHomePath(lineageId)}/${source}/compare?with=${other}`);

/** The address of the review by a model of the person. */
export const reviewPath = (lineageId: string, source: SourceId): Route =>
  toRoute(`${protocolHomePath(lineageId)}/${source}/review`);

/** The address where a person chooses the interface of a stage to add. */
export const chooseInterfacePath = (lineageId: string, at: number): Route =>
  toRoute(`${protocolHomePath(lineageId)}/draft/stages/new?at=${at}`);

/** The address that adds a stage to the draft at a position. */
export const newStagePath = (
  lineageId: string,
  { type, at }: Readonly<{ type: StageType; at: number }>,
): Route =>
  protocolPath(lineageId, 'draft', { page: 'newStage', type, position: at });

/** The address that offers to upgrade a schema 8 version, to edit it. */
export const upgradePath = (lineageId: string, versionNumber: number): Route =>
  toRoute(
    `${protocolPath(lineageId, `v${versionNumber}`, { page: 'stages' })}?dialog=upgrade`,
  );

const readStages = (params: URLSearchParams): FrescoPlace => {
  const stageId = params.get('stage');
  return stageId === null ? { page: 'stages' } : { page: 'stages', stageId };
};

const readNewStage = (params: URLSearchParams): FrescoPlace | null => {
  const type = params.get('type');
  if (!isStageType(type)) return null;
  const position = params.get('at');
  return position !== null && /^\d+$/u.test(position)
    ? { page: 'newStage', type, position: Number(position) }
    : { page: 'newStage', type };
};

const readStage = (segment: string): FrescoPlace | null => {
  try {
    return { page: 'stage', stageId: decodeURIComponent(segment) };
  } catch {
    // An address that a person typed may not be encoded correctly.
    return null;
  }
};

const readMissing = (value: string | null): MissingFilter => {
  if (value === null) return { kind: 'all' };
  return value === 'any'
    ? { kind: 'any' }
    : { kind: 'language', locale: value };
};

const readLanguages = (params: URLSearchParams): FrescoPlace => {
  if (params.get('table') !== 'open') return { page: 'languages' };
  const focusedLocale = params.get('language');
  return {
    page: 'translations',
    missing: readMissing(params.get('missing')),
    ...(focusedLocale !== null && { focusedLocale }),
  };
};

const readDetails = (part: string): FrescoPlace =>
  part === 'name' || part === 'experiments'
    ? { page: 'details', part }
    : { page: 'details' };

const PROTOCOL_PATH =
  /^\/dashboard\/protocols\/[^/]+\/(?:draft|v[1-9]\d*)\/([^/]+)(?:\/([^/]+))?$/u;

/** The place in a protocol at an address, or null for any other address. */
export const placeAt = (
  pathname: string,
  search: string,
  hash: string,
): FrescoPlace | null => {
  const params = new URLSearchParams(search);
  const [, page, part] = PROTOCOL_PATH.exec(pathname) ?? [];
  if (page === 'stages' && part === 'new') return readNewStage(params);
  if (page === 'stages' && part !== undefined) return readStage(part);
  if (part !== undefined) return null;
  switch (page) {
    case 'overview':
    case 'summary':
      return { page };
    case 'stages':
      return readStages(params);
    case 'codebook': {
      const link = readCodebookLink(params);
      return link === undefined ? { page } : { page, link };
    }
    case 'resources': {
      const resourceId = params.get('resource');
      return resourceId === null ? { page } : { page, resourceId };
    }
    case 'languages':
      return readLanguages(params);
    case 'details':
      return readDetails(hash.slice(1));
    case undefined:
    default:
      return null;
  }
};

/** The page with the templates for a new protocol. */
export const TEMPLATES_PATH = '/dashboard/protocols/templates' satisfies Route;

/** The address where an interview starts, of one participant if it is named. */
export const participantPath = (
  lineageId: string,
  identifier?: string,
): Route =>
  toRoute(
    `/onboard/${lineageId}${identifier === undefined ? '' : `/?participantIdentifier=${encodeURIComponent(identifier)}`}`,
  );
