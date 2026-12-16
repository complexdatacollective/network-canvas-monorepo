import type { Filter } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcEdge,
  type NcEgo,
  type NcNode,
} from '@codaco/shared-consts';

import filter from './filter.ts';

const NO_EGO: NcEgo = { _uid: '', [entityAttributesProperty]: {} };

/**
 * The people that a Name Generator panel listing the interview's network
 * shows on a prompt: `nodes`, the network's nodes of the stage's node types,
 * less those already on the prompt, kept by the panel's filter. The filter
 * reads the network's edges and the participant.
 *
 * The interview's panel and the synthetic data that previews it both read
 * this, so the two list the same people.
 */
export function networkPanelNodes(
  network: Readonly<{
    nodes: readonly NcNode[];
    edges: readonly NcEdge[];
    ego: NcEgo | null | undefined;
  }>,
  promptId: string | null | undefined,
  panelFilter: Filter | undefined,
): NcNode[] {
  const nodes = network.nodes.filter(
    (node) =>
      promptId === null ||
      promptId === undefined ||
      !(node.promptIDs ?? []).includes(promptId),
  );
  if (panelFilter === undefined) return nodes;
  return filter(panelFilter)({
    nodes,
    edges: [...network.edges],
    ego: network.ego ?? NO_EGO,
  }).nodes;
}
