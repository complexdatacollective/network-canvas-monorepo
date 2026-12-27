import { isRecord } from '@codaco/shared-consts';

import { functionIdsInRules } from './conditions.ts';
import { dynamicValueNameFor } from './dynamic-value-names.ts';
import { functionInputs, FunctionUseSchema } from './functions.ts';
import { isStoredFunctionSortRule } from './sort-sites.ts';

/** The conditions and functions of an owner, by id. */
export type UsedDefinitions = Readonly<{
  conditions: ReadonlySet<string>;
  functions: ReadonlySet<string>;
}>;

/** The names of the functions that `rules` compare (`functionIdsInRules`). */
export const functionNamesInRules = (rules: unknown): string[] =>
  functionIdsInRules(rules).map((id) =>
    dynamicValueNameFor({ kind: 'function', id }),
  );

/**
 * The names of the functions by whose results `rules` sort, read leniently
 * (`isStoredFunctionSortRule`).
 */
export const functionNamesInSortRules = (rules: unknown): string[] =>
  (Array.isArray(rules) ? rules : [])
    .filter(isStoredFunctionSortRule)
    .map((rule) =>
      dynamicValueNameFor({ kind: 'function', id: rule.function }),
    );

/** The definitions in `record`, each by the name by which text names it. */
const byName = (record: unknown, kind: 'condition' | 'function') =>
  new Map(
    Object.entries(isRecord(record) ? record : {}).map(
      ([id, value]): [string, Readonly<{ id: string; value: unknown }>] => [
        dynamicValueNameFor(
          kind === 'condition' ? { kind, conditionId: id } : { kind, id },
        ),
        { id, value },
      ],
    ),
  );

/**
 * The conditions and functions of `owner` that `names` use: those that are
 * named, the functions that the rules of a used condition compare, and the
 * functions whose result a used function reads, at any depth. The owner is read
 * leniently.
 */
export const usedDefinitionsOf = (
  owner: Readonly<{ conditions?: unknown; functions?: unknown }>,
  names: Iterable<string>,
): UsedDefinitions => {
  const conditionsByName = byName(owner.conditions, 'condition');
  const functionsByName = byName(owner.functions, 'function');
  const conditions = new Set<string>();
  const functions = new Set<string>();
  // A set lists what is added to it while it is read, each name once.
  const used = new Set<string>(names);
  for (const name of used) {
    const condition = conditionsByName.get(name);
    if (condition !== undefined) {
      conditions.add(condition.id);
      const { value } = condition;
      const rules = isRecord(value) ? value.rules : undefined;
      for (const read of functionNamesInRules(rules)) used.add(read);
    }
    const found = functionsByName.get(name);
    if (found === undefined) continue;
    functions.add(found.id);
    const use = FunctionUseSchema.safeParse(found.value);
    for (const input of use.success ? functionInputs(use.data) : []) {
      used.add(input.name);
    }
  }
  return { conditions, functions };
};
