import { type ReactNode, useMemo, useState, useSyncExternalStore } from 'react';
import { useSelector, useStore } from 'react-redux';
import { useLocation } from 'wouter';

import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import { useNestedDraftRegistry } from '@codaco/protocol-builder/stagePage/nestedDrafts';
import { useNestedDraft } from '~/components/DialogForm/nestedDraftRegistry';
import type { RootState } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

import { createArchitectEditorHost } from './architectEditorHost.ts';
import { useArchitectClient } from './useArchitectClient.ts';
import { useOtherTabName } from './useOtherTabName.ts';

type ProviderProps = Readonly<{ children: ReactNode }>;

/**
 * Reports the open editors of the shared pages to Architect's own registry,
 * which its guards for Back, a refresh, Undo and another tab ask.
 */
const SharedNestedDrafts = () => {
  const registry = useNestedDraftRegistry();
  const open = useSyncExternalStore(registry.subscribe, registry.hasOpen);
  useNestedDraft(open, registry.hasDirty);
  return null;
};

const OpenProtocolHost = ({ children }: ProviderProps) => {
  const store = useStore<RootState>();
  const { adapter } = useArchitectClient(store, useOtherTabName());
  const [, navigate] = useLocation();
  const host = useMemo(
    () => createArchitectEditorHost({ store, adapter, navigate }),
    [store, adapter, navigate],
  );
  return (
    <EditorHostProvider host={host}>
      <SharedNestedDrafts />
      {children}
    </EditorHostProvider>
  );
};

/**
 * The editor's host for the pages of the open protocol. A page that is shown
 * before a protocol is open has no host, and one whose protocol closes keeps
 * the host that it had, so that its content is not mounted again on the way out.
 */
export function ArchitectEditorHostProvider({ children }: ProviderProps) {
  const open = useSelector((state: RootState) => getProtocol(state) !== null);
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return opened || open ? (
    <OpenProtocolHost>{children}</OpenProtocolHost>
  ) : (
    children
  );
}
