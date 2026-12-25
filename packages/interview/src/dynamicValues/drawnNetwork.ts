'use client';

import { createContext, useContext } from 'react';

import type { ConnectivityIndex, NetworkIndex } from '@codaco/network-query';

/**
 * The network as a stage draws it while a node is being added, before anything
 * is saved: the whole network, with the node being added, its edges and
 * whatever else adding it changes.
 */
export type DrawnNetwork = Readonly<{
  networkIndex: NetworkIndex;
  connectivity: ConnectivityIndex;
  /** The id that the node being added is drawn with, and will be saved with. */
  addedId: string;
}>;

export const DrawnNetworkContext = createContext<DrawnNetwork | undefined>(
  undefined,
);

/**
 * The network that text, logic and Labels here read in place of the stored one
 * (`DrawnNetworkValues`), or undefined where they read the stored one.
 */
export const useDrawnNetwork = (): DrawnNetwork | undefined =>
  useContext(DrawnNetworkContext);
