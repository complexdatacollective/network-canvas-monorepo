import type { ComponentProps } from 'react';

import DashboardScrollArea from '~/app/dashboard/_components/DashboardScrollArea';
import TopBar from '~/app/dashboard/_components/navigation/TopBar';
import { LeaveGuardProvider } from '~/components/navigation/LeaveGuard';

import { studySummary } from '../__tests__/summaries';
import ProtocolWorkspace from '../ProtocolWorkspace';

/** The editor of a protocol inside the dashboard, for stories. */
export default function WorkspaceStoryFrame({
  summary = studySummary,
  ...props
}: Pick<
  ComponentProps<typeof ProtocolWorkspace>,
  'source' | 'client' | 'children'
> &
  Partial<Pick<ComponentProps<typeof ProtocolWorkspace>, 'summary'>>) {
  return (
    <LeaveGuardProvider>
      <DashboardScrollArea>
        <TopBar />
        <ProtocolWorkspace
          summary={summary}
          onPublish={() => undefined}
          onEditFromVersion={() => undefined}
          {...props}
        />
      </DashboardScrollArea>
    </LeaveGuardProvider>
  );
}
