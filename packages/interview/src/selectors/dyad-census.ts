import {
  edgeTypeAllowsEndpoints,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

type EdgeRulesCodebook = Parameters<typeof isDirectedEdgeType>[0];

/**
 * One question a census asks: whether the first node connects to the second.
 * For a directed edge type the first is the source and the second the target.
 */
export type CensusStep = [string, string];

/**
 * The steps a census prompt asks about `nodes`: each pair the prompt's edge
 * type allows, in node order. A directed type asks each pair in both
 * directions, back to back, and skips a direction its endpoint rules forbid.
 */
export const getCensusSteps = (
  codebook: EdgeRulesCodebook,
  prompt: { createEdge: string },
  nodes: readonly NcNode[],
): CensusStep[] => {
  const edgeType = prompt.createEdge;
  const directed = isDirectedEdgeType(codebook, edgeType);
  const allows = (source: NcNode, target: NcNode) =>
    edgeTypeAllowsEndpoints(codebook, edgeType, source.type, target.type);
  const steps: CensusStep[] = [];
  nodes.forEach((first, firstIndex) => {
    for (const second of nodes.slice(firstIndex + 1)) {
      const a = first[entityPrimaryKeyProperty];
      const b = second[entityPrimaryKeyProperty];
      if (a === b) continue;
      if (allows(first, second)) steps.push([a, b]);
      if (directed && allows(second, first)) steps.push([b, a]);
    }
  });
  return steps;
};
