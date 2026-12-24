import type { Functions, ValuesCodebook } from '@codaco/protocol-validation';
import type { NcEdge, NcNetwork, NcNode } from '@codaco/shared-consts';

import {
  buildConnectivityIndex,
  type ConnectivityIndex,
} from './connectivity.ts';
import { createNetworkIndex, type NetworkIndex } from './networkIndex.ts';
import { createValueCache, type ValueCache } from './valueCache.ts';

/**
 * What can be read of an interview, whichever stage it is on: its whole network
 * (never a filtered one), its codebook and today's date, with the indexes of
 * the network and the values that are already worked out.
 *
 * It is valid for one state of the network, the codebook and the date: make a
 * new one when any of them changes (`createInterviewReads`).
 */
export type InterviewReads = Readonly<{
  network: NcNetwork;
  codebook: ValuesCodebook | undefined;
  /** Today's date, as `YYYY-MM-DD`. */
  today: string | undefined;
  index: NetworkIndex;
  connectivity: ConnectivityIndex;
  values: ValueCache;
}>;

/**
 * What rules read: the interview, and the uses of functions of the stage whose
 * rules they are, which a rule about a function names.
 */
export type RuleReads = Readonly<{
  interview: InterviewReads;
  functions: Functions | undefined;
}>;

/** `createNetworkIndex`, built only when something first reads it. */
const lazyNetworkIndex = (nodes: readonly NcNode[]): NetworkIndex => {
  const built = () => createNetworkIndex(nodes);
  return {
    positionOf: (nodeId) => built().positionOf(nodeId),
    countOf: (type) => built().countOf(type),
    orderSignature: (type) => built().orderSignature(type),
  };
};

/** `buildConnectivityIndex`, built only when something first reads it. */
const lazyConnectivity = (
  nodes: readonly NcNode[],
  edges: readonly NcEdge[],
): ConnectivityIndex => {
  let index: ConnectivityIndex | undefined;
  const built = () => (index ??= buildConnectivityIndex(nodes, edges));
  return {
    edgesOf: (nodeId) => built().edgesOf(nodeId),
    degree: (nodeId, edgeType) => built().degree(nodeId, edgeType),
    typeOf: (nodeId) => built().typeOf(nodeId),
    extremes: (nodeType, edgeType) => built().extremes(nodeType, edgeType),
  };
};

/**
 * What can be read of an interview whose whole network is `network`. The
 * indexes of the network are built only when something first reads them, so
 * code that adds to the network's lists in place must give copies of them, and
 * must make new reads after it changes an answer in place.
 */
export const createInterviewReads = ({
  network,
  codebook,
  today,
}: Readonly<{
  network: NcNetwork;
  codebook: ValuesCodebook | undefined;
  today: string | undefined;
}>): InterviewReads => ({
  network,
  codebook,
  today,
  index: lazyNetworkIndex(network.nodes),
  connectivity: lazyConnectivity(network.nodes, network.edges),
  values: createValueCache(),
});
