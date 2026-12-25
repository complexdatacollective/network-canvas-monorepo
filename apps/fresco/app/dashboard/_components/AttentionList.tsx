'use client';

import { Download, type LucideIcon, PencilLine } from 'lucide-react';
import type { Route } from 'next';
import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';
import type { InterviewsToExport } from '~/queries/interviews';
import type { ListedProtocol } from '~/queries/protocolSummary';

import DashboardSection from './DashboardSection';

const messages = defineMessages({
  title: {
    id: 'fresco.AttentionList.title',
    defaultMessage: 'Needs your attention',
    description:
      'Heading on the first page of the dashboard, above a list of things that a researcher probably wants to do, such as exporting interviews.',
  },
  notExported: {
    id: 'fresco.AttentionList.notExported',
    defaultMessage:
      '{count, plural, one {# completed interview has not been exported} other {# completed interviews have not been exported}}',
    description:
      'Item in the list of things that need attention on the dashboard. The name of the protocol is below it. count is the number of interviews.',
  },
  versions: {
    id: 'fresco.AttentionList.versions',
    defaultMessage:
      '{name}, {count, plural, one {version} other {versions}} {versions}',
    description:
      'Below the number of interviews that have not been exported: the protocol and its versions that the interviews used. name is the name of the protocol, versions is a list of version numbers such as “2 and 3”, count is how many numbers the list has.',
  },
  viewInterviews: {
    id: 'fresco.AttentionList.viewInterviews',
    defaultMessage: 'View interviews',
    description:
      'Link beside the number of interviews that have not been exported. It opens the list of these interviews, from which they can be exported.',
  },
  viewInterviewsOf: {
    id: 'fresco.AttentionList.viewInterviewsOf',
    defaultMessage: 'View interviews: {name}',
    description:
      'Accessible name of the link “View interviews” on the dashboard. name is the name of a protocol.',
  },
  notPublished: {
    id: 'fresco.AttentionList.notPublished',
    defaultMessage: '{name} is not published',
    description:
      'Item in the list of things that need attention on the dashboard: a protocol that has only a draft. name is the name of the protocol.',
  },
  notPublishedHint: {
    id: 'fresco.AttentionList.notPublishedHint',
    defaultMessage: 'Participants cannot take part until you publish it.',
    description:
      'Explanation below the name of a protocol that is not published, on the dashboard.',
  },
  openDraft: {
    id: 'fresco.AttentionList.openDraft',
    defaultMessage: 'Open draft',
    description:
      'Link beside a protocol that is not published, on the dashboard. It opens the draft of the protocol.',
  },
  openDraftOf: {
    id: 'fresco.AttentionList.openDraftOf',
    defaultMessage: 'Open draft: {name}',
    description:
      'Accessible name of the link “Open draft” on the dashboard. name is the name of a protocol.',
  },
});

/** What a researcher probably wants to do next. Absent when there is nothing. */
export default function AttentionList({
  protocols,
  interviewsToExport,
}: Readonly<{
  protocols: readonly ListedProtocol[];
  interviewsToExport: readonly InterviewsToExport[];
}>) {
  const intl = useAppIntl();
  const unexported = interviewsToExport.flatMap((interviews) => {
    const protocol = protocols.find(
      ({ lineageId }) => lineageId === interviews.lineageId,
    );
    return protocol ? [{ ...interviews, protocol }] : [];
  });
  const unpublished = protocols.filter(({ live }) => live === null);
  if (unexported.length + unpublished.length === 0) return null;

  return (
    <DashboardSection title={intl.formatMessage(messages.title)}>
      {unexported.map(({ protocol, count, versions }) => (
        <Item
          key={protocol.lineageId}
          icon={Download}
          title={intl.formatMessage(messages.notExported, { count })}
          href={`/dashboard/interviews?iv_protocol=${encodeURIComponent(protocol.lineageId)}&iv_progress=100..100&iv_exported=false`}
          linkText={intl.formatMessage(messages.viewInterviews)}
          linkName={intl.formatMessage(messages.viewInterviewsOf, {
            name: protocol.name,
          })}
        >
          {protocol.versionCount === 1
            ? protocol.name
            : intl.formatMessage(messages.versions, {
                name: protocol.name,
                count: versions.length,
                versions: intl.formatList(
                  versions.map((version) => intl.formatNumber(version)),
                ),
              })}
        </Item>
      ))}
      {unpublished.map(({ lineageId, name }) => (
        <Item
          key={lineageId}
          icon={PencilLine}
          title={intl.formatMessage(messages.notPublished, { name })}
          href={protocolPath(lineageId, 'draft', { page: 'stages' })}
          linkText={intl.formatMessage(messages.openDraft)}
          linkName={intl.formatMessage(messages.openDraftOf, { name })}
        >
          {intl.formatMessage(messages.notPublishedHint)}
        </Item>
      ))}
    </DashboardSection>
  );
}

const Item = ({
  icon: Icon,
  title,
  href,
  linkText,
  linkName,
  children,
}: Readonly<{
  icon: LucideIcon;
  title: string;
  href: Route;
  linkText: string;
  linkName: string;
  children: ReactNode;
}>) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
    <Icon aria-hidden className="text-warning size-5 shrink-0" />
    <div className="min-w-0 flex-[1_1_14rem]">
      <p className="font-semibold wrap-anywhere">{title}</p>
      <p className="text-text/75 text-sm wrap-anywhere">{children}</p>
    </div>
    <Button asChild size="sm" aria-label={linkName}>
      <GuardedLink href={href}>{linkText}</GuardedLink>
    </Button>
  </li>
);
