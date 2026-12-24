'use client';

import { CheckCheck, CloudAlert, LoaderCircle } from 'lucide-react';
import { useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { useProtocol } from './ProtocolContext';

const messages = defineMessages({
  saved: {
    id: 'fresco.SaveStatus.saved',
    defaultMessage: 'Saved',
    description:
      'Shown below the name of the draft of a protocol when all changes are saved.',
  },
  saving: {
    id: 'fresco.SaveStatus.saving',
    defaultMessage: 'Saving…',
    description:
      'Shown below the name of the draft of a protocol while a change is being saved.',
  },
  failed: {
    id: 'fresco.SaveStatus.failed',
    defaultMessage: 'Not saved',
    description:
      'Shown below the name of the draft of a protocol when the last change could not be saved. A button named “Try again” is beside it.',
  },
  retry: {
    id: 'fresco.SaveStatus.retry',
    defaultMessage: 'Try again',
    description:
      'Button that saves a change to the draft of a protocol again after it could not be saved.',
  },
});

const line =
  'mt-2 flex items-center gap-1.5 text-sm leading-5 [@media(max-height:800px)]:mt-1.5';

/** Whether the draft is saved. Only for the person who edits it. */
export default function SaveStatus({
  isStageOpen,
}: Readonly<{
  /** An open stage is saved with Finished Editing, so “Saved” would mislead. */
  isStageOpen: boolean;
}>) {
  const intl = useAppIntl();
  const { client, readOnly } = useProtocol();
  const { subscribe, getSnapshot } = client.saves;
  const saves = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (readOnly) return null;

  if (typeof saves === 'object') {
    return (
      <p role="alert" className={line}>
        <CloudAlert
          aria-hidden
          className="text-destructive-ink size-4 shrink-0"
        />
        <span>{intl.formatMessage(messages.failed)}</span>
        <button
          type="button"
          onClick={saves.retry}
          className="focusable text-link cursor-pointer rounded-xs font-bold underline underline-offset-2"
        >
          {intl.formatMessage(messages.retry)}
        </button>
      </p>
    );
  }
  if (isStageOpen) return null;
  return (
    <p className={`${line} text-text/75`}>
      {saves === 'saved' ? (
        <CheckCheck aria-hidden className="text-success size-4 shrink-0" />
      ) : (
        <LoaderCircle
          aria-hidden
          className="size-4 shrink-0 motion-safe:animate-spin"
        />
      )}
      {intl.formatMessage(messages[saves])}
    </p>
  );
}
