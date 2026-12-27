import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  pedigreeDrawsEdgeType,
  stageLosesFocalRole,
} from '@codaco/protocol-builder-core/sections/edge-type-direction';
import {
  type Codebook,
  collectEntityTypeReferences,
  findStagesWithoutEligibleWork,
  findUnworkableOneToManyTypes,
  type Stage,
  stageSchema,
} from '@codaco/protocol-validation';

import { rulesCodebookWith } from './edgeTypeDraft.ts';

/** A stage an edge type's direction changes, as the researcher knows it. */
export type StageUsingEdgeType = Readonly<{
  id: string;
  name: string;
  /** Whether making the type undirected removes focal roles from its prompts. */
  losesFocalRoles: boolean;
}>;

type NameStage = (stage: Readonly<{ id: string; label: string }>) => string;

/**
 * Filter and skip logic rules, the rules of a stage's conditions, and its
 * functions, such as Number of edges, read no direction, so a change leaves
 * them.
 */
const readsDirection = (path: readonly (string | number)[]): boolean =>
  !path.includes('skipLogic') &&
  !path.includes('filter') &&
  !path.includes('conditions') &&
  !path.includes('functions');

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
            losesFocalRoles: stageLosesFocalRole(stage, edgeTypeId),
          },
        ]
      : [],
  );
};

/** Whether a Family Pedigree draws `edgeTypeId`, which must then stay undirected. */
export const pedigreeUsesEdgeType = (
  stages: readonly Readonly<Stage>[],
  edgeTypeId: string,
): boolean => stages.some((stage) => pedigreeDrawsEdgeType(stage, edgeTypeId));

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
  const found = (document: Readonly<SectionDoc>) =>
    findStagesWithoutEligibleWork(
      { stages },
      edgeTypeId,
      rulesCodebookWith(codebook, edgeTypeId, document),
    );
  const already = new Set(found(edits.stored).map((stage) => stage.id));
  return found(edits.document)
    .filter((stage) => !already.has(stage.id))
    .map(nameStage);
};

/**
 * The names of the One-to-Many Dyad Census stages that would have a prompt
 * with a focal node type that the edge type cannot connect to any of the
 * prompt's listed node types, or a listed node type that it cannot connect to
 * any of its focal node types, if the edge type were saved as `document`
 * describes it, and does not with the edge type as `stored` describes it.
 * Each node type of each prompt is judged on its own, so a change that breaks
 * one is refused even when another prompt of the same stage was already
 * broken. As with `stagesLeftWithoutWork`, a node type that already had the
 * problem is protocol validation's to report.
 */
export const stagesLeftWithUnworkableOneToManyTypes = (
  stages: readonly Readonly<Stage>[],
  codebook: Readonly<Codebook>,
  edgeTypeId: string,
  edits: Readonly<{ stored: SectionDoc; document: SectionDoc }>,
  nameStage: NameStage,
): string[] => {
  const found = (document: Readonly<SectionDoc>) =>
    findUnworkableOneToManyTypes(
      { stages },
      edgeTypeId,
      rulesCodebookWith(codebook, edgeTypeId, document),
    );
  const key = ({
    stage,
    promptId,
    side,
    nodeType,
  }: ReturnType<typeof found>[number]) =>
    JSON.stringify([stage.id, promptId, side, nodeType]);
  const already = new Set(found(edits.stored).map(key));
  const stagesFound = new Set(
    found(edits.document)
      .filter((hit) => !already.has(key(hit)))
      .map(({ stage }) => stage),
  );
  return [...stagesFound].map(nameStage);
};

/** `stages` with `judged` in place of the stage `stageId`, or added to them. */
export const withStage = <S extends { id: string }>(
  stages: readonly S[],
  stageId: string,
  judged: S | undefined,
): S[] => {
  if (judged === undefined) return [...stages];
  return stages.some((stage) => stage.id === stageId)
    ? stages.map((stage) => (stage.id === stageId ? judged : stage))
    : [...stages, judged];
};

/**
 * The stages that a change to the codebook is judged against inside a stage edit:
 * the stage under edit as the researcher has it now (`draft`), in place of the
 * copy the protocol holds. A draft that is not a valid stage yet, which is the
 * usual state of a stage mid-edit, cannot be judged as one, so the stored copy
 * stays in its place; a new stage is added only once its draft is valid. Of
 * several drafts, the first that is a valid stage is judged.
 * `heldByDraft` reads what the locks need from a draft of any shape.
 */
export const stagesWithDraft = (
  stages: readonly Readonly<Stage>[],
  stageId: string,
  ...drafts: readonly SectionDoc[]
): Readonly<Stage>[] => {
  for (const draft of drafts) {
    const parsed = stageSchema.safeParse(draft);
    if (parsed.success) return withStage(stages, stageId, parsed.data);
  }
  return [...stages];
};

/**
 * What a stage draft binds `edgeTypeId` to, read from the draft whatever its
 * shape: whether it is a Family Pedigree drawing the type, and whether it is a
 * One-to-Many census whose prompts set a focal role for it. A draft that is not
 * a valid stage yet still binds the type, and the locks it calls for hold.
 */
export const heldByDraft = (
  draft: Readonly<SectionDoc>,
  edgeTypeId: string,
): Readonly<{ pedigree: boolean; focalRoles: boolean }> => ({
  pedigree: pedigreeDrawsEdgeType(draft, edgeTypeId),
  focalRoles: stageLosesFocalRole(draft, edgeTypeId),
});
