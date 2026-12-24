import type { TextRead } from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

/** What values read of the network besides their entities' own answers. */
type NetworkReads = Readonly<{
  /** Whether a condition that is read asks about the edges of a node. */
  edges: boolean;
  /** Whether a node's position among the nodes of its type is read. */
  nodeOrder: boolean;
  /** The node types whose number of nodes is read, each once. */
  countedTypes: readonly string[];
}>;

/**
 * What the values `reads` (`textReads`) read of the network: the edges that
 * the conditions among them ask about, and the node order and counts that the
 * functions among them read. `textReads` lists every condition, function and
 * dynamic attribute that is reached, so each is looked at here on its own.
 */
export const networkReadThrough = (
  reads: readonly TextRead[],
): NetworkReads => {
  let edges = false;
  let nodeOrder = false;
  const countedTypes = new Set<string>();
  for (const { parsed, conditions, functions } of reads) {
    if (parsed.kind === 'condition') {
      const condition = readOwnProperty(conditions, parsed.conditionId);
      // A condition about an edge compares that edge's own answers.
      edges ||=
        condition !== undefined &&
        condition.about !== 'edge' &&
        condition.rules.some((rule) => rule.type === 'edge');
    }
    if (parsed.kind === 'function') {
      const use = readOwnProperty(functions, parsed.id);
      nodeOrder ||= use?.function === 'nodeNumber';
      if (use?.function === 'numberOfNodes') countedTypes.add(use.nodeType);
    }
  }
  return { edges, nodeOrder, countedTypes: [...countedTypes] };
};
