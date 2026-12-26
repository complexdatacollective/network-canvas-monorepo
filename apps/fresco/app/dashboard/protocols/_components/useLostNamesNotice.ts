import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import type { LostNames } from '~/lib/protocol-draft/types';

export const lostNamesMessages = defineMessages({
  title: {
    id: 'fresco.useLostNamesNotice.title',
    defaultMessage: 'The names of the resources could not be recovered',
    description:
      'Title of a message shown when Fresco makes a draft of a protocol, but does not have the original names of its resources. Resources are files, such as images and rosters.',
  },
  description: {
    id: 'fresco.useLostNamesNotice.description',
    defaultMessage:
      'The original protocol file is missing or damaged, so the resources in the draft have the names of their stored files. The files themselves have not changed.',
    description:
      'Explains why the resources in the new draft of a protocol have unfamiliar names. The original protocol file is the file that a researcher imported.',
  },
});

/**
 * Tells the person that a new draft does not have the original names of its
 * resources, if so. Resolves when the person has read it.
 */
export function useLostNamesNotice() {
  const intl = useAppIntl();
  const { openDialog } = useDialog();

  return async ({ namesLost }: LostNames) => {
    if (!namesLost) return;
    await openDialog({
      type: 'acknowledge',
      intent: 'warning',
      title: intl.formatMessage(lostNamesMessages.title),
      description: intl.formatMessage(lostNamesMessages.description),
    });
  };
}
