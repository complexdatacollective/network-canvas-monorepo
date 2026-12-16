import {
  findValidationContradictions,
  type ValidationContradiction,
} from '@codaco/protocol-validation';

import {
  COMPARISON_RULES,
  type EntityConstraints,
  type VariableConstraints,
} from './types.ts';

/** The rules whose value names another variable of the same entity. */
const CROSS_VARIABLE_RULES = [
  'sameAs',
  'differentFrom',
  ...COMPARISON_RULES,
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * `variable` without the rules naming another variable that `constraints`
 * no longer has: the rules that the interview never checks
 * (`checkedConstraints`).
 */
function withCheckedRules(
  variable: unknown,
  constraints: VariableConstraints | undefined,
): unknown {
  if (
    constraints === undefined ||
    !isRecord(variable) ||
    !isRecord(variable.validation)
  ) {
    return variable;
  }
  const validation = { ...variable.validation };
  let changed = false;
  for (const rule of CROSS_VARIABLE_RULES) {
    if (validation[rule] === undefined || constraints[rule] !== undefined) {
      continue;
    }
    delete validation[rule];
    changed = true;
  }
  return changed ? { ...variable, validation } : variable;
}

/**
 * The variables whose rules this run actually applies.
 *
 * A variable that no form always asks may still receive a generated value,
 * but no participant-facing field checks it on every route. The generation
 * analyser excludes its declared rules, and the rules naming another variable
 * that the interview never checks (`checked`, from `checkedConstraints`); the
 * delegated analyser must receive the same view.
 */
function validatedVariables(
  variables: Record<string, unknown> | undefined,
  unvalidated: ReadonlySet<string>,
  checked: EntityConstraints | undefined,
): Record<string, unknown> {
  if (variables === undefined) return {};

  return Object.fromEntries(
    Object.entries(variables)
      .filter(([id]) => !unvalidated.has(id))
      .map(([id, variable]) => [
        id,
        withCheckedRules(variable, checked?.get(id)?.constraints),
      ]),
  );
}

/**
 * Shared validation-rule contradictions owned by protocol-validation.
 *
 * Generation receives codebook records with NetworkComposer date controls
 * already folded in, so date-window analysis sees the effective rendering.
 * It does not have one resolved Boolean rendering for every stage occurrence,
 * however, and must keep the record-level Boolean interpretation. Passing
 * `stageEffectiveComponents: true` here would falsely pin singleton Boolean
 * options when every composer occurrence overrides the control to Toggle.
 */
export function delegatedValidationContradictions(
  variables: Record<string, unknown> | undefined,
  unvalidated: ReadonlySet<string>,
  checked?: EntityConstraints,
): ValidationContradiction[] {
  return findValidationContradictions(
    validatedVariables(variables, unvalidated, checked),
  );
}
