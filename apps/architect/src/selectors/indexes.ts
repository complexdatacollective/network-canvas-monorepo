import {
  assetIndexOf,
  edgeIndexOf,
  entityTypeUsageHitsByIdOf,
  nodeIndexOf,
  variableIndexOf,
  variableUsageHitsOf,
} from '@codaco/protocol-builder-core/derived/indexes';
import type { RootState } from '~/ducks/modules/root';

import { getProtocol } from './protocol';

type UsageHitsById = ReturnType<typeof entityTypeUsageHitsByIdOf>;
type VariableUsageHits = ReturnType<typeof variableUsageHitsOf>;

// The answers while no protocol is open, shared so that each selector's result
// keeps its identity.
const NO_INDEX: Record<string, string> = Object.freeze({});
const NO_TYPE_HITS: UsageHitsById = new Map();
const NO_VARIABLE_HITS: VariableUsageHits = Object.freeze([]);

export const getEdgeIndex = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol ? edgeIndexOf(protocol) : NO_INDEX;
};

export const getNodeIndex = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol ? nodeIndexOf(protocol) : NO_INDEX;
};

export const getEntityTypeUsageHitsById = (state: RootState): UsageHitsById => {
  const protocol = getProtocol(state);
  return protocol ? entityTypeUsageHitsByIdOf(protocol) : NO_TYPE_HITS;
};

export const getVariableIndex = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol ? variableIndexOf(protocol) : NO_INDEX;
};

export const getVariableUsageHits = (
  state: RootState,
  variableId: string,
): VariableUsageHits => {
  const protocol = getProtocol(state);
  return protocol
    ? variableUsageHitsOf(protocol, variableId)
    : NO_VARIABLE_HITS;
};

export const getAssetIndex = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol ? assetIndexOf(protocol) : NO_INDEX;
};
