'use client';

import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type {
  FrescoPlace,
  Issue,
  PublishReview,
} from '~/lib/protocol-editing/viewModels';

const messages = defineMessages({
  saved: {
    id: 'fresco.PublishRefused.saved',
    defaultMessage:
      '{live, select, none {Your changes are saved in the draft.} other {Version {live} is still live, and your changes are saved in the draft.}}',
    description:
      'Shown when a draft cannot be published, above the problems that prevent it. live is the number of the version that new interviews use, or “none” when no version was published yet.',
  },
  blocking: {
    id: 'fresco.PublishRefused.blocking',
    defaultMessage:
      '{count, plural, one {Fix this problem before you publish} other {Fix these problems before you publish}}',
    description:
      'Heading of the list of problems that prevent the publication of a protocol. count is the number of problems.',
  },
  advice: {
    id: 'fresco.PublishRefused.advice',
    defaultMessage:
      '{count, plural, one {This problem does not prevent publishing} other {These problems do not prevent publishing}}',
    description:
      'Heading of the list of advice about a protocol. It does not prevent the publication. count is the number of problems.',
  },
  open: {
    id: 'fresco.PublishRefused.open',
    defaultMessage: 'Open',
    description:
      'Button beside a problem of a protocol that opens the page where the problem can be corrected.',
  },
});

const Location = ({ parts }: Readonly<{ parts: readonly string[] }>) => {
  const [name, ...steps] = parts;
  return (
    <>
      <p dir="auto" className="font-heading text-match-parent font-bold">
        {name}
      </p>
      {steps.length > 0 && (
        <p className="flex flex-wrap items-center gap-1 text-sm font-semibold">
          {steps.map((step, position) => (
            <Fragment key={`${position}-${step}`}>
              {position > 0 && (
                <ChevronRight
                  aria-hidden
                  className="size-3.5 shrink-0 rtl:-scale-x-100"
                />
              )}
              <bdi>{step}</bdi>
            </Fragment>
          ))}
        </p>
      )}
    </>
  );
};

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
  return (
    <Alert variant={isBlocking ? 'destructive' : 'info'}>
      <AlertTitle>
        {intl.formatMessage(isBlocking ? messages.blocking : messages.advice, {
          count: shown.length,
        })}
      </AlertTitle>
      <ul className="divide-outline divide-y">
        {shown.map(({ id, location, message, inEnglish, detail, place }) => (
          <li
            key={id}
            className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 py-2.5 last:pb-0"
          >
            <div className="min-w-0 flex-1 basis-60">
              <div id={`issue-${id}`} className="wrap-anywhere">
                {location !== undefined && <Location parts={location} />}
                <p
                  dir="auto"
                  lang={inEnglish ? 'en' : undefined}
                  className="text-match-parent"
                >
                  {message}
                </p>
              </div>
              {detail !== undefined && (
                <p className="text-text/75 text-sm wrap-anywhere">{detail}</p>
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
    </Alert>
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
        {intl.formatMessage(messages.saved, { live: liveVersion ?? 'none' })}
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
