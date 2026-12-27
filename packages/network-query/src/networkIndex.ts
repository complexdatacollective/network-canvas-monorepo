import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

/**
 * Where each node of a network stands among all its nodes and among those of
 * its type, and how many nodes of each type there are: what the functions
 * Existing order, Node number and Number of nodes read. Nothing is stored on a
 * node, so deleting a node renumbers the nodes that were added after it.
 */
export type NetworkIndex = Readonly<{
  /**
   * The node's position among the nodes of its type, in the order they were
   * added (1, 2, 3…), or undefined for a node that is not in the network.
   */
  positionOf: (nodeId: string) => number | undefined;
  /**
   * The node's position among all the nodes, whatever their type, in the order
   * they were added (1, 2, 3…), or undefined for a node that is not in the
   * network. No two nodes have the same one.
   */
  overallPositionOf: (nodeId: string) => number | undefined;
  /** How many nodes of the type the network contains. */
  countOf: (type: string) => number;
  /**
   * A short text that changes only when the order or the number of the
   * nodes of the type changes, so that a reader of Node number or Number of
   * nodes can ignore every other change to the network. It does not cover
   * Existing order, which only sort rules read.
   */
  orderSignature: (type: string) => string;
}>;

/** The positions of each node by id, and the ids of the nodes of each type. */
const orderOf = (nodes: readonly NcNode[]) => {
  const positions = new Map<string, number>();
  const overallPositions = new Map<string, number>();
  const idsByType = new Map<string, string[]>();
  // The network lists its nodes in the order they were added.
  for (const [index, node] of nodes.entries()) {
    const id = node[entityPrimaryKeyProperty];
    overallPositions.set(id, index + 1);
    const ids = idsByType.get(node.type);
    if (ids === undefined) {
      idsByType.set(node.type, [id]);
      positions.set(id, 1);
    } else {
      ids.push(id);
      positions.set(id, ids.length);
    }
  }
  return { positions, overallPositions, idsByType };
};

const buildNetworkIndex = (nodes: readonly NcNode[]): NetworkIndex => {
  let known: ReturnType<typeof orderOf> | undefined;
  const order = () => (known ??= orderOf(nodes));
  const signatures = new Map<string, string>();
  return {
    positionOf: (nodeId) => order().positions.get(nodeId),
    overallPositionOf: (nodeId) => order().overallPositions.get(nodeId),
    countOf: (type) => order().idsByType.get(type)?.length ?? 0,
    orderSignature: (type) => {
      let signature = signatures.get(type);
      if (signature === undefined) {
        // No node id contains a space, so the ids in order are unambiguous.
        signature = (order().idsByType.get(type) ?? []).join(' ');
        signatures.set(type, signature);
      }
      return signature;
    },
  };
};

const indexes = new WeakMap<readonly NcNode[], NetworkIndex>();

/**
 * The index of `nodes`, the network's nodes in the order they were added. There
 * is one for each list of nodes, kept while the list is. It is worked out the
 * first time that it is asked for anything, so code that adds to a list in place
 * must give a copy of it.
 */
export const createNetworkIndex = (nodes: readonly NcNode[]): NetworkIndex => {
  const known = indexes.get(nodes);
  if (known !== undefined) return known;
  const index = buildNetworkIndex(nodes);
  indexes.set(nodes, index);
  return index;
};
