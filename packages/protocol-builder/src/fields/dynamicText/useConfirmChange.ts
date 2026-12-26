import type { RefObject } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { ConfirmOptions } from '@codaco/fresco-ui/dialogs/DialogProvider';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';

import type { ValueDraft } from './functionDraft.ts';
import { losesValues } from './functionPill.ts';

const messages = defineMessages({
  dropTitle: {
    id: 'protocolBuilder.dynamicAttribute.dropParametersTitle',
    defaultMessage: 'Delete values?',
    description:
      'Title of the dialog that asks a researcher to confirm a change to the value of a dynamic attribute, or to the function that a sort rule sorts by, that deletes values chosen for the parameters of a function.',
  },
  dropDescription: {
    id: 'protocolBuilder.dynamicAttribute.dropParametersDescription',
    defaultMessage: 'This change deletes values that you have already set.',
    description:
      'Explanation in the dialog that asks a researcher to confirm a change to the value of a dynamic attribute, or to the function that a sort rule sorts by, that deletes values chosen for the parameters of a function.',
  },
  dropConfirm: {
    id: 'protocolBuilder.dynamicAttribute.dropParametersConfirm',
    defaultMessage: 'Delete values',
    description:
      'Button that confirms a change to the value of a dynamic attribute, or to the function that a sort rule sorts by, that deletes values chosen for the parameters of a function.',
  },
});

/**
 * Where the keyboard goes after a question about a choice from a list: the
 * control that opens the list, which is the first one in `container`. The row
 * that was pressed is gone by then, because the list closes with the choice.
 */
export const listControlIn =
  (container: RefObject<HTMLElement | null>) => (): HTMLElement | null =>
    container.current?.querySelector<HTMLElement>(
      '[data-field-focus-target]',
    ) ?? null;

/**
 * Asks before a change in a form deletes what has been set in the parameters
 * of a function, and makes the change once that is confirmed, or at once where
 * nothing is lost.
 */
export const useConfirmChange = () => {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  return (
    before: ValueDraft,
    after: ValueDraft,
    change: () => void,
    finalFocus?: ConfirmOptions['finalFocus'],
  ) => {
    if (!losesValues(before, after)) {
      change();
      return;
    }
    void confirm({
      title: intl.formatMessage(messages.dropTitle),
      description: intl.formatMessage(messages.dropDescription),
      confirmLabel: intl.formatMessage(messages.dropConfirm),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'destructive',
      ...(finalFocus !== undefined && { finalFocus }),
      onConfirm: change,
    });
  };
};
