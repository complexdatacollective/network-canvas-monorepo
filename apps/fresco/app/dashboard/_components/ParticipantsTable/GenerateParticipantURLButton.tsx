'use client';

import { Copy } from 'lucide-react';
import { memo, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { useCopyLink } from '~/hooks/useCopyLink';
import { participantPath } from '~/lib/protocol-editing/paths';
import type { ProtocolWithInterviews } from '~/queries/protocols';

const messages = defineMessages({
  copyUniqueURL: {
    id: 'fresco.ParticipantsTable.GenerateParticipantURLButton.copyUniqueURL',
    defaultMessage: 'Copy Unique URL',
    description:
      "Button in each row of the Participants table, also the accessible name of the popover it opens; copies that participant's personal interview link to the clipboard (verb).",
  },
  selectAProtocolAndTheURLWill: {
    id: 'fresco.ParticipantsTable.GenerateParticipantURLButton.selectAProtocolAndTheURLWill',
    defaultMessage:
      'Select a protocol, and the URL will be copied to your clipboard.',
    description:
      "Hint at the top of the popover opened by the Copy Unique URL button in the Participants table; explains that choosing a protocol copies the participant's link for it.",
  },
  liveVersion: {
    id: 'fresco.ParticipantsTable.GenerateParticipantURLButton.liveVersion',
    defaultMessage:
      'A new interview uses the version that is live when the participant opens the link.',
    description:
      'Hint in the popover opened by the Copy Unique URL button in the Participants table. The live version of a protocol is the published version that new interviews use.',
  },
  selectAProtocol: {
    id: 'fresco.ParticipantsTable.GenerateParticipantURLButton.selectAProtocol',
    defaultMessage: 'Select a Protocol...',
    description:
      'Placeholder and accessible name of the protocol dropdown in the Copy Unique URL popover of the Participants table. The researcher picks which protocol the link is for.',
  },
});

export const GenerateParticipationURLButton = memo(
  function GenerateParticipationURLButton({
    participant,
    protocols,
  }: {
    participant: { identifier: string };
    protocols: ProtocolWithInterviews[];
  }) {
    const intl = useAppIntl();

    const [open, setOpen] = useState(false);
    const [selectedProtocol, setSelectedProtocol] =
      useState<ProtocolWithInterviews | null>();

    const copyLink = useCopyLink();

    return (
      <Popover open={open} onOpenChange={(nextOpen) => setOpen(nextOpen)}>
        <PopoverTrigger
          render={<Button size="sm" color="info" icon={<Copy />} />}
        >
          {intl.formatMessage(messages.copyUniqueURL)}
        </PopoverTrigger>
        <PopoverContent
          aria-label={intl.formatMessage(messages.copyUniqueURL)}
          className="flex max-w-sm flex-col"
        >
          <Paragraph intent="smallText">
            {intl.formatMessage(messages.selectAProtocolAndTheURLWill)}
          </Paragraph>
          <SelectField
            aria-label={intl.formatMessage(messages.selectAProtocol)}
            name="protocol"
            size="sm"
            options={protocols.map((p) => ({ value: p.id, label: p.name }))}
            onChange={(value) => {
              const protocol = protocols.find(
                (candidate) => candidate.id === value,
              );

              setSelectedProtocol(protocol);
              if (protocol) {
                copyLink(
                  window.location.origin +
                    participantPath(protocol.id, participant.identifier),
                );
              }

              setSelectedProtocol(null);
            }}
            value={selectedProtocol?.id}
            placeholder={intl.formatMessage(messages.selectAProtocol)}
          />
          <Paragraph intent="smallText" margin="none" className="mt-4">
            {intl.formatMessage(messages.liveVersion)}
          </Paragraph>
        </PopoverContent>
      </Popover>
    );
  },
);
