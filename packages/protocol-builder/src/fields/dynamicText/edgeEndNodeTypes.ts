/**
 * A node type whose nodes the protocol's stages connect with an edge type,
 * and the stages that do (their ids, in the order of the interview).
 */
export type EdgeEndNodeType = Readonly<{
  nodeType: string;
  stages: readonly string[];
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The node type that a stage is about, read leniently. */
const subjectTypeOf = (stage: Readonly<Record<string, unknown>>) => {
  const { subject } = stage;
  return isRecord(subject) &&
    subject.entity === 'node' &&
    typeof subject.type === 'string'
    ? subject.type
    : undefined;
};

const promptsOf = (
  stage: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>>[] =>
  Array.isArray(stage.prompts) ? stage.prompts.filter(isRecord) : [];

/** Whether `stage` creates edges of `edgeType` between its nodes. */
const createsEdges = (
  stage: Readonly<Record<string, unknown>>,
  edgeType: string,
): boolean => {
  switch (stage.type) {
    case 'Sociogram':
      return promptsOf(stage).some(
        (prompt) => isRecord(prompt.edges) && prompt.edges.create === edgeType,
      );
    case 'DyadCensus':
    case 'TieStrengthCensus':
    case 'OneToManyDyadCensus':
      return promptsOf(stage).some((prompt) => prompt.createEdge === edgeType);
    case 'NetworkComposer':
      return (Array.isArray(stage.edges) ? stage.edges : []).some(
        (edge: unknown) =>
          isRecord(edge) &&
          isRecord(edge.subject) &&
          edge.subject.type === edgeType,
      );
    case 'FamilyPedigree':
      return (
        isRecord(stage.edgeConfiguration) &&
        stage.edgeConfiguration.type === edgeType
      );
    default:
      return false;
  }
};

/**
 * The node types whose nodes the protocol's stages connect with edges of
 * `edgeType`, in the order in which the interview first connects them: each
 * Sociogram prompt that creates such edges, each Dyad Census, Tie Strength
 * Census and One-to-Many Dyad Census prompt that does, each Network
 * Composer that draws them, and each Family Pedigree that stores family
 * relationships as them, between the nodes of the stage's own node type.
 * Either end of such an edge may be a node of any of them. Empty where no
 * stage creates such edges.
 */
export const edgeEndNodeTypes = (
  stages: readonly unknown[],
  edgeType: string,
): EdgeEndNodeType[] => {
  const byType = new Map<string, string[]>();
  for (const stage of stages) {
    if (!isRecord(stage) || !createsEdges(stage, edgeType)) continue;
    const nodeType = subjectTypeOf(stage);
    if (nodeType === undefined) continue;
    const stageId = typeof stage.id === 'string' ? stage.id : '';
    const known = byType.get(nodeType) ?? [];
    byType.set(nodeType, [...known, stageId]);
  }
  return [...byType].map(([nodeType, stageIds]) => ({
    nodeType,
    stages: stageIds,
  }));
};
