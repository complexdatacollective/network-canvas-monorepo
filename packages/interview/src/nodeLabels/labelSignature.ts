import {
  type ConnectivityIndex,
  conditionMet,
  type LabelPlan,
  labelPlan,
  type NetworkIndex,
} from '@codaco/network-query';
import type { Codebook } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

/** Whether a Label reads anything of the network besides its node's answers. */
const labelReadsNetwork = (plan: LabelPlan): boolean =>
  plan.readsNodeOrder || plan.countedTypes.length > 0 || plan.readsEdges;

/**
 * What a node's Label reads of the network, as one short text: equal texts
 * are equal readings, so a subscriber that compares them hears of a change
 * to the network only when it changes this node's Label. It has the node's
 * Node number where the Label reads node order, the number of nodes of each
 * type that it counts, and, where it reads edges, whether each condition it
 * reads is met (`1` or `0`). Empty where the Label reads none of these.
 * What it reads through a dynamic attribute of any owner is included
 * (`labelPlan`).
 *
 * `nodeNumber` is the number of a node that is not in the network yet.
 */
export const networkSignature = ({
  node,
  codebook,
  today,
  network,
  connectivity,
  nodeNumber,
}: Readonly<{
  node: NcNode;
  codebook: Codebook | undefined;
  /** Today's date, which a condition can read through a function. */
  today: string;
  network: NetworkIndex | undefined;
  connectivity: ConnectivityIndex | undefined;
  nodeNumber: number | undefined;
}>): string => {
  const plan = labelPlan(codebook, node.type);
  if (!labelReadsNetwork(plan)) return '';
  const id = node[entityPrimaryKeyProperty];
  let signature = '';
  if (plan.readsNodeOrder) {
    const number = nodeNumber ?? network?.positionOf(id);
    signature += `#${number ?? ''}`;
  }
  for (const type of plan.countedTypes) {
    signature += `+${network?.countOf(type) ?? 0}`;
  }
  if (plan.readsEdges) {
    signature += '|';
    // The conditions are the type's own. Looked up only here, where they are
    // read, because this runs for every node on screen at each change to the
    // interview.
    const definition =
      codebook?.node === undefined
        ? undefined
        : readOwnProperty(codebook.node, node.type);
    const sources = {
      owner: `node ${node.type}`,
      attributes: { node: node[entityAttributesProperty] },
      entityIds: { node: id },
      nodeType: node.type,
      types: { node: node.type },
      codebook,
      connectivity,
      network,
      today,
      nodeNumbers: nodeNumber === undefined ? {} : { node: nodeNumber },
      conditions: definition?.conditions,
      functions: definition?.functions,
      variablesFor: (role: string) =>
        role === 'node' ? (definition?.variables ?? {}) : undefined,
    };
    for (const conditionId of plan.conditions) {
      signature += conditionMet(conditionId, sources) === true ? '1' : '0';
    }
  }
  return signature;
};
