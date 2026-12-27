import { useCallback } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';

import { validationSectionMessages } from '../codebookMessages.ts';

/**
 * Asks before a Validation section is switched off over rules it contains.
 *
 * `fromAttribute` is whether any of them belong to an attribute that the
 * codebook already has, so that removing them affects every stage that uses
 * it. The rules of an attribute that is still being created, and the dates of
 * a network composer's field, belong to that field alone.
 */
export function useConfirmRemoveRules() {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  return useCallback(
    async (fromAttribute: boolean): Promise<boolean> =>
      (await confirm({
        title: intl.formatMessage(validationSectionMessages.clearTitle),
        description: intl.formatMessage(
          fromAttribute
            ? validationSectionMessages.clearDescription
            : validationSectionMessages.clearFieldDescription,
        ),
        confirmLabel: intl.formatMessage(
          validationSectionMessages.clearConfirm,
        ),
        cancelLabel: intl.formatMessage(commonMessages.cancel),
        intent: 'warning',
        onConfirm: () => undefined,
      })) === true,
    [confirm, intl],
  );
}
