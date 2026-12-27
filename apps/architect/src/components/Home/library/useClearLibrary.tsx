import { createElement, useCallback } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { clearAllStorage } from '~/utils/assetDB';
import { reportError } from '~/utils/reportError';

import type { ResolveFocus } from '../useLeaving';

const messages = defineMessages({
  removeAllData: {
    id: 'architect.home.libraryPanel.removeAllData',
    defaultMessage: 'Remove all data?',
    description:
      'Title of the dialog that asks the researcher to confirm deleting every saved protocol from this device.',
  },
  clearAllKeepsSchema8Protocols: {
    id: 'architect.home.libraryPanel.clearAllKeepsSchema8Protocols',
    defaultMessage:
      'Every protocol and resource saved in this version of Architect will be permanently removed. This cannot be undone. Schema 8 protocols stay in Architect 8 and are not removed.',
    description:
      "Description in the dialog that asks for confirmation after the researcher presses the button “Clear all locally saved protocols”. Only this version of Architect's own library is removed; protocols that belong to Architect 8 (schema 8) are kept, because they live in Architect 8's separate library on the same device.",
  },
  removeAll: {
    id: 'architect.home.libraryPanel.removeAll',
    defaultMessage: 'Remove all',
    description:
      'Confirm button of the dialog that deletes every saved protocol from this device.',
  },
  couldNotRemoveData: {
    id: 'architect.home.libraryPanel.couldNotRemoveData',
    defaultMessage: 'Could not remove data',
    description:
      'Title of the error dialog shown when deleting all saved protocols fails.',
  },
  architectSStoredDataCouldNotBe: {
    id: 'architect.home.libraryPanel.architectSStoredDataCouldNotBe',
    defaultMessage: "Architect's stored data could not be removed.",
    description:
      'Body of the error dialog shown when deleting all saved protocols fails.',
  },
});

/**
 * Asks for confirmation, and then removes everything that this version of
 * Architect has saved on the device.
 */
export const useClearLibrary = () => {
  const { openDialog } = useDialog();
  return useCallback(
    async (finalFocus: ResolveFocus) => {
      const confirmed = await openDialog({
        type: 'choice',
        intent: 'destructive',
        title: createElement(AppMessage, { message: messages.removeAllData }),
        description: createElement(AppMessage, {
          message: messages.clearAllKeepsSchema8Protocols,
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, { message: messages.removeAll }),
            value: true,
          },
          cancel: {
            label: createElement(AppMessage, {
              message: commonMessages.cancel,
            }),
            value: false,
          },
        },
        finalFocus,
      });
      if (!confirmed) {
        return;
      }
      try {
        await clearAllStorage();
      } catch (error) {
        reportError(error);
        void openDialog({
          type: 'acknowledge',
          intent: 'destructive',
          title: createElement(AppMessage, {
            message: messages.couldNotRemoveData,
          }),
          description: createElement(AppMessage, {
            message: messages.architectSStoredDataCouldNotBe,
          }),
          finalFocus,
        });
      }
    },
    [openDialog],
  );
};
