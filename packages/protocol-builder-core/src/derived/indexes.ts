import {
  collectAssetReferences,
  collectEntityAttributeReferences,
  collectEntityTypeReferences,
  type CurrentProtocol,
  type EntityAttributeReferenceHit,
  type EntityTypeReferenceHit,
} from '@codaco/protocol-validation';

import { memoizeByProtocol } from './memoizeByProtocol.ts';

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
// so a display that has to name the reference site takes the `…UsageHits…`
// functions, which hand back the collector's own `(string | number)[]` paths.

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

// Memoises the entity-type walk for every consumer below, so the joined
// indexes and the structured usage hits come from ONE traversal of the
// protocol rather than one each.
const entityTypeHitsOf = memoizeByProtocol(collectEntityTypeReferences);

const collectTypeIndex = (
  hits: readonly EntityTypeReferenceHit[],
  entity: 'node' | 'edge',
): Record<string, string> => {
  const index: Record<string, string> = {};
  for (const hit of hits) {
    if (hit.entity === entity) index[hit.path.join('.')] = hit.typeId;
  }
  return index;
};

/**
 * Returns index of used edge types.
 * Keys use the dotted-array format produced by collectEntityTypeReferences,
 * e.g. `stages.0.edges.0.subject.type`. Values are the edge type id strings.
 *
 * Only the VALUES are read (`buildSearch`): "is this type referenced at all".
 * Anything that needs to say WHERE reads `entityTypeUsageHitsByIdOf` instead,
 * whose paths are still arrays.
 *
 * @returns {object} in format: { [dotted-path]: typeId }
 */
export const edgeIndexOf = memoizeByProtocol((protocol) =>
  collectTypeIndex(entityTypeHitsOf(protocol), 'edge'),
);

/**
 * Returns index of used node types. See `edgeIndexOf` for the key format and
 * for why only its values are consumed.
 * @returns {object} in format: { [dotted-path]: typeId }
 */
export const nodeIndexOf = memoizeByProtocol((protocol) =>
  collectTypeIndex(entityTypeHitsOf(protocol), 'node'),
);

/**
 * Every entity-type reference, grouped by the type id it names — the
 * structured counterpart of the joined indexes above, for consumers that need
 * to report WHERE a type is used.
 *
 * Node and edge hits share one map because codebook record keys are unique
 * across entity types (`CodebookSchema` rejects a reused key), and each hit
 * carries its own `entity` anyway.
 */
export const entityTypeUsageHitsByIdOf = memoizeByProtocol((protocol) =>
  groupBy(entityTypeHitsOf(protocol), (hit) => hit.typeId),
);

// Memoises the entity-attribute walk for every consumer below.
const entityAttributeHitsOf = memoizeByProtocol(
  collectEntityAttributeReferences,
);

/**
 * Returns index of used variables.
 *
 * Only the VALUES are consumed — by `variableUsageOf`, which asks the boolean
 * "is this variable referenced anywhere?" to gate deletion. The keys exist so
 * the map has one entry per reference SITE rather than one per variable;
 * nothing reads them, and nothing should. Joining a path into a string is
 * lossy (a codebook record key may itself contain a dot, and
 * `/^[a-zA-Z0-9._:-]+$/` is the only constraint on one), so anything that
 * needs to say WHERE a variable is used reads `variableUsageHitsOf` and keeps
 * the path as an array.
 *
 * @returns {object} in format: { [dotted-path]: variableId }
 */
export const variableIndexOf = memoizeByProtocol((protocol) => {
  const index: Record<string, string> = {};
  for (const hit of entityAttributeHitsOf(protocol)) {
    index[hit.path.join('.')] = hit.variableId;
  }
  return index;
});

const entityAttributeHitsByVariableIdOf = memoizeByProtocol((protocol) =>
  groupBy(entityAttributeHitsOf(protocol), (hit) => hit.variableId),
);

// Shared identity for "referenced nowhere", so a miss doesn't hand out a fresh
// array on every call.
const NO_HITS: readonly EntityAttributeReferenceHit[] = Object.freeze([]);

/**
 * Every entity-attribute reference naming one variable, as the collector
 * produced it: `path` still an array, `subject` intact.
 *
 * Grouped once per protocol, because the Codebook's usage column asks for
 * every variable of an entity type in turn, and one grouping pass answers all
 * of them.
 */
export const variableUsageHitsOf = (
  protocol: CurrentProtocol,
  variableId: string,
): readonly EntityAttributeReferenceHit[] =>
  entityAttributeHitsByVariableIdOf(protocol).get(variableId) ?? NO_HITS;

/**
 * Returns index of used assets.
 *
 * Keys use the dotted-array format produced by `collectAssetReferences`, e.g.
 * `stages.0.panels.0.dataSource`; values are the asset id strings. Consumers
 * read only the VALUES, through `buildSearch`.
 *
 * One text can show several files as blocks, and each of those references has
 * the text's path, so a key also carries the reference's position among them
 * all: keyed by path alone, the last file a page shows would be the only one
 * counted as used, and the rest offered for deletion.
 *
 * @returns {object} in format: { [dotted-path#position]: assetId }
 */
export const assetIndexOf = memoizeByProtocol((protocol) => {
  const index: Record<string, string> = {};
  collectAssetReferences(protocol).forEach((hit, position) => {
    index[`${hit.path.join('.')}#${position}`] = hit.assetId;
  });
  return index;
});

type IdList = Readonly<Record<string, string>> | readonly string[];

/** The ids that `include` names and `exclude` does not. */
export const buildSearch = (
  include: readonly IdList[] = [],
  exclude: readonly IdList[] = [],
): ReadonlySet<string> => {
  const excluded = new Set(exclude.flatMap((ids) => Object.values(ids)));
  return new Set(
    include
      .flatMap((ids) => Object.values(ids))
      .filter((id) => !excluded.has(id)),
  );
};
