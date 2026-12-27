'use client';

import { usePathname } from 'next/navigation';
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

import { ButtonSizeByContainer } from '@codaco/fresco-ui/ContainerButtonSize';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { EditorHostProvider } from '@codaco/protocol-builder/host/EditorHostProvider';
import { readStored, writeStored } from '~/lib/protocol-editing/browserStore';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { isDraftGone } from '~/lib/protocol-editing/leaseAccess';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { useIssues } from '../_issues/useIssues';
import { ReviewSessionProvider } from '../_review/ReviewSessionProvider';
import EditRequestDialog from '../_together/EditRequestDialog';
import ProtocolDeleted from '../_together/ProtocolDeleted';
import BottomBar from './BottomBar';
import IssueNews from './IssueNews';
import { PageSlotsProvider } from './PageSlots';
import { ProtocolContextProvider } from './ProtocolContext';
import ProtocolEditorProviders from './ProtocolEditorProviders';
import ProtocolMenuDrawer from './ProtocolMenuDrawer';
import ProtocolSidebar from './ProtocolSidebar';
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

/** The menu and the bottom bar around every page of one protocol. */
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

/** Whether the menu beside the page is collapsed in this browser. */
const MENU_COLLAPSED = 'fresco:protocol-menu-collapsed';

function Layout({
  children,
  ...actions
}: Pick<
  ProtocolWorkspaceProps,
  'onPublish' | 'onEditFromVersion' | 'isStartingEdit' | 'children'
>) {
  const [isMenuOpen, setIsMenuOpen] = useState(
    () => readStored(MENU_COLLAPSED) !== true,
  );
  const issues = useIssues();
  const sectionsWithIssues = useMemo(
    () =>
      new Set(
        issues.flatMap(({ place }) =>
          place === null ? [] : [sectionOf(place)],
        ),
      ),
    [issues],
  );

  return (
    <div
      data-protocol-workspace
      className={cx(
        'max-laptop:[--menu-expanded:16rem] tablet-landscape:mx-(--menu-start) tablet-landscape:mt-2 tablet-landscape:mb-4 tablet-landscape:min-h-0 tablet-landscape:overflow-clip tablet-landscape:rounded tablet-landscape:border-2 tablet-landscape:border-text/20 tablet-landscape:shadow-lg flex min-w-0 flex-1 flex-col [--menu-expanded:18rem] [--menu-start:1rem] print:m-0 print:block print:overflow-visible print:border-0 print:shadow-none',
        isMenuOpen ? '[--menu:var(--menu-expanded)]' : '[--menu:3.8125rem]',
      )}
    >
      <div className="tablet-landscape:min-h-0 tablet-landscape:flex-row flex min-w-0 flex-1 flex-col print:block">
        <ProtocolMenuDrawer sectionsWithIssues={sectionsWithIssues} />
        <ProtocolSidebar
          isOpen={isMenuOpen}
          onOpenChange={(isOpen) => {
            setIsMenuOpen(isOpen);
            writeStored(MENU_COLLAPSED, !isOpen);
          }}
          sectionsWithIssues={sectionsWithIssues}
        />
        <div
          data-testid="protocol-page"
          className="tablet-landscape:min-h-0 tablet-landscape:overflow-y-auto flex min-w-0 flex-1 flex-col print:block print:overflow-visible"
        >
          {children}
        </div>
      </div>
      <BottomBar {...actions} />
      <EditRequestDialog />
      <IssueNews count={issues.length} />
    </div>
  );
}
