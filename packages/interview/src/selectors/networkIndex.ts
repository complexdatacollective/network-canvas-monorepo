import { createSelector } from '@reduxjs/toolkit';

import { createNetworkIndex } from '@codaco/network-query';
import type { NcNode } from '@codaco/shared-consts';

const NO_NODES: readonly NcNode[] = [];

/** The slice of the interview's state the network index is read from. */
type NetworkState = Readonly<{
  session: Readonly<{
    network?: Readonly<{ nodes?: readonly NcNode[] }> | undefined;
  }>;
}>;

/**
 * Where each node stands among all the nodes and among those of its type, and
 * how many nodes of each type there are: what Existing order, Node number and
 * Number of nodes read. It reads the whole network rather than the nodes a
 * stage's filter leaves, so a node has the same number on every stage. Rebuilt
 * only when the nodes change.
 */
export const getNetworkIndex = createSelector(
  [(state: NetworkState) => state.session.network?.nodes ?? NO_NODES],
  createNetworkIndex,
);
