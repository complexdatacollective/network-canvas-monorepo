'use client';

import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useToast } from '@codaco/fresco-ui/Toast';
import { isBuiltInWordingSummary } from '@codaco/protocol-builder-core/download/defaultLanguageText';
import type { DownloadRefusal } from '@codaco/protocol-builder-core/download/downloadRefusal';
import {
  isFallbackLanguageMissing,
  isLabelCollisionsSummary,
} from '@codaco/protocol-builder-core/download/downloadRefusal';
import type { DownloadOutcome } from '@codaco/protocol-builder/host/editorHost';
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
  refused: {
    id: 'fresco.useDownloadFile.refused',
    defaultMessage:
      'Network Canvas cannot use the protocol yet. Fix the following in the draft, then download it again:',
    description:
      'Shown when the draft of a protocol cannot be downloaded. A list of problems follows.',
  },
  fallbackLanguage: {
    id: 'fresco.useDownloadFile.fallbackLanguage',
    defaultMessage: 'The protocol needs a fallback language.',
    description:
      'Reason why the draft of a protocol cannot be downloaded: Network Canvas has no wording in the default language of the protocol, so the person has to choose another language for that wording.',
  },
  builtInWording: {
    id: 'fresco.useDownloadFile.builtInWording',
    defaultMessage:
      'Some wording of Network Canvas is not translated into the default language of the protocol.',
    description:
      'Reason why the draft of a protocol cannot be downloaded: built-in wording, such as the labels of buttons, has no translation.',
  },
  finishText: {
    id: 'fresco.useDownloadFile.finishText',
    defaultMessage:
      'The stage that ends the interview has no wording in the default language of the protocol.',
    description:
      'Reason why the draft of a protocol cannot be downloaded: the last stage has no heading or no message.',
  },
  labels: {
    id: 'fresco.useDownloadFile.labels',
    defaultMessage:
      'Some labels that participants choose between are the same.',
    description:
      'Reason why the draft of a protocol cannot be downloaded: two options of an attribute, or two diseases of a stage, have the same label.',
  },
  missingFiles: {
    id: 'fresco.useDownloadFile.missingFiles',
    defaultMessage:
      '{count, plural, one {The file of this resource could not be read:} other {The files of these resources could not be read:}}',
    description:
      'Shown when a protocol cannot be downloaded because files of its resources, such as images, are missing. A list of the names of the resources follows.',
  },
  ok: {
    id: 'fresco.useDownloadFile.ok',
    defaultMessage: 'OK',
    description:
      'Button that closes the dialog about a protocol that could not be downloaded.',
  },
});

const reasonOf = (refusal: DownloadRefusal) => {
  if (isFallbackLanguageMissing(refusal)) return messages.fallbackLanguage;
  if (isLabelCollisionsSummary(refusal)) return messages.labels;
  return isBuiltInWordingSummary(refusal)
    ? messages.builtInWording
    : messages.finishText;
};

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
  ) => {
    switch (outcome.status) {
      case 'refused':
        return {
          text: intl.formatMessage(messages.refused),
          items: outcome.refusals.map((refusal) =>
            intl.formatMessage(reasonOf(refusal)),
          ),
        };
      case 'missingFiles':
        return {
          text: intl.formatMessage(messages.missingFiles, {
            count: outcome.names.length,
          }),
          items: outcome.names,
        };
      case 'failed':
      default:
        return { text: intl.formatMessage(messages.failed), items: [] };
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
      const outcome = await downloadProtocol(url, protocolName)
        .catch(() => ({ status: 'failed' }) as const)
        .finally(() => setIsDownloading(false));
      if (outcome.status === 'downloaded') {
        update(toast, {
          variant: 'success',
          title: <AppMessage message={messages.downloaded} />,
          timeout: 5000,
        });
        return;
      }
      close(toast);
      const { text, items } = explain(outcome);
      await openDialog({
        type: 'acknowledge',
        intent: 'warning',
        title: intl.formatMessage(messages.title),
        description: text,
        children: items.length > 0 && (
          <ul className="list-disc ps-6">
            {items.map((item) => (
              <li key={item} className="wrap-anywhere">
                {item}
              </li>
            ))}
          </ul>
        ),
        actions: {
          primary: { label: intl.formatMessage(messages.ok), value: true },
        },
      });
    },
  };
}
