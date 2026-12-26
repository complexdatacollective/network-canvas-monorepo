import { useContext } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  describeRule,
  type FunctionRuleReading,
} from '@codaco/protocol-builder/rules/ruleDescription';
import RulePreview from '@codaco/protocol-builder/rules/RulePreview';
import type { Codebook } from '@codaco/protocol-validation';

import SummaryContext from './SummaryContext';

type RuleProps = {
  /** A stored rule, exactly as the protocol holds it. */
  rule: unknown;
  codebook: Codebook;
  /** The uses of functions that the rule can compare the results of. */
  functions?: FunctionRuleReading | undefined;
};

/**
 * One rule of a filter, read back as a sentence in the printable summary.
 *
 * Both the sentence and the markup come from the builder package, which is
 * where the rule list the researcher edits gets them: a summary that resolved
 * the codebook itself is a second answer to what a rule says, and the two had
 * already disagreed about whether the ego "has" or is "where" an attribute.
 */
const Rule = ({ rule, codebook, functions }: RuleProps) => {
  const intl = useAppIntl();
  const { protocol } = useContext(SummaryContext);

  return (
    <RulePreview
      codebook={codebook}
      description={describeRule({
        rule,
        codebook,
        intl,
        localization: protocol.localization,
        ...(functions === undefined ? {} : { functions }),
      })}
      variant="summary"
    />
  );
};

export default Rule;
