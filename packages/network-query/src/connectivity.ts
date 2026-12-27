import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

/**
 * How the nodes of a network are connected, read for one node at a time. The
 * edges, the types of the nodes, each count of one edge type, and each type's
 * most and fewest, are worked out the first time that they are asked for, and
 * kept.
 */
export type ConnectivityIndex = Readonly<{
  /** The edges that join the node to another, or to itself. */
  edgesOf: (nodeId: string) => readonly NcEdge[];
  /** How many of those edges there are: all of them, or those of one type. */
  degree: (nodeId: string, edgeType?: string) => number;
  /** The type of the node with this id, when the network has it. */
  typeOf: (nodeId: string) => string | undefined;
  /**
   * The fewest and the most such edges any node of `nodeType` has; both are
   * 0 when there is no node of that type.
   */
  extremes: (
    nodeType: string,
    edgeType?: string,
  ) => Readonly<{ min: number; max: number }>;
}>;

const NO_EDGES: readonly NcEdge[] = [];

const edgesByNodeId = (
  edges: readonly NcEdge[],
): ReadonlyMap<string, readonly NcEdge[]> => {
  const edgesByNode = new Map<string, NcEdge[]>();
  const add = (nodeId: string, edge: NcEdge) => {
    const own = edgesByNode.get(nodeId);
    if (own === undefined) edgesByNode.set(nodeId, [edge]);
    else own.push(edge);
  };
  for (const edge of edges) {
    add(edge.from, edge);
    // An edge from a node to itself is one edge of that node.
    if (edge.to !== edge.from) add(edge.to, edge);
  }
  return edgesByNode;
};

const createConnectivityIndex = (
  nodes: readonly NcNode[],
  edges: readonly NcEdge[],
): ConnectivityIndex => {
  let knownEdges: ReturnType<typeof edgesByNodeId> | undefined;
  const edgesByNode = () => (knownEdges ??= edgesByNodeId(edges));

  let knownTypes: ReadonlyMap<string, string> | undefined;
  const typesById = () =>
    (knownTypes ??= new Map(
      nodes.map((node) => [node[entityPrimaryKeyProperty], node.type]),
    ));

  const degreesByType = new Map<string, Map<string, number>>();
  const degreesOf = (edgeType: string): Map<string, number> => {
    let degrees = degreesByType.get(edgeType);
    if (degrees === undefined) {
      degrees = new Map();
      for (const [nodeId, own] of edgesByNode()) {
        let count = 0;
        for (const edge of own) if (edge.type === edgeType) count += 1;
        if (count > 0) degrees.set(nodeId, count);
      }
      degreesByType.set(edgeType, degrees);
    }
    return degrees;
  };

  const degree = (nodeId: string, edgeType?: string): number =>
    edgeType === undefined
      ? (edgesByNode().get(nodeId)?.length ?? 0)
      : (degreesOf(edgeType).get(nodeId) ?? 0);

  const extremesByKey = new Map<string, { min: number; max: number }>();
  const extremes = (nodeType: string, edgeType?: string) => {
    // No type id holds a space, so the key is unambiguous.
    const key = `${nodeType} ${edgeType ?? ''}`;
    let found = extremesByKey.get(key);
    if (found === undefined) {
      let min = Number.POSITIVE_INFINITY;
      let max = 0;
      for (const node of nodes) {
        if (node.type !== nodeType) continue;
        const own = degree(node[entityPrimaryKeyProperty], edgeType);
        if (own < min) min = own;
        if (own > max) max = own;
      }
      found = { min: Number.isFinite(min) ? min : 0, max };
      extremesByKey.set(key, found);
    }
    return found;
  };

  return {
    edgesOf: (nodeId) => edgesByNode().get(nodeId) ?? NO_EDGES,
    degree,
    typeOf: (nodeId) => typesById().get(nodeId),
    extremes,
  };
};

const indexes = new WeakMap<
  readonly NcNode[],
  WeakMap<readonly NcEdge[], ConnectivityIndex>
>();

/**
 * How `nodes` are connected by `edges`. There is one index for each pair of
 * lists, kept while the lists are, so code that adds to a list in place must
 * give a copy of it.
 */
export const buildConnectivityIndex = (
  nodes: readonly NcNode[],
  edges: readonly NcEdge[],
): ConnectivityIndex => {
  let ofNodes = indexes.get(nodes);
  if (ofNodes === undefined) {
    ofNodes = new WeakMap();
    indexes.set(nodes, ofNodes);
  }
  let index = ofNodes.get(edges);
  if (index === undefined) {
    index = createConnectivityIndex(nodes, edges);
    ofNodes.set(edges, index);
  }
  return index;
};

/** The index of a network with no nodes or edges. */
export const EMPTY_CONNECTIVITY: ConnectivityIndex = buildConnectivityIndex(
  [],
  [],
);
