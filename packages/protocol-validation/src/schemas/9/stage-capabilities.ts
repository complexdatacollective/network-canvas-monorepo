// A leaf module: `common/subjects.ts` imports it at runtime, and every stage
// module imports that, so nothing here may import a module that reaches the
// stage schemas. Only types come from the schema tree.
import type { DynamicValueRole } from './dynamic-value-names.ts';
import type { Stage } from './stages/index.ts';
import type { TextReadPlace } from './text-reads.ts';

// Spelled out rather than extracted from `StageType`: the stage schemas build
// their subjects from this table, so deriving it from them would be circular.
// NetworkComposer has no node subject (its node entries name its types); it is
// listed only so that the table says it runs several.
export type NodeSubjectStageType =
  | 'Sociogram'
  | 'Narrative'
  | 'NetworkComposer'
  | 'NameGenerator'
  | 'NameGeneratorQuickAdd'
  | 'NameGeneratorRoster'
  | 'CategoricalBin'
  | 'OrdinalBin'
  | 'AlterForm'
  | 'Geospatial'
  | 'FamilyPedigree';

type NodeTypeCapability = 'single' | 'several';

// How many node types each stage type with a node subject accepts. An entry
// is raised to 'several' as that stage learns to run more than one.
export const STAGE_NODE_TYPE_CAPABILITY: Record<
  NodeSubjectStageType,
  NodeTypeCapability
> = {
  Sociogram: 'several',
  Narrative: 'several',
  NetworkComposer: 'several',
  NameGenerator: 'single',
  NameGeneratorQuickAdd: 'single',
  NameGeneratorRoster: 'single',
  CategoricalBin: 'single',
  OrdinalBin: 'single',
  AlterForm: 'single',
  Geospatial: 'single',
  FamilyPedigree: 'single',
};

const isNodeSubjectStageType = (type: string): type is NodeSubjectStageType =>
  Object.hasOwn(STAGE_NODE_TYPE_CAPABILITY, type);

export const nodeTypeCapabilityOf = (
  stageType: string,
): NodeTypeCapability | undefined =>
  isNodeSubjectStageType(stageType)
    ? STAGE_NODE_TYPE_CAPABILITY[stageType]
    : undefined;

type CensusPrompt = Extract<
  Stage,
  { type: 'DyadCensus' | 'TieStrengthCensus' | 'OneToManyDyadCensus' }
>['prompts'][number];

/**
 * The node types a census prompt asks about, each once: a Dyad Census or Tie
 * Strength Census prompt's node types, or a One-to-Many Dyad Census prompt's
 * focal types followed by its listed types.
 */
export const getCensusPromptNodeTypes = (
  prompt: CensusPrompt,
): readonly string[] => [
  ...new Set(
    'nodeTypes' in prompt
      ? prompt.nodeTypes
      : [...prompt.focalTypes, ...prompt.listedTypes],
  ),
];

/**
 * The node types a stage is about, in the researcher's order: its subject's
 * list, a Network Composer's node entry types in entry order, or the node
 * types of a census stage's prompts in prompt order, each once.
 */
export const getStageNodeTypes = (stage: Stage): readonly string[] => {
  if (stage.type === 'NetworkComposer') {
    return stage.nodes.map((entry) => entry.subject.type);
  }
  if (
    stage.type === 'DyadCensus' ||
    stage.type === 'TieStrengthCensus' ||
    stage.type === 'OneToManyDyadCensus'
  ) {
    return [
      ...new Set(
        stage.prompts.flatMap((prompt) => getCensusPromptNodeTypes(prompt)),
      ),
    ];
  }
  return 'subject' in stage && stage.subject.entity === 'node'
    ? stage.subject.types
    : [];
};

/** The stage's node type when it is about exactly one. */
export const getSingleStageNodeType = (stage: Stage): string | undefined => {
  const types = getStageNodeTypes(stage);
  return types.length === 1 ? types[0] : undefined;
};

/**
 * The entity types that the entity in `role` may be of where the text and
 * conditions of `stage` are read: the stage's node types for a role that is one
 * of its nodes, and its edge type for `edge`. Undefined where the stage names
 * no type for the role, as for the two ends of an edge, which can be nodes of
 * any type (`TextReadPlace.typesOf`).
 */
const stageRoleTypes =
  (stage: Stage) =>
  (role: DynamicValueRole): readonly string[] | undefined => {
    if (role === 'ego' || role === 'edgeFrom' || role === 'edgeTo') {
      return undefined;
    }
    if (role === 'edge') {
      return 'subject' in stage && stage.subject.entity === 'edge'
        ? [stage.subject.type]
        : undefined;
    }
    const types = getStageNodeTypes(stage);
    return types.length > 0 ? types : undefined;
  };

/**
 * Where the text of `stage`, its conditions and its functions name values: the
 * place from which every check of what they read starts. The rules of its skip
 * logic and filters are read elsewhere: they are about whichever type each one
 * names.
 */
export const stageTextPlace = (stage: Stage): TextReadPlace => ({
  kind: 'stage',
  conditions: stage.conditions,
  functions: stage.functions,
  typesOf: stageRoleTypes(stage),
});
