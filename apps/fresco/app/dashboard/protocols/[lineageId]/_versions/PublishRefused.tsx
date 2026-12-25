'use client';

import { CircleX, Info } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type {
  FrescoPlace,
  Issue,
  PublishReview,
} from '~/lib/protocol-editing/viewModels';

const messages = defineMessages({
  found: {
    id: 'fresco.PublishRefused.found',
    defaultMessage:
      '{count, plural, one {Fresco checked the draft and found # problem that prevents publishing.} other {Fresco checked the draft and found # problems that prevent publishing.}} {live, select, none {Your changes are saved in the draft.} other {Version {live} is still live, and your changes are saved in the draft.}}',
    description:
      'Shown when a draft cannot be published. count is the number of problems. live is the number of the version that new interviews use, or “none” when no version was published yet.',
  },
  blocking: {
    id: 'fresco.PublishRefused.blocking',
    defaultMessage: 'Fix these before you publish',
    description:
      'Heading of the list of problems that prevent the publication of a protocol.',
  },
  advice: {
    id: 'fresco.PublishRefused.advice',
    defaultMessage: 'You can publish without fixing this',
    description:
      'Heading of the list of advice about a protocol. It does not prevent the publication.',
  },
  open: {
    id: 'fresco.PublishRefused.open',
    defaultMessage: 'Open',
    description:
      'Button beside a problem of a protocol that opens the page where the problem can be corrected.',
  },
});

/** Problems of the draft, each with the page where it can be corrected. */
export function IssueGroup({
  severity,
  issues,
  onOpen,
}: Readonly<{
  severity: Issue['severity'];
  issues: readonly Issue[];
  onOpen: (place: FrescoPlace) => void;
}>) {
  const intl = useAppIntl();
  const shown = issues.filter((issue) => issue.severity === severity);
  if (shown.length === 0) return null;
  const isBlocking = severity === 'blocks-publishing';
  const Icon = isBlocking ? CircleX : Info;
  return (
    <section className="mb-6">
      <Heading level="h3" margin="none" className="mb-1 text-lg">
        {intl.formatMessage(isBlocking ? messages.blocking : messages.advice)}
      </Heading>
      <ul className="divide-outline divide-y">
        {shown.map(({ id, message, detail, place }) => (
          <li key={id} className="flex items-start gap-3.5 py-3">
            <Icon
              aria-hidden
              className={
                isBlocking
                  ? 'text-destructive mt-0.5 size-5 shrink-0'
                  : 'text-info mt-0.5 size-5 shrink-0'
              }
            />
            <div className="min-w-0 flex-1 text-sm">
              <p
                id={`issue-${id}`}
                dir="auto"
                className="text-match-parent wrap-anywhere"
              >
                {message}
              </p>
              {detail !== undefined && (
                <p className="text-text/75 wrap-anywhere">{detail}</p>
              )}
            </div>
            {place !== null && (
              <Button
                size="sm"
                aria-describedby={`issue-${id}`}
                onClick={() => onOpen(place)}
              >
                {intl.formatMessage(messages.open)}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Why the draft cannot be published yet. */
export default function PublishRefused({
  review: { issues, liveVersion },
  onOpen,
}: Readonly<{
  review: Pick<PublishReview, 'issues' | 'liveVersion'>;
  onOpen: (place: FrescoPlace) => void;
}>) {
  const intl = useAppIntl();
  return (
    <>
      <Paragraph>
        {intl.formatMessage(messages.found, {
          count: issues.filter(
            ({ severity }) => severity === 'blocks-publishing',
          ).length,
          live: liveVersion ?? 'none',
        })}
      </Paragraph>
      <IssueGroup
        severity="blocks-publishing"
        issues={issues}
        onOpen={onOpen}
      />
      <IssueGroup severity="advice" issues={issues} onOpen={onOpen} />
    </>
  );
}
