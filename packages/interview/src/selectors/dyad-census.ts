import {
  edgeTypeAllowsEndpoints,
  type FocalRole,
  getListedNodeTypes,
  isDirectedEdgeType,
  oneToManyRepeatsPairs,
} from '@codaco/protocol-validation/edge-type-rules';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

type EdgeRulesCodebook = Parameters<typeof isDirectedEdgeType>[0];

/**
 * One question a census asks: whether the first node connects to the second.
 * For a directed edge type the first is the source and the second the target.
 */
type CensusStep = [string, string];

/** What decides who a Dyad Census or Tie Strength Census prompt asks about. */
type CensusPrompt = {
  createEdge: string;
  nodeTypes: readonly string[];
};

/**
 * The steps a census prompt asks about `nodes`: each pair of nodes of the
 * prompt's node types that the prompt's edge type allows, in node order. A
 * directed type asks each pair in both directions, back to back, and skips a
 * direction its endpoint rules forbid.
 */
export const getCensusSteps = (
  codebook: EdgeRulesCodebook,
  prompt: CensusPrompt,
  nodes: readonly NcNode[],
): CensusStep[] => {
  const edgeType = prompt.createEdge;
  const directed = isDirectedEdgeType(codebook, edgeType);
  const allows = (source: NcNode, target: NcNode) =>
    edgeTypeAllowsEndpoints(codebook, edgeType, source.type, target.type);
  const asked = nodes.filter((node) => prompt.nodeTypes.includes(node.type));
  const steps: CensusStep[] = [];
  asked.forEach((first, firstIndex) => {
    for (const second of asked.slice(firstIndex + 1)) {
      const a = first[entityPrimaryKeyProperty];
      const b = second[entityPrimaryKeyProperty];
      if (a === b) continue;
      if (allows(first, second)) steps.push([a, b]);
      if (directed && allows(second, first)) steps.push([b, a]);
    }
  });
  return steps;
};

/** How many steps `getCensusSteps` asks of `prompt`. */
export const countCensusSteps = (
  codebook: EdgeRulesCodebook,
  prompt: CensusPrompt,
  nodes: readonly NcNode[],
): number => getCensusSteps(codebook, prompt, nodes).length;

/** What decides who a One-to-Many Dyad Census prompt asks about. */
type OneToManyPrompt = {
  createEdge: string;
  focalTypes: readonly string[];
  listedTypes: readonly string[];
  focalRole?: 'target';
  removeAfterConsideration?: boolean;
};

/**
 * One turn of a One-to-Many Dyad Census prompt: its focal node, the end of
 * each edge that the focal node is on, and the nodes listed for it.
 */
export type OneToManyTurn = Readonly<{
  focal: NcNode;
  focalRole: FocalRole;
  listed: NcNode[];
}>;

/**
 * The turns of `prompt` among `nodes`: one for each node of the prompt's focal
 * types that has somebody to be asked about. The turns follow `turnOrder`,
 * which defaults to `nodes`; each turn lists its nodes in the order of
 * `nodes`. Every focal node is at the end of the edge that the prompt's
 * `focalRole` names, and is listed the nodes of the prompt's listed types
 * that the edge type allows at the other end.
 *
 * When the prompt repeats pairs (see `oneToManyRepeatsPairs`) and has
 * `removeAfterConsideration`, a node that has taken its turn is not listed on
 * a later turn whose focal node its own turn listed, so a focal node whose
 * only partners took their turns before it gets no turn. Nodes that never take a turn are never removed. Whether the
 * result is empty does not depend on `turnOrder`, because the first focal node
 * that has a partner has lost none of its partners.
 */
export const getOneToManyTurns = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  nodes: readonly NcNode[],
  turnOrder: readonly NcNode[] = nodes,
): OneToManyTurn[] => {
  const { createEdge, focalTypes, listedTypes } = prompt;
  const focalRole: FocalRole =
    prompt.focalRole === 'target' && isDirectedEdgeType(codebook, createEdge)
      ? 'target'
      : 'source';
  const listedTypesByFocalType = new Map(
    focalTypes.map((focalType) => [
      focalType,
      getListedNodeTypes(
        codebook,
        createEdge,
        focalType,
        listedTypes,
        focalRole,
      ),
    ]),
  );
  const removesConsidered =
    prompt.removeAfterConsideration === true &&
    oneToManyRepeatsPairs(codebook, createEdge, focalTypes, listedTypes);
  const turns: OneToManyTurn[] = [];
  const considered = new Set<string>();
  // A node that has had its turn asked about the focal node only if its own
  // turn listed the focal node's type.
  const askedAlready = (node: NcNode, focal: NcNode) =>
    removesConsidered &&
    considered.has(node[entityPrimaryKeyProperty]) &&
    (listedTypesByFocalType.get(node.type)?.includes(focal.type) ?? false);
  for (const focal of turnOrder) {
    const listedForType = listedTypesByFocalType.get(focal.type);
    if (listedForType === undefined) continue;
    const focalId = focal[entityPrimaryKeyProperty];
    const listed = nodes.filter(
      (node) =>
        node[entityPrimaryKeyProperty] !== focalId &&
        listedForType.includes(node.type) &&
        !askedAlready(node, focal),
    );
    if (listed.length === 0) continue;
    turns.push({ focal, focalRole, listed });
    considered.add(focalId);
  }
  return turns;
};
