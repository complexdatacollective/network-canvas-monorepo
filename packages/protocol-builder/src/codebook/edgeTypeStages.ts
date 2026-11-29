import {
  type Codebook,
  collectEntityTypeReferences,
  findStagesWithoutEligibleWork,
  type Stage,
  stageSchema,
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

/**
 * Filter and skip logic rules, and the rules of a stage's text conditions,
 * read no direction, so a change leaves them.
 */
const readsDirection = (path: readonly (string | number)[]): boolean =>
  !path.includes('skipLogic') &&
  !path.includes('filter') &&
  !path.includes('conditions');

/**
 * Whether making `edgeTypeId` undirected would remove a focal role from the
 * One-to-Many census prompts of `stage`.
 */
const stageLosesFocalRoles = (
  stage: Readonly<Stage>,
  edgeTypeId: string,
): boolean =>
  stage.type === 'OneToManyDyadCensus' &&
  stage.prompts.some(
    (prompt) =>
      prompt.createEdge === edgeTypeId && prompt.focalRole !== undefined,
  );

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
            losesFocalRoles: stageLosesFocalRoles(stage, edgeTypeId),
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
 * were saved as `document` describes it, and do have something to connect
 * with the edge type as `stored` describes it: the stages the change leaves
 * without work. A stage that already had nothing to connect is not the
 * change's doing, and protocol validation reports it.
 */
export const stagesLeftWithoutWork = (
  stages: readonly Readonly<Stage>[],
  codebook: Readonly<Codebook>,
  edgeTypeId: string,
  edits: Readonly<{ stored: SectionDoc; document: SectionDoc }>,
  nameStage: NameStage,
): string[] => {
  const withoutWork = (document: Readonly<SectionDoc>) =>
    findStagesWithoutEligibleWork(
      { stages },
      edgeTypeId,
      rulesCodebookWith(codebook, edgeTypeId, document),
    );
  const already = new Set(withoutWork(edits.stored).map((stage) => stage.id));
  return withoutWork(edits.document)
    .filter((stage) => !already.has(stage.id))
    .map(nameStage);
};

/**
 * The stages an edge type's change is judged against inside a stage edit:
 * the stage under edit as the researcher has it now (`draft`), in place of the
 * copy the protocol holds. A draft that is not a valid stage yet is left out;
 * its own save judges it.
 */
export const stagesWithDraft = (
  stages: readonly Readonly<Stage>[],
  stageId: string,
  draft: SectionDoc,
): Readonly<Stage>[] => {
  const parsed = stageSchema.safeParse(draft);
  const current = parsed.success ? [parsed.data] : [];
  return stages.some((stage) => stage.id === stageId)
    ? stages.flatMap((stage) => (stage.id === stageId ? current : [stage]))
    : [...stages, ...current];
};
