// Kept out of `edgeTypeRules.ts`, which the Interviewer export worker loads
// and which may import nothing from the schema tree.
import { getStageNodeTypes } from '../schemas/9/stage-capabilities.ts';
import type { Stage } from '../schemas/9/stages/index.ts';
import {
  edgeTypeAllowsAnyPair,
  edgeTypeAllowsEndpoints,
  getListedNodeTypes,
  isDirectedEdgeType,
} from './edgeTypeRules.ts';

type EdgeRulesCodebook = Parameters<typeof edgeTypeAllowsAnyPair>[0];

const hasNoPair = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  nodeTypes: readonly string[],
) => !edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypes);

const stageHasNoWork = (
  stage: Stage,
  edgeType: string,
  codebook: EdgeRulesCodebook,
): boolean => {
  const nodeTypes = getStageNodeTypes(stage);
  switch (stage.type) {
    case 'Sociogram':
      return stage.prompts.some(
        (prompt) =>
          prompt.edges?.create === edgeType &&
          hasNoPair(codebook, edgeType, nodeTypes),
      );
    case 'DyadCensus':
    case 'TieStrengthCensus':
    case 'OneToManyDyadCensus':
      return stage.prompts.some(
        (prompt) =>
          prompt.createEdge === edgeType &&
          hasNoPair(codebook, edgeType, nodeTypes),
      );
    case 'NetworkComposer':
      return (stage.edges ?? []).some(
        (entry) =>
          entry.subject.type === edgeType &&
          hasNoPair(codebook, edgeType, nodeTypes),
      );
    case 'FamilyPedigree': {
      const personType = nodeTypes[0];
      return (
        stage.edgeConfiguration.type === edgeType &&
        personType !== undefined &&
        !edgeTypeAllowsEndpoints(codebook, edgeType, personType, personType)
      );
    }
    case 'AlterEdgeForm':
    case 'AlterForm':
    case 'Anonymisation':
    case 'CategoricalBin':
    case 'EgoForm':
    case 'FinishSession':
    case 'Geospatial':
    case 'Information':
    case 'LanguageChooser':
    case 'NameGenerator':
    case 'NameGeneratorQuickAdd':
    case 'NameGeneratorRoster':
    case 'Narrative':
    case 'NarrativePedigree':
    case 'OrdinalBin':
      return false;
  }
  return stage satisfies never;
};

/**
 * The stages that would be left with nothing to do if `codebook` held the
 * edge type `edgeType` as it does: a Sociogram prompt that creates edges, a census prompt
 * or a Network Composer edge entry whose edge type allows no pair among the
 * stage's node types, and a Family Pedigree whose edge type does not allow its
 * node type at both ends. In stage order.
 */
export const findStagesWithoutEligibleWork = <S extends Stage>(
  protocol: Readonly<{ stages: readonly S[] }>,
  edgeType: string,
  codebook: EdgeRulesCodebook,
): S[] =>
  protocol.stages.filter((stage) => stageHasNoWork(stage, edgeType, codebook));

const unworkableFocalTypesOf = (
  prompt: Readonly<{
    createEdge: string;
    focalTypes?: readonly string[];
    focalRole?: 'target';
  }>,
  nodeTypes: readonly string[],
  edgeType: string,
  codebook: EdgeRulesCodebook,
): string[] => {
  if (prompt.createEdge !== edgeType) return [];
  // A prompt with no pair at all is `findStagesWithoutEligibleWork`'s.
  if (hasNoPair(codebook, edgeType, nodeTypes)) return [];
  const focalRole =
    prompt.focalRole === 'target' && isDirectedEdgeType(codebook, edgeType)
      ? 'target'
      : 'source';
  return (prompt.focalTypes ?? nodeTypes).filter(
    (focalType) =>
      nodeTypes.includes(focalType) &&
      getListedNodeTypes(codebook, edgeType, focalType, nodeTypes, focalRole)
        .length === 0,
  );
};

/** A focal node type of a One-to-Many Dyad Census prompt, on its stage. */
type FocalTypeOnPrompt<S> = Readonly<{
  stage: S;
  promptId: string;
  focalType: string;
}>;

/**
 * The focal node types of One-to-Many Dyad Census prompts creating `edgeType`
 * that would have nothing to be asked about if `codebook` held the edge type
 * as it does: no node type of the stage that the edge type connects them to,
 * in the direction set on the prompt. A prompt whose edge type allows no pair
 * at all is left to `findStagesWithoutEligibleWork`. In stage, then prompt,
 * then focal type order.
 */
export const findUnworkableFocalTypes = <S extends Stage>(
  protocol: Readonly<{ stages: readonly S[] }>,
  edgeType: string,
  codebook: EdgeRulesCodebook,
): FocalTypeOnPrompt<S>[] =>
  protocol.stages.flatMap((stage) =>
    stage.type === 'OneToManyDyadCensus'
      ? stage.prompts.flatMap((prompt) =>
          unworkableFocalTypesOf(
            prompt,
            getStageNodeTypes(stage),
            edgeType,
            codebook,
          ).map((focalType) => ({ stage, promptId: prompt.id, focalType })),
        )
      : [],
  );
