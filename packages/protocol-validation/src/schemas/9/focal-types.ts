import {
  type FocalRole,
  getListedNodeTypes,
} from '../../utils/edgeTypeRules.ts';

type EdgeRulesCodebook = Parameters<typeof getListedNodeTypes>[0] & {
  node?: Readonly<Record<string, { name?: string } | undefined>>;
};

type FocalTypeIssue = { path: (string | number)[]; message: string };

/**
 * The problems with the focal node types of a One-to-Many Dyad Census prompt:
 * each must be one of the stage's node types, named once, and each must have
 * a node type of the stage to be asked about in the prompt's direction.
 * Absent `focalTypes` makes every node type of the stage focal.
 *
 * A focal type that the edge type cannot connect to anything in either
 * direction is reported on the focal type; one that it connects only in the
 * other direction is reported on the focal role, which is what has to change.
 */
export const findFocalTypeProblems = ({
  codebook,
  edgeType,
  edgeTypeName,
  nodeTypes,
  focalTypes,
  focalRole,
  judgeConnections,
  promptPath,
}: {
  codebook: EdgeRulesCodebook;
  edgeType: string;
  edgeTypeName: string;
  nodeTypes: readonly string[];
  focalTypes: readonly string[] | undefined;
  focalRole: FocalRole;
  judgeConnections: boolean;
  promptPath: readonly (string | number)[];
}): FocalTypeIssue[] => {
  const nodeTypeNames = codebook.node ?? {};
  const nameOf = (type: string) =>
    Object.hasOwn(nodeTypeNames, type)
      ? (nodeTypeNames[type]?.name ?? type)
      : type;
  const listed = (focalType: string, role: FocalRole) =>
    getListedNodeTypes(codebook, edgeType, focalType, nodeTypes, role);
  const otherRole: FocalRole = focalRole === 'source' ? 'target' : 'source';
  const direction =
    focalRole === 'source'
      ? 'from the focal node to the listed nodes'
      : 'from the listed nodes to the focal node';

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
    if (!nodeTypes.includes(type)) {
      return [
        {
          path,
          message: `Focal node type "${nameOf(type)}" is not one of the node types this stage shows.`,
        },
      ];
    }
    if (repeated) {
      return [
        {
          path,
          message: `Focal node type "${nameOf(type)}" is listed more than once.`,
        },
      ];
    }
    if (!judgeConnections || listed(type, focalRole).length > 0) return [];
    if (listed(type, otherRole).length > 0) {
      return [
        {
          path: [...promptPath, 'focalRole'],
          message: `The edges created on this prompt go ${direction}, and edge type "${edgeTypeName}" cannot connect a node of type "${nameOf(type)}" to any node type this stage shows in that direction.`,
        },
      ];
    }
    return [
      {
        path,
        message: `Edge type "${edgeTypeName}" cannot connect node type "${nameOf(type)}" to any node type this stage shows, so it cannot be a focal node type.`,
      },
    ];
  });
};
