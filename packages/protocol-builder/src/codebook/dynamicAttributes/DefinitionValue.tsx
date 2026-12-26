import type { ReactNode } from 'react';

import { formatListNodes, useAppIntl } from '@codaco/app-i18n/react';
import {
  type CodebookDynamicAttribute,
  type DynamicAttributeType,
  ownerDefinitionOf,
} from '@codaco/protocol-validation';

import { useSiteReading } from '../../fields/dynamicText/useSiteReading.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import ConditionPreview from '../../rules/ConditionPreview.tsx';
import {
  caseMessage,
  definitionMessages,
  definitionSummary,
  type DescribeDefinitionContext,
  describedValue,
} from './describeDefinition.ts';
import { ownerRuleSubject, ownerValueContext } from './ownerValues.ts';

/**
 * Draws the rules of a condition of the owner as rules are drawn everywhere
 * (`ConditionPreview`): a function by its name and its parameters, as in the
 * rules of the attribute's editor.
 */
const useDrawnRules = (
  context: DescribeDefinitionContext,
): ((conditionId: string) => ReactNode) => {
  const { editingLocale } = useEditingLanguage();
  const { codebook, owner, localization, locale } = context;
  const definition = ownerDefinitionOf(codebook, owner);
  const { conditionReading } = useSiteReading({
    context: ownerValueContext({ codebook, owner }),
    codebook,
    subject: ownerRuleSubject(owner),
    conditions: definition?.conditions ?? {},
    functions: definition?.functions ?? {},
    locale: locale ?? editingLocale,
  });
  return (conditionId) => {
    const { reading, ...condition } = conditionReading(conditionId);
    return (
      <ConditionPreview
        key="rules"
        // The languages of `context`, which a page that lists definitions
        // gives, as it has no editing language of its own.
        condition={{
          ...condition,
          reading: { ...reading, localization, locale },
        }}
      />
    );
  };
};

type DefinitionValueProps = Readonly<{
  definition: CodebookDynamicAttribute;
  context: DescribeDefinitionContext;
}>;

/**
 * What a dynamic attribute's value is, briefly, for a list of them, as
 * `definitionSummary` says it: a Boolean with its rules drawn, and any other in
 * words. Draws nothing where `definitionSummary` says nothing.
 */
export function DefinitionSummary({
  definition,
  context,
}: DefinitionValueProps) {
  const intl = useAppIntl();
  const drawnRules = useDrawnRules(context);
  const summary = definitionSummary(intl, definition, context);
  if (summary === undefined || definition.type !== 'boolean') return summary;
  return intl.formatMessage(definitionMessages.boolean, {
    rules: drawnRules(definition.conditionId),
  });
}

/**
 * What a dynamic attribute's value is, in a whole sentence, for its editor:
 * “The value is the sum of age and 1.” The rules in it are drawn. For a value
 * that is not complete, it says what is still needed.
 */
export function DefinitionSentence({
  type,
  definition,
  context,
}: Omit<DefinitionValueProps, 'definition'> &
  Readonly<{
    type: DynamicAttributeType | undefined;
    definition: CodebookDynamicAttribute | undefined;
  }>) {
  const intl = useAppIntl();
  const drawnRules = useDrawnRules(context);
  const described =
    definition === undefined
      ? undefined
      : describedValue(intl, definition, context);
  if (described === undefined) {
    return intl.formatMessage(
      type === undefined
        ? definitionMessages.noType
        : definitionMessages.undescribed,
    );
  }
  if (described.kind === 'one') {
    return intl.formatMessage(definitionMessages.single, {
      value: described.value,
    });
  }
  if (described.kind === 'boolean') {
    return intl.formatMessage(definitionMessages.booleanSentence, {
      rules: drawnRules(described.conditionId),
    });
  }
  const { cases, otherwise } = described;
  return intl.formatMessage(definitionMessages.single, {
    value: intl.formatMessage(definitionMessages.joinedCases, {
      cases: formatListNodes(
        intl,
        cases.map(({ text }) => text),
        (text, index) => {
          const drawn = cases[index];
          return drawn === undefined
            ? text
            : intl.formatMessage(caseMessage(drawn.when), {
                value: drawn.outcome,
                rules: drawnRules(drawn.conditionId),
              });
        },
        { type: 'unit' },
      ),
      last: intl.formatMessage(definitionMessages.otherwiseCase, {
        value: otherwise,
      }),
    }),
  });
}
