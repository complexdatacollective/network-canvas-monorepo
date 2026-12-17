import {
  edgeTypeAllowsFocalPair,
  type FocalRole,
  getListedNodeTypes,
  isDirectedEdgeType,
} from '../../utils/edgeTypeRules.ts';

type EdgeRulesCodebook = Parameters<typeof getListedNodeTypes>[0];

type NamedEdgeRulesCodebook = EdgeRulesCodebook & {
  node?: Readonly<Record<string, { name?: string } | undefined>>;
};

type OneToManyTypeIssue = { path: (string | number)[]; message: string };

const isCodebookNodeType = (codebook: EdgeRulesCodebook, type: string) =>
  codebook.node !== undefined && Object.hasOwn(codebook.node, type);

/**
 * The focal and the listed node types of a One-to-Many Dyad Census prompt
 * creating `edgeType` that have nothing at the other end: each focal type
 * that the edge type connects to none of `listedTypes`, and each listed type
 * that it connects to none of `focalTypes`, with every focal node at the
 * `focalRole` end. A type that the codebook does not define is left out on
 * both sides, and each type is named once, in the order of its list.
 */
export const findOneToManyTypesWithoutPartner = ({
  codebook,
  edgeType,
  focalTypes,
  listedTypes,
  focalRole,
}: {
  codebook: EdgeRulesCodebook;
  edgeType: string;
  focalTypes: readonly string[];
  listedTypes: readonly string[];
  focalRole: FocalRole;
}): { focal: string[]; listed: string[] } => {
  const defined = (types: readonly string[]) => [
    ...new Set(types.filter((type) => isCodebookNodeType(codebook, type))),
  ];
  const focal = defined(focalTypes);
  const listed = defined(listedTypes);
  return {
    focal: focal.filter(
      (focalType) =>
        getListedNodeTypes(codebook, edgeType, focalType, listed, focalRole)
          .length === 0,
    ),
    listed: listed.filter(
      (listedType) =>
        !focal.some((focalType) =>
          edgeTypeAllowsFocalPair(
            codebook,
            edgeType,
            focalType,
            listedType,
            focalRole,
          ),
        ),
    ),
  };
};

/**
 * Whether an edge of `edgeType` can join some focal node of a One-to-Many
 * Dyad Census prompt to some node listed for it, with every focal node at
 * the `focalRole` end.
 */
export const oneToManyPromptHasPair = ({
  codebook,
  edgeType,
  focalTypes,
  listedTypes,
  focalRole,
}: {
  codebook: EdgeRulesCodebook;
  edgeType: string;
  focalTypes: readonly string[];
  listedTypes: readonly string[];
  focalRole: FocalRole;
}): boolean =>
  focalTypes.some(
    (focalType) =>
      getListedNodeTypes(codebook, edgeType, focalType, listedTypes, focalRole)
        .length > 0,
  );

const SIDES = [
  { side: 'focal', key: 'focalTypes', label: 'Focal', list: 'focal' },
  { side: 'listed', key: 'listedTypes', label: 'Listed', list: 'listed' },
] as const;

/**
 * The problems with the node types of a One-to-Many Dyad Census prompt: each
 * focal and each listed type must be defined in the codebook and appear once
 * in its list. When `judgeConnections` is set, each focal type must also
 * have a listed type that the edge type connects it to, and each listed type
 * a focal type, with every focal node at the `focalRole` end.
 */
export const findOneToManyTypeProblems = ({
  codebook,
  edgeType,
  edgeTypeName,
  focalTypes,
  listedTypes,
  focalRole,
  judgeConnections,
  promptPath,
}: {
  codebook: NamedEdgeRulesCodebook;
  edgeType: string;
  edgeTypeName: string;
  focalTypes: readonly string[];
  listedTypes: readonly string[];
  focalRole: FocalRole;
  judgeConnections: boolean;
  promptPath: readonly (string | number)[];
}): OneToManyTypeIssue[] => {
  const nodeTypeNames = codebook.node ?? {};
  const nameOf = (type: string) =>
    Object.hasOwn(nodeTypeNames, type)
      ? (nodeTypeNames[type]?.name ?? type)
      : type;
  const typesOf = { focal: focalTypes, listed: listedTypes };

  const listIssues = SIDES.flatMap(({ side, key, label, list }) => {
    const seen = new Set<string>();
    return typesOf[side].flatMap((type, index): OneToManyTypeIssue[] => {
      const repeated = seen.has(type);
      seen.add(type);
      const path = [...promptPath, key, index];
      const name = nameOf(type);
      if (!isCodebookNodeType(codebook, type)) {
        return [
          {
            path,
            message: `${label} node type "${name}" is not defined in the codebook. Remove it from the ${list} node types.`,
          },
        ];
      }
      return repeated
        ? [
            {
              path,
              message: `${label} node type "${name}" appears more than once in the ${list} node types. Remove the repeated entry.`,
            },
          ]
        : [];
    });
  });

  const defined = (type: string) => isCodebookNodeType(codebook, type);
  // With no defined type on one side, the issues above already explain why
  // the other side has nothing to be connected to.
  if (
    !judgeConnections ||
    !focalTypes.some(defined) ||
    !listedTypes.some(defined)
  ) {
    return listIssues;
  }

  const directed = isDirectedEdgeType(codebook, edgeType);
  const withoutPartner = findOneToManyTypesWithoutPartner({
    codebook,
    edgeType,
    focalTypes,
    listedTypes,
    focalRole,
  });
  // How the edge type fails to join a node of `type` on `side` to a node of
  // any type on the other side.
  const refusal = (side: 'focal' | 'listed', type: string) => {
    const others =
      side === 'focal' ? 'the listed node types' : 'the focal node types';
    const name = nameOf(type);
    if (!directed) {
      return `cannot connect a node of type "${name}" to a node of any of ${others}`;
    }
    const isSource = (side === 'focal') === (focalRole === 'source');
    return isSource
      ? `does not allow an edge from a node of type "${name}" to a node of any of ${others}`
      : `does not allow an edge to a node of type "${name}" from a node of any of ${others}`;
  };
  const connectionIssues = SIDES.flatMap(({ side, key, list }) =>
    withoutPartner[side].map((type): OneToManyTypeIssue => {
      const name = nameOf(type);
      const otherList = side === 'focal' ? 'listed' : 'focal';
      const consequence =
        side === 'focal'
          ? `nodes of type "${name}" would have no nodes to be asked about`
          : `nodes of type "${name}" would never be listed`;
      return {
        path: [...promptPath, key, typesOf[side].indexOf(type)],
        message: `Edge type "${edgeTypeName}" ${refusal(side, type)}, so ${consequence}. Remove "${name}" from the ${list} node types, add to the ${otherList} node types a node type that it can be connected to, or change the allowed connections of edge type "${edgeTypeName}".`,
      };
    }),
  );
  return [...listIssues, ...connectionIssues];
};
