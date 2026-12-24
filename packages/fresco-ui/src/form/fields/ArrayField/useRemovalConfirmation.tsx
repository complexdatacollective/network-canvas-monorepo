'use client';

import { useCallback } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createMessageError,
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';

import type { ConfirmOptions } from '../../../dialogs/DialogProvider';
import useDialog from '../../../dialogs/useDialog';

const messages = defineMessages({
  confirmDeleteTitle: {
    id: 'frescoUi.arrayField.confirmDeleteTitle',
    defaultMessage: 'Delete this {itemLabel}?',
    description:
      'Title of the confirmation raised before one row of a list is deleted, for a list that has named its rows. itemLabel is the list’s own noun for one of its rows, already in the reader’s language.',
  },
  confirmDeleteDescription: {
    id: 'frescoUi.arrayField.confirmDeleteDescription',
    defaultMessage: 'This {itemLabel} will be removed from the list.',
    description:
      'Body of the confirmation raised before one row of a list is deleted, for a list that has named its rows. itemLabel is the list’s own noun for one of its rows, already in the reader’s language.',
  },
  cannotBeUndone: {
    id: 'frescoUi.arrayField.cannotBeUndone',
    defaultMessage: 'This action cannot be undone.',
    description:
      'Body of the confirmation raised before one row of a list is deleted, for a list that has not named its rows.',
  },
  deleteUnavailable: {
    id: 'frescoUi.arrayField.deleteUnavailable',
    defaultMessage:
      'This list stopped accepting changes while you were confirming, so nothing was removed. Try again once the list can be edited.',
    description:
      'Shown inside a delete confirmation when the list it was opened on stopped accepting changes while the reader was still deciding, so nothing was deleted.',
  },
  confirmDeleteAction: {
    id: 'frescoUi.arrayField.confirmDeleteAction',
    defaultMessage: 'Delete {itemLabel}',
    description:
      'Confirm button of the confirmation raised before one row of a list is deleted, for a list that has named its rows. itemLabel is the list’s own noun for one of its rows, already in the reader’s language.',
  },
});

/**
 * One sentence of the delete confirmation, formatted where it is rendered
 * rather than where the dialog was raised.
 *
 * A dialog outlives the click that opened it, and `DialogProvider` formats its
 * own copy on every render, so copy frozen into strings at click time would
 * leave the title, body and action in the language the reader has just left
 * while the rest of the dialog follows the new one.
 */
function DeleteConfirmationMessage({
  message,
  itemLabel,
}: {
  message: MessageDescriptor;
  itemLabel: MessageDescriptor;
}) {
  const intl = useAppIntl();

  return (
    <>
      {intl.formatMessage(message, {
        itemLabel: intl.formatMessage(itemLabel),
      })}
    </>
  );
}

type RemovalConfirmation = Readonly<{
  /** The list's own noun for one of its rows. */
  itemLabel?: MessageDescriptor;
  /** Removes the row. */
  remove: () => void;
  /**
   * Whether the list has stopped accepting changes, asked as the removal is
   * confirmed.
   */
  isUnavailable: () => boolean;
}> &
  Pick<ConfirmOptions, 'finalFocus' | 'dataAttributes'>;

/**
 * The question that a list asks before it removes one of its rows for good.
 * `ArrayField` asks it (`confirmDelete`); a list that draws its rows in
 * another way asks the same one.
 */
export const useRemovalConfirmation = (): ((
  removal: RemovalConfirmation,
) => Promise<void>) => {
  const { confirm } = useDialog();
  return useCallback(
    async ({ itemLabel, remove, isUnavailable, ...options }) => {
      // A named list says what is going; an unnamed one keeps `confirm`'s
      // own "Are you sure? This action cannot be undone.", which is all it
      // can honestly say. Either way the copy goes to the dialog as nodes,
      // so it is formatted in whatever language is active while the dialog
      // is up rather than the one that was active when Delete was clicked.
      await confirm({
        ...options,
        title: itemLabel ? (
          <DeleteConfirmationMessage
            message={messages.confirmDeleteTitle}
            itemLabel={itemLabel}
          />
        ) : undefined,
        description: itemLabel ? (
          <DeleteConfirmationMessage
            message={messages.confirmDeleteDescription}
            itemLabel={itemLabel}
          />
        ) : (
          <AppMessage message={messages.cannotBeUndone} />
        ),
        confirmLabel: itemLabel ? (
          <DeleteConfirmationMessage
            message={messages.confirmDeleteAction}
            itemLabel={itemLabel}
          />
        ) : (
          <AppMessage message={commonMessages.delete} />
        ),
        // A confirmation is a WINDOW, and what the list will accept can
        // change inside it: a list that has gone read-only or disabled since
        // the researcher pressed Delete must not lose a row because they
        // then pressed Delete again. Thrown rather than silently ignored —
        // `confirm` renders a throw as the dialog's own error and leaves it
        // open — so a removal that did not happen is never read as one that
        // did.
        onConfirm: () => {
          if (isUnavailable()) {
            throw new Error(createMessageError(messages.deleteUnavailable));
          }
          remove();
        },
      });
    },
    [confirm],
  );
};
