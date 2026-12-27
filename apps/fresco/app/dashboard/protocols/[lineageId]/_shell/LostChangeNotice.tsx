'use client';

import { useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import type { Readable } from '@codaco/protocol-builder/host/editorHost';

const messages = defineMessages({
  title: {
    id: 'fresco.LostChangeNotice.title',
    defaultMessage: 'Your last changes may not be saved',
    description:
      'Title of the message shown above the draft of a protocol when one or more changes got no answer from the server and cannot be sent again.',
  },
  description: {
    id: 'fresco.LostChangeNotice.description',
    defaultMessage:
      'The server did not confirm the last changes that you made, and they cannot be sent again. Look through the protocol, and make the changes again if they are missing.',
    description:
      'Body of the message shown above the draft of a protocol when one or more changes got no answer from the server and cannot be sent again, for example because another person edits the draft now.',
  },
  dismiss: {
    id: 'fresco.LostChangeNotice.dismiss',
    defaultMessage: 'Close this message',
    description:
      'Name of the button that closes the message about changes to the draft of a protocol that may not be saved.',
  },
});

/** Stays until it is closed, also while the draft can only be read. */
export default function LostChangeNotice({
  lost: { subscribe, getSnapshot, dismiss },
}: Readonly<{ lost: Readable<boolean> & Readonly<{ dismiss: () => void }> }>) {
  const intl = useAppIntl();
  const isLost = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!isLost) return null;

  return (
    <Alert
      variant="destructive"
      dismissible
      dismissLabel={intl.formatMessage(messages.dismiss)}
      onDismissed={dismiss}
      className="pointer-events-auto m-0 max-w-2xl shadow-lg"
    >
      <AlertTitle>{intl.formatMessage(messages.title)}</AlertTitle>
      <AlertDescription>
        {intl.formatMessage(messages.description)}
      </AlertDescription>
    </Alert>
  );
}
