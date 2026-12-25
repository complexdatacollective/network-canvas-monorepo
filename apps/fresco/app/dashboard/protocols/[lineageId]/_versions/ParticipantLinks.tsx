'use client';

import { Copy, Globe, Link2, Users } from 'lucide-react';
import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import Combobox from '@codaco/fresco-ui/form/fields/Combobox/Combobox';
import useHasHydrated from '@codaco/fresco-ui/hooks/useHasHydrated';
import { useToast } from '@codaco/fresco-ui/Toast';
import { useDownload } from '~/hooks/useDownload';
import stringifyCSV from '~/utils/stringifyCSV';

import { useProtocol } from '../_shell/ProtocolContext';
import ReasonButton from '../_shell/ReasonButton';
import { ActionRow, Group } from './Group';

const messages = defineMessages({
  title: {
    id: 'fresco.ParticipantLinks.title',
    defaultMessage: 'Links for participants',
    description:
      'Heading of the links with which participants open an interview.',
  },
  lead: {
    id: 'fresco.ParticipantLinks.lead',
    defaultMessage:
      'These links always open the live version, so they stay the same when you publish.',
    description:
      'Explains the links with which participants open an interview.',
  },
  anonymous: {
    id: 'fresco.ParticipantLinks.anonymous',
    defaultMessage: 'Anonymous participation link',
    description:
      'Name of the link that anybody can use to take part, without an entry in the list of participants.',
  },
  copy: {
    id: 'fresco.ParticipantLinks.copy',
    defaultMessage: 'Copy link',
    description:
      'Button that copies the link for anonymous participation to the clipboard.',
  },
  copying: {
    id: 'fresco.ParticipantLinks.copying',
    defaultMessage: 'Copying the link…',
    description:
      'Message shown while the link for anonymous participation is copied.',
  },
  copied: {
    id: 'fresco.ParticipantLinks.copied',
    defaultMessage: 'The link was copied',
    description:
      'Message shown after the link for anonymous participation was copied to the clipboard.',
  },
  notCopied: {
    id: 'fresco.ParticipantLinks.notCopied',
    defaultMessage:
      'The link could not be copied. Select it and copy it yourself.',
    description:
      'Message shown when the browser did not allow the link for anonymous participation to be copied.',
  },
  individual: {
    id: 'fresco.ParticipantLinks.individual',
    defaultMessage: 'Links for individual participants',
    description:
      'Name of the links that each belong to one participant, and title of the dialog that creates them.',
  },
  individualText: {
    id: 'fresco.ParticipantLinks.individualText',
    defaultMessage:
      'A CSV file with one link for each participant that you choose.',
    description: 'Explains the links that each belong to one participant.',
  },
  create: {
    id: 'fresco.ParticipantLinks.create',
    defaultMessage: 'Create links',
    description:
      'Button that opens the dialog in which links for participants are created.',
  },
  notPublished: {
    id: 'fresco.ParticipantLinks.notPublished',
    defaultMessage: 'The links work after you publish the first version.',
    description:
      'Reason why the links for participants cannot be used: the protocol has no published version.',
  },
  notAllowed: {
    id: 'fresco.ParticipantLinks.notAllowed',
    defaultMessage: 'Anonymous participation is turned off in the settings.',
    description:
      'Reason why the link for anonymous participation cannot be copied.',
  },
  noParticipants: {
    id: 'fresco.ParticipantLinks.noParticipants',
    defaultMessage: 'Add participants on the Participants page first.',
    description:
      'Reason why links for participants cannot be created: there are no participants.',
  },
  participants: {
    id: 'fresco.ParticipantLinks.participants',
    defaultMessage: 'Participants',
    description:
      'Label of the field for the participants who get a link to the interview.',
  },
  participantsHint: {
    id: 'fresco.ParticipantLinks.participantsHint',
    defaultMessage: 'The file contains one row for each of them.',
    description:
      'Hint for the field for the participants who get a link to the interview. The file is a CSV file.',
  },
  chooseParticipants: {
    id: 'fresco.ParticipantLinks.chooseParticipants',
    defaultMessage: 'Choose participants',
    description:
      'Placeholder of the field for the participants who get a link to the interview, and the reason why the file cannot be downloaded yet.',
  },
  participant: {
    id: 'fresco.ParticipantLinks.participant',
    defaultMessage: 'participant',
    description:
      'Used after a number in the field in which participants are chosen, when one is chosen.',
  },
  participantPlural: {
    id: 'fresco.ParticipantLinks.participantPlural',
    defaultMessage: 'participants',
    description:
      'Used after a number in the field in which participants are chosen, when several are chosen.',
  },
  cancel: {
    id: 'fresco.ParticipantLinks.cancel',
    defaultMessage: 'Cancel',
    description:
      'Button that closes the dialog in which links for participants are created.',
  },
  download: {
    id: 'fresco.ParticipantLinks.download',
    defaultMessage:
      '{count, plural, =0 {Download links} one {Download # link} other {Download # links}}',
    description:
      'Button that downloads a CSV file with one link for each chosen participant.',
  },
});

export type LinkParticipant = Readonly<{
  id: string;
  identifier: string;
  label: string | null;
}>;

const IndividualLinks = ({
  open,
  onClose,
  participants,
}: Readonly<{
  open: boolean;
  onClose: () => void;
  participants: readonly LinkParticipant[];
}>) => {
  const intl = useAppIntl();
  const { lineageId } = useProtocol().summary;
  const saveFile = useDownload();
  const [chosen, setChosen] = useState<readonly (string | number)[]>([]);

  const download = () => {
    const csv = stringifyCSV(
      participants
        .filter(({ id }) => chosen.includes(id))
        .map(({ id, identifier, label }) => ({
          id,
          identifier,
          label: label ?? '',
          interview_url: `${window.location.origin}/onboard/${lineageId}/?participantIdentifier=${encodeURIComponent(identifier)}`,
        })),
    );
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    saveFile(url, 'participant-links.csv');
    URL.revokeObjectURL(url);
    onClose();
  };

  return (
    <Dialog
      open={open}
      closeDialog={onClose}
      onExitComplete={() => setChosen([])}
      size="readable"
      title={intl.formatMessage(messages.individual)}
      description={intl.formatMessage(messages.individualText)}
      footer={
        <>
          <Button onClick={onClose}>
            {intl.formatMessage(messages.cancel)}
          </Button>
          <ReasonButton
            color="primary"
            unavailable={
              chosen.length === 0
                ? intl.formatMessage(messages.chooseParticipants)
                : null
            }
            onClick={download}
          >
            {intl.formatMessage(messages.download, { count: chosen.length })}
          </ReasonButton>
        </>
      }
    >
      <UnconnectedField
        name="participants"
        label={intl.formatMessage(messages.participants)}
        hint={intl.formatMessage(messages.participantsHint)}
        component={Combobox}
        placeholder={intl.formatMessage(messages.chooseParticipants)}
        singular={intl.formatMessage(messages.participant)}
        plural={intl.formatMessage(messages.participantPlural)}
        options={participants.map(({ id, identifier, label }) => ({
          value: id,
          label: label ? `${identifier} (${label})` : identifier,
        }))}
        value={[...chosen]}
        onChange={(value) => setChosen(value ?? [])}
      />
    </Dialog>
  );
};

/** The links to the live version, which publishing does not change. */
export default function ParticipantLinks({
  participants,
  allowsAnonymous,
}: Readonly<{
  participants: readonly LinkParticipant[];
  allowsAnonymous: boolean;
}>) {
  const intl = useAppIntl();
  const { promise } = useToast();
  const { lineageId, live } = useProtocol().summary;
  const [isCreating, setIsCreating] = useState(false);
  // The server does not know the origin.
  const url = useHasHydrated()
    ? `${window.location.origin}/onboard/${lineageId}`
    : '';
  const notPublished =
    live === null ? intl.formatMessage(messages.notPublished) : null;

  const copy = () =>
    void promise(navigator.clipboard.writeText(url), {
      loading: { description: <AppMessage message={messages.copying} /> },
      success: { description: <AppMessage message={messages.copied} /> },
      error: { description: <AppMessage message={messages.notCopied} /> },
    });

  return (
    <Group
      title={intl.formatMessage(messages.title)}
      lead={intl.formatMessage(messages.lead)}
    >
      <ul className="divide-outline divide-y">
        <ActionRow
          icon={Globe}
          title={intl.formatMessage(messages.anonymous)}
          text={
            <bdi dir="ltr" className="font-monospace wrap-anywhere">
              {url}
            </bdi>
          }
        >
          <ReasonButton
            icon={<Copy />}
            unavailable={
              notPublished ??
              (allowsAnonymous ? null : intl.formatMessage(messages.notAllowed))
            }
            onClick={copy}
          >
            {intl.formatMessage(messages.copy)}
          </ReasonButton>
        </ActionRow>
        <ActionRow
          icon={Users}
          title={intl.formatMessage(messages.individual)}
          text={intl.formatMessage(messages.individualText)}
        >
          <ReasonButton
            icon={<Link2 />}
            unavailable={
              notPublished ??
              (participants.length === 0
                ? intl.formatMessage(messages.noParticipants)
                : null)
            }
            onClick={() => setIsCreating(true)}
          >
            {intl.formatMessage(messages.create)}
          </ReasonButton>
        </ActionRow>
      </ul>
      <IndividualLinks
        open={isCreating}
        onClose={() => setIsCreating(false)}
        participants={participants}
      />
    </Group>
  );
}
