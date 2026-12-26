'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import TimeAgo from '@codaco/fresco-ui/TimeAgo';
import GuardedLink from '~/components/navigation/GuardedLink';
import { formatActivityDetails } from '~/i18n/activityDetails';
import type { Events } from '~/lib/db/generated/client';

import ExportActivityFeed from './ActivityFeed/ExportActivityFeed';
import DashboardSection from './DashboardSection';

const messages = defineMessages({
  title: {
    id: 'fresco.LatestActivity.title',
    defaultMessage: 'Recent activity',
    description:
      'Heading on the first page of the dashboard, above the latest changes to protocols, participants, interviews and settings.',
  },
  none: {
    id: 'fresco.LatestActivity.none',
    defaultMessage: 'There is no activity yet.',
    description:
      'Shown on the first page of the dashboard in place of the latest changes when nothing has happened in Fresco.',
  },
  viewAll: {
    id: 'fresco.LatestActivity.viewAll',
    defaultMessage: 'View all activity',
    description:
      'Link below the latest changes on the dashboard. It opens the page with every change.',
  },
});

/** The latest entries of the activity feed. */
export default function LatestActivity({
  events,
}: Readonly<{ events: readonly Events[] }>) {
  const intl = useAppIntl();
  return (
    <DashboardSection
      title={intl.formatMessage(messages.title)}
      footer={
        <>
          <Button asChild size="sm">
            <GuardedLink href="/dashboard/activity">
              {intl.formatMessage(messages.viewAll)}
            </GuardedLink>
          </Button>
          <ExportActivityFeed />
        </>
      }
    >
      {events.length === 0 && (
        <li className="px-5 py-4">{intl.formatMessage(messages.none)}</li>
      )}
      {events.map((event) => (
        <li key={event.id} className="px-5 py-4">
          <p className="wrap-anywhere">{formatActivityDetails(intl, event)}</p>
          <TimeAgo
            date={event.timestamp}
            className="text-text/75 text-start text-sm"
          />
        </li>
      ))}
    </DashboardSection>
  );
}
