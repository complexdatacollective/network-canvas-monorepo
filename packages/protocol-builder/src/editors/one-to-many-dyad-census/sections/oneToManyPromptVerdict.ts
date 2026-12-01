import {
  edgeTypeAllowsAnyPair,
  type FocalRole,
  focalRoleIsAChoice,
  getListedNodeTypes,
  isDirectedEdgeType,
  oneToManyAsksAboutAnEdgeTwice,
  resolveFocalRole,
} from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';

type FocalTypesProblem =
  | { kind: 'empty' }
  | { kind: 'notOnStage'; types: string[] }
  | { kind: 'connectsNothing'; types: string[] };

export type OneToManyPromptVerdict = Readonly<{
  /** The chosen edge type cannot connect any two of the stage's node types. */
  edgeTypeConnectsNothing: boolean;
  focalTypesProblem?: FocalTypesProblem;
  /**
   * The focal types that could be at either end of the chosen directed edge
   * type, for which the prompt chooses the direction of the edges.
   */
  focalTypesWithAChoice: readonly string[];
  /**
   * Whether a later turn could ask about an edge that an earlier turn asked
   * about, which is when removing nodes after their turn changes anything.
   */
  removalMatters: boolean;
  /** The focal types of the stage whose nodes have nodes to be asked about. */
  focalSortTypes: readonly string[];
  /** The stage's node types that are listed for at least one focal type. */
  listedSortTypes: readonly string[];
}>;

const NO_VERDICT: OneToManyPromptVerdict = {
  edgeTypeConnectsNothing: false,
  focalTypesWithAChoice: [],
  removalMatters: false,
  focalSortTypes: [],
  listedSortTypes: [],
};

/**
 * What can be said about one One-to-Many Dyad Census prompt as it is being
 * edited: the problems that stop it being saved, and which of its optional
 * settings change what it asks.
 *
 * `focalTypes` is undefined on a stage with one node type, which makes that
 * type focal. Each focal type is at the end of the edge that the edge type's
 * allowed connections leave it; `focalRole` decides only for a type that
 * could be at either end.
 */
export function judgeOneToManyPrompt({
  codebook,
  edgeType,
  stageNodeTypes,
  focalTypes,
  focalRole,
}: Readonly<{
  codebook: EdgeRulesCodebook;
  edgeType: string | undefined;
  stageNodeTypes: readonly string[];
  focalTypes: readonly string[] | undefined;
  focalRole: FocalRole;
}>): OneToManyPromptVerdict {
  const picked = [...new Set(focalTypes ?? stageNodeTypes)];
  const onStage = picked.filter((type) => stageNodeTypes.includes(type));
  const notOnStage = picked.filter((type) => !stageNodeTypes.includes(type));
  const stageProblem: FocalTypesProblem | undefined =
    picked.length === 0
      ? { kind: 'empty' }
      : notOnStage.length > 0
        ? { kind: 'notOnStage', types: notOnStage }
        : undefined;
  const withStageProblem = (verdict: OneToManyPromptVerdict) =>
    stageProblem === undefined
      ? verdict
      : { ...verdict, focalTypesProblem: stageProblem };

  if (edgeType === undefined || edgeType === '') {
    return withStageProblem(NO_VERDICT);
  }
  if (!edgeTypeAllowsAnyPair(codebook, edgeType, stageNodeTypes)) {
    return withStageProblem({ ...NO_VERDICT, edgeTypeConnectsNothing: true });
  }

  const roleOf = (type: string) =>
    resolveFocalRole(codebook, edgeType, type, stageNodeTypes, focalRole);
  const connectsNothing = onStage.filter((type) => roleOf(type) === undefined);
  const working = onStage.filter((type) => roleOf(type) !== undefined);
  const listed = new Set(
    working.flatMap((type) => {
      const role = roleOf(type);
      return role === undefined
        ? []
        : getListedNodeTypes(codebook, edgeType, type, stageNodeTypes, role);
    }),
  );

  return withStageProblem({
    edgeTypeConnectsNothing: false,
    ...(connectsNothing.length > 0
      ? {
          focalTypesProblem: {
            kind: 'connectsNothing',
            types: connectsNothing,
          },
        }
      : {}),
    focalTypesWithAChoice: isDirectedEdgeType(codebook, edgeType)
      ? working.filter((type) =>
          focalRoleIsAChoice(codebook, edgeType, type, stageNodeTypes),
        )
      : [],
    removalMatters: oneToManyAsksAboutAnEdgeTwice(
      codebook,
      edgeType,
      onStage,
      stageNodeTypes,
      focalRole,
    ),
    focalSortTypes: working,
    listedSortTypes: stageNodeTypes.filter((type) => listed.has(type)),
  });
}
