import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import {
  dynamicValueNameFor,
  type Functions,
  type FunctionUse,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import {
  type FunctionPillData,
  functionPillDataOf,
  pillDataFor,
  pillUses,
} from './dynamicText/functionDraft.ts';
import { pillProblemError } from './dynamicText/functionProblems.ts';

/**
 * The function that a rule compares, as the rule editor's form contains it:
 * the id of the use, which the rule stores, and the use as it is written,
 * with the uses nested in its parameters (`FunctionPillData`). Any parameter
 * may be missing or refused until the rule is saved. `uses` is empty for a
 * use that the owner no longer declares.
 */
export type FunctionRuleValue = Readonly<{
  id: string;
  uses: FunctionPillData['uses'];
}>;

/** A form value that is a rule's function, or undefined for any other. */
export const functionRuleValueOf = (
  value: unknown,
): FunctionRuleValue | undefined => {
  if (!isRecord(value) || typeof value.id !== 'string') return undefined;
  const data = functionPillDataOf(value);
  return data === undefined ? undefined : { id: value.id, uses: data.uses };
};

/** The use `id` of the owner's `functions`, for a form to start on. */
export const storedFunctionRuleValue = (
  id: string,
  functions: Readonly<Record<string, FunctionUse>>,
): FunctionRuleValue => ({
  id,
  uses: pillDataFor(id, functions)?.uses ?? {},
});

/**
 * The uses that `value` stores, by id, or undefined while a parameter of one
 * of them is missing or refused.
 */
export const functionRuleUses = (
  value: FunctionRuleValue,
): Functions | undefined => pillUses(value.id, { uses: value.uses });

/** The name of the pill of `value`, as the text of an editor names it. */
export const functionRulePillName = (value: FunctionRuleValue): string =>
  dynamicValueNameFor({ kind: 'function', id: value.id });

/**
 * Refuses a function with a parameter that is missing or refused, saying what
 * is wrong with it. A use that the owner no longer declares has none: the
 * rule editor says that of the rule itself.
 */
export const functionParametersValidation = messageRuleValidation([
  (value) => {
    const chosen = functionRuleValueOf(value);
    return chosen === undefined
      ? undefined
      : pillProblemError(chosen.id, { uses: chosen.uses });
  },
]);
