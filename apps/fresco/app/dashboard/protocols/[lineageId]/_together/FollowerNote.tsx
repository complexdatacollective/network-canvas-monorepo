'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import TimeAgo from '@codaco/fresco-ui/TimeAgo';
import PersonMark from '~/app/dashboard/protocols/_components/status/PersonMark';

import { useProtocol } from '../_shell/ProtocolContext';
import OwnOtherTabNotice from './OwnOtherTabNotice';

const messages = defineMessages({
  openStage: {
    id: 'fresco.FollowerNote.openStage',
    defaultMessage: 'The stage “{stage}” is open.',
    description:
      'Shown to a person who can only view the draft of a protocol, below the sentence that says who is editing it. stage is the name of the stage that the person who is editing has open. That person’s changes to the stage are not visible until the stage is saved.',
  },
  saved: {
    id: 'fresco.FollowerNote.saved',
    defaultMessage: 'Last saved: <time></time>',
    description:
      'Shown to a person who can only view the draft of a protocol. The time tag becomes the time of the last saved change, for example “2 minutes ago”.',
  },
});

/** Who edits the draft, and what they are doing, for everybody else. */
export default function FollowerNote() {
  const intl = useAppIntl();
  const { lease, protocol, readOnlyReason, source } = useProtocol();
  if (source !== 'draft') return null;
  if (lease.status === 'free') {
    return <p className="mt-3 text-sm leading-5">{readOnlyReason}</p>;
  }
  if (lease.status !== 'following') return null;
  const { editor, openStageId, savedAt, tab } = lease;
  if (tab === 'own-other-tab') return <OwnOtherTabNotice />;
  const time = savedAt === null ? null : <TimeAgo key="time" date={savedAt} />;
  const stage = protocol?.stages.find(({ id }) => id === openStageId)?.label;
  return (
    <div className="mt-3 flex items-start gap-2 text-sm leading-5">
      <PersonMark person={editor} />
      <div className="min-w-0">
        <p dir="auto" className="text-match-parent wrap-anywhere">
          {readOnlyReason}
        </p>
        {stage && (
          <p
            dir="auto"
            className="text-match-parent mt-1 line-clamp-3 wrap-anywhere"
          >
            {intl.formatMessage(messages.openStage, { stage })}
          </p>
        )}
        {time !== null && (
          <p className="text-text/75 mt-1">
            {intl.formatMessage(messages.saved, {
              time: () => time,
            })}
          </p>
        )}
      </div>
    </div>
  );
}
