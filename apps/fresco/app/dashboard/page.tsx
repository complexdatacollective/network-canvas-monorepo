import { Suspense } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import ResponsiveContainer from '@codaco/fresco-ui/layout/ResponsiveContainer';
import { Skeleton } from '@codaco/fresco-ui/Skeleton';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import DashboardMain from '~/app/dashboard/_components/DashboardMain';
import { getServerIntl } from '~/i18n/server';
import { requirePageAuth } from '~/lib/auth/guards';
import { fetchActivities } from '~/queries/activityFeed';
import { getAppSetting, requireAppNotExpired } from '~/queries/appSettings';
import { listInterviewsToExport } from '~/queries/interviews';
import { listProtocols } from '~/queries/protocolSummary';
import { getSummaryStatistics } from '~/queries/summaryStatistics';

import type { SearchParams } from './_components/ActivityFeed/types';
import DashboardActions from './_components/DashboardActions';
import DashboardLists from './_components/DashboardLists';
import SummaryStatistics from './_components/SummaryStatistics';
import UpdateUploadThingTokenAlert from './_components/UpdateUploadThingTokenAlert';
import AnonymousRecruitmentWarning from './protocols/_components/AnonymousRecruitmentWarning';

const messages = defineMessages({
  dashboard: {
    id: 'fresco.page.dashboard',
    defaultMessage: 'Dashboard',
    description:
      'Heading of the dashboard home page that the researcher sees after signing in.',
  },
  lead: {
    id: 'fresco.dashboard.page.lead',
    defaultMessage:
      'Interview progress and recent changes across your protocols.',
    description:
      'Introduction below the heading of the first page of the dashboard.',
  },
});

const LATEST_ACTIVITY: SearchParams = {
  page: 1,
  perPage: 5,
  sort: 'none',
  sortField: 'timestamp',
  q: null,
  type: null,
};

export default async function Home() {
  const intl = await getServerIntl();

  return (
    <DashboardMain>
      <PageHeader
        className="mx-auto w-full max-w-6xl"
        headerText={intl.formatMessage(messages.dashboard)}
        subHeaderText={intl.formatMessage(messages.lead)}
        actions={<DashboardActions />}
        data-testid="dashboard-page-header"
      />
      <Suspense fallback={<DashboardContentSkeleton />}>
        <DashboardContent />
      </Suspense>
    </DashboardMain>
  );
}

const DashboardContentSkeleton = () => (
  <ResponsiveContainer maxWidth="6xl" className="flex flex-col gap-10">
    <Skeleton className="h-28 w-full rounded" />
    <Skeleton className="h-96 w-full rounded" />
  </ResponsiveContainer>
);

async function DashboardContent() {
  const intl = await getServerIntl();

  await requireAppNotExpired();
  const { user } = await requirePageAuth();

  const [
    statistics,
    protocols,
    interviewsToExport,
    allowAnonymousRecruitment,
    { events },
  ] = await Promise.all([
    getSummaryStatistics(),
    listProtocols(),
    listInterviewsToExport(),
    getAppSetting('allowAnonymousRecruitment'),
    fetchActivities(LATEST_ACTIVITY, intl.locale),
  ]);

  return (
    <>
      <Suspense fallback={null}>
        <AnonymousRecruitmentWarning />
      </Suspense>

      <Suspense fallback={null}>
        <UpdateUploadThingTokenAlert />
      </Suspense>

      <SummaryStatistics
        protocols={protocols}
        interviewsToExport={interviewsToExport}
        statistics={statistics}
      />

      <DashboardLists
        protocols={protocols}
        viewerId={user.userId}
        allowAnonymousRecruitment={allowAnonymousRecruitment}
        interviewsToExport={interviewsToExport}
        events={events}
      />
    </>
  );
}
