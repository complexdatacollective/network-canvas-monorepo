import { z } from 'zod';

import type { DynamicValueRole } from './dynamic-values.ts';
import { entityTypeReference } from './entity-type-reference.ts';
import {
  AllOperators,
  filterRuleSchema,
  filterValueSchema,
} from './filters/index.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
  protocolObjectId,
} from './protocol-object-id.ts';

/**
 * How a count of edges is compared: against a number, or against the counts
 * of the other nodes of the same type (`MOST`, `FEWEST`), which take no
 * number. Nodes that tie for the most or the fewest all match, and none does
 * while every node of the type has the same count.
 */
export const EdgeCountComparisons = [
  'EXACTLY',
  'NOT',
  'GREATER_THAN',
  'GREATER_THAN_OR_EQUAL',
  'LESS_THAN',
  'LESS_THAN_OR_EQUAL',
  'MOST',
  'FEWEST',
] as const;
export type EdgeCountComparison = (typeof EdgeCountComparisons)[number];

/** Whether a comparison is made against a number the rule gives. */
export const edgeCountNeedsValue = (comparison: EdgeCountComparison): boolean =>
  comparison !== 'MOST' && comparison !== 'FEWEST';

/**
 * A rule about how many edges join a node to others: every edge, or those of
 * one type. Only a condition holds one; a filter keeps or drops entities and
 * has no single node to count for.
 */
export const EdgeCountRuleSchema = z
  .strictObject({
    type: z.literal('edge'),
    id: protocolObjectId('rule'),
    options: z.strictObject({
      /** The one edge type counted; absent, every edge counts. */
      type: entityTypeReference({ entity: 'edge' }).optional(),
      count: z.enum(EdgeCountComparisons),
      value: z.number().int().min(0).optional(),
    }),
  })
  .superRefine((rule, ctx) => {
    const needsValue = edgeCountNeedsValue(rule.options.count);
    if (needsValue && rule.options.value === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'This comparison needs a number of edges to compare with.',
        path: ['options', 'value'],
      });
    }
    if (!needsValue && rule.options.value !== undefined) {
      ctx.addIssue({
        code: 'custom',
        message:
          'The most and the fewest are judged against the other nodes, so they take no number.',
        path: ['options', 'value'],
      });
    }
  });

export type EdgeCountRule = z.infer<typeof EdgeCountRuleSchema>;

/**
 * A rule that compares the result of one of the owner's uses of a function
 * (a key of its `functions`, see `functions.ts`), with the operators of the
 * function's result type: "Find attribute (name) has an answer", "Node
 * number is greater than 3". Which operators and values fit the function is
 * checked against the owner (`function-validation.ts`).
 */
export const FunctionRuleSchema = z.strictObject({
  type: z.literal('function'),
  id: z.uuid(),
  options: z.strictObject({
    /** The id of a use of a function of the owner (its `functions`). */
    function: z.uuid(),
    operator: AllOperators,
    value: filterValueSchema,
  }),
});

export type FunctionRule = z.infer<typeof FunctionRuleSchema>;

/**
 * A rule that asks whether the node the condition is about is the
 * participant (`is: true`) or someone else (`is: false`). Only the interview
 * knows, and only where it shows a node that may be the participant. The
 * rule is available only in the fields of a Family Pedigree stage's person
 * form (`dynamicValueParticipantRolesAt`): only a Family Pedigree stage's
 * conditions may contain it, about the node that the form describes, and
 * only that form's text may use them. No codebook entity type's conditions
 * may contain it: the Family Pedigree labels the participant's node itself.
 */
export const ParticipantRuleSchema = z.strictObject({
  type: z.literal('participant'),
  id: z.uuid(),
  options: z.strictObject({ is: z.boolean() }),
});

export type ParticipantRule = z.infer<typeof ParticipantRuleSchema>;

export const ConditionRuleSchema = z.union([
  EdgeCountRuleSchema,
  filterRuleSchema,
  FunctionRuleSchema,
  ParticipantRuleSchema,
]);
export type ConditionRule = z.infer<typeof ConditionRuleSchema>;

/** Whether a condition's rule counts edges rather than comparing an answer. */
export const isEdgeCountRule = (rule: ConditionRule): rule is EdgeCountRule =>
  'count' in rule.options;

/** The roles a condition's node and edge rules can be asked of. */
export const CONDITION_ROLES = [
  'node',
  'edge',
  'dyadSource',
  'dyadTarget',
  'focal',
] as const satisfies readonly DynamicValueRole[];
export type ConditionRole = (typeof CONDITION_ROLES)[number];

/**
 * A test that text chooses its wording by: rules, and how they combine,
 * asked where the text is shown.
 *
 * - An ego rule compares one of the participant's attributes.
 * - A node rule compares an attribute of the node named by `about`.
 * - An edge rule asks about the edges that join that node to others: whether
 *   there is one of a type, whether one has an attribute that matches, or
 *   how many there are. Where `about` is the edge a form describes, an edge
 *   rule compares that edge's own attributes instead.
 * - A participant rule asks whether that node is the participant.
 * - A function rule compares the result of one of the owner's uses of a
 *   function, which says itself which node it is read on.
 *
 * `about` is required once a rule is about a node or an edge, and names
 * which entity on screen that is (the node a form describes, the first or
 * second node of a pair, and so on). A node type's definitions are about the
 * node they are on, `node`. A condition of only ego and function rules needs
 * none.
 */
export const ConditionSchema = z
  .strictObject({
    about: z.enum(CONDITION_ROLES).optional(),
    join: z.enum(['OR', 'AND']).optional(),
    rules: z.array(ConditionRuleSchema).min(1),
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
      (rule) => rule.type !== 'ego' && rule.type !== 'function',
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
 * (`createConditionId`), and text names a condition by it
 * (`condition_<id>`, see `dynamic-values.ts`).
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
