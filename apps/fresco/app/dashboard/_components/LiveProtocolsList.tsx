'use client';

import { Link2 } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import ProgressBar from '@codaco/fresco-ui/ProgressBar';
import ProtocolArt from '~/app/dashboard/protocols/_components/ProtocolArt';
import StatusBadge from '~/app/dashboard/protocols/_components/status/StatusBadge';
import VersionChip from '~/app/dashboard/protocols/_components/status/VersionChip';
import { useProtocolActions } from '~/app/dashboard/protocols/_components/useProtocolActions';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolHomePath } from '~/lib/protocol-editing/paths';
import type { ListedProtocol } from '~/queries/protocolSummary';

import DashboardSection from './DashboardSection';

const messages = defineMessages({
  title: {
    id: 'fresco.LiveProtocolsList.title',
    defaultMessage: 'Live protocols',
    description:
      'Heading on the first page of the dashboard, above the list of the protocols that participants can use now.',
  },
  progress: {
    id: 'fresco.LiveProtocolsList.progress',
    defaultMessage: 'Completed interviews of {name}',
    description:
      'Accessible name of the bar that shows the percentage of the interviews of a protocol that are completed, on the dashboard. name is the name of the protocol.',
  },
  completed: {
    id: 'fresco.LiveProtocolsList.completed',
    defaultMessage: '{count, plural, other {# completed}}',
    description:
      'Beside a protocol on the dashboard: how many of its interviews are completed. count is that number.',
  },
  inProgress: {
    id: 'fresco.LiveProtocolsList.inProgress',
    defaultMessage: '{count, plural, other {# in progress}}',
    description:
      'Beside a protocol on the dashboard: how many of its interviews were started and are not completed. count is that number.',
  },
  noInterviews: {
    id: 'fresco.LiveProtocolsList.noInterviews',
    defaultMessage: 'No interviews yet',
    description:
      'Beside a protocol on the dashboard that no participant has used.',
  },
  copyLink: {
    id: 'fresco.LiveProtocolsList.copyLink',
    defaultMessage: 'Copy the participant link of {name}',
    description:
      'Accessible name of the button on the dashboard that copies the link with which participants start an interview. name is the name of the protocol.',
  },
});

type ViewerProps = Readonly<{
  viewerId: string;
  allowAnonymousRecruitment: boolean;
}>;

/** The protocols that participants can use now. Absent when there are none. */
export default function LiveProtocolsList({
  protocols,
  ...viewer
}: Readonly<{ protocols: readonly ListedProtocol[] }> & ViewerProps) {
  const intl = useAppIntl();
  const live = protocols.filter((protocol) => protocol.live !== null);
  if (live.length === 0) return null;

  return (
    <DashboardSection title={intl.formatMessage(messages.title)}>
      {live.map((protocol) => (
        <LiveProtocol
          key={protocol.lineageId}
          protocol={protocol}
          {...viewer}
        />
      ))}
    </DashboardSection>
  );
}

function LiveProtocol({
  protocol,
  viewerId,
  allowAnonymousRecruitment,
}: Readonly<{ protocol: ListedProtocol }> & ViewerProps) {
  const intl = useAppIntl();
  const { isOlderSchema, copyLink } = useProtocolActions(protocol, viewerId);
  const { lineageId, name, live, draft, interviews } = protocol;

  return (
    <li className="flex items-start gap-4 px-5 py-4">
      <ProtocolArt name={name} className="size-14" />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_14rem] flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <GuardedLink
            href={protocolHomePath(lineageId)}
            className="font-heading focusable min-w-0 rounded-xs text-lg leading-tight font-bold wrap-anywhere hover:underline"
          >
            <bdi>{name}</bdi>
          </GuardedLink>
          {live && <VersionChip version={live.versionNumber} />}
          {live && isOlderSchema && (
            <StatusBadge status="older-schema" schema={live.schemaVersion} />
          )}
          {draft?.editor && (
            <StatusBadge status="editing" person={draft.editor} />
          )}
        </div>
        <div className="flex-[1_1_12rem] text-sm">
          {interviews.total === 0 ? (
            <p className="text-text/75">
              {intl.formatMessage(messages.noInterviews)}
            </p>
          ) : (
            <>
              <ProgressBar
                orientation="horizontal"
                tone="success"
                nudge={false}
                percentProgress={Math.floor(
                  (interviews.completed / interviews.total) * 100,
                )}
                label={intl.formatMessage(messages.progress, { name })}
                className="h-2"
              />
              <p className="text-text/75 mt-1.5 flex flex-wrap gap-x-4">
                <span>
                  {intl.formatMessage(messages.completed, {
                    count: interviews.completed,
                  })}
                </span>
                {interviews.inProgress > 0 && (
                  <span>
                    {intl.formatMessage(messages.inProgress, {
                      count: interviews.inProgress,
                    })}
                  </span>
                )}
              </p>
            </>
          )}
        </div>
      </div>
      {allowAnonymousRecruitment && (
        <IconButton
          variant="text"
          size="sm"
          aria-label={intl.formatMessage(messages.copyLink, { name })}
          icon={<Link2 />}
          onClick={copyLink}
        />
      )}
    </li>
  );
}
