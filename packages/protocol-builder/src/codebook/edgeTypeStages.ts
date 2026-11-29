import {
  type Codebook,
  collectEntityTypeReferences,
  findStagesWithoutEligibleWork,
  type Stage,
} from '@codaco/protocol-validation';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import { rulesCodebookWith } from './edgeTypeDraft.ts';

/** A stage an edge type's direction changes, as the researcher knows it. */
export type StageUsingEdgeType = Readonly<{
  id: string;
  name: string;
  /** Whether making the type undirected removes focal roles from its prompts. */
  losesFocalRoles: boolean;
}>;

type NameStage = (stage: Readonly<Stage>) => string;

/** Filter and skip logic rules read no direction, so a change leaves them. */
const readsDirection = (path: readonly (string | number)[]): boolean =>
  !path.includes('skipLogic') && !path.includes('filter');

/**
 * The stages that create, show or edit edges of `edgeTypeId`, in stage order:
 * the ones a change of its direction changes.
 */
export const stagesUsingEdgeType = (
  stages: readonly Readonly<Stage>[],
  codebook: Readonly<Codebook>,
  edgeTypeId: string,
  nameStage: NameStage,
): StageUsingEdgeType[] => {
  const indexes = new Set(
    collectEntityTypeReferences({ codebook, stages }).flatMap((hit) =>
      hit.entity === 'edge' &&
      hit.typeId === edgeTypeId &&
      hit.path[0] === 'stages' &&
      typeof hit.path[1] === 'number' &&
      readsDirection(hit.path)
        ? [hit.path[1]]
        : [],
    ),
  );
  return stages.flatMap((stage, index) =>
    indexes.has(index)
      ? [
          {
            id: stage.id,
            name: nameStage(stage),
            losesFocalRoles:
              stage.type === 'OneToManyDyadCensus' &&
              stage.prompts.some(
                (prompt) =>
                  prompt.createEdge === edgeTypeId &&
                  prompt.focalRole !== undefined,
              ),
          },
        ]
      : [],
  );
};

/** Whether a Family Pedigree draws `edgeTypeId`, which must then stay undirected. */
export const pedigreeUsesEdgeType = (
  stages: readonly Readonly<Stage>[],
  edgeTypeId: string,
): boolean =>
  stages.some(
    (stage) =>
      stage.type === 'FamilyPedigree' &&
      stage.edgeConfiguration.type === edgeTypeId,
  );

/**
 * The names of the stages that would have nothing to connect if the edge type
 * were saved as `document` describes it.
 */
export const stagesLeftWithoutWork = (
  stages: readonly Readonly<Stage>[],
  codebook: Readonly<Codebook>,
  edgeTypeId: string,
  document: Readonly<SectionDoc>,
  nameStage: NameStage,
): string[] =>
  findStagesWithoutEligibleWork(
    { stages },
    edgeTypeId,
    rulesCodebookWith(codebook, edgeTypeId, document),
  ).map(nameStage);
