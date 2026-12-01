import {
  edgeTypeAllowsEndpoints,
  edgeTypeAllowsFocalPair,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

type EdgeRulesCodebook = Parameters<typeof isDirectedEdgeType>[0];

/**
 * One question a census asks: whether the first node connects to the second.
 * For a directed edge type the first is the source and the second the target.
 */
type CensusStep = [string, string];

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

/** What decides who a One-to-Many Dyad Census prompt asks about. */
type OneToManyPrompt = {
  createEdge: string;
  focalTypes?: readonly string[];
  focalRole?: 'target';
};

/**
 * Whether a node of `nodeType` takes a turn as the focal node of `prompt`:
 * it is of one of the prompt's focal types, and every node type is focal on a
 * prompt that names none.
 */
export const isFocalNodeType = (
  prompt: OneToManyPrompt,
  nodeType: string,
): boolean =>
  prompt.focalTypes === undefined || prompt.focalTypes.includes(nodeType);

/**
 * The nodes of `candidates` that `focal` is asked about on `prompt`: those
 * the edge type allows it to connect to, in the prompt's direction.
 */
export const getListedNodes = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  focal: NcNode,
  candidates: readonly NcNode[],
): NcNode[] => {
  const focalRole =
    prompt.focalRole === 'target' &&
    isDirectedEdgeType(codebook, prompt.createEdge)
      ? 'target'
      : 'source';
  return candidates.filter(
    (node) =>
      node[entityPrimaryKeyProperty] !== focal[entityPrimaryKeyProperty] &&
      edgeTypeAllowsFocalPair(
        codebook,
        prompt.createEdge,
        focal.type,
        node.type,
        focalRole,
      ),
  );
};

/**
 * The nodes of `nodes` that take a turn as the focal node of `prompt`: those
 * of its focal types that have somebody among `nodes` to be asked about.
 */
export const getOneToManyFocalNodes = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  nodes: readonly NcNode[],
): NcNode[] =>
  nodes.filter(
    (focal) =>
      isFocalNodeType(prompt, focal.type) &&
      getListedNodes(codebook, prompt, focal, nodes).length > 0,
  );
