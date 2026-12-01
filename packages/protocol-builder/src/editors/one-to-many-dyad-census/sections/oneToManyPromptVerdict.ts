import {
  edgeTypeAllowsAnyPair,
  type FocalRole,
  getListedNodeTypes,
  getWorkingFocalRoles,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';

import type { EdgeRulesCodebook } from '../../../codebook/edgeTypeDraft.ts';

type FocalTypesProblem =
  | { kind: 'empty' }
  | { kind: 'notOnStage'; types: string[] }
  | { kind: 'connectsNothing'; types: string[] }
  | { kind: 'separatePrompts'; sourceOnly: string[]; targetOnly: string[] };

export type OneToManyPromptVerdict = Readonly<{
  /** Whether an edge type is chosen. */
  chosen: boolean;
  edgeTypeIsDirected: boolean;
  /** The chosen edge type cannot connect any two of the stage's node types. */
  edgeTypeConnectsNothing: boolean;
  focalTypesProblem?: FocalTypesProblem;
  /** The focal roles that work for every focal type. */
  workingRoles: readonly FocalRole[];
  /** The focal types that the chosen focal role does not work for. */
  roleProblem?: readonly string[];
  /** Each focal type of the stage, with the node types its nodes are asked about. */
  asked: readonly Readonly<{ focalType: string; listed: readonly string[] }>[];
  /** The stage's node types that are neither focal nor listed for a focal type. */
  leftOut: readonly string[];
  /**
   * Whether two focal nodes can each be listed for the other on an undirected
   * edge type, which asks about their pair twice.
   */
  pairsAskedTwice: boolean;
}>;

/**
 * What can be said about one One-to-Many Dyad Census prompt as it is being
 * edited: the problems that stop it being saved, and what it asks about.
 *
 * `focalTypes` is undefined on a stage with one node type, which makes that
 * type focal.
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
  const empty: OneToManyPromptVerdict = {
    chosen: false,
    edgeTypeIsDirected: false,
    edgeTypeConnectsNothing: false,
    workingRoles: [],
    asked: [],
    leftOut: [],
    pairsAskedTwice: false,
  };
  const stageProblem: FocalTypesProblem | undefined =
    picked.length === 0
      ? { kind: 'empty' }
      : notOnStage.length > 0
        ? { kind: 'notOnStage', types: notOnStage }
        : undefined;

  if (edgeType === undefined || edgeType === '') {
    return {
      ...empty,
      ...(stageProblem === undefined
        ? {}
        : { focalTypesProblem: stageProblem }),
    };
  }

  const directed = isDirectedEdgeType(codebook, edgeType);
  if (!edgeTypeAllowsAnyPair(codebook, edgeType, stageNodeTypes)) {
    return {
      ...empty,
      chosen: true,
      edgeTypeIsDirected: directed,
      edgeTypeConnectsNothing: true,
      ...(stageProblem === undefined
        ? {}
        : { focalTypesProblem: stageProblem }),
    };
  }

  const role: FocalRole = directed ? focalRole : 'source';
  const listed = (type: string, inRole: FocalRole) =>
    getListedNodeTypes(codebook, edgeType, type, stageNodeTypes, inRole);
  const worksAs = (type: string, inRole: FocalRole) =>
    listed(type, inRole).length > 0;

  const connectsNothing = onStage.filter(
    (type) => !worksAs(type, 'source') && !worksAs(type, 'target'),
  );
  const workingRoles = getWorkingFocalRoles(
    codebook,
    edgeType,
    onStage,
    stageNodeTypes,
  );
  const focalTypesProblem: FocalTypesProblem | undefined =
    stageProblem ??
    (connectsNothing.length > 0
      ? { kind: 'connectsNothing', types: connectsNothing }
      : directed && workingRoles.length === 0
        ? {
            kind: 'separatePrompts',
            sourceOnly: onStage.filter((type) => !worksAs(type, 'target')),
            targetOnly: onStage.filter((type) => !worksAs(type, 'source')),
          }
        : undefined);
  const roleProblem =
    directed && workingRoles.length > 0 && !workingRoles.includes(role)
      ? onStage.filter((type) => !worksAs(type, role))
      : undefined;

  const asked = onStage.map((focalType) => ({
    focalType,
    listed: listed(focalType, role),
  }));
  const reached = new Set([
    ...onStage,
    ...asked.flatMap(({ listed: types }) => types),
  ]);

  return {
    chosen: true,
    edgeTypeIsDirected: directed,
    edgeTypeConnectsNothing: false,
    ...(focalTypesProblem === undefined ? {} : { focalTypesProblem }),
    workingRoles,
    ...(roleProblem === undefined ? {} : { roleProblem }),
    asked,
    leftOut: stageNodeTypes.filter((type) => !reached.has(type)),
    pairsAskedTwice:
      !directed &&
      asked.some(({ listed: types }) =>
        types.some((type) => onStage.includes(type)),
      ),
  };
}
