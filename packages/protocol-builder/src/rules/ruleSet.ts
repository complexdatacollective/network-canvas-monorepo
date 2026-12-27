import {
  createAppIntl,
  createMessageError,
  defineMessages,
} from '@codaco/app-i18n/messages';
import type { IntlShape, MessageDescriptor } from '@codaco/app-i18n/messages';
import {
  type Codebook,
  RULE_SITES,
  type RuleSite,
} from '@codaco/protocol-validation';

import {
  type DataFileRowAttributes,
  unmappedRuleProblem,
} from './dataFileRuleAttributes.ts';
import type { RuleDraft } from './rule.ts';
import type { RuleTargetType } from './ruleCodebook.ts';
import {
  describeRule,
  duplicateRuleIds,
  type FunctionRuleReading,
} from './ruleDescription.ts';

/**
 * The formatter used when a caller has none of its own.
 *
 * The rule-set field and the section that mounts it thread the researcher's
 * own formatter in. This is the fallback for a caller reading a set's verdict
 * without one — this package's own module tests, and a host asking what is
 * wrong with a stored protocol.
 */
const englishIntl = createAppIntl({ locale: 'en' });

/** How several rules in one set combine. */
export type RuleSetJoin = 'AND' | 'OR';

/**
 * What the rules at `site` can be about: the one table that the protocol
 * schema checks rules by (`RULE_SITES`). It says both what the rule editor
 * offers there and what a stored rule is held to, so that a rule which the
 * schema would refuse is reported. Which functions a rule can
 * compare depends on what they read (`ruleSiteAllowsFunction`).
 */
export const ruleSetTargets = (site: RuleSite): readonly RuleTargetType[] => {
  const { edge, ego, interview } = RULE_SITES[site];
  return [
    'node',
    ...(edge ? ['edge' as const] : []),
    ...(ego ? ['ego' as const] : []),
    ...(interview ? ['interview' as const] : []),
  ];
};

type RuleSetReading = Readonly<{
  intl?: IntlShape;
  /** See `DescribeRuleInput`'s `functions`. */
  functions?: FunctionRuleReading;
  /** See `DescribeRuleInput`'s `wholeCodebook`. */
  wholeCodebook?: Readonly<Codebook> | undefined;
  /**
   * The attributes that the rows of a data file carry, for a set that reads
   * those rows (a side panel's filter over a data file). A rule about any
   * other attribute of the file's node type is reported
   * (`unmappedRuleProblem`).
   */
  dataFileRows?: DataFileRowAttributes;
}>;

/**
 * The stored shape of a filter or skip-logic field: one opaque object value
 * holding the rules and how they combine.
 */
export type RuleSetValue = {
  rules?: RuleDraft[];
  join?: string;
};

const JOIN_MESSAGES = defineMessages({
  AND: {
    id: 'protocolBuilder.ruleSet.joinAll',
    defaultMessage: 'All rules must match',
    description:
      'Choice offered to a researcher whose rule set holds more than one rule: the set only applies when every rule in it is satisfied.',
  },
  OR: {
    id: 'protocolBuilder.ruleSet.joinAny',
    defaultMessage: 'Any rule can match',
    description:
      'Choice offered to a researcher whose rule set holds more than one rule: the set applies as soon as any one rule in it is satisfied.',
  },
}) satisfies Record<RuleSetJoin, MessageDescriptor>;

export const joinOptions = (
  intl: IntlShape = englishIntl,
): readonly Readonly<{
  value: RuleSetJoin;
  label: string;
}>[] => [
  Object.freeze({
    value: 'AND' as const,
    label: intl.formatMessage(JOIN_MESSAGES.AND),
  }),
  Object.freeze({
    value: 'OR' as const,
    label: intl.formatMessage(JOIN_MESSAGES.OR),
  }),
];

/** Whether a stored join is one that the protocol schema accepts. */
export const isRuleSetJoin = (value: unknown): value is RuleSetJoin =>
  value === 'AND' || value === 'OR';

/**
 * The stored value as the record a rule set is, or `undefined` when it is not
 * one at all.
 *
 * Narrowed once and read by both the editor's reading of a rule set and the
 * verdict on its shape, because the two ask different questions of the same
 * keys: the editor wants the join it could put in a control, and the verdict
 * wants whatever is actually stored there.
 */
const asRuleSetRecord = (value: unknown): object | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value
    : undefined;

/**
 * A field value read back as a rule set.
 *
 * Returns `undefined` — never `null` — for anything that is not one, which is
 * also what a capability that has been switched off leaves behind.
 */
export const asRuleSetValue = (value: unknown): RuleSetValue | undefined => {
  const record = asRuleSetRecord(value);
  if (record === undefined) return undefined;
  const rules = Reflect.get(record, 'rules');
  const join = Reflect.get(record, 'join');
  return {
    ...(Array.isArray(rules) ? { rules: rules.filter(isRuleRow) } : {}),
    ...(typeof join === 'string' ? { join } : {}),
  };
};

/**
 * Whether a member of the stored `rules` array is a row at all.
 *
 * The one narrowing here that drops rather than reports, and deliberately: an
 * entry that is not an object has no row to be reported on, `describeRule`
 * could say nothing about it beyond that it is not a rule, and the protocol
 * schema refuses one at load — `filterRuleSchema` requires an object with an
 * id, a target and options — so no protocol this editor can open holds one.
 * Everything a row CAN hold is kept and described, however broken.
 */
const isRuleRow = (value: unknown): value is RuleDraft =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Whether a stored value is a rule set as it stands: a record whose `rules`, if
 * it has any, are rows, and whose `join`, if it has one, is a string.
 *
 * `asRuleSetValue` reads a rule set but builds a new one, dropping whatever
 * else the record holds; this asks the question of the value itself, for a
 * caller that must hand the stored value on unchanged.
 */
export const isRuleSetValue = (value: unknown): value is RuleSetValue => {
  const record = asRuleSetRecord(value);
  if (record === undefined) return false;
  const rules = Reflect.get(record, 'rules');
  const join = Reflect.get(record, 'join');
  return (
    (rules === undefined || (Array.isArray(rules) && rules.every(isRuleRow))) &&
    (join === undefined || typeof join === 'string')
  );
};

export const ruleSetRules = (value: unknown): readonly RuleDraft[] =>
  asRuleSetValue(value)?.rules ?? [];

/**
 * What is wrong with the SHAPE of a rule set, if anything.
 *
 * A capability that is switched off holds no value at all, and there is
 * nothing to say about one: reporting "create at least one rule" against a
 * section the researcher deliberately turned off would block the form with an
 * error about a control that is not on screen.
 *
 * The join is read from the stored record rather than through
 * `asRuleSetValue`, which keeps only a join the editor's own control could
 * hold: the question here is what the SCHEMA will find, and it refuses a
 * number as surely as it refuses `"XOR"`.
 */
export const ruleSetProblem = (
  value: unknown,
  intl: IntlShape = englishIntl,
): string | undefined => {
  const record = asRuleSetRecord(value);
  if (record === undefined) return undefined;

  const rules = ruleSetRules(record);
  if (rules.length === 0) {
    return intl.formatMessage(shapeMessages.noRules);
  }

  const join: unknown = Reflect.get(record, 'join');
  if (rules.length > 1) {
    // The join control is on screen, showing nothing selected for a value that
    // matches neither option, so a set that never chose and a set holding a
    // value the schema refuses are asked the same question.
    return isRuleSetJoin(join)
      ? undefined
      : intl.formatMessage(shapeMessages.noJoin);
  }

  // One rule combines with nothing, so no join control is rendered for it and
  // there is nothing to choose again. `FilterSchema` still declares
  // `join: z.enum(['OR', 'AND']).optional()`, which refuses any other value
  // whatever the rule count — so a stale `"XOR"` a hand-edit or an import left
  // behind has to be reported here, or the stage saves and the protocol
  // schema refuses it with nothing on screen to point at. Editing or deleting
  // a rule rewrites the set through `updateRules`, which drops the join of a
  // set that is down to one rule; that is the repair the message names.
  return join === undefined || isRuleSetJoin(join)
    ? undefined
    : intl.formatMessage(shapeMessages.unusableJoin);
};

const issueMessages = defineMessages({
  ruleAt: {
    id: 'protocolBuilder.ruleSet.problemOfRule',
    defaultMessage: 'Rule {position, number}: {problem}',
    description:
      'One of the errors of a list of rules that contains more than one rule. position is the place of the rule in the list, counted from 1. problem is a sentence, or several, that says what is wrong with that rule, such as “This rule is not complete. Edit it to fill in every part, or delete it.”.',
  },
});

/**
 * Everything wrong with one rule: what `describeRule` finds, and an attribute
 * that the rows of a data file do not carry. Nothing is filtered out, so a rule
 * that arrived without the editor (an import, a hand-edited protocol, another
 * session) cannot be wrong without a word about it.
 */
export const ruleProblems = (
  rule: RuleDraft,
  codebook: Readonly<Codebook>,
  targets: readonly RuleTargetType[],
  duplicateIds: ReadonlySet<string>,
  {
    intl = englishIntl,
    functions,
    wholeCodebook,
    dataFileRows,
  }: RuleSetReading = {},
): string[] => {
  const { problems } = describeRule({
    rule,
    codebook,
    wholeCodebook,
    targets,
    duplicateIds,
    intl,
    ...(functions !== undefined && { functions }),
  });
  const unmapped = unmappedRuleProblem(rule, dataFileRows, codebook, intl);
  return [
    ...problems.map(({ message }) => message),
    ...(unmapped === undefined ? [] : [unmapped]),
  ];
};

export type RuleSetIssue = Readonly<{
  /** 1-based, as the researcher counts the rules on screen. */
  position: number;
  message: string;
}>;

/**
 * Everything wrong with the rules in this set, by the position of the rule
 * that it is wrong with.
 *
 * A rule naming a deleted attribute or a deleted entity type — or comparing an
 * attribute whose type has since changed under it, or missing the operand its
 * operator needs — is a problem to REPORT: the researcher has to open it and
 * choose again, or delete it. It is emphatically not a reason to throw — a
 * collaborator deleting a variable would otherwise take the whole stage editor
 * down with it, and the rule the researcher needs to fix would be the one
 * thing they could not see.
 */
export const ruleSetIssues = (
  value: unknown,
  codebook: Readonly<Codebook>,
  targets: readonly RuleTargetType[],
  reading: RuleSetReading = {},
): RuleSetIssue[] => {
  const rules = ruleSetRules(value);
  // Worked out once for the set rather than per rule: whether an id is a
  // duplicate is a question about the rules BESIDE this one, and the protocol
  // schema refuses the whole filter for it.
  const duplicateIds = duplicateRuleIds(rules);
  return rules.flatMap((rule, index) =>
    ruleProblems(rule, codebook, targets, duplicateIds, reading).map(
      (message) => ({ position: index + 1, message }),
    ),
  );
};

/**
 * The errors of the rule-set field, none where nothing is wrong: how its rules
 * combine, and then each problem of each rule, which says which rule it is
 * about where there are several. The rows draw only the rules, so whatever is
 * wrong with one is said here.
 */
export const ruleSetErrors = (
  value: unknown,
  codebook: Readonly<Codebook>,
  targets: readonly RuleTargetType[],
  reading: RuleSetReading = {},
): readonly string[] => {
  const { intl = englishIntl } = reading;
  const shape = ruleSetProblem(value, intl);
  const several = ruleSetRules(value).length > 1;
  return [
    ...(shape === undefined ? [] : [shape]),
    ...ruleSetIssues(value, codebook, targets, reading).map(
      ({ position, message }) =>
        several
          ? intl.formatMessage(issueMessages.ruleAt, {
              position,
              problem: message,
            })
          : message,
    ),
  ];
};

/** What is wrong with the SHAPE of a rule set, in the field's own words. */
const shapeMessages = defineMessages({
  noRules: {
    id: 'protocolBuilder.ruleSet.noRules',
    defaultMessage: 'Please create at least one rule.',
    description:
      'Shown when a researcher has switched a rule builder on and created no rules, or deleted the last one. Also the rule-set field’s own required message, so both read alike.',
  },
  noJoin: {
    id: 'protocolBuilder.ruleSet.noJoin',
    defaultMessage: 'Please choose how these rules should be combined.',
    description:
      'Shown when a rule set holds more than one rule and the researcher has not said whether every rule has to match or any one of them will do.',
  },
  unusableJoin: {
    id: 'protocolBuilder.ruleSet.unusableJoin',
    defaultMessage:
      'These rules record a way of combining them that this protocol cannot use. Edit or delete a rule to clear it.',
    description:
      'Shown when a rule set of one rule still records how several rules combine, in a form the protocol will not accept. No control is on screen to choose again, so the sentence names the repair instead: editing or deleting a rule rewrites the set and clears it.',
  },
});

/**
 * What a rule set with nothing in it says, whether it holds an empty list or
 * has not been started at all.
 *
 * Stated once and used as the FIELD's own `required` message as well as this
 * verdict, so a capability switched on and left empty is refused in the same
 * words as one whose last rule was deleted. "This field is required" is what
 * Fresco would otherwise say about a rule builder, which names neither the
 * rules nor the thing to do about them.
 *
 * Encoded rather than formatted, because a `required` message is handed to a
 * field as a plain string and only rendered much later: `FieldErrors` decodes
 * it in the reader's own language. `ruleSetProblem` formats the same
 * descriptor directly, because it already has a formatter and its caller wants
 * the sentence rather than a token.
 */
export const NO_RULES_MESSAGE = createMessageError(shapeMessages.noRules);
