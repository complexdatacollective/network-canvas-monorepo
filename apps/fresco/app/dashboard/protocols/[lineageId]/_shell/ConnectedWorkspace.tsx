'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useLayoutEffect,
  useReducer,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import UpgradeDialog from '~/app/dashboard/protocols/_components/upgrade/UpgradeDialog';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { protocolPath } from '~/lib/protocol-editing/paths';
import { findVersion } from '~/lib/protocol-editing/versionOfSource';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import PublishDialog from '../_versions/PublishDialog';
import { useEditFromVersion } from '../_versions/useEditFromVersion';
import { connectProtocolClient } from './connectProtocolClient';
import ProtocolLoading from './ProtocolLoading';
import ProtocolWorkspace from './ProtocolWorkspace';
import { placeOf } from './sections';
import { useProtocolDialog } from './useProtocolDialog';
import WorkspaceNotices from './WorkspaceNotices';

type WorkspaceProps = Readonly<{
  summary: ProtocolSummary;
  source: SourceId;
  children: ReactNode;
}>;

type ConnectedWorkspaceProps = WorkspaceProps &
  Readonly<{
    /** The person who is signed in. */
    userId: string;
  }>;

/** The open version, and whether it must be upgraded before it can be edited. */
const openVersion = ({ versions }: ProtocolSummary, source: SourceId) => {
  const version = findVersion(versions, source);
  return {
    version,
    isOlder:
      version !== undefined && version.schemaVersion < CURRENT_SCHEMA_VERSION,
  };
};

/**
 * The workspace with one client, which lasts as long as the page and its draft.
 *
 * Next keeps a page that was left, and shows it again with its state. A draft
 * can be discarded and made anew in between, so the page then begins again.
 */
export default function ConnectedWorkspace(props: ConnectedWorkspaceProps) {
  const [opening, openAgain] = useReducer((count: number) => count + 1, 0);
  return <Connection key={opening} {...props} onEnded={openAgain} />;
}

function Connection({
  userId,
  summary,
  source,
  children,
  onEnded,
}: ConnectedWorkspaceProps &
  Readonly<{
    /** Called when the page is shown again and its draft is gone. */
    onEnded: () => void;
  }>) {
  const router = useGuardedRouter();
  const nextRouter = useRouter();
  const intl = useAppIntl();
  const address = `${usePathname()}?${useSearchParams().toString()}`;
  const [connection] = useState(() =>
    connectProtocolClient({
      userId,
      summary,
      source,
      router,
      // The page after the draft may have been read before the lease was free.
      onReleased: () => nextRouter.refresh(),
      intl,
    }),
  );

  // Before the browser paints, so that the earlier draft is not seen again.
  useLayoutEffect(() => {
    if (connection.hasEnded()) onEnded();
  }, [connection, onEnded]);
  useEffect(() => connection.connect(), [connection]);
  useLayoutEffect(() => connection.setIntl(intl), [connection, intl]);
  useLayoutEffect(() => connection.moved(address), [connection, address]);

  return (
    <>
      <WorkspaceNotices
        signedOut={connection.signedOut}
        lost={connection.lost}
      />
      <Suspense fallback={<ProtocolLoading />}>
        <LoadedWorkspace
          loaded={connection.loaded}
          summary={summary}
          source={source}
          client={connection.client}
        >
          {children}
        </LoadedWorkspace>
      </Suspense>
      <UpgradeOfVersion summary={summary} source={source} />
    </>
  );
}

function LoadedWorkspace({
  loaded,
  children,
  ...workspace
}: WorkspaceProps &
  Readonly<{ loaded: Promise<void>; client: ProtocolEditingClient }>) {
  use(loaded);
  const { summary, source, client } = workspace;
  const [dialog, setDialog] = useProtocolDialog();
  const { version, isOlder } = openVersion(summary, source);
  const { editFromVersion, isStarting } = useEditFromVersion({
    client,
    lineageId: summary.lineageId,
  });
  const onEditFromVersion = () => {
    if (isOlder) void setDialog('upgrade');
    else if (version) void editFromVersion(version);
  };
  const canEditFrom = isOlder ? summary.draft === null : version !== undefined;
  const { isStageOpen } = placeOf(usePathname());

  return (
    <ProtocolWorkspace
      {...workspace}
      onPublish={() => void setDialog('publish')}
      onEditFromVersion={canEditFrom ? onEditFromVersion : undefined}
      isStartingEdit={isStarting}
    >
      {children}
      {source === 'draft' && (
        <PublishDialog
          open={dialog === 'publish' && !isStageOpen}
          onOpenChange={(open) => void setDialog(open ? 'publish' : null)}
        />
      )}
    </ProtocolWorkspace>
  );
}

function UpgradeOfVersion({
  summary,
  source,
}: Pick<WorkspaceProps, 'summary' | 'source'>) {
  const router = useRouter();
  const [dialog, setDialog] = useProtocolDialog();
  const { lineageId, name, draft } = summary;
  const { version, isOlder } = openVersion(summary, source);
  // Rendered also when there is a draft, which an import in the dialog can make.
  if (!version || !isOlder) return null;

  return (
    <UpgradeDialog
      lineageId={lineageId}
      name={name}
      fromVersion={version}
      open={draft === null && dialog === 'upgrade'}
      onOpenChange={(open) => void setDialog(open ? 'upgrade' : null)}
      // The address of the dialog would lead to this draft again.
      onCreated={() =>
        router.replace(protocolPath(lineageId, 'draft', { page: 'stages' }))
      }
    />
  );
}
