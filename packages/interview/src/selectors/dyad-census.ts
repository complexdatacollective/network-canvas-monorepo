import {
  edgeTypeAllowsEndpoints,
  edgeTypeAllowsFocalPair,
  type FocalRole,
  focalTurnsAskAboutSameEdge,
  isDirectedEdgeType,
  resolveFocalRole,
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
  removeAfterConsideration?: boolean;
};

/**
 * Whether a node of `nodeType` takes a turn as the focal node of `prompt`:
 * it is of one of the prompt's focal types, and every node type is focal on a
 * prompt that names none.
 */
const isFocalNodeType = (prompt: OneToManyPrompt, nodeType: string): boolean =>
  prompt.focalTypes === undefined || prompt.focalTypes.includes(nodeType);

/**
 * The end of each edge that a focal node of `focalType` is on, on a stage of
 * `nodeTypes`: see `resolveFocalRole`. Undefined when the edge type gives such
 * a node nobody to be asked about.
 */
const getFocalRole = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  focalType: string,
  nodeTypes: readonly string[],
): FocalRole | undefined =>
  resolveFocalRole(
    codebook,
    prompt.createEdge,
    focalType,
    nodeTypes,
    prompt.focalRole === 'target' ? 'target' : 'source',
  );

/**
 * The nodes of `candidates` that `focal` is asked about on `prompt`: those
 * the edge type allows it to connect to, with `focal` at the `focalRole` end.
 */
const listedFor = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  focal: NcNode,
  focalRole: FocalRole,
  candidates: readonly NcNode[],
): NcNode[] =>
  candidates.filter(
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
 * The turns of `prompt` among `nodes`, on a stage whose node types are
 * `stageNodeTypes`: one for each node of its focal types that has somebody to
 * be asked about. The turns follow `turnOrder`, which defaults to `nodes`;
 * each turn lists its nodes in the order of `nodes`. Each focal node type is at the end of
 * the edge that `resolveFocalRole` gives it among the stage's node types, so
 * that the interview asks what the stage editor describes.
 *
 * When the prompt has `removeAfterConsideration`, a node that has taken its
 * turn is not listed on a later turn that would ask about the same edge again
 * (see `focalTurnsAskAboutSameEdge`), so a focal node whose only partners
 * took their turns before it gets no turn. On a directed edge type, a later
 * turn at the same end of the edge asks about the other direction, so the
 * node stays listed. Nodes that never take a turn are never removed. Whether
 * the result is empty does not depend on `turnOrder`, because the
 * first focal node that has a partner has lost none of its partners.
 */
export const getOneToManyTurns = (
  codebook: EdgeRulesCodebook,
  prompt: OneToManyPrompt,
  stageNodeTypes: readonly string[],
  nodes: readonly NcNode[],
  turnOrder: readonly NcNode[] = nodes,
): OneToManyTurn[] => {
  const roleByType = new Map(
    stageNodeTypes.map((type) => [
      type,
      isFocalNodeType(prompt, type)
        ? getFocalRole(codebook, prompt, type, stageNodeTypes)
        : undefined,
    ]),
  );
  const turns: OneToManyTurn[] = [];
  // The end of the edge that each node that has taken a turn was on.
  const tookTurnAs = new Map<string, FocalRole>();
  for (const focal of turnOrder) {
    const focalRole = roleByType.get(focal.type);
    if (focalRole === undefined) continue;
    const listed = listedFor(codebook, prompt, focal, focalRole, nodes).filter(
      (node) => {
        if (prompt.removeAfterConsideration !== true) return true;
        const listedRole = tookTurnAs.get(node[entityPrimaryKeyProperty]);
        return (
          listedRole === undefined ||
          !focalTurnsAskAboutSameEdge(
            codebook,
            prompt.createEdge,
            focalRole,
            listedRole,
          )
        );
      },
    );
    if (listed.length === 0) continue;
    turns.push({ focal, focalRole, listed });
    tookTurnAs.set(focal[entityPrimaryKeyProperty], focalRole);
  }
  return turns;
};
