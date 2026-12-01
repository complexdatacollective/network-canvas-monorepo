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
 * Whether `prompt` stops listing a node once it has been considered, given the
 * stage's removeAfterConsideration setting. Only an undirected prompt does: a
 * directed prompt asks each direction of a pair on its own turn.
 */
export const removesConsideredNodes = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  removeAfterConsideration: boolean,
): boolean =>
  removeAfterConsideration && !isDirectedEdgeType(codebook, prompt.createEdge);

/**
 * The nodes of `nodes` that take a turn as the focal node of `prompt`, in the
 * order of `nodes`: those of its focal types that have somebody among `nodes`
 * to be asked about.
 *
 * When the prompt removes considered nodes, a node that took a turn earlier
 * has already been considered with each node listed beside it, so it is not
 * asked about again. A focal node whose only partners took a turn before it
 * gets no turn. Nodes that never take a turn are never considered. Whether
 * the result is empty does not depend on the order of `nodes`, because the
 * first focal node that has a partner has lost none of its partners.
 */
export const getOneToManyFocalNodes = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  nodes: readonly NcNode[],
  removeAfterConsideration = false,
): NcNode[] => {
  const removes = removesConsideredNodes(
    codebook,
    prompt,
    removeAfterConsideration,
  );
  const turns: NcNode[] = [];
  const turnIds = new Set<string>();
  for (const focal of nodes) {
    if (!isFocalNodeType(prompt, focal.type)) continue;
    const candidates = removes
      ? nodes.filter((node) => !turnIds.has(node[entityPrimaryKeyProperty]))
      : nodes;
    if (getListedNodes(codebook, prompt, focal, candidates).length > 0) {
      turns.push(focal);
      turnIds.add(focal[entityPrimaryKeyProperty]);
    }
  }
  return turns;
};
