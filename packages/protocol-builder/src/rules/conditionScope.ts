import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import {
  type Codebook,
  type ConditionRole,
  isConditionRole,
} from '@codaco/protocol-validation';

import type { FunctionRuleSource } from '../fields/dynamicText/editorEnvironment.ts';
import {
  type ConditionDraft,
  type ConditionSubject,
  conditionCodebook,
  conditionTargets,
} from '../localization/conditionText.ts';
import { functionRuleReadingOf } from './ruleCodebookSource.ts';
import { ruleSetErrors } from './ruleSet.ts';
import type { ShortRuleReading } from './shortRuleSentence.ts';

const messages = defineMessages({
  noRules: {
    id: 'protocolBuilder.conditionRules.noRules',
    defaultMessage: 'Add at least one rule.',
    description:
      'Problem shown for a case of conditional text, of a conditional section or of a dynamic attribute that has no rules yet.',
  },
});

/** What the rules of a condition can be checked against, in words. */
export const ABOUT_LABELS = defineMessages({
  node: {
    id: 'protocolBuilder.conditionRules.aboutNode',
    defaultMessage: 'The node',
    description:
      'Choice in the “Check rules against” control: the one node (network member) that the text refers to.',
  },
  edge: {
    id: 'protocolBuilder.conditionRules.aboutEdge',
    defaultMessage: 'The edge',
    description:
      'Choice in the “Check rules against” control: the one edge (relationship) that the text refers to.',
  },
  dyadSource: {
    id: 'protocolBuilder.conditionRules.aboutFirstNode',
    defaultMessage: 'The first node of the pair',
    description:
      'Choice in the “Check rules against” control, for text that refers to a pair of nodes: the first node of the two.',
  },
  dyadTarget: {
    id: 'protocolBuilder.conditionRules.aboutSecondNode',
    defaultMessage: 'The second node of the pair',
    description:
      'Choice in the “Check rules against” control, for text that refers to a pair of nodes: the second node of the two.',
  },
  focal: {
    id: 'protocolBuilder.conditionRules.aboutFocalNode',
    defaultMessage: 'The node being asked about',
    description:
      'Choice in the “Check rules against” control, for text that is shown while the participant is asked about one particular node: that node.',
  },
}) satisfies Record<ConditionRole, MessageDescriptor>;

/** Where a condition's rules are asked, and what they can be about. */
export type ConditionScope = Readonly<{
  /** What the rules can be asked of (`conditionAboutChoices`). */
  aboutChoices: readonly ConditionRole[];
  codebook: Readonly<Codebook> | undefined;
  subject: ConditionSubject;
  allowEgoRules: boolean;
  /**
   * The owner's uses of functions, which a rule may compare the result of;
   * absent, no rule compares a function.
   */
  functionRules?: FunctionRuleSource;
  /**
   * Whether a change to the rules is a step of the undo history of the text
   * editor that they belong to, which its Undo takes back: a rule is then
   * deleted without asking first.
   */
  undoable?: boolean;
}>;

/**
 * What the rules of a condition are checked against: what was chosen, where
 * it is offered here, or else the first of `aboutChoices`.
 */
export const aboutOf = (
  value: unknown,
  aboutChoices: readonly ConditionRole[],
): ConditionRole | undefined =>
  isConditionRole(value) && aboutChoices.includes(value)
    ? value
    : aboutChoices[0];

/**
 * Why a condition cannot be saved as it is, and nothing when it can: no rules,
 * or each problem of the rules that its codebook or its targets refuse.
 */
export const conditionProblems = (
  condition: ConditionDraft,
  {
    aboutChoices,
    codebook,
    subject,
    allowEgoRules,
    functionRules,
  }: ConditionScope,
  intl: IntlShape,
): readonly string[] => {
  if (condition.rules.length === 0) {
    return [intl.formatMessage(messages.noRules)];
  }
  const about = aboutOf(condition.about, aboutChoices);
  return ruleSetErrors(
    {
      rules: [...condition.rules],
      ...(condition.join !== undefined && { join: condition.join }),
    },
    conditionCodebook(codebook, subject, about, allowEgoRules),
    conditionTargets(subject, about, allowEgoRules),
    {
      intl,
      wholeCodebook: codebook,
      ...(functionRules !== undefined && {
        functions: functionRuleReadingOf(functionRules),
      }),
    },
  );
};

/**
 * `condition` as a stage stores it: asked of something on screen only when a
 * node or edge rule asks it, and joined only when there is more than one
 * rule to join.
 */
export const storedCondition = (
  condition: ConditionDraft,
  aboutChoices: readonly ConditionRole[],
): ConditionDraft => {
  const about = aboutOf(condition.about, aboutChoices);
  return {
    ...(about !== undefined &&
      condition.rules.some(
        (rule) => rule.type === 'node' || rule.type === 'edge',
      ) && { about }),
    ...(condition.rules.length > 1 &&
      condition.join !== undefined && { join: condition.join }),
    rules: condition.rules,
  };
};

/**
 * What a rule of a condition of this scope is read with, to be written in a few
 * words (`shortRuleSentence`), where its rules are checked against `about`.
 */
export const ruleReadingOf = (
  {
    codebook,
    functionRules,
    aboutChoices,
  }: Pick<ConditionScope, 'codebook' | 'aboutChoices'> &
    Readonly<{
      functionRules?: Parameters<typeof functionRuleReadingOf>[0];
    }>,
  about: ConditionRole | undefined,
  language: Pick<ShortRuleReading, 'localization' | 'locale'>,
): ShortRuleReading => ({
  ...language,
  codebook: codebook ?? {},
  ...(functionRules !== undefined && {
    functions: functionRuleReadingOf(functionRules),
  }),
  aboutEdge: aboutOf(about, aboutChoices) === 'edge',
});
