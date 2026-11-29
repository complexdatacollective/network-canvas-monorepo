import { createAction } from '@reduxjs/toolkit';

import type { Codebook, Stage } from '@codaco/protocol-validation';
import { collapseUndirectedEndpointRules } from '@codaco/protocol-validation/edge-type-rules';

export type SetEdgeTypeDirectionPayload = Readonly<{
  edgeTypeId: string;
  directed: boolean;
}>;

// Making an edge type directed or undirected changes the codebook and the
// One-to-Many census prompts together. Both slices handle this one action, so
// the timeline records the change as one undo step.
export const setEdgeTypeDirection = createAction<SetEdgeTypeDirectionPayload>(
  'codebook/setEdgeTypeDirection',
);

/**
 * Making an undirected edge type merges the rules that then name the same pair
 * of node types, keeping the first.
 */
export const setEdgeTypeDirectionInCodebook = (
  codebook: Codebook,
  { edgeTypeId, directed }: SetEdgeTypeDirectionPayload,
) => {
  const edgeType = codebook.edge?.[edgeTypeId];
  if (edgeType === undefined) return;
  if (directed) {
    edgeType.directed = true;
    return;
  }
  delete edgeType.directed;
  if (edgeType.endpointRules !== undefined) {
    edgeType.endpointRules = collapseUndirectedEndpointRules(
      edgeType.endpointRules,
    );
  }
};

const promptsLosingFocalRole = (
  stage: Stage,
  { edgeTypeId, directed }: SetEdgeTypeDirectionPayload,
) =>
  !directed && stage.type === 'OneToManyDyadCensus'
    ? stage.prompts.filter(
        (prompt) =>
          prompt.createEdge === edgeTypeId && prompt.focalRole !== undefined,
      )
    : [];

/** Only a directed edge type can have a focal role in a One-to-Many census. */
export const setEdgeTypeDirectionInStages = (
  stages: Stage[],
  change: SetEdgeTypeDirectionPayload,
) => {
  for (const stage of stages) {
    for (const prompt of promptsLosingFocalRole(stage, change)) {
      delete prompt.focalRole;
    }
  }
};

/** The ids of the stages that the change rewrites. */
export const stagesRewrittenByDirection = (
  stages: readonly Stage[],
  change: SetEdgeTypeDirectionPayload,
) =>
  stages
    .filter((stage) => promptsLosingFocalRole(stage, change).length > 0)
    .map((stage) => stage.id);

/**
 * The Family Pedigree stages that refuse making their edge type directed: a
 * family tree's relationships have no direction.
 */
export const pedigreesRefusingDirection = (
  stages: readonly Stage[],
  { edgeTypeId, directed }: SetEdgeTypeDirectionPayload,
) =>
  directed
    ? stages.flatMap((stage, index) =>
        stage.type === 'FamilyPedigree' &&
        stage.edgeConfiguration.type === edgeTypeId
          ? [{ path: ['stages', index, 'edgeConfiguration', 'type'] }]
          : [],
      )
    : [];
