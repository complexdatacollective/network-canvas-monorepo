import { z } from 'zod';

import { isRecord } from '@codaco/shared-consts';

import type { DynamicValueRole } from './dynamic-values.ts';
import { filterRuleSchema } from './filters/index.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
} from './protocol-object-id.ts';

/**
 * Whether `rule`, as it is stored, compares the result of a function and names
 * it. Read leniently: a rule that is still being written may lack any part.
 */
export const isStoredFunctionRule = (
  rule: unknown,
): rule is Record<string, unknown> & {
  type: 'function';
  options: Record<string, unknown> & { function: string };
} =>
  isRecord(rule) &&
  rule.type === 'function' &&
  isRecord(rule.options) &&
  typeof rule.options.function === 'string';

/**
 * The ids of the functions that `rules` compare, read leniently
 * (`isStoredFunctionRule`), with one for each rule.
 */
export const functionIdsInRules = (rules: unknown): string[] =>
  (Array.isArray(rules) ? rules : [])
    .filter(isStoredFunctionRule)
    .map((rule) => rule.options.function);

/**
 * Whether `rule`, as it is stored, compares a contextual attribute and names it.
 * Read leniently, as `isStoredFunctionRule` reads one.
 */
const isStoredContextualRule = (
  rule: unknown,
): rule is Record<string, unknown> & {
  type: 'contextual';
  options: Record<string, unknown> & { attribute: string };
} =>
  isRecord(rule) &&
  rule.type === 'contextual' &&
  isRecord(rule.options) &&
  typeof rule.options.attribute === 'string';

/** The names of the contextual attributes that `rules` compare, read leniently. */
export const contextualNamesInRules = (rules: unknown): string[] =>
  (Array.isArray(rules) ? rules : [])
    .filter(isStoredContextualRule)
    .map((rule) => rule.options.attribute);

/** The roles a condition's node and edge rules can be asked of. */
export const CONDITION_ROLES = [
  'node',
  'edge',
  'dyadSource',
  'dyadTarget',
  'focal',
] as const satisfies readonly DynamicValueRole[];
export type ConditionRole = (typeof CONDITION_ROLES)[number];

export const isConditionRole = (value: unknown): value is ConditionRole =>
  CONDITION_ROLES.some((role) => role === value);

/**
 * A test by which text chooses its wording, and a dynamic attribute its value:
 * rules, and how they combine, asked where the text is shown or the value is
 * worked out.
 *
 * - An ego rule compares one of the participant's attributes.
 * - A node rule compares an attribute of the node named by `about`.
 * - An edge rule asks about the edges that join that node to others: whether
 *   there is one of a type, or whether one has an attribute that matches. Where
 *   `about` is the edge a form describes, an edge rule compares that edge's own
 *   attributes instead.
 * - An interview rule compares one of the interview's dynamic attributes.
 * - A function rule compares the result of one of the owner's uses of a
 *   function, which says itself which node it is read on.
 * - A contextual rule compares a contextual attribute, whose name says which
 *   node it is read on, or that it is one of the interview.
 *
 * `about` is required once a rule is about a node or an edge, and names
 * which entity on screen that is (the node a form describes, the first or
 * second node of a pair, and so on). A node type's definitions are about the
 * node they are on, `node`. A condition of only ego, interview, function
 * and contextual rules needs none.
 */
export const ConditionSchema = z
  .strictObject({
    about: z.enum(CONDITION_ROLES).optional(),
    join: z.enum(['OR', 'AND']).optional(),
    rules: z.array(filterRuleSchema).min(1),
  })
  .superRefine((condition, ctx) => {
    if (condition.rules.length > 1 && condition.join === undefined) {
      ctx.addIssue({
        code: 'custom',
        message:
          'A condition with more than one rule must say whether all of the rules or any one of them must be met.',
        path: ['join'],
      });
    }
    const needsAbout = condition.rules.some(
      (rule) => rule.type === 'node' || rule.type === 'edge',
    );
    if (needsAbout && condition.about === undefined) {
      ctx.addIssue({
        code: 'custom',
        message:
          'A condition with a node or edge rule must say which node or edge it is about.',
        path: ['about'],
      });
    }
  });

export type Condition = z.infer<typeof ConditionSchema>;

/**
 * Conditions by id. An id is a UUID, made like a protocol object's
 * (`createConditionId`). Text names a condition by it (`condition_<id>`, see
 * `dynamic-values.ts`), and so does a case of a dynamic attribute
 * (`conditionId`, see `dynamic-attributes.ts`).
 *
 * Declared with its type written out: every stage schema holds it, and left
 * to inference the stage union's type grows past what the compiler will
 * write into a declaration.
 */
export type Conditions = Record<string, Condition>;

export const ConditionsSchema: z.ZodType<Conditions> = z.record(
  z.uuid(),
  ConditionSchema,
  {
    error: (issue) =>
      issue.code === 'invalid_key'
        ? `The condition id ${JSON.stringify(issue.input)} is not a UUID. Every condition id must be a UUID.`
        : undefined,
  },
);

/** A new, random condition id, for a condition being created. */
export const createConditionId = (): ProtocolObjectId =>
  createProtocolObjectId();
