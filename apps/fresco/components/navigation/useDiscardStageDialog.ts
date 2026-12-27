'use client';

import { useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';

const messages = defineMessages({
  title: {
    id: 'fresco.discardStageDialog.title',
    defaultMessage: 'Discard unsaved stage changes?',
    description:
      'Title of the dialog shown when a researcher leaves the stage editor while the stage has changes that were not saved.',
  },
  description: {
    id: 'fresco.discardStageDialog.description',
    defaultMessage:
      'The changes that you made in this stage have not been saved to the protocol. If you leave now, those changes will be discarded, and the last saved version of the stage will remain.',
    description:
      'Body of the dialog shown when a researcher leaves the stage editor while the stage has changes that were not saved.',
  },
  keepEditing: {
    id: 'fresco.discardStageDialog.keepEditing',
    defaultMessage: 'Keep editing',
    description:
      'Button that closes the dialog about unsaved stage changes and returns the researcher to the stage editor, with the changes kept.',
  },
  discard: {
    id: 'fresco.discardStageDialog.discard',
    defaultMessage: 'Discard changes and leave',
    description:
      'Button in the dialog about unsaved stage changes that discards the changes and leaves the stage editor.',
  },
});

/** The question of an open stage, for the `ask` of its leave check. */
export function useDiscardStageDialog(): () => Promise<boolean> {
  const intl = useAppIntl();
  const { openDialog } = useDialog();

  return useCallback(async () => {
    const answer = await openDialog({
      type: 'choice',
      intent: 'destructive',
      title: intl.formatMessage(messages.title),
      description: intl.formatMessage(messages.description),
      actions: {
        primary: { label: intl.formatMessage(messages.discard), value: true },
        cancel: {
          label: intl.formatMessage(messages.keepEditing),
          value: false,
        },
      },
    });
    return answer === true;
  }, [intl, openDialog]);
}
