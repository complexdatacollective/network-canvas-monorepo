import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

/**
 * Where each node of a network stands among the nodes of its type, and how
 * many nodes of each type there are: what the functions Node number and
 * Number of nodes read. Nothing is stored on a node, so deleting a node
 * renumbers the nodes of its type that were added after it.
 */
export type NetworkIndex = Readonly<{
  /**
   * The node's position among the nodes of its type, in the order they were
   * added (1, 2, 3…), or undefined for a node that is not in the network.
   */
  positionOf: (nodeId: string) => number | undefined;
  /** How many nodes of the type the network contains. */
  countOf: (type: string) => number;
  /**
   * A short text that changes only when the order or the number of the
   * nodes of the type changes, so that a reader of Node number or Number of
   * nodes can ignore every other change to the network.
   */
  orderSignature: (type: string) => string;
}>;

const buildNetworkIndex = (nodes: readonly NcNode[]): NetworkIndex => {
  const positions = new Map<string, number>();
  const idsByType = new Map<string, string[]>();
  // The network lists its nodes in the order they were added.
  for (const node of nodes) {
    const id = node[entityPrimaryKeyProperty];
    const ids = idsByType.get(node.type);
    if (ids === undefined) {
      idsByType.set(node.type, [id]);
      positions.set(id, 1);
    } else {
      ids.push(id);
      positions.set(id, ids.length);
    }
  }
  const signatures = new Map<string, string>();
  return {
    positionOf: (nodeId) => positions.get(nodeId),
    countOf: (type) => idsByType.get(type)?.length ?? 0,
    orderSignature: (type) => {
      let signature = signatures.get(type);
      if (signature === undefined) {
        // No node id contains a space, so the ids in order are unambiguous.
        signature = (idsByType.get(type) ?? []).join(' ');
        signatures.set(type, signature);
      }
      return signature;
    },
  };
};

const indexes = new WeakMap<readonly NcNode[], NetworkIndex>();

/**
 * The index of `nodes`, the network's nodes in the order they were added.
 * Built once for each list of nodes and kept while the list is.
 */
export const createNetworkIndex = (nodes: readonly NcNode[]): NetworkIndex => {
  const known = indexes.get(nodes);
  if (known !== undefined) return known;
  const index = buildNetworkIndex(nodes);
  indexes.set(nodes, index);
  return index;
};
