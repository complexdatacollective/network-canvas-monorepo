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
 * Which end of each edge the focal node of a One-to-Many Dyad Census prompt
 * is. See `resolveFocalRole` for how it is decided for each focal node type.
 */
export type FocalRole = 'source' | 'target';

const FOCAL_ROLES: readonly FocalRole[] = ['source', 'target'];

// An undirected edge type has no ends, so its focal node is called the source.
const UNDIRECTED_FOCAL_ROLES: readonly FocalRole[] = ['source'];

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

const workingFocalRoles = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalType: string,
  nodeTypes: readonly string[],
): FocalRole[] =>
  (isDirectedEdgeType(codebook, edgeType)
    ? FOCAL_ROLES
    : UNDIRECTED_FOCAL_ROLES
  ).filter(
    (focalRole) =>
      getListedNodeTypes(codebook, edgeType, focalType, nodeTypes, focalRole)
        .length > 0,
  );

/**
 * Whether a focal node of `focalType` could be at either end of the edges
 * that a One-to-Many Dyad Census prompt creating `edgeType` asks about, so
 * that the prompt's stored focal role decides which end it is.
 */
export const focalRoleIsAChoice = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalType: string,
  nodeTypes: readonly string[],
): boolean =>
  workingFocalRoles(codebook, edgeType, focalType, nodeTypes).length > 1;

/**
 * The end of each edge that a focal node of `focalType` is on a One-to-Many
 * Dyad Census prompt creating `edgeType`, among the node types `nodeTypes`.
 * On a directed type, a focal type that some node type can be listed for in
 * only one role takes that role, and one that works in both takes
 * `preferredRole`, the role stored on the prompt. An undirected type has no
 * ends, so it answers `'source'`. Undefined when a focal node of the type has
 * nothing to be asked about.
 */
export const resolveFocalRole = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalType: string,
  nodeTypes: readonly string[],
  preferredRole: FocalRole = 'source',
): FocalRole | undefined => {
  const roles = workingFocalRoles(codebook, edgeType, focalType, nodeTypes);
  return roles.includes(preferredRole) ? preferredRole : roles[0];
};

/**
 * Whether the turn of a focal node in `focalRole` and the turn of a node it
 * lists, which is focal in `listedRole`, ask about the same edge between the
 * two. On an undirected type they always do. On a directed type they do when
 * the two are at opposite ends: an edge from one to the other is asked about
 * on both turns. At the same end, each turn asks about a different direction.
 */
export const focalTurnsAskAboutSameEdge = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalRole: FocalRole,
  listedRole: FocalRole,
): boolean =>
  !isDirectedEdgeType(codebook, edgeType) || focalRole !== listedRole;

/**
 * Whether a One-to-Many Dyad Census prompt creating `edgeType` can ask about
 * the same edge twice, once on the turn of each of its two nodes: some focal
 * type lists another focal type (or itself) whose turns ask about the same
 * edge (see `focalTurnsAskAboutSameEdge`). Only then does the prompt's
 * `removeAfterConsideration` setting change anything. `focalTypes` undefined
 * makes every type of `nodeTypes` focal.
 */
export const oneToManyAsksAboutAnEdgeTwice = (
  codebook: EdgeRulesCodebook,
  edgeType: string,
  focalTypes: readonly string[] | undefined,
  nodeTypes: readonly string[],
  preferredRole: FocalRole = 'source',
): boolean => {
  const focal = (focalTypes ?? nodeTypes).filter((type) =>
    nodeTypes.includes(type),
  );
  const roleOf = (type: string) =>
    resolveFocalRole(codebook, edgeType, type, nodeTypes, preferredRole);
  return focal.some((focalType) => {
    const focalRole = roleOf(focalType);
    if (focalRole === undefined) return false;
    return getListedNodeTypes(
      codebook,
      edgeType,
      focalType,
      nodeTypes,
      focalRole,
    ).some((listedType) => {
      if (!focal.includes(listedType)) return false;
      const listedRole = roleOf(listedType);
      return (
        listedRole !== undefined &&
        focalTurnsAskAboutSameEdge(codebook, edgeType, focalRole, listedRole)
      );
    });
  });
};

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
