import {
  type ConnectivityIndex,
  type InterviewValues,
  labelConditionsMet,
  type LabelPlan,
  labelPlan,
  type NetworkIndex,
} from '@codaco/network-query';
import type { Codebook } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

/** Whether a Label reads anything of the network besides its node's answers. */
const labelReadsNetwork = (plan: LabelPlan): boolean =>
  plan.readsNodeOrder || plan.countedTypes.length > 0 || plan.readsEdges;

/**
 * What a node's Label reads of the network, as one short text: equal texts
 * are equal readings, so a subscriber that compares them hears of a change
 * to the network only when it changes this node's Label. It has the node's
 * Node number where the Label reads node order, the number of nodes of each
 * type that it counts, the number of the node's edges of each type that it
 * counts, and, where it reads edges, whether each condition it reads is met
 * (`1` or `0`). Empty where the Label reads none of these.
 * What it reads through a dynamic attribute of any owner is included
 * (`labelPlan`).
 *
 * `nodeNumber` is the number of a node that is not in the network yet.
 */
export const networkSignature = ({
  node,
  codebook,
  today,
  interviewValues,
  networkIndex,
  connectivity,
  nodeNumber,
}: Readonly<{
  node: NcNode;
  codebook: Codebook | undefined;
  /** Today's date, which a condition can read through a function. */
  today: string;
  /** The interview's ID and the protocol's name, which a condition can read. */
  interviewValues: InterviewValues;
  networkIndex: NetworkIndex | undefined;
  connectivity: ConnectivityIndex | undefined;
  nodeNumber: number | undefined;
}>): string => {
  const plan = labelPlan(codebook, node.type);
  if (!labelReadsNetwork(plan)) return '';
  const id = node[entityPrimaryKeyProperty];
  let signature = '';
  if (plan.readsNodeOrder) {
    const number = nodeNumber ?? networkIndex?.positionOf(id);
    signature += `#${number ?? ''}`;
  }
  for (const type of plan.countedTypes) {
    signature += `+${networkIndex?.countOf(type) ?? 0}`;
  }
  for (const type of plan.countedEdgeTypes) {
    signature += `~${connectivity?.degree(id, type) ?? 0}`;
  }
  if (plan.readsEdges) {
    signature += '|';
    // Read only for a Label that asks about edges, because this runs for every
    // node on screen at each change to the interview.
    signature += labelConditionsMet({
      node,
      codebook,
      today,
      interviewValues,
      networkIndex,
      connectivity,
      nodeNumber,
    })
      .map((met) => (met ? '1' : '0'))
      .join('');
  }
  return signature;
};
