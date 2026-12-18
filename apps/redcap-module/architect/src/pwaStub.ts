// Stands in for vite-plugin-pwa's virtual module: inside REDCap there is no
// service worker, so there is never an update to offer.
import { useState } from 'react';

export function useRegisterSW(_options?: unknown) {
  const needRefresh = useState(false);
  const offlineReady = useState(false);
  return {
    needRefresh,
    offlineReady,
    updateServiceWorker: async () => undefined,
  };
}
