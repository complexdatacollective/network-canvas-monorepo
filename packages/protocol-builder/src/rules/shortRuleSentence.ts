import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import type {
  Codebook,
  CodebookDynamicAttribute,
  CodebookDynamicAttributes,
  Variable,
} from '@codaco/protocol-validation';

import { valueNamingMessages } from '../fields/dynamicText/valueNaming.ts';
import type { ConditionDraft } from '../localization/conditionText.ts';
import { isRuleDraft, type RuleDraft } from './rule.ts';
import {
  describeRule,
  type DescribeRuleInput,
  operandReadings,
} from './ruleDescription.ts';

const comparisons = defineMessages({
  EXACTLY: {
    id: 'protocolBuilder.shortRule.exactly',
    defaultMessage: '{attribute} is {value}',
    description:
      'One rule, written briefly, such as “employed is Yes”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
  },
  NOT: {
    id: 'protocolBuilder.shortRule.not',
    defaultMessage: '{attribute} is not {value}',
    description:
      'One rule, written briefly, such as “employed is not Yes”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
  },
  GREATER_THAN: {
    id: 'protocolBuilder.shortRule.greaterThan',
    defaultMessage: '{attribute} is greater than {value}',
    description:
      'One rule, written briefly, such as “age is greater than 18”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
  },
  GREATER_THAN_OR_EQUAL: {
    id: 'protocolBuilder.shortRule.atLeast',
    defaultMessage: '{attribute} is at least {value}',
    description:
      'One rule, written briefly, such as “age is at least 18”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
  },
  LESS_THAN: {
    id: 'protocolBuilder.shortRule.lessThan',
    defaultMessage: '{attribute} is less than {value}',
    description:
      'One rule, written briefly, such as “age is less than 18”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
  },
  LESS_THAN_OR_EQUAL: {
    id: 'protocolBuilder.shortRule.atMost',
    defaultMessage: '{attribute} is at most {value}',
    description:
      'One rule, written briefly, such as “age is at most 18”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
  },
});

/** The comparisons that need no value. */
const answers = defineMessages({
  EXISTS: {
    id: 'protocolBuilder.shortRule.hasAnswer',
    defaultMessage: '{attribute} has an answer',
    description:
      'One rule, written briefly, such as “nickname has an answer”. attribute is the name of an attribute, or a function in words.',
  },
  NOT_EXISTS: {
    id: 'protocolBuilder.shortRule.hasNoAnswer',
    defaultMessage: '{attribute} has no answer',
    description:
      'One rule, written briefly, such as “nickname has no answer”. attribute is the name of an attribute, or a function in words.',
  },
});

const isAboutAnswer = (operator: unknown): operator is keyof typeof answers =>
  typeof operator === 'string' && Object.hasOwn(answers, operator);

const isShort = (operator: unknown): operator is keyof typeof comparisons =>
  typeof operator === 'string' && Object.hasOwn(comparisons, operator);

const asVariable = (attribute: CodebookDynamicAttribute): Variable => {
  const { name } = attribute;
  switch (attribute.type) {
    case 'text':
      return { name, type: 'text' };
    case 'number':
      return { name, type: 'number' };
    case 'boolean':
      return { name, type: 'boolean' };
    case 'datetime':
      return { name, type: 'datetime' };
    case 'categorical':
      return { name, type: 'categorical', options: attribute.options };
  }
  return attribute satisfies never;
};

const withDynamicAttributes = <
  T extends Readonly<{
    variables?: Readonly<Record<string, Variable>>;
    dynamicAttributes?: CodebookDynamicAttributes;
  }>,
>(
  owner: T,
  more: CodebookDynamicAttributes = {},
): T => ({
  ...owner,
  variables: {
    ...owner.variables,
    ...Object.fromEntries(
      Object.entries({ ...owner.dynamicAttributes, ...more }).map(
        ([id, attribute]) => [id, asVariable(attribute)],
      ),
    ),
  },
});

const ownersWithDynamicAttributes = <T extends object>(
  types: Readonly<Record<string, T>> | undefined,
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(types ?? {}).map(([type, owner]) => [
      type,
      withDynamicAttributes(owner),
    ]),
  );

/**
 * The codebook in which `describeRule`, which reads only ordinary attributes,
 * finds the dynamic attributes too: each among the attributes of its owner,
 * and the interview's among the participant's (`asEgoRule`). An id is unique
 * in the codebook, so neither can be taken for another.
 */
const describedCodebook = (codebook: Readonly<Codebook>): Codebook => ({
  ...codebook,
  node: ownersWithDynamicAttributes(codebook.node),
  edge: ownersWithDynamicAttributes(codebook.edge),
  ego: withDynamicAttributes(
    codebook.ego ?? { variables: {} },
    codebook.interview?.dynamicAttributes,
  ),
});

const asEgoRule = (rule: RuleDraft): RuleDraft =>
  rule.type === 'interview' ? { ...rule, type: 'ego' } : rule;

/** What a rule is read with, in the whole codebook of the protocol. */
export type ShortRuleReading = Pick<
  DescribeRuleInput,
  'codebook' | 'functions' | 'localization' | 'locale'
> &
  Readonly<{
    /**
     * Whether an edge rule is about the entity that the reader knows: a rule
     * of an edge's own text or conditions. Any other is about the edges of a
     * node, and names their type.
     */
    aboutEdge?: boolean;
  }>;

/**
 * One rule in a few words, without the entity that it is about ("Age is
 * greater than 17"), where the reader already knows the entity. The attribute
 * may be a dynamic one, or one of the interview's. A rule that compares no
 * attribute, or that compares it in another way, is written as the rule list
 * writes it (`describeRule`).
 */
export const shortRuleSentence = (
  intl: IntlShape,
  rule: unknown,
  { codebook, aboutEdge = false, ...reading }: ShortRuleReading,
): string => {
  if (!isRuleDraft(rule)) return '';
  const { target, attribute, operator, operand, text } = describeRule({
    ...reading,
    rule: asEgoRule(rule),
    codebook: describedCodebook(codebook),
    intl,
  });
  const functionId = rule.options?.function;
  const compared =
    rule.type === 'function' && typeof functionId === 'string'
      ? reading.functions?.label(functionId)
      : target === 'edge' && !aboutEdge
        ? undefined
        : attribute?.label;
  if (compared === undefined) return text;
  if (isAboutAnswer(operator.id)) {
    return intl.formatMessage(answers[operator.id], { attribute: compared });
  }
  if (operand === undefined || !isShort(operator.id)) return text;
  const value = rule.options?.value;
  return intl.formatMessage(comparisons[operator.id], {
    attribute: compared,
    value:
      typeof value === 'boolean'
        ? intl.formatMessage(
            value ? valueNamingMessages.yes : valueNamingMessages.no,
          )
        : intl.formatList(operandReadings(operand), {
            type: operand.listType,
          }),
  });
};

/**
 * The rules of a condition in a few words, each as `shortRuleSentence` writes
 * it, joined as the condition combines them ("Age is greater than 17 and
 * employed is Yes"): what a case that depends on them is called. Empty for a
 * condition with no rules.
 */
export const shortConditionSentence = (
  intl: IntlShape,
  { rules, join }: Pick<ConditionDraft, 'rules' | 'join'>,
  reading: ShortRuleReading,
): string =>
  intl.formatList(
    rules
      .map((rule) => shortRuleSentence(intl, rule, reading))
      .filter((sentence) => sentence !== ''),
    { type: join === 'OR' ? 'disjunction' : 'conjunction' },
  );
