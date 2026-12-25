import type { IntlShape } from '@codaco/app-i18n/messages';
import { describeRule } from '@codaco/protocol-builder/rules/ruleDescription';
import type { CurrentProtocol, Filter } from '@codaco/protocol-validation';

/** The rules of a filter as one clause, such as “Age is less than 18”. */
export const describeCondition = (
  { rules, join }: Filter,
  {
    codebook,
    localization,
  }: Pick<CurrentProtocol, 'codebook' | 'localization'>,
  intl: IntlShape,
): string =>
  intl.formatList(
    rules
      .map((rule) => describeRule({ rule, codebook, intl, localization }).text)
      .filter((sentence) => sentence !== ''),
    { type: join === 'OR' ? 'disjunction' : 'conjunction' },
  );
