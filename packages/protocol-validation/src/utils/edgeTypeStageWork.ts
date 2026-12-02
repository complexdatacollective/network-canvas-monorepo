import { findOneToManyTypesWithoutPartner } from '../schemas/9/focal-types.ts';
// Kept out of `edgeTypeRules.ts`, which the Interviewer export worker loads
// and which may import nothing from the schema tree.
import { getStageNodeTypes } from '../schemas/9/stage-capabilities.ts';
import type { Stage } from '../schemas/9/stages/index.ts';
import {
  edgeTypeAllowsAnyPair,
  edgeTypeAllowsEndpoints,
} from './edgeTypeRules.ts';

type EdgeRulesCodebook = Parameters<typeof edgeTypeAllowsAnyPair>[0];

/**
 * The parts of a census stage that the checks below read: its node types, and
 * the edge type and node types of each prompt. A census stage that is being
 * edited, and is not yet a valid stage, can be judged by these alone.
 */
type CensusStageType =
  | 'DyadCensus'
  | 'TieStrengthCensus'
  | 'OneToManyDyadCensus';

type CensusPromptWork = Readonly<{
  id: string;
  createEdge: string;
  focalTypes?: readonly string[];
  listedTypes?: readonly string[];
  focalRole?: 'target';
}>;

export type CensusStageWork = {
  [Type in CensusStageType]: Readonly<{
    id: string;
    type: Type;
    subject: Readonly<{ entity: 'node'; types: readonly string[] }>;
    prompts: readonly CensusPromptWork[];
  }>;
}[CensusStageType];

type JudgedStage = Stage | CensusStageWork;

const nodeTypesOf = (stage: JudgedStage): readonly string[] =>
  stage.type === 'DyadCensus' ||
  stage.type === 'TieStrengthCensus' ||
  stage.type === 'OneToManyDyadCensus'
    ? stage.subject.types
    : getStageNodeTypes(stage);

const hasNoPair = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  nodeTypes: readonly string[],
) => !edgeTypeAllowsAnyPair(codebook, edgeType, nodeTypes);

const stageHasNoWork = (
  stage: JudgedStage,
  edgeType: string,
  codebook: EdgeRulesCodebook,
): boolean => {
  const nodeTypes = nodeTypesOf(stage);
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
export const findStagesWithoutEligibleWork = <S extends JudgedStage>(
  protocol: Readonly<{ stages: readonly S[] }>,
  edgeType: string,
  codebook: EdgeRulesCodebook,
): S[] =>
  protocol.stages.filter((stage) => stageHasNoWork(stage, edgeType, codebook));

type OneToManySide = 'focal' | 'listed';

const unworkableTypesOf = (
  prompt: CensusPromptWork,
  nodeTypes: readonly string[],
  edgeType: string,
  codebook: EdgeRulesCodebook,
): { nodeType: string; side: OneToManySide }[] => {
  if (prompt.createEdge !== edgeType) return [];
  // A prompt with no pair at all is `findStagesWithoutEligibleWork`'s.
  if (hasNoPair(codebook, edgeType, nodeTypes)) return [];
  const { focal, listed } = findOneToManyTypesWithoutPartner({
    codebook,
    edgeType,
    nodeTypes,
    focalTypes: prompt.focalTypes ?? [],
    listedTypes: prompt.listedTypes ?? [],
    focalRole: prompt.focalRole ?? 'source',
  });
  return [
    ...focal.map((nodeType) => ({ nodeType, side: 'focal' as const })),
    ...listed.map((nodeType) => ({ nodeType, side: 'listed' as const })),
  ];
};

/**
 * A focal or a listed node type of a One-to-Many Dyad Census prompt, on its
 * stage.
 */
type OneToManyTypeOnPrompt<S> = Readonly<{
  stage: S;
  promptId: string;
  nodeType: string;
  side: OneToManySide;
}>;

/**
 * The focal and the listed node types of One-to-Many Dyad Census prompts
 * creating `edgeType` that would have nothing at the other end if `codebook`
 * held the edge type as it does: a focal type that the edge type connects to
 * none of the prompt's listed types, or a listed type that it connects to
 * none of its focal types, with every focal node at the end that the
 * prompt's `focalRole` names. A prompt whose edge type allows no pair among
 * the stage's node types is left to `findStagesWithoutEligibleWork`. In
 * stage, then prompt order, with each prompt's focal types before its listed
 * types.
 */
export const findUnworkableOneToManyTypes = <S extends JudgedStage>(
  protocol: Readonly<{ stages: readonly S[] }>,
  edgeType: string,
  codebook: EdgeRulesCodebook,
): OneToManyTypeOnPrompt<S>[] =>
  protocol.stages.flatMap((stage) =>
    stage.type === 'OneToManyDyadCensus'
      ? stage.prompts.flatMap((prompt) =>
          unworkableTypesOf(prompt, nodeTypesOf(stage), edgeType, codebook).map(
            ({ nodeType, side }) => ({
              stage,
              promptId: prompt.id,
              nodeType,
              side,
            }),
          ),
        )
      : [],
  );
