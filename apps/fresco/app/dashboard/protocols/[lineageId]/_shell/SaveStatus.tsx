'use client';

import { CheckCheck, CloudAlert, LoaderCircle } from 'lucide-react';
import { useSyncExternalStore } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { useProtocol } from './ProtocolContext';

const messages = defineMessages({
  saved: {
    id: 'fresco.SaveStatus.saved',
    defaultMessage: 'Saved',
    description:
      'Shown in the bar below the editor of a protocol when all changes are saved.',
  },
  saving: {
    id: 'fresco.SaveStatus.saving',
    defaultMessage: 'Saving…',
    description:
      'Shown in the bar below the editor of a protocol while a change is being saved.',
  },
  failed: {
    id: 'fresco.SaveStatus.failed',
    defaultMessage: 'Not saved',
    description:
      'Shown in the bar below the editor of a protocol when the last change could not be saved. A button named “Try again” is beside it.',
  },
});

const line = 'flex shrink-0 items-center gap-x-1.5 px-2 text-sm leading-5';

export const useSaves = () => {
  const { subscribe, getSnapshot } = useProtocol().client.saves;
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
};

/** Whether the draft is saved. Only for the person who edits it. */
export default function SaveStatus({
  isStageOpen,
}: Readonly<{
  /** An open stage is saved with Finished Editing, so “Saved” would mislead. */
  isStageOpen: boolean;
}>) {
  const intl = useAppIntl();
  const { readOnly } = useProtocol();
  const saves = useSaves();
  if (readOnly) return null;

  if (typeof saves === 'object') {
    return (
      <p role="alert" className={line}>
        <CloudAlert aria-hidden className="size-4 shrink-0" />
        <span>{intl.formatMessage(messages.failed)}</span>
        <button
          type="button"
          onClick={saves.retry}
          className="focusable cursor-pointer rounded-xs font-bold underline underline-offset-2"
        >
          {intl.formatMessage(commonMessages.retry)}
        </button>
      </p>
    );
  }
  if (isStageOpen) return null;
  return (
    <p role="status" className={`${line} text-current/80`}>
      {saves === 'saved' ? (
        <CheckCheck aria-hidden className="size-4 shrink-0" />
      ) : (
        <LoaderCircle
          aria-hidden
          className="size-4 shrink-0 motion-safe:animate-spin"
        />
      )}
      <span className="max-tablet-landscape:sr-only">
        {intl.formatMessage(messages[saves])}
      </span>
    </p>
  );
}
