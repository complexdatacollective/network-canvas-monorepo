import { resolveFocalRole } from '../../utils/edgeTypeRules.ts';

type EdgeRulesCodebook = Parameters<typeof resolveFocalRole>[0] & {
  node?: Readonly<Record<string, { name?: string } | undefined>>;
};

type FocalTypeIssue = { path: (string | number)[]; message: string };

/**
 * The problems with the focal node types of a One-to-Many Dyad Census prompt:
 * each must be one of the stage's node types, named once, and each must have
 * a node type of the stage to be asked about at one end of the edge type or
 * the other. Absent `focalTypes` makes every node type of the stage focal.
 */
export const findFocalTypeProblems = ({
  codebook,
  edgeType,
  edgeTypeName,
  nodeTypes,
  focalTypes,
  judgeConnections,
  promptPath,
}: {
  codebook: EdgeRulesCodebook;
  edgeType: string;
  edgeTypeName: string;
  nodeTypes: readonly string[];
  focalTypes: readonly string[] | undefined;
  judgeConnections: boolean;
  promptPath: readonly (string | number)[];
}): FocalTypeIssue[] => {
  const nodeTypeNames = codebook.node ?? {};
  const nameOf = (type: string) =>
    Object.hasOwn(nodeTypeNames, type)
      ? (nodeTypeNames[type]?.name ?? type)
      : type;

  const entries = (focalTypes ?? nodeTypes).map((type, index) => ({
    type,
    path:
      focalTypes === undefined
        ? [...promptPath, 'createEdge']
        : [...promptPath, 'focalTypes', index],
  }));
  const seen = new Set<string>();
  return entries.flatMap(({ type, path }): FocalTypeIssue[] => {
    const repeated = seen.has(type);
    seen.add(type);
    const name = nameOf(type);
    if (!nodeTypes.includes(type)) {
      return [
        {
          path,
          message: `Focal node type "${name}" is not one of the node types shown on this stage. Remove it from the focal node types, or add it to the stage.`,
        },
      ];
    }
    if (repeated) {
      return [
        {
          path,
          message: `Focal node type "${name}" appears more than once in the focal node types. Remove the repeated entry.`,
        },
      ];
    }
    if (
      !judgeConnections ||
      resolveFocalRole(codebook, edgeType, type, nodeTypes) !== undefined
    ) {
      return [];
    }
    return [
      {
        path,
        message: `Edge type "${edgeTypeName}" cannot connect a node of type "${name}" to a node of any type shown on this stage, so nodes of type "${name}" would have no nodes to be asked about. Remove "${name}" from the focal node types, or change the allowed connections of edge type "${edgeTypeName}".`,
      },
    ];
  });
};
