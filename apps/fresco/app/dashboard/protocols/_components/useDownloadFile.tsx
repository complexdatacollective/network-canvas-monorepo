'use client';

import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import type { AcknowledgeDialog } from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useToast } from '@codaco/fresco-ui/Toast';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import type { DownloadOutcome } from '@codaco/protocol-builder/host/editorHost';
import { DownloadRefusalMessage } from '@codaco/protocol-builder/issues/describeProtocolProblems';
import { downloadProtocol } from '~/lib/protocol-editing/downloadProtocol';

const messages = defineMessages({
  downloading: {
    id: 'fresco.useDownloadFile.downloading',
    defaultMessage: 'Downloading protocol...',
    description:
      'Toast shown while the file of a protocol is being downloaded.',
  },
  downloaded: {
    id: 'fresco.useDownloadFile.downloaded',
    defaultMessage: 'Protocol downloaded!',
    description:
      'Toast shown after the file of a protocol has been downloaded.',
  },
  title: {
    id: 'fresco.useDownloadFile.title',
    defaultMessage: 'The protocol was not downloaded',
    description:
      'Title of the dialog shown when the file of a protocol could not be downloaded. The body says why.',
  },
  failed: {
    id: 'fresco.useDownloadFile.failed',
    defaultMessage: 'The server did not send the file. Please try again.',
    description:
      'Body of the dialog shown when the file of a protocol could not be downloaded.',
  },
  missingFiles: {
    id: 'fresco.useDownloadFile.missingFiles',
    defaultMessage:
      '{count, plural, one {The file of this resource could not be read:} other {The files of these resources could not be read:}}',
    description:
      'Shown when a protocol cannot be downloaded because files of its resources, such as images, are missing. A list of the names of the resources follows.',
  },
});

/** Downloads the file of a version or of the draft, or says why it cannot. */
export function useDownloadFile(): Readonly<{
  isDownloading: boolean;
  download: (url: string, protocolName: string) => Promise<void>;
}> {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { add, update, close } = useToast();
  const [isDownloading, setIsDownloading] = useState(false);

  const explain = (
    outcome: Exclude<DownloadOutcome, { status: 'downloaded' }>,
  ): Pick<AcknowledgeDialog, 'description' | 'children'> => {
    switch (outcome.status) {
      case 'refused':
        return {
          children: outcome.refusals.map((problem, index) => (
            <Paragraph key={index}>
              <DownloadRefusalMessage problem={problem} />
            </Paragraph>
          )),
        };
      case 'missingFiles':
        return {
          description: intl.formatMessage(messages.missingFiles, {
            count: outcome.names.length,
          }),
          children: (
            <ul className="list-disc ps-6">
              {outcome.names.map((name) => (
                <li key={name} className="wrap-anywhere">
                  {name}
                </li>
              ))}
            </ul>
          ),
        };
      case 'failed':
      default:
        return { description: intl.formatMessage(messages.failed) };
    }
  };

  return {
    isDownloading,
    download: async (url, protocolName) => {
      if (isDownloading) return;
      setIsDownloading(true);
      const toast = add({
        variant: 'info',
        title: <AppMessage message={messages.downloading} />,
        timeout: 0,
      });
      const outcome = await downloadProtocol(url, protocolName);
      setIsDownloading(false);
      if (outcome.status === 'downloaded') {
        update(toast, {
          variant: 'success',
          title: <AppMessage message={messages.downloaded} />,
          timeout: 5000,
        });
        return;
      }
      close(toast);
      await openDialog({
        type: 'acknowledge',
        intent: 'warning',
        title: intl.formatMessage(messages.title),
        ...explain(outcome),
      });
    },
  };
}
