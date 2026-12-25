'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import {
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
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

type ConnectedWorkspaceProps = Readonly<{
  summary: ProtocolSummary;
  source: SourceId;
  children: ReactNode;
}>;

/** The workspace with one client, which lasts as long as the page. */
export default function ConnectedWorkspace({
  summary,
  source,
  children,
}: ConnectedWorkspaceProps) {
  const router = useGuardedRouter();
  const intl = useAppIntl();
  const address = `${usePathname()}?${useSearchParams().toString()}`;
  const [connection] = useState(() =>
    connectProtocolClient({ summary, source, router, intl }),
  );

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
    </>
  );
}

function LoadedWorkspace({
  loaded,
  children,
  ...workspace
}: ConnectedWorkspaceProps &
  Readonly<{ loaded: Promise<void>; client: ProtocolEditingClient }>) {
  use(loaded);
  const { summary, source, client } = workspace;
  const [dialog, setDialog] = useProtocolDialog();
  const editFromVersion = useEditFromVersion({
    client,
    lineageId: summary.lineageId,
  });
  const version = summary.versions.find(
    ({ versionNumber }) => source === `v${versionNumber}`,
  );
  const canEditFrom =
    version !== undefined && version.schemaVersion >= CURRENT_SCHEMA_VERSION;
  const { isStageOpen } = placeOf(usePathname());

  return (
    <ProtocolWorkspace
      {...workspace}
      onPublish={() => void setDialog('publish')}
      onEditFromVersion={
        canEditFrom ? () => void editFromVersion(version) : undefined
      }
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
