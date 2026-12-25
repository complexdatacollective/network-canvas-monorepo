'use client';

import { usePathname } from 'next/navigation';
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';

import { Pattern } from '@codaco/art';
import { ButtonSizeByContainer } from '@codaco/fresco-ui/ContainerButtonSize';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import { useWideLayout } from '@codaco/protocol-builder/stagePage/useWideLayout';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { isDraftGone } from '~/lib/protocol-editing/leaseAccess';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import IssuesPopover from '../_issues/IssuesPopover';
import { useIssues } from '../_issues/useIssues';
import { ReviewSessionProvider } from '../_review/ReviewSessionProvider';
import EditRequestDialog from '../_together/EditRequestDialog';
import ProtocolDeleted from '../_together/ProtocolDeleted';
import AllProtocolsLink from './AllProtocolsLink';
import FloatingToolbars from './FloatingToolbars';
import IssueNews from './IssueNews';
import { PageSlotsProvider } from './PageSlots';
import PreviewButton from './PreviewButton';
import PrimaryAction from './PrimaryAction';
import { ProtocolContextProvider, useProtocol } from './ProtocolContext';
import ProtocolEditorProviders from './ProtocolEditorProviders';
import ProtocolMenu from './ProtocolMenu';
import ProtocolMenuDrawer from './ProtocolMenuDrawer';
import { placeOf, type Section, sectionOf } from './sections';
import { useProtocolDialog } from './useProtocolDialog';
import { useSaveCheck } from './useSaveCheck';

type ProtocolWorkspaceProps = Readonly<{
  summary: ProtocolSummary;
  source: SourceId;
  client: ProtocolEditingClient;
  onPublish?: () => void;
  onEditFromVersion?: () => void;
  /** Whether `onEditFromVersion` is running. */
  isStartingEdit?: boolean;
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

const readingSections = new Set<Section | null>([null, 'overview', 'summary']);

/**
 * Editing begins with the first page of the draft that can change it, and ends
 * when the person leaves the draft. The pages that only show the draft leave it
 * free for others.
 */
const useEditingSession = (
  { lease }: ProtocolEditingClient,
  source: SourceId,
  isEditing: boolean,
) => {
  const { section } = placeOf(usePathname());
  const [dialog] = useProtocolDialog();
  const canChange =
    source === 'draft' &&
    (dialog === 'publish' || !readingSections.has(section));

  // Before the browser paints, so that the draft is not shown as free first.
  useLayoutEffect(() => {
    if (canChange) lease.acquire();
    else lease.watch();
  }, [lease, canChange]);
  useLayoutEffect(() => {
    if (source !== 'draft') return undefined;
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
  children,
  ...actions
}: ProtocolWorkspaceProps) {
  const { subscribe, getSnapshot } = client.lease;
  const lease = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const host = client.host(source);
  useEditingSession(
    client,
    source,
    source === 'draft' && lease.status === 'editing',
  );
  useSaveCheck(client);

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
            {isDraftGone(lease) ? (
              <ProtocolDeleted />
            ) : (
              <ReviewSessionProvider>
                <Layout {...actions}>{children}</Layout>
              </ReviewSessionProvider>
            )}
          </PageSlotsProvider>
        </ProtocolContextProvider>
      </EditorHostProvider>
    </ButtonSizeByContainer>
  );
}

function Layout({
  onPublish,
  onEditFromVersion,
  isStartingEdit,
  children,
}: Pick<
  ProtocolWorkspaceProps,
  'onPublish' | 'onEditFromVersion' | 'isStartingEdit' | 'children'
>) {
  const { summary } = useProtocol();
  const issues = useIssues();
  const isWide = useWideLayout();
  const sectionsWithIssues = useMemo(
    () =>
      new Set(
        issues.flatMap(({ place }) =>
          place === null ? [] : [sectionOf(place)],
        ),
      ),
    [issues],
  );
  const menu = {
    sectionsWithIssues,
    preview: <PreviewButton />,
    primaryAction: (
      <PrimaryAction
        onPublish={onPublish}
        onEditFromVersion={onEditFromVersion}
        isStartingEdit={isStartingEdit}
      />
    ),
  };

  return (
    <div
      data-protocol-workspace
      className="max-laptop:[--menu:16rem] tablet-landscape:[--protocol-covered-top:var(--top-bar-height)] flex min-w-0 flex-1 flex-col [--menu-start:1rem] [--menu:18rem] [--protocol-covered-bottom:5rem] [--protocol-covered-top:calc(var(--top-bar-height)+4rem)]"
    >
      <ProtocolMenuDrawer
        {...menu}
        issues={isWide ? null : <IssuesPopover compact />}
      />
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
          <div className="relative flex h-16 shrink-0 items-center overflow-clip px-3 [@media(max-height:800px)]:h-13">
            <Pattern
              seed={summary.name}
              className="absolute inset-0 size-full"
            />
            <AllProtocolsLink className="relative" />
          </div>
          <ProtocolMenu {...menu} issues={isWide ? <IssuesPopover /> : null} />
        </Surface>
      </aside>
      <div className="tablet-landscape:ps-[calc(var(--menu-start)+var(--menu))] flex min-w-0 flex-1 flex-col print:p-0">
        {children}
      </div>
      <FloatingToolbars />
      <EditRequestDialog />
      <IssueNews count={issues.length} />
    </div>
  );
}
