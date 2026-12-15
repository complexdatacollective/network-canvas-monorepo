import { createAction } from '@reduxjs/toolkit';

import {
  pedigreeDrawsEdgeType,
  promptLosesFocalRole,
  stageLosesFocalRole,
} from '@codaco/protocol-builder-core/sections/edge-type-direction';
import type {
  Codebook,
  EdgeDefinition,
  Stage,
} from '@codaco/protocol-validation';

import { definitionAsStored } from './utils/helpers';

type DirectionChange = Readonly<{
  edgeTypeId: string;
  directed: boolean;
}>;

// Making an edge type directed or undirected changes the codebook and the
// One-to-Many census prompts together. Both slices handle this one action, so
// the timeline records the change as one undo step.
export const setEdgeTypeDirection = createAction<
  DirectionChange &
    Readonly<{
      /**
       * The edge type as the change leaves it: directed or not, its rules
       * merged when it is made undirected, and the rest of what the editor
       * saved with the change.
       */
      definition: EdgeDefinition;
    }>
>('codebook/setEdgeTypeDirection');

export const setEdgeTypeDirectionInCodebook = (
  codebook: Codebook,
  {
    edgeTypeId,
    definition,
  }: ReturnType<typeof setEdgeTypeDirection>['payload'],
) => {
  if (codebook.edge?.[edgeTypeId] === undefined) return;
  codebook.edge[edgeTypeId] = definitionAsStored('edge', definition);
};

const promptsLosingFocalRole = (
  stage: Stage,
  { edgeTypeId, directed }: DirectionChange,
) =>
  !directed && stage.type === 'OneToManyDyadCensus'
    ? stage.prompts.filter((prompt) => promptLosesFocalRole(prompt, edgeTypeId))
    : [];

/** Only a directed edge type can have a focal role in a One-to-Many census. */
export const setEdgeTypeDirectionInStages = (
  stages: Stage[],
  change: DirectionChange,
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
  change: DirectionChange,
) =>
  stages
    .filter(
      (stage) =>
        !change.directed && stageLosesFocalRole(stage, change.edgeTypeId),
    )
    .map((stage) => stage.id);

/**
 * The Family Pedigree stages that refuse making their edge type directed: a
 * family tree's relationships have no direction.
 */
export const pedigreesRefusingDirection = (
  stages: readonly Stage[],
  { edgeTypeId, directed }: DirectionChange,
) =>
  directed
    ? stages.flatMap((stage, index) =>
        pedigreeDrawsEdgeType(stage, edgeTypeId)
          ? [{ path: ['stages', index, 'edgeConfiguration', 'type'] }]
          : [],
      )
    : [];
