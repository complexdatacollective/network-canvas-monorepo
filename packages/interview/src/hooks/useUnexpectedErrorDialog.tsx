'use client';

import { type ReactNode, useCallback } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';

/**
 * Returns a function that tells the participant about an error they could not
 * have caused and cannot correct, such as an interview that could not be
 * finished or an answer that could not be saved. It opens one dialog, and
 * resolves once the participant has closed it.
 */
export default function useUnexpectedErrorDialog() {
  const { openDialog } = useDialog();

  return useCallback(
    async (description?: ReactNode) => {
      await openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: <AppMessage message={commonMessages.genericError} />,
        description,
        actions: {
          primary: {
            label: <AppMessage message={commonMessages.continue} />,
            value: true,
          },
        },
      });
    },
    [openDialog],
  );
}
