import { useSyncExternalStore } from 'react';

import { getSyncState, subscribe } from '../sync';

/** The REDCap sync state (sync.ts), for the toolbar's components. */
export function useSyncState() {
  return useSyncExternalStore(subscribe, getSyncState);
}
