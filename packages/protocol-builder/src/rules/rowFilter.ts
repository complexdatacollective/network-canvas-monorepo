import { useCallback, useContext, useMemo } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';
import type { RuleSite } from '@codaco/protocol-validation';

import type { DataFileRowAttributes } from './dataFileRuleAttributes.ts';
import { ruleSetRules } from './ruleSet.ts';
import { useRuleSetFieldValidation } from './useRuleSetValidation.ts';
import { useRuleSetVerdict } from './useRuleSetVerdict.ts';

/** The field a row holds its own filter at: a side panel's, a preset's. */
const ROW_FILTER_FIELD = 'filter';

/**
 * A row's filter held to the codebook as it stands NOW: a collaborator can
 * delete a type or an attribute that its rules name while the row's dialog is
 * open.
 *
 * The stage-level counterpart is `useRuleSetValidation`, which reads the
 * stage's form; this one is for a filter inside a row's own dialog form. Both
 * report the same problems at the same moments (`useRuleSetFieldValidation`).
 */
export function useRowFilterValidation(
  site: RuleSite,
  /**
   * The attributes that the rows of the row's data file carry, for a filter
   * that reads those rows; see `DataFileRowAttributesProvider`. Read like the
   * site, because the researcher can change the mapping while the dialog
   * is open.
   */
  dataFileRows?: DataFileRowAttributes,
) {
  const storeApi = useContext(FormStoreContext);
  const { [ROW_FILTER_FIELD]: value } = useFormValue([ROW_FILTER_FIELD]);
  const verdict = useRuleSetVerdict(site, dataFileRows);
  const custom = useRuleSetFieldValidation({
    storeApi,
    name: ROW_FILTER_FIELD,
    value,
    verdict,
  });
  return useMemo(() => ({ custom }), [custom]);
}

/** What switching a row's filter off destroys, in the row's own words. */
export type RowFilterClearWords = Readonly<{
  title: MessageDescriptor;
  description: MessageDescriptor;
  confirmLabel: MessageDescriptor;
}>;

/**
 * A row's own filter switch: on when there is something to switch off, and
 * asking before it throws anything away.
 *
 * The stage-level counterpart is `NetworkFilterSection`'s capability, and
 * reads the same: a researcher who has narrowed a stage meets the same
 * question when they narrow a panel or a preset.
 *
 * Cleared here rather than left to the collapsed group's unmount, for the
 * reason `BuilderSection` states: a field parked behind a closed group is not
 * unmounted again, so its value would survive and be written back with the
 * row.
 */
export function useRowFilterCapability(
  committed: unknown,
  words: RowFilterClearWords,
) {
  const intl = useAppIntl();
  const storeApi = useContext(FormStoreContext);
  const { confirm } = useDialog();
  // The row as it was opened, not as it stands: this decides whether the
  // switch STARTS on, and a live read would reopen the group under the
  // researcher the moment they cleared it.
  const hasRules = ruleSetRules(committed).length > 0;

  const requestFilterOpenChange = useCallback(
    async (open: boolean) => {
      if (open) return true;
      const state = storeApi?.getState();
      const filter = state?.hasValue(ROW_FILTER_FIELD)
        ? state.getValue(ROW_FILTER_FIELD)
        : undefined;
      if (ruleSetRules(filter).length > 0) {
        const confirmed = await confirm({
          title: intl.formatMessage(words.title),
          description: intl.formatMessage(words.description),
          confirmLabel: intl.formatMessage(words.confirmLabel),
          cancelLabel: intl.formatMessage(commonMessages.cancel),
          intent: 'warning' as const,
          onConfirm: () => undefined,
        });
        if (confirmed !== true) return false;
      }
      // Absent rather than an empty rule set: the schema has no way to say
      // "filtered by nothing", and an empty one is refused.
      state?.setFieldValue(ROW_FILTER_FIELD, undefined);
      return true;
    },
    [confirm, intl, storeApi, words],
  );

  return { hasRules, requestFilterOpenChange };
}
