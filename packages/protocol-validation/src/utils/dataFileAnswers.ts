import { normalizeCodebookName } from '@codaco/shared-consts';

import {
  isIsoDate,
  isValidDateAtResolution,
} from '../schemas/9/variables/date-resolution.ts';

/** The kind of a data file: a CSV file, whose values are all text, or a JSON network. */
export type DataFileKind = 'csv' | 'json';

/** A value that can be an option of a categorical or ordinal attribute. */
type DataFileOptionValue = string | number | boolean;

/**
 * The attribute types, other than text, location, categorical and ordinal,
 * whose values `dataFileAnswer` converts or refuses.
 */
const DATA_FILE_CHECKED_TYPES = [
  'number',
  'scalar',
  'boolean',
  'datetime',
] as const;

type DataFileCheckedType = (typeof DATA_FILE_CHECKED_TYPES)[number];

/** The part of an attribute that decides which values of a data file it stores. */
export type DataFileTarget = Readonly<{
  type: string;
  options?: readonly Readonly<{ value: DataFileOptionValue }>[];
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// A decimal number written out in full: digits with an optional sign, decimal
// point and exponent. Not hexadecimal, not `Infinity`, and nothing before or
// after it.
const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Whether a value of a data file is no value: missing, or only spaces. */
export const isEmptyDataFileValue = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'string' && value.trim() === '');

/**
 * Whether a value of a data file is a number: a JSON number, or, in a CSV
 * file, whose values are all text, text that is a whole decimal number such
 * as `42`, `-3.5` or `1e3`. A value too large to be finite is not a number.
 */
export const isDataFileNumber = (
  value: unknown,
  kind: DataFileKind,
): boolean => {
  if (typeof value === 'number') return Number.isFinite(value);
  return (
    kind === 'csv' &&
    typeof value === 'string' &&
    DECIMAL_NUMBER.test(value.trim()) &&
    Number.isFinite(Number(value))
  );
};

/**
 * The resolution of a value that is a date as a datetime attribute stores
 * it: a whole date (YYYY-MM-DD), a month (YYYY-MM) or a year (YYYY).
 * `undefined` for any other value.
 */
export const dataFileDateResolution = (
  value: unknown,
): 'full' | 'month' | 'year' | undefined => {
  if (typeof value !== 'string') return undefined;
  if (isIsoDate(value)) return 'full';
  if (isValidDateAtResolution(value, 'month')) return 'month';
  if (isValidDateAtResolution(value, 'year')) return 'year';
  return undefined;
};

/**
 * A CSV cell that may be JSON (a list of options, or a position), read as
 * JSON. A cell such as `1e999`, which JSON reads as `Infinity`, is not a number
 * (`isDataFileNumber`), so it stays the text that the file contains.
 */
const parsedCell = (value: unknown, kind: DataFileKind): unknown => {
  if (kind !== 'csv' || typeof value !== 'string') return value;
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'number' && !Number.isFinite(parsed)
      ? value
      : parsed;
  } catch {
    return value;
  }
};

/**
 * Whether a value of a data file is a list: a JSON list, or, in a CSV file,
 * a cell that is a list written as JSON, such as `["a","b"]`. Schema 8 read
 * a categorical or ordinal attribute's value from such a cell as the list,
 * and any other cell as a single value.
 */
export const isDataFileList = (value: unknown, kind: DataFileKind): boolean =>
  Array.isArray(parsedCell(value, kind));

const isOptionValue = (value: unknown): value is DataFileOptionValue =>
  typeof value === 'string' ||
  Number.isFinite(value) ||
  typeof value === 'boolean';

/**
 * The option values that a value of a data file names for a categorical or
 * ordinal attribute: each item of a list, or the value itself. `undefined`
 * when one of them cannot be an option value (an object, a list in a list, a
 * number that is not finite).
 */
const dataFileOptionItems = (
  value: unknown,
  kind: DataFileKind,
): DataFileOptionValue[] | undefined => {
  const parsed = parsedCell(value, kind);
  const items: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
  return items.every(isOptionValue) ? items : undefined;
};

/**
 * Option text as schema 9 names an option value: control characters become
 * spaces, then the text is trimmed and put in canonical form. The schema 9
 * migration renames option values this way, but leaves data files as they
 * were, so a file still spelling `"Yes "` finds the option now named `"Yes"`.
 */
const asOptionName = (text: string) =>
  normalizeCodebookName(text.toWellFormed().replace(/[\p{Cc}￾￿]/gu, ' '));

/**
 * The attribute's own option value for an option value found in a data file,
 * or `undefined` when it names none of the attribute's options. The codebook
 * knows whether an option's value is a string, number or boolean, so an
 * exact match comes first; then the value's text is compared in NFC, so text
 * spelled decomposed still finds the option, and then as an option name, so
 * text an option was renamed from still finds it.
 *
 * Schema 8 read the option of a `<attribute>_<option>` heading by the same
 * rule, so the 8→9 migration reads one with it as well.
 */
export const dataFileOptionValue = (
  options: readonly Readonly<{ value: DataFileOptionValue }>[],
  item: DataFileOptionValue,
): DataFileOptionValue | undefined => {
  if (options.some((option) => option.value === item)) return item;

  // A number or boolean a cell parsed to is compared as its text: the
  // migration merges `1` into an earlier `"1"`, which a roster may still write
  // as `[1]`, and turns a legacy `true` option into `"true"`.
  const target = String(item).normalize('NFC');
  const exact = options.find(
    (option) => String(option.value).normalize('NFC') === target,
  );
  if (exact) return exact.value;

  const name = asOptionName(String(item));
  return options.find((option) => String(option.value) === name)?.value;
};

/**
 * The attribute's own options that a value of a data file names, each once,
 * in the order in which the value names them, or `undefined` when one of
 * the value's items names none of them (`dataFileOptionValue`) or cannot be
 * an option value. A list names each of its items, so an empty list names
 * no option; any other value names itself.
 */
const dataFileOptions = (
  options: readonly Readonly<{ value: DataFileOptionValue }>[],
  value: unknown,
  kind: DataFileKind,
): DataFileOptionValue[] | undefined => {
  const items = dataFileOptionItems(value, kind);
  if (items === undefined) return undefined;
  const resolved = items.map((item) => dataFileOptionValue(options, item));
  if (!resolved.every((item) => item !== undefined)) return undefined;
  // A list naming two options the migration merged names the merged option
  // once.
  return [...new Set(resolved)];
};

/**
 * A value of a data file as the answer that an attribute stores, or
 * `undefined` when the attribute cannot store it. A value is converted only
 * as far as its kind of file needs: a CSV file has only text, so its cells
 * are read as the attribute's type expects, while a JSON network's answers
 * are already typed.
 *
 * - No value (missing, or an empty cell) is no answer.
 * - Number and scalar: a number (`isDataFileNumber`).
 * - Boolean: `true` or `false`: a JSON Boolean, or, in a CSV file, the text
 *   `true` or `false` in any letter case.
 * - Date: a date that a datetime attribute stores (`dataFileDateResolution`).
 * - Categorical and ordinal: a value, or a list of values, each of which
 *   names an option of the attribute (`dataFileOptions`). The answer has the
 *   shape that an answer of the attribute's type has when it is given during
 *   the interview. A categorical answer is the list of the options named,
 *   each once, as a single option is the list of that one option. An
 *   ordinal answer is the one option named: a list that names exactly one
 *   option is that option, a list that names more than one does not suit an
 *   ordinal attribute, and an empty list names none, so it is no answer.
 * - Text and location, and any other type: the value as the file writes it.
 *
 * The interview stores a data file's values with this rule, and Architect
 * maps a column only to an attribute that can store every one of its values
 * (`columnCanBeStoredIn`), so both read a value the same way. A column mapped
 * to one option of a categorical attribute is read with
 * `dataFileOptionColumnsAnswer` instead.
 */
export const dataFileAnswer = (
  target: DataFileTarget,
  value: unknown,
  kind: DataFileKind,
): unknown => {
  if (value === null || value === undefined || value === '') return undefined;

  switch (target.type) {
    case 'number':
    case 'scalar':
      return isDataFileNumber(value, kind) ? Number(value) : undefined;
    case 'boolean': {
      if (typeof value === 'boolean') return value;
      if (kind !== 'csv' || typeof value !== 'string') return undefined;
      const text = value.trim().toLowerCase();
      if (text === 'true') return true;
      if (text === 'false') return false;
      return undefined;
    }
    case 'datetime':
      return dataFileDateResolution(value) === undefined ? undefined : value;
    case 'categorical':
      return dataFileOptions(target.options ?? [], value, kind);
    case 'ordinal': {
      const named = dataFileOptions(target.options ?? [], value, kind);
      return named?.length === 1 ? named[0] : undefined;
    }
    default:
      return value;
  }
};

/** Whether two option values are one value, as the schema compares them. */
const isSameOption = (
  first: DataFileOptionValue,
  second: DataFileOptionValue,
): boolean => String(first) === String(second);

/**
 * Whether `target` is a categorical attribute with the option `option`, so
 * that a column can be mapped to that option. Option values are compared as
 * the schema compares them, so `1` and `"1"` are one option.
 */
export const hasDataFileOption = (
  target: DataFileTarget,
  option: DataFileOptionValue,
): boolean =>
  target.type === 'categorical' &&
  (target.options ?? []).some(({ value }) => isSameOption(value, option));

/**
 * The value of one column of a row that is mapped to one option of a
 * categorical attribute.
 */
export type DataFileOptionCell = Readonly<{
  option: DataFileOptionValue;
  value: unknown;
}>;

/**
 * The answer that the columns of one row mapped to options of the categorical
 * attribute `target` give it, or `undefined` when they give none. Each such
 * column holds true or false, as a Boolean attribute stores them
 * (`dataFileAnswer`): a JSON Boolean, or, in a CSV file, the text `true` or
 * `false` in any letter case. True selects the column's option; false, an
 * empty cell, or any other value selects nothing. The answer is the options
 * selected, each once, in the order of the attribute's options. A row that
 * selects no option gives no answer, as an empty list of options is no
 * answer. An option that the attribute does not have selects nothing.
 *
 * This is how the network exporter writes a categorical attribute to a CSV
 * file: one column for each option, such as `Category_friend`, holding true or
 * false.
 */
export const dataFileOptionColumnsAnswer = (
  target: DataFileTarget,
  cells: readonly DataFileOptionCell[],
  kind: DataFileKind,
): DataFileOptionValue[] | undefined => {
  if (target.type !== 'categorical') return undefined;
  const selected = cells.flatMap(({ option, value }) =>
    dataFileAnswer({ type: 'boolean' }, value, kind) === true ? [option] : [],
  );
  const answer = (target.options ?? []).flatMap(({ value }) =>
    selected.some((option) => isSameOption(option, value)) ? [value] : [],
  );
  return answer.length === 0 ? undefined : answer;
};

/**
 * A value of a data file as the position that a layout stores, or `undefined`
 * when it is not one: an object with a number `x` and a number `y`, or a CSV
 * cell that is such an object written as JSON. A layout is not an attribute,
 * so no column is mapped to one: the interview reads a position from the
 * columns named after the layout.
 */
export const dataFilePosition = (
  value: unknown,
  kind: DataFileKind,
): { x: number; y: number } | undefined => {
  const parsed = parsedCell(value, kind);
  return isRecord(parsed) &&
    typeof parsed.x === 'number' &&
    Number.isFinite(parsed.x) &&
    typeof parsed.y === 'number' &&
    Number.isFinite(parsed.y)
    ? { x: parsed.x, y: parsed.y }
    : undefined;
};

/** What `columnCanBeStoredIn` reads of a column of a data file. */
export type DataFileColumnValues = Readonly<{
  /**
   * The types of `DATA_FILE_CHECKED_TYPES` that can store every value of the
   * column that is not empty.
   */
  storableTypes: readonly DataFileCheckedType[];
  /**
   * The different option values that the column's values name
   * (`dataFileOptionItems`), when there are no more than
   * `MAX_OPTION_VALUES`; missing when there are more, or when a value cannot
   * name an option.
   */
  optionValues?: readonly DataFileOptionValue[];
  /**
   * The option values of `optionValues` that lists name together, in
   * groups: two values are in one group when one list names both, or when
   * each is in one group with a third value. Only groups of more than one
   * value are given, and the key is missing when there are none. An ordinal
   * attribute stores a list only when it names exactly one option, so it
   * stores every list of a column exactly when each group names one option.
   */
  optionGroups?: readonly (readonly DataFileOptionValue[])[];
}>;

/**
 * How many different option values a column carries. No categorical or
 * ordinal attribute has nearly this many options, so a column with more
 * values than this names a value that is not an option.
 */
const MAX_OPTION_VALUES = 500;

const isCheckedType = (type: string): type is DataFileCheckedType =>
  DATA_FILE_CHECKED_TYPES.some((checked) => checked === type);

/**
 * What a column's values can be stored in (`DataFileColumnValues`), from its
 * values (`kind` is the kind of file that they were read from).
 */
export const dataFileColumnValues = (
  values: readonly unknown[],
  kind: DataFileKind,
): DataFileColumnValues => {
  const present = values.filter((value) => !isEmptyDataFileValue(value));
  const storableTypes = DATA_FILE_CHECKED_TYPES.filter((type) =>
    present.every(
      (value) => dataFileAnswer({ type }, value, kind) !== undefined,
    ),
  );

  const optionValues = new Map<string, DataFileOptionValue>();
  // The groups of `optionGroups`, as a forest: each value's key leads, by
  // way of the values it is in one group with, to the key of its group.
  const parent = new Map<string, string>();
  const groupKey = (key: string): string => {
    let root = key;
    for (let next = parent.get(root); next !== undefined && next !== root;) {
      root = next;
      next = parent.get(root);
    }
    parent.set(key, root);
    return root;
  };
  for (const value of present) {
    const items = dataFileOptionItems(value, kind);
    if (items === undefined) return { storableTypes };
    const keys = items.map((item) => {
      const key = `${typeof item}:${String(item)}`;
      optionValues.set(key, item);
      return key;
    });
    const [first, ...rest] = keys;
    if (first !== undefined) {
      for (const key of rest) parent.set(groupKey(key), groupKey(first));
    }
    if (optionValues.size > MAX_OPTION_VALUES) return { storableTypes };
  }

  const groups = new Map<string, DataFileOptionValue[]>();
  for (const [key, item] of optionValues) {
    const root = groupKey(key);
    groups.set(root, [...(groups.get(root) ?? []), item]);
  }
  const optionGroups = [...groups.values()].filter((group) => group.length > 1);
  return {
    storableTypes,
    optionValues: [...optionValues.values()],
    ...(optionGroups.length > 0 ? { optionGroups } : {}),
  };
};

/**
 * Whether an attribute can store every value of a column of a data file, so
 * that the column can be mapped to it, by the rule of `dataFileAnswer`. Text
 * and location attributes store any value; a categorical attribute stores a
 * column whose every value names its options; an ordinal attribute stores a
 * column whose every value names its options and no list of which names
 * more than one of them; the other types store a column whose values convert
 * to their type.
 *
 * With `option`, whether the column can be mapped to that one option of the
 * attribute (`dataFileOptionColumnsAnswer`): only an option of a categorical
 * attribute can store a column, and only a column whose every value is true
 * or false, as a Boolean attribute stores them.
 */
export const columnCanBeStoredIn = (
  column: DataFileColumnValues,
  target: DataFileTarget,
  option?: DataFileOptionValue,
): boolean => {
  if (option !== undefined) {
    return (
      hasDataFileOption(target, option) &&
      column.storableTypes.includes('boolean')
    );
  }
  if (target.type === 'categorical' || target.type === 'ordinal') {
    const options = target.options ?? [];
    const namesOptions =
      column.optionValues?.every(
        (item) => dataFileOptionValue(options, item) !== undefined,
      ) ?? false;
    if (!namesOptions || target.type === 'categorical') return namesOptions;
    return (column.optionGroups ?? []).every(
      (group) =>
        new Set(group.map((item) => dataFileOptionValue(options, item)))
          .size === 1,
    );
  }
  if (isCheckedType(target.type)) {
    return column.storableTypes.includes(target.type);
  }
  return true;
};
