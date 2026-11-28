// A leaf module: `common/subjects.ts` imports it at runtime, and every stage
// module imports that, so nothing here may import a module that reaches the
// stage schemas. Only types come from the schema tree.
import type { Stage } from './stages/index.ts';

// Spelled out rather than extracted from `StageType`: the stage schemas build
// their subjects from this table, so deriving it from them would be circular.
// NetworkComposer has no node subject (its node entries name its types); it is
// listed only so that the table says it runs several.
export type NodeSubjectStageType =
  | 'Sociogram'
  | 'Narrative'
  | 'DyadCensus'
  | 'OneToManyDyadCensus'
  | 'TieStrengthCensus'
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
  DyadCensus: 'several',
  OneToManyDyadCensus: 'several',
  TieStrengthCensus: 'several',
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

/**
 * The node types a stage is about, in the researcher's order: its subject's
 * list, or a Network Composer's node entry types in entry order.
 */
export const getStageNodeTypes = (stage: Stage): readonly string[] => {
  if (stage.type === 'NetworkComposer') {
    return stage.nodes.map((entry) => entry.subject.type);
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
