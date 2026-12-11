import type { TextRead } from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import { conditionReads } from './conditions.ts';

/** What text reads of the network besides its entities' own answers. */
export type NetworkReads = Readonly<{
  /** Whether a condition it reads asks about edges. */
  edges: boolean;
  /** Whether it reads a node's position among the nodes of its type. */
  nodeOrder: boolean;
  /** Whether it reads how many nodes of a type there are. */
  counts: boolean;
}>;

/**
 * What the values `reads` (`textReads`) read of the network: the edges that
 * the conditions among them ask about, and the node order and counts that
 * the functions among them read. `textReads` lists every function that a
 * condition compares, and every one whose result another takes, so each is
 * looked at here on its own.
 */
export const networkReadThrough = (
  reads: readonly TextRead[],
): NetworkReads => {
  let edges = false;
  let nodeOrder = false;
  let counts = false;
  for (const { parsed, conditions, functions } of reads) {
    if (parsed.kind === 'condition') {
      const condition = readOwnProperty(conditions, parsed.conditionId);
      if (condition !== undefined) {
        edges ||= conditionReads(condition, functions).edges;
      }
    }
    if (parsed.kind === 'function') {
      const use = readOwnProperty(functions, parsed.id);
      nodeOrder ||= use?.function === 'nodeNumber';
      counts ||= use?.function === 'numberOfNodes';
    }
  }
  return { edges, nodeOrder, counts };
};
