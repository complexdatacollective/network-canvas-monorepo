import { edgeIdentityKey } from '@codaco/shared-consts/edge-identity';

import type { EndpointRule } from '../schemas/9/codebook/definitions.ts';

/**
 * The parts of a codebook the edge type rules read. Every consumer asks these
 * helpers rather than reading `directed` or `endpointRules` itself, so the
 * meaning of an absent setting is decided here once.
 */
type EdgeRulesCodebook = {
  node?: Record<string, unknown>;
  edge?: Record<
    string,
    { directed?: true; endpointRules?: readonly EndpointRule[] }
  >;
};

type TypedNode = { _uid: string; type: string };

type EndpointRuleProblem =
  | { kind: 'selfLoop'; edgeIndex: number; edgeType: string }
  | {
      kind: 'duplicate';
      edgeIndex: number;
      edgeType: string;
      duplicateOfIndex: number;
    }
  | {
      kind: 'missingEndpoint';
      edgeIndex: number;
      edgeType: string;
      end: 'from' | 'to';
    }
  | {
      kind: 'endpointTypesNotAllowed';
      edgeIndex: number;
      edgeType: string;
      sourceType: string;
      targetType: string;
    };

const edgeDefinition = (codebook: EdgeRulesCodebook, edgeType: string) =>
  codebook.edge && Object.hasOwn(codebook.edge, edgeType)
    ? codebook.edge[edgeType]
    : undefined;

export const isDirectedEdgeType = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
): boolean => edgeDefinition(codebook, edgeType)?.directed === true;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * `isDirectedEdgeType` for a codebook read before validation, where nothing
 * about its shape is known yet.
 */
export const isDirectedEdgeTypeInRawCodebook = (
  codebook: unknown,
  edgeType: string,
): boolean => {
  if (!isRecord(codebook) || !isRecord(codebook.edge)) return false;
  if (!Object.hasOwn(codebook.edge, edgeType)) return false;
  const definition = codebook.edge[edgeType];
  return isRecord(definition) && definition.directed === true;
};

export const getEndpointRules = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
): readonly EndpointRule[] | undefined =>
  edgeDefinition(codebook, edgeType)?.endpointRules;

/**
 * Whether an edge of `edgeType` may join a node of `sourceNodeType` to one of
 * `targetNodeType`. Node identity is not judged: refusing a self-loop is the
 * caller's concern.
 */
export const edgeTypeAllowsEndpoints = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  sourceNodeType: string,
  targetNodeType: string,
): boolean => {
  const rules = getEndpointRules(codebook, edgeType);
  if (!rules) return true;
  const directed = isDirectedEdgeType(codebook, edgeType);
  return rules.some(
    ({ sourceType, targetType }) =>
      (sourceType === sourceNodeType && targetType === targetNodeType) ||
      (!directed &&
        sourceType === targetNodeType &&
        targetType === sourceNodeType),
  );
};

/**
 * Whether some pair of node types drawn from `nodeTypes` may be joined by an
 * edge of `edgeType`. A type paired with itself counts, on the assumption that
 * the stage can supply two nodes of it.
 */
export const edgeTypeAllowsAnyPair = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  nodeTypes: readonly string[],
): boolean =>
  nodeTypes.some((source) =>
    nodeTypes.some((target) =>
      edgeTypeAllowsEndpoints(codebook, edgeType, source, target),
    ),
  );

/**
 * Which end of each edge the focal nodes of a One-to-Many Dyad Census prompt
 * are. The prompt's `focalRole` names it for a directed edge type; an
 * undirected type has no ends, so its focal nodes are called the source.
 */
export type FocalRole = 'source' | 'target';

/**
 * Whether an edge of `edgeType` may join a focal node of `focalType` to a
 * listed node of `listedType`, with the focal node at the `focalRole` end. An
 * undirected type has no ends, so the role makes no difference to it.
 */
export const edgeTypeAllowsFocalPair = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalType: string,
  listedType: string,
  focalRole: FocalRole,
): boolean =>
  focalRole === 'target' && isDirectedEdgeType(codebook, edgeType)
    ? edgeTypeAllowsEndpoints(codebook, edgeType, listedType, focalType)
    : edgeTypeAllowsEndpoints(codebook, edgeType, focalType, listedType);

/**
 * The node types of `nodeTypes` that a focal node of `focalType` is asked
 * about on a One-to-Many Dyad Census prompt creating `edgeType`, in the
 * order of `nodeTypes`.
 */
export const getListedNodeTypes = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalType: string,
  nodeTypes: readonly string[],
  focalRole: FocalRole,
): string[] =>
  nodeTypes.filter((listedType) =>
    edgeTypeAllowsFocalPair(
      codebook,
      edgeType,
      focalType,
      listedType,
      focalRole,
    ),
  );

/**
 * The node types of `nodeTypes` that can be focal on a One-to-Many Dyad
 * Census prompt creating `edgeType` with the focal node at the `focalRole`
 * end, when its listed node types are also drawn from `nodeTypes`: those that
 * some type of `nodeTypes` can be listed for. In the order of `nodeTypes`.
 */
export const getFocalNodeTypes = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  nodeTypes: readonly string[],
  focalRole: FocalRole,
): string[] =>
  nodeTypes.filter(
    (focalType) =>
      getListedNodeTypes(codebook, edgeType, focalType, nodeTypes, focalRole)
        .length > 0,
  );

/**
 * Whether a One-to-Many Dyad Census prompt creating `edgeType` asks about the
 * same edge twice, once on the turn of each of its two nodes, so that its
 * `removeAfterConsideration` setting changes something. That happens only on
 * an undirected type, when a focal type lists a type that is also focal and
 * is itself listed. On a directed type every focal node is at the same end,
 * so the two turns of a pair ask about edges in opposite directions.
 */
export const oneToManyRepeatsPairs = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalTypes: readonly string[],
  listedTypes: readonly string[],
): boolean =>
  !isDirectedEdgeType(codebook, edgeType) &&
  focalTypes.some(
    (focalType) =>
      listedTypes.includes(focalType) &&
      getListedNodeTypes(
        codebook,
        edgeType,
        focalType,
        listedTypes,
        'source',
      ).some((listedType) => focalTypes.includes(listedType)),
  );

/**
 * The pairs of `nodes` an edge of `edgeType` may join, as `[source, target]`.
 * For a directed type every allowed ordered pair, ordered by the source's then
 * the target's position in `nodes`, so the two directions of one pair are not
 * adjacent. For an undirected type each allowed pair once, as
 * `[earlier, later]`.
 */
export const getEligibleOrderedPairs = <N extends TypedNode>(
  codebook: EdgeRulesCodebook,
  edgeType: string,
  nodes: readonly N[],
): Array<[N, N]> => {
  const directed = isDirectedEdgeType(codebook, edgeType);
  const pairs: Array<[N, N]> = [];
  nodes.forEach((source, sourceIndex) => {
    nodes.forEach((target, targetIndex) => {
      if (sourceIndex === targetIndex || source._uid === target._uid) return;
      if (!directed && targetIndex < sourceIndex) return;
      if (edgeTypeAllowsEndpoints(codebook, edgeType, source.type, target.type))
        pairs.push([source, target]);
    });
  });
  return pairs;
};

/**
 * What a Dyad Census prompt creating an edge type asks about one pair of
 * nodes, of a `first` and a `second` node type: nothing, one question about
 * an undirected edge, one question about an edge in one direction, or two
 * questions, one for each direction.
 */
export type CensusPairQuestions =
  | 'none'
  | 'once'
  | 'firstToSecond'
  | 'secondToFirst'
  | 'bothDirections';

/**
 * The questions that a Dyad Census prompt creating `edgeType` asks about a
 * pair of nodes of types `firstType` and `secondType`, as `getCensusSteps` in
 * the interview asks them.
 */
export const getCensusPairQuestions = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  firstType: string,
  secondType: string,
): CensusPairQuestions => {
  const forward = edgeTypeAllowsEndpoints(
    codebook,
    edgeType,
    firstType,
    secondType,
  );
  if (!isDirectedEdgeType(codebook, edgeType)) return forward ? 'once' : 'none';
  const backward = edgeTypeAllowsEndpoints(
    codebook,
    edgeType,
    secondType,
    firstType,
  );
  if (forward && backward) return 'bothDirections';
  if (forward) return 'firstToSecond';
  return backward ? 'secondToFirst' : 'none';
};

/** How many questions a Dyad Census asks about a pair of nodes. */
export const censusQuestionCount = (questions: CensusPairQuestions): number =>
  questions === 'none' ? 0 : questions === 'bothDirections' ? 2 : 1;

export type CensusTypePair = Readonly<{
  first: string;
  second: string;
  questions: CensusPairQuestions;
}>;

/**
 * Every pair of node types drawn from `nodeTypes`, a type with itself
 * included, in the order of `nodeTypes`, with what a Dyad Census prompt
 * creating `edgeType` asks about a pair of nodes of those types.
 */
export const getCensusTypePairs = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  nodeTypes: readonly string[],
): CensusTypePair[] =>
  nodeTypes.flatMap((first, index) =>
    nodeTypes.slice(index).map((second) => ({
      first,
      second,
      questions: getCensusPairQuestions(codebook, edgeType, first, second),
    })),
  );

/**
 * Checks a network's edges against the edge type rules. Networks whose nodes
 * are untyped or carry no `_uid` (a network asset) are judged only as far as
 * they can be: self-loops and duplicates always, missing endpoints only when
 * every node carries `_uid`, and endpoint types only when the edge type and
 * both nodes' types are in the codebook.
 */
export const validateNetworkAgainstEndpointRules = (
  network: {
    nodes: readonly { _uid?: string; type?: string }[];
    edges: readonly { _uid?: string; from: string; to: string; type: string }[];
  },
  codebook: EdgeRulesCodebook,
): EndpointRuleProblem[] => {
  const problems: EndpointRuleProblem[] = [];
  const nodeTypeByUid = new Map<string, string | undefined>();
  let everyNodeHasUid = true;
  for (const node of network.nodes) {
    if (node._uid === undefined) everyNodeHasUid = false;
    else nodeTypeByUid.set(node._uid, node.type);
  }
  const knownNodeType = (type: string | undefined): type is string =>
    type !== undefined &&
    codebook.node !== undefined &&
    Object.hasOwn(codebook.node, type);

  const firstIndexByKey = new Map<string, number>();
  network.edges.forEach((edge, edgeIndex) => {
    const edgeType = edge.type;
    if (edge.from === edge.to) {
      problems.push({ kind: 'selfLoop', edgeIndex, edgeType });
    }

    const key = edgeIdentityKey(edge, isDirectedEdgeType(codebook, edgeType));
    const duplicateOfIndex = firstIndexByKey.get(key);
    if (duplicateOfIndex === undefined) firstIndexByKey.set(key, edgeIndex);
    else
      problems.push({
        kind: 'duplicate',
        edgeIndex,
        edgeType,
        duplicateOfIndex,
      });

    if (everyNodeHasUid) {
      for (const end of ['from', 'to'] as const) {
        if (!nodeTypeByUid.has(edge[end])) {
          problems.push({ kind: 'missingEndpoint', edgeIndex, edgeType, end });
        }
      }
    }

    const sourceType = nodeTypeByUid.get(edge.from);
    const targetType = nodeTypeByUid.get(edge.to);
    if (
      edgeDefinition(codebook, edgeType) !== undefined &&
      knownNodeType(sourceType) &&
      knownNodeType(targetType) &&
      !edgeTypeAllowsEndpoints(codebook, edgeType, sourceType, targetType)
    ) {
      problems.push({
        kind: 'endpointTypesNotAllowed',
        edgeIndex,
        edgeType,
        sourceType,
        targetType,
      });
    }
  });
  return problems;
};

/**
 * `rules` in the form an undirected edge type stores them: a rule naming the same two
 * node types as an earlier one, in either order, is dropped, so the first of
 * each pair is the one kept.
 */
export const collapseUndirectedEndpointRules = (
  rules: readonly EndpointRule[],
): EndpointRule[] => {
  const seen = new Set<string>();
  return rules.filter(({ sourceType, targetType }) => {
    const key = [sourceType, targetType].toSorted().join('\u0000');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
