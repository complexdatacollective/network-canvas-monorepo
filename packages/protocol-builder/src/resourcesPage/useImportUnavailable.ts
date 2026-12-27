import { useSyncExternalStore } from 'react';

import { useEditorHost } from '../host/EditorHostProvider.tsx';

/** Why no file can be added at the moment, or `null` while files can be. */
export const useImportUnavailable = (): string | null => {
  const { importUnavailable } = useEditorHost().resources;
  return useSyncExternalStore(
    importUnavailable.subscribe,
    importUnavailable.getSnapshot,
    importUnavailable.getSnapshot,
  );
};
