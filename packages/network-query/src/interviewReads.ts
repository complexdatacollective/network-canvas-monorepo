import type { Functions, ValuesCodebook } from '@codaco/protocol-validation';
import type { NcNetwork } from '@codaco/shared-consts';

import {
  buildConnectivityIndex,
  type ConnectivityIndex,
} from './connectivity.ts';
import { createNetworkIndex, type NetworkIndex } from './networkIndex.ts';
import type { InterviewValues } from './sources.ts';
import { createValueCache, type ValueCache } from './valueCache.ts';

/**
 * What can be read of an interview, whichever stage it is on: its whole network
 * (never a filtered one), its codebook, its own values and today's date, with the
 * indexes of the network and the values that are already worked out.
 *
 * It is valid for one state of the network, the codebook, the interview's own
 * values and the date: make a new one when any of them changes
 * (`createInterviewReads`).
 */
export type InterviewReads = Readonly<{
  network: NcNetwork;
  codebook: ValuesCodebook | undefined;
  /** Today's date, as `YYYY-MM-DD`. */
  today: string | undefined;
  interviewValues: InterviewValues;
  networkIndex: NetworkIndex;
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

/**
 * What can be read of an interview whose whole network is `network`. The
 * indexes of the network are worked out only when something first reads them,
 * and are kept for its lists of nodes and edges, so code that adds to the lists
 * in place must give copies of them, and must make new reads after it changes an
 * answer in place.
 */
export const createInterviewReads = ({
  network,
  codebook,
  today,
  interviewValues,
}: Readonly<{
  network: NcNetwork;
  codebook: ValuesCodebook | undefined;
  today: string | undefined;
  /**
   * The interview's ID, the protocol's name and the language of the interview.
   * A host leaves out what it does not know, which then reads as missing.
   */
  interviewValues: InterviewValues;
}>): InterviewReads => ({
  network,
  codebook,
  today,
  interviewValues,
  networkIndex: createNetworkIndex(network.nodes),
  connectivity: buildConnectivityIndex(network.nodes, network.edges),
  values: createValueCache(),
});
