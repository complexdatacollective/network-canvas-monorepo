'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import { useToast } from '@codaco/fresco-ui/Toast';

const messages = defineMessages({
  copying: {
    id: 'fresco.ParticipantsTable.GenerateParticipantURLButton.copyCopyingURLToClipboard',
    defaultMessage: 'Copying URL to clipboard...',
    description:
      'Toast shown while a link to an interview is being copied to the clipboard, on the Protocols page, on the overview of a protocol and in the Participants table.',
  },
  copied: {
    id: 'fresco.ParticipantsTable.GenerateParticipantURLButton.copyURLCopiedToClipboard',
    defaultMessage: 'URL copied to clipboard!',
    description:
      'Success toast shown after a link to an interview has been copied to the clipboard.',
  },
  notCopied: {
    id: 'fresco.ParticipantsTable.GenerateParticipantURLButton.failedToCopyURLToClipboard',
    defaultMessage: 'Failed to copy URL to clipboard.',
    description:
      'Error toast shown when copying a link to an interview failed, for example because the browser refused access.',
  },
});

export function useCopyLink() {
  const { promise } = useToast();
  return (url: string) =>
    void promise(navigator.clipboard.writeText(url), {
      loading: { description: <AppMessage message={messages.copying} /> },
      success: { description: <AppMessage message={messages.copied} /> },
      error: { description: <AppMessage message={messages.notCopied} /> },
    });
}
