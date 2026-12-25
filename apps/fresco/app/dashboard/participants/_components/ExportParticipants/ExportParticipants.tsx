'use client';

import { useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import { useToast } from '@codaco/fresco-ui/Toast';
import type { ParticipantExportRow } from '~/actions/participants';
import { useDownload } from '~/hooks/useDownload';
import type { ProtocolWithInterviews } from '~/queries/protocols';
import stringifyCSV from '~/utils/stringifyCSV';

const messages = defineMessages({
  success: {
    id: 'fresco.participants.ExportParticipants.ExportParticipants.success',
    defaultMessage: 'Success',
    description:
      "Title of the success toast on the Participants page after the participant list has been downloaded as a CSV file with each participant's interview links.",
  },
  participantsExportedSuccessfully: {
    id: 'fresco.participants.ExportParticipants.ExportParticipants.participantsExportedSuccessfully',
    defaultMessage: 'Participants exported successfully',
    description:
      'Body of the success toast on the Participants page after the participant list (with personal interview links) was downloaded as a CSV file.',
  },
  error: {
    id: 'fresco.participants.ExportParticipants.ExportParticipants.error',
    defaultMessage: 'Error',
    description:
      'Title of the error toast on the Participants page when exporting the participant list as a CSV file failed.',
  },
  anErrorOccurredWhileExportingParticipants: {
    id: 'fresco.participants.ExportParticipants.ExportParticipants.anErrorOccurredWhileExportingParticipants',
    defaultMessage: 'An error occurred while exporting participants',
    description:
      'Body of the error toast on the Participants page when exporting the participant list (identifiers, labels and interview links) as a CSV file failed.',
  },
});

export function useExportParticipants(protocols: ProtocolWithInterviews[]) {
  const download = useDownload();
  const { add } = useToast();

  return useCallback(
    (participants: ParticipantExportRow[]) => {
      try {
        const columns = protocols.map((protocol) => {
          const name = protocol.name.replace(/\.netcanvas$/i, '');
          const isShared = protocols.some(
            (other) =>
              other.id !== protocol.id &&
              other.name.replace(/\.netcanvas$/i, '') === name,
          );
          return {
            protocolId: protocol.id,
            title: `interview_url_${name}${isShared ? `_${protocol.id}` : ''}`,
          };
        });
        const csvData = participants.map((participant) => {
          const row: Record<string, string> = {
            id: participant.id,
            identifier: participant.identifier,
            label: participant.label ?? '',
          };

          for (const { protocolId, title } of columns) {
            // The onboard route only reads `participantIdentifier`; this must
            // match the URL built by GenerateParticipantURLButton.
            row[title] =
              `${window.location.origin}/onboard/${protocolId}/?participantIdentifier=${encodeURIComponent(
                participant.identifier,
              )}`;
          }

          return row;
        });

        const csv = stringifyCSV(csvData);
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        download(url, 'participants.csv');
        URL.revokeObjectURL(url);

        add({
          title: <AppMessage message={messages.success} />,
          description: (
            <AppMessage message={messages.participantsExportedSuccessfully} />
          ),
          variant: 'success',
        });
      } catch (error) {
        add({
          title: <AppMessage message={messages.error} />,
          description: (
            <AppMessage
              message={messages.anErrorOccurredWhileExportingParticipants}
            />
          ),
          variant: 'destructive',
        });
      }
    },
    [protocols, download, add],
  );
}
