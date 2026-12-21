import { createProtocolObjectId } from './protocol-object-id.ts';
import { removeRules } from './rule-removal.ts';

/**
 * Schema 8 stored the value of a categorical attribute that a data file gave
 * a node in the shape in which the file wrote it: a list as a list, and a
 * single option, such as a CSV cell `friend`, as that option on its own
 * (`getVariableTypeReplacements` and `loadExternalData`, at
 * `@codaco/interview@11.0.0`). Schema 9 stores a single option as a list of
 * that one option, as an answer given during the interview is stored
 * (`dataFileAnswer`). The interview compares a rule with a value by the same
 * rules in both schemas (`predicate` in `@codaco/network-query`), so a rule
 * about a single option means something else in schema 9:
 *
 * - "includes" several options matched a single option that was any one of
 *   them, and now matches only a list that has all of them;
 * - "is exactly" one option, which Architect wrote as a list of that option,
 *   never matched a single option, and now matches the list of that option,
 *   so "is not" that option, which matched every row, no longer does;
 * - a rule about the number of selected options counted no options in a
 *   single option, and now counts one.
 *
 * `keepDataFileOptionRules` rewrites such rules in the filter of a side panel
 * that adds nodes from a data file, so that the panel lists the same rows as
 * before.
 */

type OptionValue = string | number | boolean;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNil = (value: unknown) => value === null || value === undefined;

const isOptionValue = (value: unknown): value is OptionValue =>
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean';

/** Deep equality of the values that a rule compares, as `isEqual` decides it. */
const sameValue = (first: unknown, second: unknown): boolean => {
  if (Array.isArray(first) || Array.isArray(second)) {
    return (
      Array.isArray(first) &&
      Array.isArray(second) &&
      first.length === second.length &&
      first.every((item, index) => sameValue(item, second[index]))
    );
  }
  return Object.is(first, second) || first === second;
};

const countOf = (value: unknown) => (Array.isArray(value) ? value.length : 0);

/**
 * Whether a rule with `operator` and `operand` matches the stored `value`, as
 * the interview decides it in schema 8 and in schema 9 alike, for the
 * operators that a rule about a categorical attribute uses. `undefined` for
 * any other operator, or a count that is not a number, which this module
 * leaves as it is.
 */
const ruleMatches = (
  operator: unknown,
  value: unknown,
  operand: unknown,
): boolean | undefined => {
  switch (operator) {
    case 'INCLUDES':
      if (isNil(value)) return false;
      if (Array.isArray(operand)) {
        return Array.isArray(value)
          ? operand.every((item) => value.includes(item))
          : operand.includes(value);
      }
      return Array.isArray(value) ? value.includes(operand) : value === operand;
    case 'EXCLUDES':
      if (isNil(value)) return true;
      if (Array.isArray(operand)) {
        return Array.isArray(value)
          ? operand.every((item) => !value.includes(item))
          : !operand.includes(value);
      }
      return Array.isArray(value)
        ? !value.includes(operand)
        : value !== operand;
    case 'EXACTLY':
      return sameValue(value, operand);
    case 'NOT':
      return !sameValue(value, operand);
    case 'EXISTS':
      return !isNil(value);
    case 'NOT_EXISTS':
      return isNil(value);
    case 'OPTIONS_GREATER_THAN':
      return typeof operand === 'number' ? countOf(value) > operand : undefined;
    case 'OPTIONS_LESS_THAN':
      return typeof operand === 'number' ? countOf(value) < operand : undefined;
    case 'OPTIONS_EQUALS':
      return typeof operand === 'number'
        ? countOf(value) === operand
        : undefined;
    case 'OPTIONS_NOT_EQUALS':
      return typeof operand === 'number'
        ? countOf(value) !== operand
        : undefined;
    default:
      return undefined;
  }
};

/**
 * The rows that a rule matched under schema 8, when every row's value is one
 * option or none: the options whose rows it matched (`options`), and whether
 * it matched a row with no value (`noValue`).
 */
type Selection = Readonly<{ options: OptionValue[]; noValue: boolean }>;

/**
 * The rows that `options` (a rule's options) matched under schema 8 on rows
 * whose value is one of `values` on its own, or `undefined` when the rule
 * matches the same rows in schema 9, where each value is a list of one
 * option, or is a rule that this module leaves as it is.
 */
const changedSelection = (
  options: Record<string, unknown>,
  values: readonly OptionValue[],
): Selection | undefined => {
  const { operator, value: operand } = options;
  const noValue = ruleMatches(operator, undefined, operand);
  if (noValue === undefined) return undefined;
  const matched: OptionValue[] = [];
  let changed = false;
  for (const value of values) {
    const before = ruleMatches(operator, value, operand);
    if (before === undefined) return undefined;
    if (before !== ruleMatches(operator, [value], operand)) changed = true;
    if (before) matched.push(value);
  }
  return changed ? { options: matched, noValue } : undefined;
};

/** What a rule becomes: rules, or a rule that matched every row or none. */
type Rewrite =
  | Readonly<{ kind: 'every' | 'none' }>
  | Readonly<{
      kind: 'rules';
      rules: readonly Readonly<{ operator: string; value?: OptionValue[] }>[];
    }>;

/**
 * Rules that together match the rows of `selection` when any one of them
 * must match: one "includes" rule for each option, or "excludes" the other
 * options where a row with no value matches too.
 */
const anyOf = (
  selection: Selection,
  values: readonly OptionValue[],
): Rewrite => {
  const others = values.filter((value) => !selection.options.includes(value));
  if (selection.noValue) {
    return others.length === 0
      ? { kind: 'every' }
      : { kind: 'rules', rules: [{ operator: 'EXCLUDES', value: others }] };
  }
  if (selection.options.length === 0) return { kind: 'none' };
  if (others.length === 0) {
    return { kind: 'rules', rules: [{ operator: 'EXISTS' }] };
  }
  return {
    kind: 'rules',
    rules: selection.options.map((value) => ({
      operator: 'INCLUDES',
      value: [value],
    })),
  };
};

/**
 * Rules that together match the rows of `selection` when all of them must
 * match: "excludes" the other options, and "has an answer" where a row with
 * no value does not match.
 */
const allOf = (
  selection: Selection,
  values: readonly OptionValue[],
): Rewrite => {
  if (selection.options.length === 0 && !selection.noValue) {
    return { kind: 'none' };
  }
  const others = values.filter((value) => !selection.options.includes(value));
  const rules = [
    ...(others.length > 0 ? [{ operator: 'EXCLUDES', value: others }] : []),
    ...(selection.noValue ? [] : [{ operator: 'EXISTS' }]),
  ];
  return rules.length === 0 ? { kind: 'every' } : { kind: 'rules', rules };
};

const ruleCount = (rewrite: Rewrite) =>
  rewrite.kind === 'rules' ? rewrite.rules.length : 0;

/** The option values of a categorical attribute, or none. */
const optionValuesOf = (variable: unknown): OptionValue[] | undefined => {
  if (!isRecord(variable) || variable.type !== 'categorical') return undefined;
  if (!Array.isArray(variable.options)) return undefined;
  const values = variable.options.map((option: unknown) =>
    isRecord(option) ? option.value : option,
  );
  return values.every(isOptionValue) ? values : undefined;
};

/**
 * Rewrites the rules of a side panel's filter that are about a categorical
 * attribute of the node type `type` whose value every row of the panel's
 * data file gives as one option or none (`readsSingleOptions`, true when the
 * attribute's column contains no lists), so that the panel lists the same
 * rows as it did under schema 8 (see above). A rule that matches the same
 * rows in schema 9 is kept as it is.
 *
 * Schema 9 combines the rules of a filter in one way, so a rule is rewritten
 * as rules that combine in that way. Where all of the rules must match, a
 * rule becomes "excludes" the options whose rows it did not match, and "has
 * an answer" where it did not match a row without a value. Where any one of
 * them may match, it becomes one "includes" rule for each option whose rows
 * it matched. A filter of one rule takes whichever needs fewer rules, the
 * second if they need as many, and combines them in that way.
 *
 * A rule that matched every row or no row under schema 8 is removed, as
 * `removeRules` describes, except that a filter that needs any one of its
 * rules to match, and has a rule that matched every row, is removed, as it
 * listed every row. Removing a rule that matched no row from a filter that
 * needs all of its rules to match lists rows that the filter did not list
 * under schema 8: schema 9 has no rule that matches no row, and the
 * migration does not write rules that can never match (`removeRules`).
 *
 * A filter of several rules without a join is left for validation to report.
 */
export const keepDataFileOptionRules = (
  panel: Record<string, unknown>,
  type: string,
  definition: Record<string, unknown>,
  readsSingleOptions: (attribute: string) => boolean,
): void => {
  const { filter } = panel;
  if (!isRecord(filter) || !Array.isArray(filter.rules)) return;
  const variables = isRecord(definition.variables) ? definition.variables : {};
  const lone = filter.rules.length === 1;
  const join = lone ? undefined : filter.join;
  if (!lone && join !== 'AND' && join !== 'OR') return;

  const removed = new Set<unknown>();
  let listsEveryRow = false;
  let loneJoin: 'AND' | 'OR' | undefined;
  const rules = filter.rules.flatMap((rule: unknown): unknown[] => {
    if (!isRecord(rule) || rule.type !== 'node' || !isRecord(rule.options)) {
      return [rule];
    }
    const { options } = rule;
    const { attribute } = options;
    if (options.type !== type || typeof attribute !== 'string') return [rule];
    if (!Object.hasOwn(variables, attribute)) return [rule];
    const values = optionValuesOf(variables[attribute]);
    if (values === undefined || !readsSingleOptions(attribute)) return [rule];
    const selection = changedSelection(options, values);
    if (selection === undefined) return [rule];

    const whenAll = allOf(selection, values);
    const whenAny = anyOf(selection, values);
    const rewrite =
      join === 'AND'
        ? whenAll
        : join === 'OR' || ruleCount(whenAny) <= ruleCount(whenAll)
          ? whenAny
          : whenAll;
    if (rewrite.kind !== 'rules') {
      if (rewrite.kind === 'every' && join === 'OR') listsEveryRow = true;
      removed.add(rule);
      return [rule];
    }
    if (lone) loneJoin = rewrite === whenAny ? 'OR' : 'AND';
    return rewrite.rules.map(({ operator, value }) => ({
      id: createProtocolObjectId(),
      type: rule.type,
      options: {
        type: options.type,
        attribute,
        operator,
        ...(value === undefined ? {} : { value }),
      },
    }));
  });

  if (listsEveryRow) {
    removeRules(panel, 'filter', () => true);
    return;
  }
  filter.rules = rules;
  if (loneJoin !== undefined && rules.length > 1) filter.join = loneJoin;
  removeRules(panel, 'filter', (rule) => removed.has(rule));
};
