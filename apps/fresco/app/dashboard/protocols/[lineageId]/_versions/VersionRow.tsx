'use client';

import { Download, Ellipsis, LoaderCircle } from 'lucide-react';
import { type ReactNode, type Ref, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button, IconButton } from '@codaco/fresco-ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import { IdentityMark } from '@codaco/fresco-ui/IdentityMark';
import TimeAgo from '@codaco/fresco-ui/TimeAgo';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';
import StatusBadge from '~/app/dashboard/protocols/_components/status/StatusBadge';
import VersionChip from '~/app/dashboard/protocols/_components/status/VersionChip';
import { useDownloadFile } from '~/app/dashboard/protocols/_components/useDownloadFile';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import { versionFileUrl } from '~/lib/protocol-editing/downloadProtocol';
import {
  comparePath,
  protocolPath,
  upgradePath,
} from '~/lib/protocol-editing/paths';
import { versionOfSource } from '~/lib/protocol-editing/versionOfSource';
import type {
  DraftSummary,
  VersionSummary,
} from '~/lib/protocol-editing/viewModels';

import { useProtocol } from '../_shell/ProtocolContext';
import ReasonButton from '../_shell/ReasonButton';
import { useSourceName } from '../_shell/useSourceName';
import { useEditFromVersion } from './useEditFromVersion';
import { useMakeLive } from './useMakeLive';

const messages = defineMessages({
  unpublished: {
    id: 'fresco.VersionRow.unpublished',
    defaultMessage:
      'No version is published yet, so participants cannot take part.',
    description:
      'Shown below the draft of a protocol that has no published version.',
  },
  changes: {
    id: 'fresco.VersionRow.changes',
    defaultMessage:
      '{count, plural, =0 {No changes since version {version, number}.} other {Changed since version {version, number}. Participants cannot see the changes until you publish them.}}',
    description:
      'Shown below the draft of a protocol. version is the published version that the draft is based on. count is 0 when the draft has no changes, and must not be shown.',
  },
  chip: {
    id: 'fresco.VersionRow.chip',
    defaultMessage: 'v{version, number}',
    description:
      'Short form of the number that the draft of a protocol gets when it is published, such as “v4”, in a small box beside the name of the draft.',
  },
  edited: {
    id: 'fresco.VersionRow.edited',
    defaultMessage: '{username} last edited it {time}',
    description:
      'Shown with the draft of a protocol. username is the full user name of a person, and time is a relative time such as “12 minutes ago”, or a date.',
  },
  editedAt: {
    id: 'fresco.VersionRow.editedAt',
    defaultMessage: 'Last edited {time}',
    description:
      'Shown with the draft of a protocol when the person who edited it is not known. time is a relative time such as “12 minutes ago”, or a date.',
  },
  published: {
    id: 'fresco.VersionRow.published',
    defaultMessage: '{username} published it on {date}',
    description:
      'Shown with a published version of a protocol. username is the full user name of a person.',
  },
  publishedAt: {
    id: 'fresco.VersionRow.publishedAt',
    defaultMessage: 'Published on {date}',
    description:
      'Shown with a published version of a protocol when the person who published it is not known.',
  },
  interviews: {
    id: 'fresco.VersionRow.interviews',
    defaultMessage:
      '{count, plural, =0 {No interviews} one {# interview} other {# interviews}}',
    description:
      'The number of interviews that use a published version of a protocol.',
  },
  inProgress: {
    id: 'fresco.VersionRow.inProgress',
    defaultMessage: '{count, plural, =0 {All completed} other {# in progress}}',
    description:
      'Below the number of interviews that use a version of a protocol: how many of them have started and are not finished.',
  },
  review: {
    id: 'fresco.VersionRow.review',
    defaultMessage: 'Review changes',
    description:
      'Button that opens the dialog in which the changes of the draft are shown and published.',
  },
  download: {
    id: 'fresco.VersionRow.download',
    defaultMessage: 'Download',
    description:
      'Button that downloads the draft or a version of a protocol as a file. Verb.',
  },
  downloadName: {
    id: 'fresco.VersionRow.downloadName',
    defaultMessage: 'Download: {source}',
    description:
      'Accessible name of the button that downloads the draft or a version of a protocol. source is its name, such as “Version 3”. It must start with the visible word of the button, “Download”.',
  },
  actions: {
    id: 'fresco.VersionRow.actions',
    defaultMessage: 'Actions: {source}',
    description:
      'Accessible name of the button that opens the menu with more actions for the draft or a version of a protocol. source is its name, such as “Version 3”.',
  },
  openStages: {
    id: 'fresco.VersionRow.openStages',
    defaultMessage: 'Open the stages',
    description:
      'Menu item that opens the stages of the draft or of a version of a protocol.',
  },
  compareWithDraft: {
    id: 'fresco.VersionRow.compareWithDraft',
    defaultMessage: 'Compare with the draft',
    description:
      'Menu item that shows what is different between a version of a protocol and the draft.',
  },
  compareWithLive: {
    id: 'fresco.VersionRow.compareWithLive',
    defaultMessage: 'Compare with version {version, number}',
    description:
      'Menu item that shows what is different between the draft of a protocol and the version that new interviews use.',
  },
  makeLive: {
    id: 'fresco.VersionRow.makeLive',
    defaultMessage: 'Use for new interviews',
    description:
      'Menu item that makes an earlier version of a protocol the live version.',
  },
  editFrom: {
    id: 'fresco.VersionRow.editFrom',
    defaultMessage: 'Edit from this version',
    description:
      'Menu item that starts the draft of a protocol again from a published version.',
  },
});

const Row = ({
  chip,
  name,
  badges,
  note,
  person,
  children,
  isDraft = false,
}: Readonly<{
  chip: ReactNode;
  name: string;
  badges: ReactNode;
  note: string | null;
  person: ReactNode;
  children: ReactNode;
  isDraft?: boolean;
}>) => (
  <li
    className={cx(
      'grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-4 py-5 ps-6 pe-4 @min-[48rem]:flex',
      isDraft && 'bg-draft/5',
    )}
  >
    <span className="mt-0.5 flex min-w-9 justify-center self-start">
      {chip}
    </span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="font-heading text-lg font-bold">{name}</span>
        {badges}
      </div>
      {note && (
        <p
          dir="auto"
          className="text-match-parent mt-0.5 text-sm wrap-anywhere whitespace-pre-line"
        >
          {note}
        </p>
      )}
      <div className="text-text/75 mt-2 flex items-center gap-2 text-sm wrap-anywhere">
        {person}
      </div>
    </div>
    <div className="col-start-2 flex flex-wrap items-center gap-x-5 gap-y-2 @min-[48rem]:shrink-0">
      {children}
    </div>
  </li>
);

const DownloadButton = ({
  source,
  url,
}: Readonly<{ source: string; url: string }>) => {
  const intl = useAppIntl();
  const { name } = useProtocol().summary;
  const { isDownloading, download } = useDownloadFile();
  return (
    <Button
      variant="text"
      icon={<Download />}
      aria-label={intl.formatMessage(messages.downloadName, { source })}
      aria-disabled={isDownloading || undefined}
      onClick={() => void download(url, name)}
    >
      {intl.formatMessage(messages.download)}
    </Button>
  );
};

const Actions = ({
  source,
  triggerRef,
  isBusy = false,
  children,
}: Readonly<{
  source: string;
  triggerRef?: Ref<HTMLButtonElement>;
  /** Whether an action from the menu is running. */
  isBusy?: boolean;
  children: ReactNode;
}>) => {
  const intl = useAppIntl();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={triggerRef}
        render={
          <IconButton
            variant="text"
            icon={
              isBusy ? (
                <LoaderCircle className="motion-safe:animate-spin" />
              ) : (
                <Ellipsis />
              )
            }
            aria-busy={isBusy || undefined}
            aria-label={intl.formatMessage(messages.actions, { source })}
          />
        }
      />
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
};

/** The draft, which nobody but the team can see. */
export function DraftRow({
  draft,
  onReview,
}: Readonly<{ draft: DraftSummary; onReview: () => void }>) {
  const intl = useAppIntl();
  const { push } = useGuardedRouter();
  const { summary, source, lease, readOnlyReason } = useProtocol();
  const { lineageId, live, versions } = summary;
  const { basedOnVersion, changedSincePublish, lastEditedAt, lastEditedBy } =
    draft;
  const name = useSourceName()('draft');
  const next = versionOfSource('draft', versions);
  const time = <TimeAgo date={lastEditedAt} />;

  return (
    <Row
      isDraft
      chip={
        <span
          aria-hidden
          className="border-draft font-heading flex h-7 min-w-9 items-center justify-center rounded-xs border-2 border-dashed px-1 text-sm font-bold"
        >
          {intl.formatMessage(messages.chip, { version: next })}
        </span>
      }
      name={name}
      badges={<StatusBadge status="draft" />}
      note={
        basedOnVersion === null
          ? intl.formatMessage(messages.unpublished)
          : intl.formatMessage(messages.changes, {
              count: changedSincePublish,
              version: basedOnVersion,
            })
      }
      person={
        lastEditedBy === null ? (
          <span>{intl.formatMessage(messages.editedAt, { time })}</span>
        ) : (
          <>
            <IdentityMark id={lastEditedBy} name={lastEditedBy} size="sm" />
            <span>
              {intl.formatMessage(messages.edited, {
                username: <bdi>{lastEditedBy}</bdi>,
                time,
              })}
            </span>
          </>
        )
      }
    >
      <ReasonButton
        // While nobody edits, the dialog makes this person the editor.
        unavailable={
          source === 'draft' && lease.status !== 'free' ? readOnlyReason : null
        }
        onClick={onReview}
      >
        {intl.formatMessage(messages.review)}
      </ReasonButton>
      <DownloadButton
        source={name}
        url={`/api/protocol-drafts/${lineageId}/file`}
      />
      <Actions source={name}>
        <DropdownMenuItem
          onClick={() =>
            void push(protocolPath(lineageId, 'draft', { page: 'stages' }))
          }
        >
          {intl.formatMessage(messages.openStages)}
        </DropdownMenuItem>
        {live !== null && (
          <DropdownMenuItem
            onClick={() =>
              void push(
                comparePath(lineageId, 'draft', `v${live.versionNumber}`),
              )
            }
          >
            {intl.formatMessage(messages.compareWithLive, {
              version: live.versionNumber,
            })}
          </DropdownMenuItem>
        )}
      </Actions>
    </Row>
  );
}

const Interviews = ({
  interviews: { total, completed, inProgress },
}: Pick<VersionSummary, 'interviews'>) => {
  const intl = useAppIntl();
  return (
    <div className="w-40 text-sm">
      <p className="font-bold">
        {intl.formatMessage(messages.interviews, { count: total })}
      </p>
      {total > 0 && (
        <>
          <div
            aria-hidden
            className="bg-surface-2 my-1.5 flex h-1.5 overflow-clip rounded-full"
          >
            <span className="bg-success" style={{ flexGrow: completed }} />
            <span className="bg-info" style={{ flexGrow: inProgress }} />
          </div>
          <p className="text-text/75">
            {intl.formatMessage(messages.inProgress, { count: inProgress })}
          </p>
        </>
      )}
    </div>
  );
};

/** A published version, with the interviews that use it. */
export default function VersionRow({
  version,
}: Readonly<{ version: VersionSummary }>) {
  const intl = useAppIntl();
  const { push } = useGuardedRouter();
  const { client, summary } = useProtocol();
  const { lineageId, draft } = summary;
  const {
    rowId,
    versionNumber,
    schemaVersion,
    publishedAt,
    publishedBy,
    note,
    isLive,
    interviews,
  } = version;
  const source = `v${versionNumber}` as const;
  const name = useSourceName()(source);
  const isOlder = schemaVersion < CURRENT_SCHEMA_VERSION;
  const menu = useRef<HTMLButtonElement>(null);
  const makeLive = useMakeLive();
  const { editFromVersion, isStarting } = useEditFromVersion({
    client,
    lineageId,
  });
  const date =
    publishedAt === null
      ? null
      : intl.formatDate(publishedAt, { dateStyle: 'long' });

  return (
    <Row
      chip={<VersionChip version={versionNumber} neutral={!isLive} />}
      name={name}
      badges={
        <>
          <StatusBadge status={isLive ? 'live' : 'earlier'} />
          {isOlder && (
            <StatusBadge status="older-schema" schema={schemaVersion} />
          )}
        </>
      }
      note={note}
      person={
        date !== null &&
        (publishedBy === null ? (
          intl.formatMessage(messages.publishedAt, { date })
        ) : (
          <>
            <IdentityMark id={publishedBy} name={publishedBy} size="sm" />
            <span>
              {intl.formatMessage(messages.published, {
                username: <bdi>{publishedBy}</bdi>,
                date,
              })}
            </span>
          </>
        ))
      }
    >
      <Interviews interviews={interviews} />
      <DownloadButton source={name} url={versionFileUrl(rowId)} />
      <Actions source={name} triggerRef={menu} isBusy={isStarting}>
        <DropdownMenuItem
          onClick={() =>
            void push(protocolPath(lineageId, source, { page: 'stages' }))
          }
        >
          {intl.formatMessage(messages.openStages)}
        </DropdownMenuItem>
        {draft !== null && (
          <DropdownMenuItem
            onClick={() => void push(comparePath(lineageId, 'draft', source))}
          >
            {intl.formatMessage(messages.compareWithDraft)}
          </DropdownMenuItem>
        )}
        {!isLive && (
          <DropdownMenuItem
            onClick={() => void makeLive(version, () => menu.current)}
          >
            {intl.formatMessage(messages.makeLive)}
          </DropdownMenuItem>
        )}
        {(!isOlder || draft === null) && (
          <DropdownMenuItem
            disabled={isStarting}
            onClick={() =>
              void (isOlder
                ? push(upgradePath(lineageId, versionNumber))
                : editFromVersion(version))
            }
          >
            {intl.formatMessage(messages.editFrom)}
          </DropdownMenuItem>
        )}
      </Actions>
    </Row>
  );
}
