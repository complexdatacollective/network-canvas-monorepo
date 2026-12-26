import {
  createContext,
  type ReactNode,
  useContext,
  useState,
  useSyncExternalStore,
} from 'react';

import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  createNestedDraftRegistry,
  type NestedDraftRegistry,
  NestedDraftRegistryContext,
} from '../stagePage/nestedDrafts.ts';
import {
  createOpenStageStore,
  type OpenStageStore,
  OpenStageStoreContext,
} from '../stagePage/openStageStore.ts';
import type { EditorAccess, ProtocolEditorHost } from './editorHost.ts';

const EditorHostContext = createContext<ProtocolEditorHost | undefined>(
  undefined,
);

/**
 * What the pages of the protocol editor read the protocol from and write it
 * through. Each provider has its own open stage and nested drafts, so two
 * editors on one page do not share them. A host whose own code reads them
 * outside React passes the ones that it holds.
 */
export function EditorHostProvider({
  host,
  openStage,
  nestedDrafts,
  children,
}: Readonly<{
  host: ProtocolEditorHost;
  openStage?: OpenStageStore;
  nestedDrafts?: NestedDraftRegistry;
  children: ReactNode;
}>): ReactNode {
  const [ownOpenStage] = useState(createOpenStageStore);
  const [ownNestedDrafts] = useState(createNestedDraftRegistry);
  return (
    <EditorHostContext.Provider value={host}>
      <OpenStageStoreContext.Provider value={openStage ?? ownOpenStage}>
        <NestedDraftRegistryContext.Provider
          value={nestedDrafts ?? ownNestedDrafts}
        >
          {children}
        </NestedDraftRegistryContext.Provider>
      </OpenStageStoreContext.Provider>
    </EditorHostContext.Provider>
  );
}

export function useEditorHost(): ProtocolEditorHost {
  const host = useOptionalEditorHost();
  if (host === undefined) {
    throw new Error('useEditorHost was used outside EditorHostProvider');
  }
  return host;
}

/** The host, for a component that is also shown where there is none. */
export const useOptionalEditorHost = (): ProtocolEditorHost | undefined =>
  useContext(EditorHostContext);

/** Whether a stage is named with its number, also where no host is given. */
export const useStageNumbers = (): boolean =>
  useOptionalEditorHost()?.numbersStages !== false;

/**
 * `select` must return the same value for the same protocol: a member of the
 * protocol, or a value derived with `memoizeByProtocol`.
 */
export function useEditorProtocol<T>(
  select: (protocol: CurrentProtocol) => T,
): T {
  const { protocol } = useEditorHost();
  const read = () => select(protocol.getSnapshot().protocol);
  return useSyncExternalStore(protocol.subscribe, read, read);
}

export function useEditorAccess(): EditorAccess {
  const { protocol } = useEditorHost();
  const read = () => protocol.getSnapshot().access;
  return useSyncExternalStore(protocol.subscribe, read, read);
}

/** True for `pending` and `readOnly`. */
export function useEditorReadOnly(): boolean {
  return useEditorAccess().state !== 'editing';
}
