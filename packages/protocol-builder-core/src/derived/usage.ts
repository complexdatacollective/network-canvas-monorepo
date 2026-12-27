import {
  type Codebook,
  type CurrentProtocol,
  dynamicValueReferencesIn,
  type EdgeDefinition,
  type EgoDefinition,
  type NodeDefinition,
  parseDynamicValueName,
  type Variables,
} from '@codaco/protocol-validation';

import { variableIndexOf } from './indexes.ts';

const getIdsFromEntity = (
  entity: NodeDefinition | EdgeDefinition | EgoDefinition,
): string[] => (entity.variables ? Object.keys(entity.variables) : []);

/**
 * Extract all variable IDs from a codebook
 * @param codebook - The codebook to extract variable IDs from
 * @returns Array of variable IDs
 */
const getIdsFromCodebook = (codebook: Codebook): string[] => [
  ...Object.values(codebook.node ?? {}).flatMap(getIdsFromEntity),
  ...Object.values(codebook.edge ?? {}).flatMap(getIdsFromEntity),
  ...(codebook.ego ? getIdsFromEntity(codebook.ego) : []),
];

/** Every attribute of the codebook, by its id. */
export const getAllVariablesByUUID = (
  codebook: Codebook | undefined,
): Variables =>
  Object.assign(
    {},
    ...[
      ...Object.values(codebook?.node ?? {}),
      ...Object.values(codebook?.edge ?? {}),
      ...(codebook?.ego ? [codebook.ego] : []),
    ].map(({ variables }) => variables ?? {}),
  );

export type IsUsedMap = {
  [variableId: string]: boolean;
};

/**
 * The attributes that anything in `value` shows or chooses its wording by:
 * text, and a value name on its own, outside any text, as a function's
 * parameter names the attribute that it reads. Either names an attribute
 * inside a longer name (`ego_<id>`, with the id's hyphens written as
 * underscores), which a search for the id cannot find.
 */
const attributesShownIn = (value: unknown, found: Set<string>): Set<string> => {
  if (typeof value === 'string') {
    if (!value.includes('{')) {
      const parsed = parseDynamicValueName(value);
      if (parsed?.kind === 'attribute') found.add(parsed.variableId);
      return found;
    }
    for (const { parsed } of dynamicValueReferencesIn(value)) {
      if (parsed?.kind === 'attribute') found.add(parsed.variableId);
    }
  } else if (Array.isArray(value)) {
    for (const item of value) attributesShownIn(item, found);
  } else if (typeof value === 'object' && value !== null) {
    for (const item of Object.values(value)) attributesShownIn(item, found);
  }
  return found;
};

/**
 * Which variables are in use, including by `openStage`, a stage that is being
 * edited but is not yet saved.
 *
 * Uses `variableIndexOf` to ensure consistency between "is used" checks and
 * the "where used" display: this reads the index's values, the display reads
 * `variableUsageHitsOf`, and both are derived from the one memoised
 * `collectEntityAttributeReferences` walk, so they cannot disagree about which
 * variables are referenced.
 *
 * The unsaved stage is matched by JSON string search, because the shape of a
 * stage's in-progress values is dynamic and cannot be walked at known paths.
 */
export const variableUsageOf = (
  protocol: CurrentProtocol,
  openStage?: unknown,
): IsUsedMap => {
  const referencedVariables = new Set(Object.values(variableIndexOf(protocol)));
  const openStageData = openStage ? JSON.stringify(openStage) : '';
  const shownByOpenStage = attributesShownIn(openStage, new Set());
  return Object.fromEntries(
    getIdsFromCodebook(protocol.codebook).map((variableId) => [
      variableId,
      referencedVariables.has(variableId) ||
        openStageData.includes(`"${variableId}"`) ||
        shownByOpenStage.has(variableId),
    ]),
  );
};
