import { createContext, useContext, useSyncExternalStore } from 'react';

import type { RedcapEditor } from '../host/client.ts';
import type { RedcapProjectState } from '../host/redcapProject.ts';

export const RedcapEditorContext = createContext<RedcapEditor | null>(null);

export function useRedcapEditor(): RedcapEditor {
  const editor = useContext(RedcapEditorContext);
  if (editor === null)
    throw new Error('useRedcapEditor is used outside the REDCap editor');
  return editor;
}

export function useRedcapProject(): RedcapProjectState {
  const { project } = useRedcapEditor();
  return useSyncExternalStore(project.subscribe, project.getState);
}
