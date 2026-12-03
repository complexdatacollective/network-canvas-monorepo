import { z } from 'zod';

import { entityAttributeReference } from '../entity-attribute-reference.ts';
import { localizedString, nonBlankText } from '../localized-string.ts';

/**
 * Whether the interview can build the expression: it compiles the rule's
 * `regex` with `new RegExp(regex)` and no flags (fresco-ui's `pattern`
 * validator), so a source that throws there would stop the form.
 */
const compilesAsRegularExpression = (source: string): boolean => {
  try {
    return new RegExp(source) instanceof RegExp;
  } catch {
    return false;
  }
};

/**
 * The sentences a researcher writes for a pattern rule: one line of plain
 * text in each of the protocol's languages, shown to the participant.
 */
const patternSentence = () =>
  localizedString(nonBlankText(), { format: 'plain', lines: 'single' });

/**
 * A text answer must match a regular expression.
 *
 * `regex` is tested against the answer as written, without flags, so it
 * matches anywhere in the answer unless it is anchored with `^` and `$`. `hint`
 * describes the expected answer before the participant answers (shown with the
 * field's other validation hints); `errorMessage` is shown when an answer does
 * not match. The participant cannot read the expression itself, so both are
 * required.
 */
export const PatternRuleSchema = z.strictObject({
  regex: z.string().min(1).refine(compilesAsRegularExpression, {
    message: 'The text pattern is not a valid regular expression.',
  }),
  hint: patternSentence(),
  errorMessage: patternSentence(),
});

export type PatternRule = z.infer<typeof PatternRuleSchema>;

const emailAddressSchema = z.email();

/**
 * Whether an answer satisfies the `email` rule. The interview checks it with
 * `z.email()` (fresco-ui's `email` validator), so this asks the same question
 * of the same check.
 */
export const isEmailAddress = (value: string): boolean =>
  emailAddressSchema.safeParse(value).success;

/**
 * The shortest answer that the `email` rule accepts: a local part of one
 * character, "@", a domain label of one character, ".", and a top-level domain
 * of two letters, the fewest that `z.email()` accepts in each part.
 */
export const SHORTEST_EMAIL_ADDRESS = 'a@b.cd';

export const validations = {
  required: z.boolean().optional(),
  minLength: z.number().int().min(0).optional(),

  maxLength: z.number().int().min(0).optional(),
  /** The answer must be an email address (fresco-ui's `email` validator). */
  email: z.boolean().optional(),
  pattern: PatternRuleSchema.optional(),
  // A number answer may be a decimal (the interview coerces it with
  // `Number()`), so its bounds may be decimals too.
  minValue: z.number().optional(),
  maxValue: z.number().optional(),
  minSelected: z.number().int().min(0).optional(),
  maxSelected: z.number().int().min(0).optional(),
  unique: z.boolean().optional(),
  differentFrom: entityAttributeReference({
    subject: 'owningVariable',
  }).optional(),
  sameAs: entityAttributeReference({ subject: 'owningVariable' }).optional(),
  greaterThanVariable: entityAttributeReference({
    subject: 'owningVariable',
    requireType: ['number', 'datetime', 'scalar'],
  }).optional(),
  lessThanVariable: entityAttributeReference({
    subject: 'owningVariable',
    requireType: ['number', 'datetime', 'scalar'],
  }).optional(),
  greaterThanOrEqualToVariable: entityAttributeReference({
    subject: 'owningVariable',
    requireType: ['number', 'datetime', 'scalar'],
  }).optional(),
  lessThanOrEqualToVariable: entityAttributeReference({
    subject: 'owningVariable',
    requireType: ['number', 'datetime', 'scalar'],
  }).optional(),
};

export const ValidationsSchema = z.strictObject(validations);

export type Validation = z.infer<typeof ValidationsSchema>;

export type ValidationName = keyof Validation;

/**
 * The validation rules whose value is a reference to another variable's id.
 * Consumers that need to know where a variable can be referenced (cross-reference
 * existence checks, codebook usage detection) must derive from this list so the
 * set stays in sync as rules are added.
 */
export const VARIABLE_REFERENCE_VALIDATIONS = [
  'sameAs',
  'differentFrom',
  'greaterThanVariable',
  'lessThanVariable',
  'greaterThanOrEqualToVariable',
  'lessThanOrEqualToVariable',
] as const satisfies readonly (keyof typeof validations)[];
