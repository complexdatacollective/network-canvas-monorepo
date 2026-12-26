import {
  createInterviewReads,
  filter as getFilter,
  type InterviewReads,
  type RuleReads,
} from '@codaco/network-query';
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

/**
 * What can be read of the interview as the draft is now, with the nodes that
 * the running stage has added so far (`added`), if they are not in the draft
 * yet.
 *
 * The generator adds nodes and edges to the draft's lists, and answers to its
 * entities, in place, so the lists are copied, and each judgement needs new
 * reads.
 */
export function interviewReadsOf(
  ctx: GenerationContext,
  draft: NetworkDraft,
  added: readonly NcNode[] = [],
): InterviewReads {
  return createInterviewReads({
    network: {
      ...buildCurrentNetwork(draft),
      nodes: [...draft.nodes, ...added],
      edges: [...draft.edges],
    },
    codebook: ctx.codebook,
    today: ctx.config.interviewDate,
    interviewValues: {
      interviewId: ctx.interviewId,
      protocolName: ctx.protocolName,
      interviewLanguage: ctx.formLanguage,
    },
  });
}

/** What the rules of `stage` read of the interview as the draft is now. */
export function ruleReadsOf(
  ctx: GenerationContext,
  draft: NetworkDraft,
  stage: Stage,
): RuleReads {
  return {
    interview: interviewReadsOf(ctx, draft),
    functions: stage.functions,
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
  // The reads copy the draft, so they are made only for a filter.
  return stageFilter
    ? getFilter(stageFilter, ruleReadsOf(ctx, draft, stage))(network)
    : network;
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
