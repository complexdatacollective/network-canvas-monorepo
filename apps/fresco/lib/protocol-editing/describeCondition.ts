import type { IntlShape } from '@codaco/app-i18n/messages';
import { functionReadingAtSite } from '@codaco/protocol-builder/rules/functionReadingAtSite';
import { describeRule } from '@codaco/protocol-builder/rules/ruleDescription';
import {
  type CurrentProtocol,
  type Filter,
  stageDynamicValueContext,
} from '@codaco/protocol-validation';

/**
 * The rules of a filter of a stage as one clause, such as “Age is less than
 * 18”. The stage declares the functions that its rules compare.
 */
export const describeCondition = (
  { rules, join }: Filter,
  stageId: string,
  protocol: Pick<CurrentProtocol, 'codebook' | 'localization' | 'stages'>,
  intl: IntlShape,
): string => {
  const { codebook, localization, stages } = protocol;
  const stage = stages.find(({ id }) => id === stageId);
  const conditions =
    stage !== undefined && 'conditions' in stage ? stage.conditions : undefined;
  const functions = functionReadingAtSite(
    {
      context: stageDynamicValueContext({ codebook, stage }),
      conditions: {
        values: conditions ?? {},
        codebook,
        subject: undefined,
        allowEgoRules: true,
      },
    },
    protocol,
    intl,
  );
  return intl.formatList(
    rules
      .map(
        (rule) =>
          describeRule({ rule, codebook, intl, localization, functions }).text,
      )
      .filter((sentence) => sentence !== ''),
    { type: join === 'OR' ? 'disjunction' : 'conjunction' },
  );
};
