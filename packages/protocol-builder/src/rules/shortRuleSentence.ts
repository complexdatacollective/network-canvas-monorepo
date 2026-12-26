import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';

import type { ConditionDraft } from '../localization/conditionText.ts';
import {
  describeRule,
  type DescribeRuleInput,
  operandReadings,
  type RuleDescription,
  type RuleDescriptionOperand,
} from './ruleDescription.ts';

const comparisons = defineMessages({
  EXACTLY: {
    id: 'protocolBuilder.shortRule.exactly',
    defaultMessage: '{attribute} is {value}',
    description:
      'One rule, written briefly, such as “employed is true”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
  },
  NOT: {
    id: 'protocolBuilder.shortRule.not',
    defaultMessage: '{attribute} is not {value}',
    description:
      'One rule, written briefly, such as “employed is not true”. attribute is the name of an attribute, or a function in words; value is what it is compared with.',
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
const withoutValue = defineMessages({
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
  MOST: {
    id: 'protocolBuilder.shortRule.most',
    defaultMessage: '{attribute} is the highest among nodes of its type',
    description:
      'One rule, written briefly, such as “Number of edges (Friend) is the highest among nodes of its type”: the result of a function is higher for the node than for the other nodes of the same node type. attribute is a function in words.',
  },
  FEWEST: {
    id: 'protocolBuilder.shortRule.fewest',
    defaultMessage: '{attribute} is the lowest among nodes of its type',
    description:
      'One rule, written briefly, such as “Number of edges (Friend) is the lowest among nodes of its type”: the result of a function is lower for the node than for the other nodes of the same node type. attribute is a function in words.',
  },
});

const needsNoValue = (
  operator: unknown,
): operator is keyof typeof withoutValue =>
  typeof operator === 'string' && Object.hasOwn(withoutValue, operator);

const isShort = (operator: unknown): operator is keyof typeof comparisons =>
  typeof operator === 'string' && Object.hasOwn(comparisons, operator);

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

/** A rule in a few words: one message, and what goes in its places. */
type ShortRule = Readonly<{
  message: MessageDescriptor;
  /** What is compared: the name of an attribute, or a function in words. */
  compared: string;
  /** What goes in the place of the value, where the message has one. */
  operand: RuleDescriptionOperand | undefined;
}>;

/**
 * How a rule is written in a few words, without the entity that it is about,
 * where the reader already knows the entity. `shortRuleSentence` writes it and
 * `RulePreview` draws it, both from this, so that they always say the same.
 *
 * Undefined for a rule that is written as the rule list writes it: one that
 * compares no attribute, or that compares it in another way.
 */
export const shortRuleOf = (
  intl: IntlShape,
  description: RuleDescription,
  aboutEdge = false,
): ShortRule | undefined => {
  const { target, attribute, operator, operand } = description;
  const compared =
    description.function !== undefined
      ? description.function.missing
        ? undefined
        : description.function.label
      : target === 'edge' && !aboutEdge
        ? undefined
        : attribute?.label;
  if (compared === undefined) return undefined;
  if (needsNoValue(operator.id)) {
    return {
      message: withoutValue[operator.id],
      compared,
      operand: undefined,
    };
  }
  if (operand === undefined || !isShort(operator.id)) return undefined;
  return { message: comparisons[operator.id], compared, operand };
};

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
  { aboutEdge = false, ...reading }: ShortRuleReading,
): string => {
  const description = describeRule({ ...reading, rule, intl });
  const short = shortRuleOf(intl, description, aboutEdge);
  if (short === undefined) return description.text;
  const { message, compared, operand } = short;
  return intl.formatMessage(message, {
    attribute: compared,
    ...(operand !== undefined && {
      value: intl.formatList(operandReadings(operand), {
        type: operand.listType,
      }),
    }),
  });
};

/** The rules of a condition, and what they are read with. */
export type ConditionReading = Pick<ConditionDraft, 'rules' | 'join'> &
  Readonly<{ reading: ShortRuleReading }>;

/**
 * The rules of a condition in a few words, each as `shortRuleSentence` writes
 * it, joined as the condition combines them ("Age is greater than 17 and
 * employed is true"): what a case that depends on them is called. Empty for a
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
