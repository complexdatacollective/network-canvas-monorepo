import type { ComponentProps } from 'react';

import { cx } from '@codaco/fresco-ui/utils/cva';

import AttentionList from './AttentionList';
import LatestActivity from './LatestActivity';
import LiveProtocolsList from './LiveProtocolsList';

/** The lists of the first page of the dashboard, below the statistics. */
export default function DashboardLists({
  protocols,
  viewerId,
  allowAnonymousRecruitment,
  interviewsToExport,
  events,
}: ComponentProps<typeof AttentionList> &
  ComponentProps<typeof LiveProtocolsList> &
  ComponentProps<typeof LatestActivity>) {
  return (
    <div
      className={cx(
        'mx-auto grid w-full max-w-6xl grid-cols-1 items-start gap-10',
        protocols.length > 0 &&
          'laptop:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
      )}
    >
      {protocols.length > 0 && (
        <div className="flex min-w-0 flex-col gap-10">
          <AttentionList
            protocols={protocols}
            interviewsToExport={interviewsToExport}
          />
          <LiveProtocolsList
            protocols={protocols}
            viewerId={viewerId}
            allowAnonymousRecruitment={allowAnonymousRecruitment}
          />
        </div>
      )}
      <LatestActivity events={events} />
    </div>
  );
}
