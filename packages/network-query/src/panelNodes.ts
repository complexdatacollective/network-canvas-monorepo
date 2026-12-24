import type { Filter } from '@codaco/protocol-validation';
import type { NcEdge, NcNode } from '@codaco/shared-consts';

import filter from './filter.ts';
import type { RuleReads } from './interviewReads.ts';

/**
 * The people that a Name Generator panel listing the interview's network
 * shows on a prompt: `nodes`, the network's nodes of the stage's node types,
 * less those already on the prompt, kept by the panel's filter. The filter
 * reads the `edges` between them, and everything else (the participant, dynamic
 * attributes, functions) from the whole interview (`reads`).
 *
 * The interview's panel and the synthetic data that previews it both read
 * this, so the two list the same people.
 */
export function networkPanelNodes(
  network: Readonly<{ nodes: readonly NcNode[]; edges: readonly NcEdge[] }>,
  promptId: string | null | undefined,
  panelFilter: Filter | undefined,
  reads: RuleReads,
): NcNode[] {
  const nodes = network.nodes.filter(
    (node) =>
      promptId === null ||
      promptId === undefined ||
      !(node.promptIDs ?? []).includes(promptId),
  );
  if (panelFilter === undefined) return nodes;
  return filter(
    panelFilter,
    reads,
  )({
    nodes,
    edges: [...network.edges],
    ego: reads.interview.network.ego,
  }).nodes;
}
