import { ArrowLeft } from 'lucide-react';
import { type SearchParams } from 'nuqs/server';
import { Suspense } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { Button } from '@codaco/fresco-ui/Button';
import { DataTableSkeleton } from '@codaco/fresco-ui/DataTable/DataTableSkeleton';
import ResponsiveContainer from '@codaco/fresco-ui/layout/ResponsiveContainer';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import DashboardMain from '~/app/dashboard/_components/DashboardMain';
import GuardedLink from '~/components/navigation/GuardedLink';
import { getServerIntl } from '~/i18n/server';
import { requirePageAuth } from '~/lib/auth/guards';
import { fetchActivities } from '~/queries/activityFeed';
import { requireAppNotExpired } from '~/queries/appSettings';

import ActivityFeed from '../_components/ActivityFeed/ActivityFeed';
import { searchParamsCache } from '../_components/ActivityFeed/SearchParams';

const messages = defineMessages({
  title: {
    id: 'fresco.activity.page.title',
    defaultMessage: 'Recent activity',
    description:
      'Heading of the page of the dashboard that lists every change that was made in Fresco.',
  },
  lead: {
    id: 'fresco.activity.page.lead',
    defaultMessage:
      'Changes to protocols, participants, interviews and settings.',
    description:
      'Introduction below the heading of the page that lists every change that was made in Fresco.',
  },
  back: {
    id: 'fresco.activity.page.back',
    defaultMessage: 'Back to the dashboard',
    description:
      'Link on the page with all activity that leads to the first page of the dashboard.',
  },
});

export default async function ActivityPage({
  searchParams,
}: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const intl = await getServerIntl();
  return (
    <DashboardMain>
      <PageHeader
        className="mx-auto w-full max-w-6xl"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={intl.formatMessage(messages.lead)}
        actions={
          <Button
            asChild
            size="sm"
            icon={<ArrowLeft aria-hidden className="rtl:-scale-x-100" />}
          >
            <GuardedLink href="/dashboard">
              {intl.formatMessage(messages.back)}
            </GuardedLink>
          </Button>
        }
      />
      <ResponsiveContainer maxWidth="6xl" baseSize="100%" container={false}>
        <Suspense
          fallback={
            <DataTableSkeleton columnCount={3} filterableColumnCount={1} />
          }
        >
          <AuthenticatedActivity searchParams={searchParams} />
        </Suspense>
      </ResponsiveContainer>
    </DashboardMain>
  );
}

async function AuthenticatedActivity({
  searchParams,
}: Readonly<{ searchParams: Promise<SearchParams> }>) {
  const intl = await getServerIntl();
  await requireAppNotExpired();
  await requirePageAuth();
  const params = await searchParamsCache.parse(searchParams);
  return (
    <ActivityFeed activitiesPromise={fetchActivities(params, intl.locale)} />
  );
}
