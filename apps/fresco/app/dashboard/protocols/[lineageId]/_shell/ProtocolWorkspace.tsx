'use client';

import {
  type ReactNode,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';

import { Pattern } from '@codaco/art';
import { ButtonSizeByContainer } from '@codaco/fresco-ui/ContainerButtonSize';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import type {
  Issue,
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { ReviewSessionProvider } from '../_review/ReviewSessionProvider';
import FloatingToolbars from './FloatingToolbars';
import IssueNews from './IssueNews';
import IssuesButton from './IssuesButton';
import { PageSlotsProvider } from './PageSlots';
import PreviewButton from './PreviewButton';
import PrimaryAction from './PrimaryAction';
import { ProtocolContextProvider } from './ProtocolContext';
import ProtocolEditorProviders from './ProtocolEditorProviders';
import ProtocolMenu from './ProtocolMenu';
import ProtocolMenuDrawer from './ProtocolMenuDrawer';
import { sectionOf } from './sections';
import { useSaveCheck } from './useSaveCheck';

type ProtocolWorkspaceProps = Readonly<{
  summary: ProtocolSummary;
  source: SourceId;
  client: ProtocolEditingClient;
  /** The issues of the draft. A published version has none. */
  issues?: readonly Issue[];
  onPublish?: () => void;
  onEditFromVersion?: () => void;
  children: ReactNode;
}>;

/** The menu and the toolbars around every page of one protocol. */
export default function ProtocolWorkspace(props: ProtocolWorkspaceProps) {
  return (
    <ProtocolEditorProviders>
      <Workspace {...props} />
    </ProtocolEditorProviders>
  );
}

const noIssues: readonly Issue[] = [];

/** Editing begins with the page and ends when the person leaves it. */
const useEditingSession = (
  { lease }: ProtocolEditingClient,
  source: SourceId,
  isEditing: boolean,
) => {
  useEffect(() => {
    if (source !== 'draft') return undefined;
    lease.acquire();
    return () => lease.release();
  }, [lease, source]);

  useEffect(() => {
    if (!isEditing) return undefined;
    const report = () => lease.reportActivity();
    document.addEventListener('keydown', report, { capture: true });
    document.addEventListener('pointerdown', report, { capture: true });
    return () => {
      document.removeEventListener('keydown', report, { capture: true });
      document.removeEventListener('pointerdown', report, { capture: true });
    };
  }, [lease, isEditing]);
};

function Workspace({
  summary,
  source,
  client,
  issues = noIssues,
  onPublish,
  onEditFromVersion,
  children,
}: ProtocolWorkspaceProps) {
  const { subscribe, getSnapshot } = client.lease;
  const lease = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  // The draft has another host after each change of the lease.
  const host = client.host(source);
  const draftIssues = source === 'draft' ? issues : noIssues;
  const sectionsWithIssues = useMemo(
    () =>
      new Set(
        draftIssues.flatMap(({ place }) =>
          place === null ? [] : [sectionOf(place)],
        ),
      ),
    [draftIssues],
  );
  useEditingSession(
    client,
    source,
    source === 'draft' && lease.status === 'editing',
  );
  useSaveCheck(client);

  const menu = {
    sectionsWithIssues,
    issues: <IssuesButton issues={draftIssues} />,
    preview: <PreviewButton />,
    primaryAction: (
      <PrimaryAction
        onPublish={onPublish}
        onEditFromVersion={onEditFromVersion}
      />
    ),
  };

  return (
    <ButtonSizeByContainer>
      <EditorHostProvider host={host}>
        <ProtocolContextProvider
          summary={summary}
          source={source}
          client={client}
          lease={lease}
        >
          <PageSlotsProvider>
            <ReviewSessionProvider>
              <div
                data-protocol-workspace
                className="max-laptop:[--menu:16rem] tablet-landscape:[--protocol-covered-top:var(--top-bar-height)] flex min-w-0 flex-1 flex-col [--menu-start:1rem] [--menu:18rem] [--protocol-covered-bottom:5rem] [--protocol-covered-top:calc(var(--top-bar-height)+4rem)]"
              >
                <ProtocolMenuDrawer {...menu} />
                <aside
                  id="protocol-menu"
                  tabIndex={-1}
                  aria-label={summary.name}
                  className="max-tablet-landscape:hidden fixed inset-s-(--menu-start) top-[calc(var(--top-bar-height)+0.5rem)] bottom-4 z-40 flex w-(--menu) flex-col focus:outline-none print:hidden"
                >
                  <Surface
                    noContainer
                    maxWidth="none"
                    spacing="none"
                    shadow="sm"
                    className="flex h-full flex-col overflow-clip rounded"
                  >
                    <div
                      aria-hidden
                      className="relative h-14 shrink-0 overflow-clip [@media(max-height:800px)]:h-4"
                    >
                      <Pattern
                        seed={summary.name}
                        className="absolute inset-0 size-full"
                      />
                    </div>
                    <ProtocolMenu {...menu} />
                  </Surface>
                </aside>
                <div className="tablet-landscape:ps-[calc(var(--menu-start)+var(--menu))] flex min-w-0 flex-1 flex-col print:p-0">
                  {children}
                </div>
                <FloatingToolbars />
                <IssueNews count={draftIssues.length} />
              </div>
            </ReviewSessionProvider>
          </PageSlotsProvider>
        </ProtocolContextProvider>
      </EditorHostProvider>
    </ButtonSizeByContainer>
  );
}
