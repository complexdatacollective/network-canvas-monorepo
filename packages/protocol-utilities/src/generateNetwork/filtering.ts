import { filter as getFilter } from '@codaco/network-query';
import type { Filter, Stage } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNetwork,
  type NcNode,
} from '@codaco/shared-consts';

import type { GenerationContext, NetworkDraft } from './context.ts';
import { getEdgesOfType, getNodesOfType } from './edges.ts';

export function buildCurrentNetwork(draft: NetworkDraft): NcNetwork {
  return {
    ego: {
      [entityPrimaryKeyProperty]: draft.egoUid,
      [entityAttributesProperty]: draft.egoAttributes,
    },
    nodes: draft.nodes,
    edges: draft.edges,
  };
}

function getStageFilter(stage: Stage): Filter | undefined {
  return 'filter' in stage ? stage.filter : undefined;
}

/**
 * The network that `stage` shows: the network kept by the stage's filter
 * (`getFilteredNetwork` in @codaco/interview), or the whole network where the
 * run does not respect filtering.
 */
export function getStageFilteredNetwork(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: Stage,
): NcNetwork {
  const network = buildCurrentNetwork(draft);
  if (!ctx.respectSkipLogicAndFiltering) return network;
  const stageFilter = getStageFilter(stage);
  return stageFilter ? getFilter(stageFilter)(network) : network;
}

export function getStageFilteredNodes(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: Stage,
  nodeType: string,
): NcNode[] {
  return getNodesOfType(
    getStageFilteredNetwork(ctx, draft, stage).nodes,
    nodeType,
  );
}

export function getStageFilteredEdges(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: Stage,
  edgeType: string,
): NcEdge[] {
  return getEdgesOfType(
    getStageFilteredNetwork(ctx, draft, stage).edges,
    edgeType,
  );
}
