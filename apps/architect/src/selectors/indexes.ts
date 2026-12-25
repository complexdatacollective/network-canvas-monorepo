import { createSelector } from '@reduxjs/toolkit';
import { isArray, values } from 'es-toolkit/compat';

import {
  collectAssetReferences,
  collectEntityAttributeReferences,
  collectEntityTypeUses,
  type EntityAttributeReferenceHit,
  type EntityTypeReferenceHit,
} from '@codaco/protocol-validation';
import type { RootState } from '~/ducks/modules/root';

import { getProtocol } from './protocol';

// EVERY reference kind in this file is derived from the schema — node/edge
// types, variables, and assets — so a stage type that gains a reference is
// covered the moment its schema is tagged.
//
// Assets were the last hand-kept path list here. Sort keys and roster columns
// were kept the same way once, in `collectPaths`' bracketed format, while the
// Codebook's "Used In" display only understood the collector's dotted format —
// so every such reference counted towards "in use" and vanished from "Used In"
// (#1392). An asset field added to a stage type failed the same way, in the
// worse direction: unlisted meant UNUSED, and the Resource Library offers an
// unused resource for deletion. Do not reintroduce a path list of any kind.
//
// The `{ [dotted-path]: id }` indexes below survive only as membership sets —
// their values answer "is this referenced at all", nothing reads their keys.
// Joining a path into a string throws away where the segment boundaries were,
// so a display that has to name the reference site takes the `…UsageHits`
// selectors, which hand back the collector's own `(string | number)[]` paths.

// Groups hits by the id they name, into a Map rather than a plain object: a
// codebook record key is only constrained to `/^[a-zA-Z0-9._:-]+$/`, so
// `constructor` and `toString` are legal ids that an object index would answer
// for without ever having seen them.
const groupBy = <T>(items: readonly T[], keyOf: (item: T) => string) => {
  const grouped = new Map<string, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const existing = grouped.get(key);
    if (existing) existing.push(item);
    else grouped.set(key, [item]);
  }
  return grouped;
};

// A type is used where something names it, and where something reads one of its
// attributes or dynamic attributes: a function in a filter can read those of a
// type that its stage does not name, and deleting the type would leave it
// reading nothing (`collectEntityTypeUses`).
//
// Memoises the entity-type walk for every consumer below, so the joined
// indexes and the structured usage hits come from ONE traversal of the
// protocol rather than one each.
const getEntityTypeUses = createSelector(getProtocol, (protocol) =>
  protocol ? collectEntityTypeUses(protocol) : [],
);

const collectTypeIndex = (
  hits: readonly EntityTypeReferenceHit[],
  entity: 'node' | 'edge',
): Record<string, string> => {
  const index: Record<string, string> = {};
  hits.forEach((hit, position) => {
    if (hit.entity === entity) {
      index[`${hit.path.join('.')}#${position}`] = hit.typeId;
    }
  });
  return index;
};

/**
 * Returns index of used edge types.
 * Keys use the dotted-array format of the paths of `collectEntityTypeUses`,
 * e.g. `stages.0.edges.0.subject.type`, with the use's position among them all
 * after it (`#3`), because text at one path can read attributes of two types.
 * Values are the edge type id strings.
 *
 * Only the VALUES are read (`utils.buildSearch`, in `makeGetEntityWithUsage`
 * and `getEntityTypeIsUsed`): "is this type referenced at all". Anything that
 * needs to say WHERE reads `getEntityTypeUsageHitsById` instead, whose paths
 * are still arrays.
 *
 * @returns {object} in format: { [dotted-path#position]: typeId }
 */
const getEdgeIndex = createSelector(getEntityTypeUses, (hits) =>
  collectTypeIndex(hits, 'edge'),
);

/**
 * Returns index of used node types. See `getEdgeIndex` for the key format and
 * for why only its values are consumed.
 * @returns {object} in format: { [dotted-path#position]: typeId }
 */
const getNodeIndex = createSelector(getEntityTypeUses, (hits) =>
  collectTypeIndex(hits, 'node'),
);

/**
 * Every use of an entity type, grouped by the id of the type — the
 * structured counterpart of the joined indexes above, for consumers that need
 * to report WHERE a type is used.
 *
 * Node and edge hits share one map because codebook record keys are unique
 * across entity types (`CodebookSchema` rejects a reused key), and each hit
 * carries its own `entity` anyway.
 */
export const getEntityTypeUsageHitsById = createSelector(
  [getEntityTypeUses],
  (hits) => groupBy(hits, (hit) => hit.typeId),
);

// Memoises the entity-attribute walk for every consumer below, so re-deriving
// the index or the per-variable usage hits doesn't re-collect unless the
// protocol changes.
const getEntityAttributeHits = createSelector(getProtocol, (protocol) =>
  protocol ? collectEntityAttributeReferences(protocol) : [],
);

/**
 * Returns index of used variables.
 *
 * Only the VALUES are consumed — by `getIsUsed`, which asks the boolean "is
 * this variable referenced anywhere?" to gate deletion. The keys exist so the
 * map has one entry per reference SITE rather than one per variable; nothing
 * reads them, and nothing should. Joining a path into a string is lossy (a
 * codebook record key may itself contain a dot, and `/^[a-zA-Z0-9._:-]+$/` is
 * the only constraint on one), so anything that needs to say WHERE a variable
 * is used reads `getVariableUsageHits` and keeps the path as an array.
 *
 * @returns {object} in format: { [dotted-path]: variableId }
 */
const getVariableIndex = createSelector(
  [getEntityAttributeHits, getProtocol],
  (hits, protocol) => {
    if (!protocol) return {};
    const index: Record<string, string> = {};
    for (const hit of hits) {
      index[hit.path.join('.')] = hit.variableId;
    }
    return index;
  },
);

const getEntityAttributeHitsByVariableId = createSelector(
  [getEntityAttributeHits],
  (hits) => groupBy(hits, (hit) => hit.variableId),
);

// Shared identity for "referenced nowhere", so a miss doesn't hand out a fresh
// array on every call.
const NO_HITS: readonly EntityAttributeReferenceHit[] = Object.freeze([]);

/**
 * Every entity-attribute reference naming one variable, as the collector
 * produced it: `path` still an array, `subject` intact.
 *
 * Grouped once per protocol rather than written as a `createSelector`
 * parameterised on the variable id. Either form would be memoised — Reselect's
 * default `weakMapMemoize` caches per argument pair, not single-slot — but a
 * parameterised selector scans the whole hit list once per variable, and the
 * Codebook's usage column asks for every variable of an entity type in turn.
 * One grouping pass answers all of them, and holds one cache entry per
 * protocol instead of one per (protocol, variable).
 */
export const getVariableUsageHits = (
  state: RootState,
  variableId: string,
): readonly EntityAttributeReferenceHit[] =>
  getEntityAttributeHitsByVariableId(state).get(variableId) ?? NO_HITS;

/**
 * Returns index of used assets.
 *
 * Keys use the dotted-array format produced by `collectAssetReferences`, e.g.
 * `stages.0.panels.0.dataSource`; values are the asset id strings. Both
 * consumers (`getUnusedAssets` and the Resource Library's `withAssets`) read
 * only the VALUES, through `utils.buildSearch`.
 *
 * One text can show several files as blocks, and each of those references has
 * the text's path, so a key also carries the reference's position among them
 * all: keyed by path alone, the last file a page shows would be the only one
 * counted as used, and the rest offered for deletion.
 *
 * @returns {object} in format: { [dotted-path#position]: assetId }
 */
const getAssetIndex = createSelector(getProtocol, (protocol) => {
  if (!protocol) return {};
  const index: Record<string, string> = {};
  collectAssetReferences(protocol).forEach((hit, position) => {
    index[`${hit.path.join('.')}#${position}`] = hit.assetId;
  });
  return index;
});

type ListItem = Record<string, unknown> | string[];

const combineLists = (lists: ListItem[]) =>
  lists
    .map((list) => (!isArray(list) ? values(list).map(String) : list))
    .reduce((acc: string[], list) => acc.concat(list), []);

const buildSearch = (include: ListItem[] = [], exclude: ListItem[] = []) => {
  const combinedInclude = combineLists(include);
  const combinedExclude = combineLists(exclude);
  const lookup = new Set(combinedInclude);

  combinedExclude.forEach((value) => {
    lookup.delete(value);
  });

  return lookup;
};

const utils = {
  buildSearch,
};

export { getAssetIndex, getEdgeIndex, getNodeIndex, getVariableIndex, utils };
