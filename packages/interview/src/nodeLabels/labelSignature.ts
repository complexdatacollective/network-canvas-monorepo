import {
  type ConnectivityIndex,
  conditionMet,
  type LabelPlan,
  labelPlan,
  type NetworkIndex,
} from '@codaco/network-query';
import {
  type Codebook,
  type NodeDefinition,
  nodeLabelDefinition,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

/** A node type that the codebook does not describe: it has the default Label. */
const NO_DEFINITION: Partial<NodeDefinition> = {};

/** The definition of `type` in `codebook`, whose Label labels its nodes. */
export const nodeDefinitionOf = (
  codebook: Codebook | undefined,
  type: string,
): Partial<NodeDefinition> =>
  (codebook?.node === undefined
    ? undefined
    : readOwnProperty(codebook.node, type)) ?? NO_DEFINITION;

/** What reading the Label of a node of `type` takes (`labelPlan`). */
export const nodeLabelPlan = (
  codebook: Codebook | undefined,
  type: string,
): LabelPlan => labelPlan(nodeDefinitionOf(codebook, type));

/** Whether a Label reads anything of the network besides its node's answers. */
const labelReadsNetwork = (plan: LabelPlan): boolean =>
  plan.readsNodeOrder || plan.readsCounts || plan.readsEdges;

/**
 * What a node's Label reads of the network, as one short text: equal texts
 * are equal readings, so a subscriber that compares them hears of a change
 * to the network only when it changes this node's Label. It has the node's
 * Node number where the Label reads node order, the number of nodes of each
 * type that it counts, and, where it reads edges, whether each condition it
 * reads is met (`1` or `0`). Empty where the Label reads none of these.
 *
 * `nodeNumber` is the number of a node that is not in the network yet.
 */
export const networkSignature = ({
  node,
  definition,
  plan,
  network,
  connectivity,
  nodeNumber,
}: Readonly<{
  node: NcNode;
  definition: Partial<NodeDefinition>;
  plan: LabelPlan;
  network: NetworkIndex | undefined;
  connectivity: ConnectivityIndex | undefined;
  nodeNumber: number | undefined;
}>): string => {
  if (!labelReadsNetwork(plan)) return '';
  const id = node[entityPrimaryKeyProperty];
  let signature = '';
  if (plan.readsNodeOrder) {
    const number = nodeNumber ?? network?.positionOf(id);
    signature += `#${number ?? ''}`;
  }
  if (!plan.readsCounts && !plan.readsEdges) return signature;
  // The conditions and functions that the Label reads: the type's own, or
  // the default Label's. Looked up only here, where they are read, because
  // this runs for every node on screen at each change to the interview.
  const { conditions, functions } = nodeLabelDefinition(definition);
  if (plan.readsCounts) {
    for (const functionId of plan.functions) {
      const use = readOwnProperty(functions, functionId);
      if (use?.function === 'numberOfNodes') {
        signature += `+${network?.countOf(use.nodeType) ?? 0}`;
      }
    }
  }
  if (plan.readsEdges) {
    signature += '|';
    const sources = {
      attributes: { node: node[entityAttributesProperty] },
      entityIds: { node: id },
      nodeType: node.type,
      types: { node: node.type },
      connectivity,
      network,
      nodeNumbers: nodeNumber === undefined ? {} : { node: nodeNumber },
      conditions,
      functions,
      variablesFor: (role: string) =>
        role === 'node' ? (definition.variables ?? {}) : undefined,
    };
    for (const conditionId of plan.conditions) {
      signature += conditionMet(conditionId, sources) === true ? '1' : '0';
    }
  }
  return signature;
};
