'use client';

import { type ReactNode, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { NativeLink } from '@codaco/fresco-ui/NativeLink';
import type { Readable } from '@codaco/protocol-builder/host/editorHost';

const messages = defineMessages({
  title: {
    id: 'fresco.SignedOutNotice.title',
    defaultMessage: 'You are signed out',
    description:
      'Title of the message shown above a protocol when the person was signed out while the page was open.',
  },
  description: {
    id: 'fresco.SignedOutNotice.description',
    defaultMessage:
      'Keep this page open, because changes that are not saved exist only here. <link>Sign in again in a new tab</link>, then return to this page to continue.',
    description:
      'Body of the message shown above a protocol when the person was signed out while the page was open. The link element opens the sign-in page in a new tab.',
  },
});

const signInLink = (chunks: ReactNode) => (
  <NativeLink href="/signin" target="_blank" rel="noreferrer">
    {chunks}
  </NativeLink>
);

/**
 * Says that nothing can be saved until the person signs in. The page stays as
 * it is, so that nothing that was typed is lost.
 */
export default function SignedOutNotice({
  signedOut: { subscribe, getSnapshot },
}: Readonly<{ signedOut: Readable<boolean> }>) {
  const intl = useAppIntl();
  const isSignedOut = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!isSignedOut) return null;

  return (
    <div className="pointer-events-none fixed inset-x-4 top-[calc(var(--top-bar-height)+0.5rem)] z-50 flex justify-center print:hidden">
      <Alert
        variant="destructive"
        className="pointer-events-auto m-0 max-w-2xl shadow-lg"
      >
        <AlertTitle>{intl.formatMessage(messages.title)}</AlertTitle>
        <AlertDescription>
          {intl.formatMessage(messages.description, {
            link: signInLink,
          })}
        </AlertDescription>
      </Alert>
    </div>
  );
}
