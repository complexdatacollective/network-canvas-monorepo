'use client';

import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  CodebookViewContext,
  createCodebookView,
} from '@codaco/protocol-builder/codebookPage/codebookView';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import {
  createMapViewMemory,
  type MapViewMemory,
} from '@codaco/protocol-builder/stagesMap/mapViewMemory';
import {
  CURRENT_SCHEMA_VERSION,
  type CurrentProtocol,
} from '@codaco/protocol-validation';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { findVersion } from '~/lib/protocol-editing/versionOfSource';
import type {
  LeaseView,
  ProtocolSummary,
  SourceId,
  VersionSummary,
} from '~/lib/protocol-editing/viewModels';

const messages = defineMessages({
  connecting: {
    id: 'fresco.ProtocolContext.connecting',
    defaultMessage: 'The draft is still opening.',
    description:
      'Reason why the draft of a protocol cannot be edited yet: the page has just opened and Fresco is checking whether another person is editing.',
  },
  following: {
    id: 'fresco.ProtocolContext.following',
    defaultMessage: '{username} is editing, so you can only view the draft.',
    description:
      'Reason why the draft of a protocol cannot be edited: another person is editing it. username is the full user name of that person.',
  },
  otherTab: {
    id: 'fresco.ProtocolContext.otherTab',
    defaultMessage:
      'You are editing in another tab or window, so you can only view the draft here.',
    description:
      'Reason why the draft of a protocol cannot be edited: the same person is editing it in another tab or window of the browser.',
  },
  free: {
    id: 'fresco.ProtocolContext.free',
    defaultMessage: 'Nobody is editing the draft. Start editing to change it.',
    description:
      'Reason why the draft of a protocol cannot be edited: the person has stopped editing, for example after a long time without activity. A button named “Start editing” is at the bottom of the page.',
  },
  deleted: {
    id: 'fresco.ProtocolContext.deleted',
    defaultMessage: 'This protocol was deleted.',
    description:
      'Reason why the draft of a protocol cannot be edited: a person has deleted the protocol while it was open.',
  },
  discarded: {
    id: 'fresco.ProtocolContext.discarded',
    defaultMessage: 'The draft was discarded.',
    description:
      'Reason why the draft of a protocol cannot be edited: a person has discarded the draft while it was open. The published versions of the protocol still exist.',
  },
  version: {
    id: 'fresco.ProtocolContext.version',
    defaultMessage: 'A published version cannot be changed.',
    description:
      'Reason why a published version of a protocol cannot be edited.',
  },
});

type ProtocolContextValue = Readonly<{
  summary: ProtocolSummary;
  source: SourceId;
  /** The published version that is shown, or null for the draft. */
  version: VersionSummary | null;
  lease: LeaseView;
  readOnly: boolean;
  /** A sentence that says why, or null when the draft can be edited. */
  readOnlyReason: string | null;
  client: ProtocolEditingClient;
  /** Null for a version that is stored in an older schema. */
  protocol: CurrentProtocol | null;
  /** Where the map of the stages was when it was last open. */
  mapView: MapViewMemory;
}>;

const ProtocolContext = createContext<ProtocolContextValue | null>(null);

const useReason = (lease: LeaseView, source: SourceId): string | null => {
  const intl = useAppIntl();
  if (source !== 'draft') return intl.formatMessage(messages.version);
  switch (lease.status) {
    case 'editing':
      return null;
    case 'following':
      return lease.tab === 'own-other-tab'
        ? intl.formatMessage(messages.otherTab)
        : intl.formatMessage(messages.following, {
            username: lease.editor.username,
          });
    case 'free':
      return intl.formatMessage(messages.free);
    case 'deleted':
      return intl.formatMessage(messages.deleted);
    case 'discarded':
      return intl.formatMessage(messages.discarded);
    case 'version':
      return intl.formatMessage(messages.version);
    case 'connecting':
    default:
      return intl.formatMessage(messages.connecting);
  }
};

export function ProtocolContextProvider({
  summary,
  source,
  client,
  lease,
  children,
}: Readonly<{
  summary: ProtocolSummary;
  source: SourceId;
  client: ProtocolEditingClient;
  lease: LeaseView;
  children: ReactNode;
}>) {
  const store = useEditorHost().protocol;
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  const [mapView] = useState(createMapViewMemory);
  // Kept here, so that the page is as it was left after a visit to a stage.
  const [codebookView] = useState(createCodebookView);
  const readOnlyReason = useReason(lease, source);
  const version = findVersion(summary.versions, source) ?? null;
  const isOlder =
    version !== null && version.schemaVersion < CURRENT_SCHEMA_VERSION;
  const protocol = isOlder ? null : snapshot.protocol;

  const value = useMemo(
    () => ({
      summary,
      source,
      version,
      lease,
      readOnly: readOnlyReason !== null,
      readOnlyReason,
      client,
      protocol,
      mapView,
    }),
    [
      summary,
      source,
      version,
      lease,
      readOnlyReason,
      client,
      protocol,
      mapView,
    ],
  );
  return (
    <ProtocolContext.Provider value={value}>
      <CodebookViewContext value={codebookView}>{children}</CodebookViewContext>
    </ProtocolContext.Provider>
  );
}

/** The protocol that is open, and whether this person may change it now. */
export function useProtocol(): ProtocolContextValue {
  const value = useContext(ProtocolContext);
  if (value === null) {
    throw new Error('useProtocol was used outside ProtocolWorkspace');
  }
  return value;
}
