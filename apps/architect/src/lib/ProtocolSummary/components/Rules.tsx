import React, { useContext, useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppDirection, useAppIntl } from '@codaco/app-i18n/react';
import { namingFor } from '@codaco/protocol-builder/fields/dynamicText/valueNaming';
import { resolveTranslation } from '@codaco/protocol-builder/localization/localizedText';
import { functionRuleReadingOf } from '@codaco/protocol-builder/rules/ruleCodebookSource';

import Rule from './Rule';
import SummaryContext from './SummaryContext';
import { SummaryDynamicValuesContext } from './SummaryText';

const messages = defineMessages({
  join: {
    id: 'architect.query.sentence.join',
    defaultMessage: '{join, select, AND {and} OR {or} other {}}',
    description:
      'How adjacent network-filter rules combine. AND and OR are protocol identifiers; translate their displayed labels only.',
  },
});

type JoinProps = {
  value?: string;
};

/**
 * The printable-summary separator between two rules, reading how they combine
 * ("and"/"or"). The editable rule list keeps this information in its Rule
 * Matching field instead of repeating it between cards.
 */
const Join = ({ value = '' }: JoinProps) => {
  const intl = useAppIntl();
  return (
    <div className="w-full py-5 text-center text-current/70 uppercase italic">
      {intl.formatMessage(messages.join, { join: value })}
    </div>
  );
};

export type FilterType = {
  join?: string;
  rules: Array<{
    type: string;
    options: Record<string, unknown>;
  }>;
};

type RulesProps = {
  filter?: FilterType | null;
};

/** The functions of the stage being summarized, as its rules name them. */
const useStageFunctions = () => {
  const intl = useAppIntl();
  const direction = useAppDirection();
  const { protocol } = useContext(SummaryContext);
  const site = useContext(SummaryDynamicValuesContext);
  const { codebook, localization } = protocol;
  return useMemo(() => {
    if (site === undefined) return undefined;
    const { context, conditions } = site;
    return functionRuleReadingOf({
      functions: context.functions ?? {},
      codebook,
      naming: namingFor(intl, {
        context,
        codebook,
        conditions: conditions?.values ?? {},
        labelText: (label) =>
          label === undefined
            ? { text: '' }
            : resolveTranslation(
                label,
                localization,
                localization.defaultLocale,
              ),
        interfaceLanguage: { lang: intl.locale, dir: direction },
      }),
    });
  }, [codebook, direction, intl, localization, site]);
};

const Rules = ({ filter = null }: RulesProps) => {
  const { protocol } = useContext(SummaryContext);
  const functions = useStageFunctions();

  if (!filter) {
    return null;
  }

  const { join, rules } = filter;

  return (
    <div>
      {rules.map((rule, index) => {
        const key = `rule-${rule.type}-${JSON.stringify(rule.options)}`;
        return (
          <React.Fragment key={key}>
            <div className="flex w-full grow items-center gap-6 not-last:mb-2.5">
              <Rule
                rule={rule}
                codebook={protocol.codebook}
                functions={functions}
              />
            </div>
            {index !== rules.length - 1 && join && <Join value={join} />}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default Rules;
