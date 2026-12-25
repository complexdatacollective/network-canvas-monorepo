import { useAppIntl } from '@codaco/app-i18n/react';
import type { RuleSite } from '@codaco/protocol-validation';

import { useProtocolContext } from '../state/protocolContext.ts';
import type { DataFileRowAttributes } from './dataFileRuleAttributes.ts';
import { ruleSetTargets, ruleSetValidationMessage } from './ruleSet.ts';
import { useStageFunctionRuleReading } from './stageFunctionRules.ts';

/**
 * What is wrong with the rules at `site`, in the language of the interface:
 * judged against the codebook, the stage's functions and, for the filter of a
 * data file, the attributes of its rows, as they are in this render. A field
 * registers its validation once, so read the result through `useLatest` there.
 */
export function useRuleSetVerdict(
  site: RuleSite,
  dataFileRows?: DataFileRowAttributes,
): (value: unknown) => string | undefined {
  const { codebook } = useProtocolContext();
  const intl = useAppIntl();
  const functions = useStageFunctionRuleReading(site);
  return (value) =>
    ruleSetValidationMessage(value, codebook, ruleSetTargets(site), {
      intl,
      ...(functions !== undefined && { functions }),
      ...(dataFileRows !== undefined && { dataFileRows }),
    });
}
