import Image from 'next/image';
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
import DashboardLists from './_components/DashboardLists';
import {
  InterviewIcon,
  ProtocolIcon,
} from './_components/SummaryStatistics/Icons';
import { StatCardSkeleton } from './_components/SummaryStatistics/StatCard';
import SummaryStatistics from './_components/SummaryStatistics/SummaryStatistics';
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
  protocols: {
    id: 'fresco.page.protocols',
    defaultMessage: 'Protocols',
    description:
      'Title of the dashboard summary card that counts the protocols uploaded to this installation, shown while it loads. Protocols are interview designs.',
  },
  participants: {
    id: 'fresco.page.participants',
    defaultMessage: 'Participants',
    description:
      'Title of the dashboard summary card that counts study participants, shown while it loads.',
  },
  participantIcon: {
    id: 'fresco.page.participantIcon',
    defaultMessage: 'Participant icon',
    description:
      'Alternative text of the participant picture on the dashboard participants summary card; read only by screen readers.',
  },
  interviews: {
    id: 'fresco.page.interviews',
    defaultMessage: 'Interviews',
    description:
      'Title of the dashboard summary card that counts the interviews recorded on this installation, shown while it loads.',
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
        data-testid="dashboard-page-header"
      />
      <Suspense fallback={<DashboardContentSkeleton />}>
        <DashboardContent />
      </Suspense>
    </DashboardMain>
  );
}

async function DashboardContentSkeleton() {
  const intl = await getServerIntl();

  return (
    <>
      <ResponsiveContainer
        className="tablet-landscape:grid-cols-3 desktop:gap-6 grid grid-cols-1 gap-4"
        maxWidth="6xl"
      >
        <StatCardSkeleton
          title={intl.formatMessage(messages.protocols)}
          icon={<ProtocolIcon />}
        />
        <StatCardSkeleton
          title={intl.formatMessage(messages.participants)}
          icon={
            <Image
              src="/images/participant.svg"
              width={50}
              height={50}
              alt={intl.formatMessage(messages.participantIcon)}
              className="max-w-none"
            />
          }
        />
        <StatCardSkeleton
          title={intl.formatMessage(messages.interviews)}
          icon={<InterviewIcon />}
        />
      </ResponsiveContainer>

      <ResponsiveContainer maxWidth="6xl">
        <Skeleton className="h-96 w-full rounded" />
      </ResponsiveContainer>
    </>
  );
}

async function DashboardContent() {
  const intl = await getServerIntl();

  await requireAppNotExpired();
  const { user } = await requirePageAuth();

  const summaryPromise = getSummaryStatistics();
  const [protocols, interviewsToExport, allowAnonymousRecruitment, { events }] =
    await Promise.all([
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

      <SummaryStatistics dataPromise={summaryPromise} />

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
