import { type ReactNode, useMemo, useState } from 'react';
import { useSelector, useStore } from 'react-redux';
import { useLocation } from 'wouter';

import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import type { RootState } from '~/ducks/modules/root';
import { getProtocol } from '~/selectors/protocol';

import { createArchitectEditorHost } from './architectEditorHost.ts';
import { nestedDrafts, openStage } from './editorDrafts.ts';
import { useArchitectClient } from './useArchitectClient.ts';
import { useOtherTabName } from './useOtherTabName.ts';

type ProviderProps = Readonly<{ children: ReactNode }>;

const OpenProtocolHost = ({ children }: ProviderProps) => {
  const store = useStore<RootState>();
  const { adapter } = useArchitectClient(store, useOtherTabName());
  const [, navigate] = useLocation();
  const host = useMemo(
    () => createArchitectEditorHost({ store, adapter, navigate }),
    [store, adapter, navigate],
  );
  return (
    <EditorHostProvider
      host={host}
      openStage={openStage}
      nestedDrafts={nestedDrafts}
    >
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
