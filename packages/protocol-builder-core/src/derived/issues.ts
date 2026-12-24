import {
  findLabelCollisions,
  findUnreachableLayoutReads,
  findVariableRoleConflicts,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import { TESTING_MAPBOX_TOKEN } from '@codaco/shared-consts';

import { findDefaultLanguageTextProblem } from '../download/defaultLanguageText.ts';
import { findFallbackLanguageMissing } from '../download/downloadRefusal.ts';
import {
  getMapboxTokenId,
  RETIRED_MAPBOX_TOKEN_IDS,
} from '../resources/mapboxTokens.ts';
import { dynamicAttributeUsesOf } from './dynamicAttributes.ts';
import { assetIndexOf, buildSearch } from './indexes.ts';
import { memoizeByProtocol } from './memoizeByProtocol.ts';
import {
  getAllVariablesByUUID,
  type IsUsedMap,
  variableUsageOf,
} from './usage.ts';

/**
 * Functions that surface protocol "issues" — things that are valid but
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

/**
 * Resources (assets) that exist in the manifest but are not referenced
 * anywhere in the protocol. Mirrors the per-asset "Unused" badge shown in the
 * Resource Library, but aggregated across the whole protocol.
 */
export const unusedAssetsOf = memoizeByProtocol((protocol): UnusedSummary => {
  const used = buildSearch([assetIndexOf(protocol)]);
  const names = Object.entries(protocol.assetManifest ?? {})
    .filter(([id]) => !used.has(id))
    .map(([id, asset]) => asset.name ?? id);
  return { count: names.length, names };
});

/**
 * Codebook attributes that are defined but never referenced anywhere in the
 * protocol, dynamic attributes included. Uses the same usage detection as the
 * "Not used" badges and the filter for unused attributes on the Codebook
 * page, so that the two agree.
 * `isUsed` is given where a stage is open in an editor (see
 * `variableUsageOf`).
 */
export const unusedVariablesOf = (
  protocol: CurrentProtocol,
  isUsed: IsUsedMap = variableUsageOf(protocol),
): UnusedSummary => {
  const names = [
    ...Object.entries(getAllVariablesByUUID(protocol.codebook))
      .filter(([id]) => !isUsed[id])
      .map(([id, variable]) => variable.name ?? id),
    ...[...dynamicAttributeUsesOf(protocol).values()]
      .filter(({ inUse }) => !inUse)
      .map(({ name }) => name),
  ];
  return { count: names.length, names };
};

/**
 * Whether the protocol carries Network Canvas's shared Mapbox testing token —
 * embedded in templates that use the Geospatial interface so the map works out
 * of the box. Detected by value (asset ids are not stable across protocols) so
 * it also fires for protocols a researcher started from such a template. Drives
 * the timeline reminder to swap in their own token before fielding the study.
 */
export const usesTestingMapboxToken = memoizeByProtocol((protocol) =>
  Object.values(protocol.assetManifest ?? {}).some(
    (asset) => asset.type === 'apikey' && asset.value === TESTING_MAPBOX_TOKEN,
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
 * Deliberately separate from `usesTestingMapboxToken` (an exact match on
 * the current token) so the timeline can show an error for this case and only
 * a reminder for that one.
 */
export const usesRetiredMapboxToken = memoizeByProtocol((protocol) =>
  Object.values(protocol.assetManifest ?? {}).some((asset) => {
    if (asset.type !== 'apikey') return false;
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
export const variableRoleConflictsOf = memoizeByProtocol((protocol) =>
  findVariableRoleConflicts(protocol),
);

/**
 * Each stage (or Narrative preset) that shows positions from a layout in
 * which no stage places nodes of some of its types, with those types. Nodes
 * of those types are shown there only if a roster gives them positions. The
 * protocol is still valid.
 */
export const unreachableLayoutReadsOf = memoizeByProtocol((protocol) =>
  findUnreachableLayoutReads(protocol),
);

/** `findDefaultLanguageTextProblem`, worked out once for each protocol. */
export const defaultLanguageTextProblemOf = memoizeByProtocol(
  findDefaultLanguageTextProblem,
);

/**
 * The fallback language the protocol needs and has not been given
 * (`findFallbackLanguageMissing`): its default language is one Network Canvas
 * has no wording in. A protocol being written may lack it, but cannot be
 * downloaded until it is chosen (`findDownloadRefusal`).
 */
export const fallbackLanguageMissingOf = memoizeByProtocol(
  findFallbackLanguageMissing,
);

/**
 * Each pair of labels a participant chooses between that reads the same in
 * some language (`findLabelCollisions`): two options of one attribute, or two
 * diseases of one stage. A protocol being written may hold one — a change of
 * its languages can leave two labels reading the same through fallback, and
 * is made anyway — but cannot be downloaded until none is left
 * (`findDownloadRefusal`).
 */
export const labelCollisionsOf = memoizeByProtocol((protocol) =>
  findLabelCollisions(protocol),
);

/**
 * True when the protocol offers more than one language but has no Language
 * Chooser stage. That is valid: each interview then opens in the protocol
 * language that best matches the participant's browser. It is worth a note
 * only because a researcher who added languages may expect participants to
 * be able to pick one.
 */
export const lacksLanguageChooser = (protocol: CurrentProtocol): boolean =>
  protocol.localization.locales.length > 1 &&
  !protocol.stages.some((stage) => stage.type === 'LanguageChooser');
