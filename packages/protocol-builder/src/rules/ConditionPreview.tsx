import { formatListNodes, useAppIntl } from '@codaco/app-i18n/react';

import { describeRule } from './ruleDescription.ts';
import RulePreview from './RulePreview.tsx';
import {
  type ConditionReading,
  shortRuleSentence,
} from './shortRuleSentence.ts';

/**
 * The rules of a condition on one line of text, each drawn in a few words
 * (`RulePreview`) and joined as the condition combines them: what
 * `shortConditionSentence` writes, for a place that can draw it.
 */
export default function ConditionPreview({
  condition: { rules, join, reading },
}: Readonly<{ condition: ConditionReading }>) {
  const intl = useAppIntl();
  const { aboutEdge = false, ...source } = reading;
  const written = rules
    .map((rule) => ({
      rule,
      sentence: shortRuleSentence(intl, rule, reading),
    }))
    .filter(({ sentence }) => sentence !== '');
  return (
    <>
      {formatListNodes(
        intl,
        written.map(({ sentence }) => sentence),
        (sentence, index) => (
          // In the direction of the interface, whose words it is written in.
          <bdi dir={intl.direction}>
            {written[index] === undefined ? (
              sentence
            ) : (
              <RulePreview
                description={describeRule({
                  ...source,
                  rule: written[index].rule,
                  intl,
                })}
                codebook={reading.codebook}
                brief
                aboutEdge={aboutEdge}
              />
            )}
          </bdi>
        ),
        { type: join === 'OR' ? 'disjunction' : 'conjunction' },
      )}
    </>
  );
}
