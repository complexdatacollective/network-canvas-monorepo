'use client';

import type { Route } from 'next';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Surface from '@codaco/fresco-ui/layout/Surface';
import GuardedLink from '~/components/navigation/GuardedLink';
import type { InterviewsToExport } from '~/queries/interviews';
import type { ListedProtocol } from '~/queries/protocolSummary';
import type { SummaryStatisticsData } from '~/queries/summaryStatistics';

const messages = defineMessages({
  protocols: {
    id: 'fresco.SummaryStatistics.SummaryStatistics.protocols',
    defaultMessage: 'Protocols',
    description:
      'Label of the number of protocols on the first page of the dashboard. It is a link to the Protocols page.',
  },
  live: {
    id: 'fresco.SummaryStatistics.live',
    defaultMessage: '{count, plural, other {# live}}',
    description:
      'Beside the number of protocols on the first page of the dashboard: how many of them participants can use now. count is that number.',
  },
  participants: {
    id: 'fresco.SummaryStatistics.SummaryStatistics.participants',
    defaultMessage: 'Participants',
    description:
      'Label of the number of study participants on the first page of the dashboard. It is a link to the Participants page.',
  },
  notStarted: {
    id: 'fresco.SummaryStatistics.notStarted',
    defaultMessage:
      '{count, plural, one {# has not started} other {# have not started}}',
    description:
      'Beside the number of participants on the first page of the dashboard: how many of them have not started an interview. count is that number.',
  },
  interviews: {
    id: 'fresco.SummaryStatistics.SummaryStatistics.interviews',
    defaultMessage: 'Interviews',
    description:
      'Label of the number of interviews on the first page of the dashboard. It is a link to the Interviews page.',
  },
  inProgress: {
    id: 'fresco.SummaryStatistics.inProgress',
    defaultMessage: '{count, plural, other {# in progress}}',
    description:
      'Beside the number of interviews on the first page of the dashboard: how many of them were started and are not completed. count is that number.',
  },
  completed: {
    id: 'fresco.SummaryStatistics.completed',
    defaultMessage: 'Completed interviews',
    description:
      'Label of the number of completed interviews on the first page of the dashboard. It is a link to the list of these interviews.',
  },
  notExported: {
    id: 'fresco.SummaryStatistics.notExported',
    defaultMessage: '{count, plural, other {# not exported}}',
    description:
      'Beside the number of completed interviews on the first page of the dashboard: how many of them have not been exported. Test interviews are not counted. count is that number.',
  },
});

/** The numbers at the top of the first page of the dashboard. */
export default function SummaryStatistics({
  protocols,
  interviewsToExport,
  statistics,
}: Readonly<{
  protocols: readonly ListedProtocol[];
  interviewsToExport: readonly InterviewsToExport[];
  statistics: SummaryStatisticsData;
}>) {
  const intl = useAppIntl();
  const { interviewCount, completedCount, participantCount, notStartedCount } =
    statistics;
  const items: {
    href: Route;
    label: keyof typeof messages;
    value: number;
    detail: keyof typeof messages;
    count: number;
  }[] = [
    {
      href: '/dashboard/protocols',
      label: 'protocols',
      value: protocols.length,
      detail: 'live',
      count: protocols.filter(({ live }) => live !== null).length,
    },
    {
      href: '/dashboard/participants',
      label: 'participants',
      value: participantCount,
      detail: 'notStarted',
      count: notStartedCount,
    },
    {
      href: '/dashboard/interviews',
      label: 'interviews',
      value: interviewCount,
      detail: 'inProgress',
      count: interviewCount - completedCount,
    },
    {
      href: '/dashboard/interviews?iv_progress=100..100',
      label: 'completed',
      value: completedCount,
      detail: 'notExported',
      count: interviewsToExport.reduce((sum, { count }) => sum + count, 0),
    },
  ];

  return (
    <div className="@container mx-auto w-full max-w-6xl">
      <Surface noContainer maxWidth="none" spacing="none" shadow="sm">
        <dl className="bg-outline grid grid-cols-2 gap-px @min-[48rem]:grid-cols-4">
          {items.map(({ href, label, value, detail, count }) => (
            <div key={label} className="bg-surface relative px-5 py-4">
              <dt className="text-sm">
                <GuardedLink
                  href={href}
                  className="focusable rounded-xs after:absolute after:inset-0 hover:underline"
                >
                  {intl.formatMessage(messages[label])}
                </GuardedLink>
              </dt>
              <dd className="flex flex-col gap-x-3 @min-[66rem]:flex-row @min-[66rem]:items-baseline">
                <span className="font-heading text-3xl font-extrabold tabular-nums">
                  {intl.formatNumber(value)}
                </span>
                {count > 0 && (
                  <span className="text-text/75 text-sm">
                    {intl.formatMessage(messages[detail], { count })}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </Surface>
    </div>
  );
}
