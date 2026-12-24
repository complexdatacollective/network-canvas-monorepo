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
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import type {
  ProtocolSummary,
  SourceId,
} from '~/lib/protocol-editing/viewModels';

import { connectProtocolClient } from './connectProtocolClient';
import ProtocolLoading from './ProtocolLoading';
import ProtocolWorkspace from './ProtocolWorkspace';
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
  return <ProtocolWorkspace {...workspace}>{children}</ProtocolWorkspace>;
}
