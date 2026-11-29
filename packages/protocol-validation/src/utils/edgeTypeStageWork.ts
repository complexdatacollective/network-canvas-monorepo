// Kept out of `edgeTypeRules.ts`, which the Interviewer export worker loads
// and which may import nothing from the schema tree.
import { getStageNodeTypes } from '../schemas/9/stage-capabilities.ts';
import type { Stage } from '../schemas/9/stages/index.ts';
import {
  edgeTypeAllowsAnyPair,
  edgeTypeAllowsEndpoints,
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
          prompt.task === 'connect' &&
          prompt.edges.create === edgeType &&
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
 * edge type `edgeType` as it does: a Sociogram connect task, a census prompt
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
