'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useLeaveCheck } from '~/components/navigation/LeaveGuard';
import type { ProtocolEditingClient } from '~/lib/protocol-editing/client';
import { isDraftGone } from '~/lib/protocol-editing/leaseAccess';

const messages = defineMessages({
  title: {
    id: 'fresco.useSaveCheck.title',
    defaultMessage: 'Your last change is not saved',
    description:
      'Title of the dialog shown when a person leaves the draft of a protocol and the last change could not be saved.',
  },
  description: {
    id: 'fresco.useSaveCheck.description',
    defaultMessage:
      'The last change that you made to the protocol could not be saved. If you leave now, that change will be lost.',
    description:
      'Body of the dialog shown when a person leaves the draft of a protocol and the last change could not be saved.',
  },
  retry: {
    id: 'fresco.useSaveCheck.retry',
    defaultMessage: 'Try again',
    description:
      'Button that saves the last change to a protocol again, and then leaves the page if that succeeds.',
  },
  leave: {
    id: 'fresco.useSaveCheck.leave',
    defaultMessage: 'Leave without saving',
    description:
      'Button that leaves the draft of a protocol although the last change is not saved.',
  },
  stay: {
    id: 'fresco.useSaveCheck.stay',
    defaultMessage: 'Keep editing',
    description:
      'Button that closes the dialog about a change that is not saved, and stays on the page.',
  },
});

/** Leaving waits for a change that is being saved, and asks if that fails. */
export function useSaveCheck({ saves, lease }: ProtocolEditingClient): void {
  const intl = useAppIntl();
  const { openDialog } = useDialog();

  useLeaveCheck({
    hasUnsaved: () =>
      !isDraftGone(lease.getSnapshot()) && saves.getSnapshot() !== 'saved',
    ask: async () => {
      while (!(await saves.settled())) {
        // The change is lost. A message on the page says so.
        if (typeof saves.getSnapshot() === 'string') return false;
        const answer = await openDialog({
          type: 'choice',
          intent: 'warning',
          title: intl.formatMessage(messages.title),
          description: intl.formatMessage(messages.description),
          actions: {
            primary: {
              label: intl.formatMessage(messages.retry),
              value: 'retry',
            },
            secondary: {
              label: intl.formatMessage(messages.leave),
              value: 'leave',
            },
            cancel: { label: intl.formatMessage(messages.stay), value: null },
          },
        });
        if (answer !== 'retry') return answer === 'leave';
        const failed = saves.getSnapshot();
        if (typeof failed === 'string') return false;
        failed.retry();
      }
      return true;
    },
  });
}
