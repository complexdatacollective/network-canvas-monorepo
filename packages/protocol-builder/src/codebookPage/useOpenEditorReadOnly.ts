import { useSyncExternalStore } from 'react';

import { useEditorReadOnly } from '../host/EditorHostProvider.tsx';
import { useNestedDraftRegistry } from '../stagePage/nestedDrafts.ts';

/**
 * Whether an editor on the page may only be read. An editor that was open when
 * the researcher lost the protocol keeps what was typed, and refuses to save
 * it; one that is opened after that can only be read.
 */
export const useOpenEditorReadOnly = (): boolean => {
  const readOnly = useEditorReadOnly();
  const { subscribe, hasOpen } = useNestedDraftRegistry();
  const editorOpen = useSyncExternalStore(subscribe, hasOpen, hasOpen);
  return readOnly && !editorOpen;
};
