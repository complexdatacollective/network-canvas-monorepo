import type {
  Condition,
  FunctionUse,
  LocaleTag,
  LogicInputs,
  LogicValue,
  ParsedDynamicValuePath,
} from '@codaco/protocol-validation';
import { parseDynamicValueName } from '@codaco/protocol-validation/label-reading';
import { isUnanswered, readOwnProperty } from '@codaco/shared-consts';

import { conditionHoldsWith } from './conditions.ts';
import { functionResult } from './functions.ts';
import {
  type DynamicValueReading,
  type LogicSources,
  MISSING,
  readAttributeOf,
} from './sources.ts';

/**
 * The conditions and functions being read, from the outermost in, as
 * `condition:<id>` and `function:<id>`: one that reads itself again, directly
 * or through others, would never finish, so there it reads as missing (a
 * condition as not met). Validation refuses such logic.
 */
type Reading = ReadonlySet<string>;

const NOTHING_READING: Reading = new Set();

const readingAlso = (reading: Reading, key: string): Reading =>
  new Set([...reading, key]);

/** A value named by text that logic can read, as `readDynamicValue` reads it. */
type LogicPath = Exclude<ParsedDynamicValuePath, { kind: 'dynamicAttribute' }>;

/** The value `name` stands for, as logic reads it. */
const readNamed = (
  name: string,
  sources: LogicSources,
  reading: Reading,
): DynamicValueReading => {
  const parsed = parseDynamicValueName(name);
  return parsed === undefined || parsed.kind === 'dynamicAttribute'
    ? MISSING
    : readValue(parsed, sources, reading);
};

const evaluate = (
  functionId: string,
  sources: LogicSources,
  reading: Reading,
): DynamicValueReading => {
  const key = `function:${functionId}`;
  if (reading.has(key)) return MISSING;
  const use =
    sources.functions === undefined
      ? undefined
      : readOwnProperty(sources.functions, functionId);
  if (use === undefined) return MISSING;
  const inner = readingAlso(reading, key);
  // Logic reads every value as it is: text as its answer, a number as a
  // number.
  return functionResult(use, sources, (name) =>
    readNamed(name, sources, inner),
  );
};

const holds = (
  condition: Condition,
  sources: LogicSources,
  reading: Reading,
): boolean =>
  conditionHoldsWith(condition, sources, (functionId) =>
    evaluate(functionId, sources, reading),
  );

const met = (
  conditionId: string,
  sources: LogicSources,
  reading: Reading,
): boolean | undefined => {
  const judged =
    sources.conditionFacts === undefined
      ? undefined
      : readOwnProperty(sources.conditionFacts, conditionId);
  if (judged !== undefined) return judged;
  const condition =
    sources.conditions === undefined
      ? undefined
      : readOwnProperty(sources.conditions, conditionId);
  if (condition === undefined) return undefined;
  const key = `condition:${conditionId}`;
  if (reading.has(key)) return false;
  return holds(condition, sources, readingAlso(reading, key));
};

const readValue = (
  parsed: LogicPath,
  sources: LogicSources,
  reading: Reading,
): DynamicValueReading => {
  switch (parsed.kind) {
    case 'intrinsic': {
      const value = sources.intrinsics?.[parsed.name];
      return isUnanswered(value)
        ? MISSING
        : { missing: false, value, intrinsic: parsed.name };
    }
    case 'contextual': {
      // A list is read whole; an empty one, as an empty name, is missing.
      const value =
        sources.contextual === undefined
          ? undefined
          : readOwnProperty(sources.contextual, parsed.name);
      return isUnanswered(value) ? MISSING : { missing: false, value };
    }
    case 'label': {
      // A label that the host shows in place of the codebook Label, shown as
      // the host shows it, even when that is only spaces. Text reads the
      // codebook Label itself (`resolveTextParts`).
      const label = sources.labelOverrides?.[parsed.role];
      return label === undefined ? MISSING : { missing: false, value: label };
    }
    case 'condition': {
      const isMet = met(parsed.conditionId, sources, reading);
      return isMet === undefined ? MISSING : { missing: false, value: isMet };
    }
    case 'function':
      return evaluate(parsed.id, sources, reading);
    case 'attribute':
    default:
      return readAttributeOf(sources, parsed.role, parsed.variableId);
  }
};

/**
 * Whether a condition is met: as judged by the caller, else as its rules find
 * what `sources` describes. Undefined for a condition that is not declared.
 */
export const conditionMet = (
  conditionId: string,
  sources: LogicSources,
): boolean | undefined => met(conditionId, sources, NOTHING_READING);

/**
 * Whether `condition` is met by what its text is shown with. Each comparison
 * is the one skip logic and filters make (`predicate`); a function rule
 * compares the function's result as `evaluateFunction` gives it, and a
 * participant rule asks `participants`.
 */
export const conditionHolds = (
  condition: Condition,
  sources: LogicSources,
): boolean => holds(condition, sources, NOTHING_READING);

/**
 * What a use of a function gives where `sources` describes what is on
 * screen, reading the value that it takes as logic reads it
 * (`readDynamicValue`; see `functionResult`).
 */
export const evaluateFunction = (
  use: FunctionUse,
  sources: LogicSources,
): DynamicValueReading =>
  functionResult(use, sources, (name) =>
    readNamed(name, sources, NOTHING_READING),
  );

/**
 * The value that a name stands for, in `sources`. A value is missing when it
 * is unanswered (`isUnanswered`: null, undefined, text of only spaces, NaN and
 * an empty list; 0 and false are answers), when it is about a role that is not
 * on screen, and when it names a condition or a function that is not
 * declared. An encrypted attribute is an answer, even before it is decrypted.
 * A dynamic attribute is wording, which only text shows, and rules never
 * read; read it where its wording is known.
 */
export const readDynamicValue = (
  parsed: LogicPath,
  sources: LogicSources,
): DynamicValueReading => readValue(parsed, sources, NOTHING_READING);

/**
 * What logic reads in `sources` (a logic block's or a dynamic attribute's):
 * each condition as `conditionMet` finds it, and each value as
 * `readDynamicValue` reads it, so that a value that is missing in text is
 * missing to logic too. A dynamic attribute is wording, which logic never
 * reads. The interview and synthetic data both read logic through here.
 */
export const logicInputsFor = (
  sources: LogicSources,
  locale: LocaleTag,
): LogicInputs => ({
  conditionMet: (conditionId) => conditionMet(conditionId, sources),
  valueOf: (name): LogicValue => {
    const read = readNamed(name, sources, NOTHING_READING);
    if (read.missing) return { missing: true };
    const { variable } = read;
    return {
      missing: false,
      value: read.value,
      ...(variable !== undefined && 'options' in variable && { variable }),
    };
  },
  locale,
});
