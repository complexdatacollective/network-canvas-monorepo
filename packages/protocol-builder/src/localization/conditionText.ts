import {
  type Codebook,
  CONDITION_ROLES,
  type ConditionRole,
  type DynamicValueSiteContext,
  isConditionRole,
} from '@codaco/protocol-validation';
import { isRecord, readOwnProperty } from '@codaco/shared-consts';

import { isRuleDraft, type RuleDraft } from '../rules/rule.ts';
import type { RuleTargetType } from '../rules/ruleCodebook.ts';

/**
 * A condition as the editor holds it: the schema's `Condition`, read from a
 * stored value part by part, so a condition some other tool wrote badly is
 * still shown and can be put right.
 */
export type ConditionDraft = Readonly<{
  about?: ConditionRole;
  join?: string;
  rules: readonly RuleDraft[];
}>;

const asConditionDraft = (value: unknown): ConditionDraft => {
  if (!isRecord(value)) return { rules: [] };
  return {
    ...(isConditionRole(value.about) && { about: value.about }),
    ...(typeof value.join === 'string' && { join: value.join }),
    rules: Array.isArray(value.rules) ? value.rules.filter(isRuleDraft) : [],
  };
};

/** The condition `id` of `conditions` (their owner's), or one without rules. */
export const conditionIn = (
  conditions: Readonly<Record<string, unknown>>,
  id: string,
): ConditionDraft => asConditionDraft(readOwnProperty(conditions, id));

/**
 * What a condition's node and edge rules can be asked of, and of what type.
 * A node of a stage that shows several node types can be of any of `types`,
 * so its rules ask about its edges and never test its attributes.
 */
export type ConditionSubject =
  | Readonly<{ entity: 'node' | 'edge'; type: string }>
  | Readonly<{ entity: 'node'; types: readonly string[] }>
  | undefined;

/** Whether node rules can name the one type that `subject` is of. */
const hasOneType = (
  subject: ConditionSubject,
): subject is Readonly<{ entity: 'node' | 'edge'; type: string }> =>
  subject !== undefined && 'type' in subject;

/**
 * The entities on screen a condition's rules can be about, where its text
 * is shown: the roles the text can show values of that are of the subject's
 * type, in the order the schema lists them.
 */
export const conditionAboutChoices = (
  context: DynamicValueSiteContext,
  subject: ConditionSubject,
): ConditionRole[] =>
  subject === undefined
    ? []
    : CONDITION_ROLES.filter(
        (role) =>
          context.roles.has(role) &&
          (role === 'edge') === (subject.entity === 'edge'),
      );

/**
 * What a condition's rules may be about, given what it is asked of. A
 * function rule is about whatever its function is read on, and is offered
 * apart from these (`FunctionRulesProvider`). The rule editor offers the
 * interview only where it has a dynamic attribute to compare.
 */
export const conditionTargets = (
  subject: ConditionSubject,
  about: ConditionRole | undefined,
  allowEgoRules: boolean,
): RuleTargetType[] => [
  // A node rule compares the node; an edge rule asks about its edges. Asked
  // of an edge, an edge rule compares that edge, and no node is in reach.
  ...(about === undefined || about === 'edge' || !hasOneType(subject)
    ? []
    : ['node' as const]),
  ...(about === undefined ? [] : ['edge' as const]),
  ...(allowEgoRules ? ['ego' as const] : []),
  // The interview is the same wherever the text is shown.
  'interview',
];

/**
 * The codebook a condition's rule editor builds against: the one type its
 * node rules (or, asked of an edge, its edge rules) can name, every edge
 * type for the edges that join a node to others, the ego and the interview.
 */
export const conditionCodebook = (
  codebook: Readonly<Codebook> | undefined,
  subject: ConditionSubject,
  about: ConditionRole | undefined,
  allowEgoRules: boolean,
): Readonly<Codebook> => {
  const everywhere = {
    ...(allowEgoRules && codebook?.ego !== undefined && { ego: codebook.ego }),
    ...(codebook?.interview !== undefined && { interview: codebook.interview }),
  };
  if (subject === undefined || about === undefined) {
    return everywhere;
  }
  if (!hasOneType(subject)) {
    return {
      ...(codebook?.edge !== undefined && { edge: codebook.edge }),
      ...everywhere,
    };
  }
  if (subject.entity === 'edge') {
    const definition = codebook?.edge?.[subject.type];
    return {
      ...(definition !== undefined && { edge: { [subject.type]: definition } }),
      ...everywhere,
    };
  }
  const definition = codebook?.node?.[subject.type];
  return {
    ...(definition !== undefined && { node: { [subject.type]: definition } }),
    ...(codebook?.edge !== undefined && { edge: codebook.edge }),
    ...everywhere,
  };
};
