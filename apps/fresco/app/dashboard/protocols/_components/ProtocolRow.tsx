'use client';

import { Eye, Link2, LoaderCircle, PencilLine } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton, iconButtonVariants } from '@codaco/fresco-ui/Button';
import Checkbox from '@codaco/fresco-ui/form/fields/Checkbox';
import TimeAgo from '@codaco/fresco-ui/TimeAgo';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolHomePath } from '~/lib/protocol-editing/paths';
import type { ListedProtocol } from '~/queries/protocolSummary';

import WithReason from '../[lineageId]/_shell/WithReason';
import ProtocolArt from './ProtocolArt';
import { cellLabelClasses, columnClasses } from './protocolColumns';
import ProtocolRowMenu from './ProtocolRowMenu';
import StatusBadge from './status/StatusBadge';
import VersionChip from './status/VersionChip';
import { useProtocolActions } from './useProtocolActions';

const messages = defineMessages({
  select: {
    id: 'fresco.ProtocolRow.select',
    defaultMessage: 'Select {name}',
    description:
      'Accessible name of the checkbox that selects a protocol in the list of protocols, to delete several protocols together. name is the name of the protocol.',
  },
  interviews: {
    id: 'fresco.ProtocolRow.interviews',
    defaultMessage: 'Interviews',
    description:
      'Label of the number of interviews of a protocol in the list of protocols.',
  },
  noInterviews: {
    id: 'fresco.ProtocolRow.noInterviews',
    defaultMessage: 'None',
    description:
      'Shown in place of the number of interviews of a protocol that has no interviews.',
  },
  inProgress: {
    id: 'fresco.ProtocolRow.inProgress',
    defaultMessage: '{count, plural, other {# in progress}}',
    description:
      'Number of interviews of a protocol that are not completed. count is that number.',
  },
  allCompleted: {
    id: 'fresco.ProtocolRow.allCompleted',
    defaultMessage: 'All completed',
    description: 'Says that every interview of a protocol is completed.',
  },
  notPublished: {
    id: 'fresco.ProtocolRow.notPublished',
    defaultMessage: 'Not published yet',
    description:
      'Shown below the number of interviews of a protocol that was never published, so that no interview can start.',
  },
  lastEdited: {
    id: 'fresco.ProtocolRow.lastEdited',
    defaultMessage: 'Last edited',
    description:
      'Label of the time when a protocol was last edited, in the list of protocols.',
  },
  copyLink: {
    id: 'fresco.ProtocolRow.copyLink',
    defaultMessage: 'Copy participant link for {name}',
    description:
      'Accessible name of the button that copies the link with which participants start an interview of a protocol. name is the name of the protocol.',
  },
  publishFirst: {
    id: 'fresco.ProtocolRow.publishFirst',
    defaultMessage:
      'Participants can use the link after you publish the protocol.',
    description:
      'Reason why the button that copies the participant link of a protocol is unavailable.',
  },
  edit: {
    id: 'fresco.ProtocolRow.edit',
    defaultMessage: 'Edit {name}',
    description:
      'Accessible name of the button that makes a draft of a published protocol and opens it. name is the name of the protocol.',
  },
  editDraft: {
    id: 'fresco.ProtocolRow.editDraft',
    defaultMessage: 'Edit the draft of {name}',
    description:
      'Accessible name of the link that opens the draft of a protocol for editing. name is the name of the protocol.',
  },
  viewDraft: {
    id: 'fresco.ProtocolRow.viewDraft',
    defaultMessage: 'View the draft of {name}',
    description:
      'Accessible name of the link that opens the draft of a protocol while another person is editing it. name is the name of the protocol.',
  },
});

const DATE: Intl.DateTimeFormatOptions = { dateStyle: 'long' };

export default function ProtocolRow({
  protocol,
  viewerId,
  hasParticipantLink,
  isSelected,
  onSelect,
  onDelete,
}: Readonly<{
  protocol: ListedProtocol;
  viewerId: string;
  hasParticipantLink: boolean;
  isSelected: boolean;
  onSelect: (isSelected: boolean) => void;
  onDelete: (opener: HTMLElement | null) => void;
}>) {
  const intl = useAppIntl();
  const { lineageId, name, description, live, draft, interviews } = protocol;
  const actions = useProtocolActions(protocol, viewerId);
  const { edit, isOlderSchema, copyLink } = actions;

  const editIcon = edit.kind === 'viewDraft' ? <Eye /> : <PencilLine />;
  const editLabel = intl.formatMessage(messages[edit.kind], { name });
  const interviewNote = () => {
    if (live === null) return messages.notPublished;
    if (interviews.total === 0) return null;
    return interviews.inProgress > 0
      ? messages.inProgress
      : messages.allCompleted;
  };
  const note = interviewNote();

  return (
    <li className={`${columnClasses} py-5`}>
      <div className="col-span-full flex min-w-0 items-start gap-x-3 @min-[48rem]:col-span-1 @min-[48rem]:gap-x-5">
        <Checkbox
          size="sm"
          checked={isSelected}
          onCheckedChange={onSelect}
          aria-label={intl.formatMessage(messages.select, { name })}
          className="mt-4"
        />
        <ProtocolArt name={name} className="h-14 w-14 @min-[48rem]:w-20" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <GuardedLink
              href={protocolHomePath(lineageId)}
              className="font-heading focusable min-w-0 rounded-xs text-lg leading-tight font-bold wrap-anywhere hover:underline"
            >
              <bdi>{name}</bdi>
            </GuardedLink>
            {live && (
              <>
                <VersionChip version={live.versionNumber} />
                <StatusBadge status="live" />
              </>
            )}
            {live && isOlderSchema && (
              <StatusBadge status="older-schema" schema={live.schemaVersion} />
            )}
            {draft?.editor ? (
              <StatusBadge status="editing" person={draft.editor} />
            ) : (
              draft &&
              (live === null || draft.changedSincePublish > 0) && (
                <StatusBadge status="draft" />
              )
            )}
          </div>
          {description && (
            <p
              dir="auto"
              className="text-text/75 text-match-parent mt-1 line-clamp-2 text-sm wrap-anywhere"
            >
              {description}
            </p>
          )}
        </div>
      </div>
      <div className="self-start @min-[48rem]:self-center">
        <span className={cellLabelClasses}>
          {intl.formatMessage(messages.interviews)}
        </span>
        <p className="font-bold tabular-nums">
          {interviews.total === 0
            ? intl.formatMessage(messages.noInterviews)
            : intl.formatNumber(interviews.total)}
        </p>
        {note && (
          <p className="text-text/75 text-sm">
            {intl.formatMessage(note, { count: interviews.inProgress })}
          </p>
        )}
      </div>
      <div className="self-start text-sm @min-[48rem]:self-center">
        <span className={cellLabelClasses}>
          {intl.formatMessage(messages.lastEdited)}
        </span>
        <TimeAgo
          date={protocol.lastEditedAt}
          dateOptions={DATE}
          className="text-start"
        />
      </div>
      <div className="col-span-full -ms-3 flex items-center gap-1 @min-[48rem]:col-span-1 @min-[48rem]:ms-0 @min-[48rem]:justify-end">
        {hasParticipantLink && (
          <WithReason
            unavailable={
              live === null ? intl.formatMessage(messages.publishFirst) : null
            }
            onClick={copyLink}
          >
            {(reasonProps) => (
              <IconButton
                variant="text"
                size="sm"
                aria-label={intl.formatMessage(messages.copyLink, { name })}
                icon={<Link2 />}
                {...reasonProps}
              />
            )}
          </WithReason>
        )}
        {edit.href ? (
          <GuardedLink
            href={edit.href}
            aria-label={editLabel}
            className={iconButtonVariants({ variant: 'text', size: 'sm' })}
          >
            {editIcon}
          </GuardedLink>
        ) : (
          <IconButton
            variant="text"
            size="sm"
            aria-label={editLabel}
            icon={
              edit.isStarting ? (
                <LoaderCircle className="motion-safe:animate-spin" />
              ) : (
                editIcon
              )
            }
            aria-busy={edit.isStarting || undefined}
            aria-disabled={edit.isStarting || undefined}
            onClick={edit.isStarting ? undefined : edit.start}
          />
        )}
        <ProtocolRowMenu
          protocol={protocol}
          actions={actions}
          hasParticipantLink={hasParticipantLink}
          onDelete={onDelete}
        />
      </div>
    </li>
  );
}
