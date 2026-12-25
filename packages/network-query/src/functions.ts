import { mean, sum } from 'es-toolkit';

import type {
  DynamicValueRole,
  FunctionParameterValue,
  Functions,
  FunctionUse,
} from '@codaco/protocol-validation';
import {
  findAttributeCandidates,
  FUNCTION_DEFINITIONS,
  functionRolesRead,
} from '@codaco/protocol-validation/label-reading';
import { isUnanswered } from '@codaco/shared-consts';

import { EMPTY_CONNECTIVITY } from './connectivity.ts';
import { type CalendarDay, calendarDayOf, completedYears } from './dates.ts';
import { variablesIn } from './owners.ts';
import {
  type DynamicValueReading,
  isLocked,
  type LogicSources,
  MISSING,
  present,
  readAttributeOf,
} from './sources.ts';

/**
 * The Node number of the node in `role`: the number its host gives a node
 * that is not in the network yet, else its position among the nodes of its
 * type. Undefined where neither is known.
 */
export const nodeNumberOf = (
  sources: LogicSources,
  role: DynamicValueRole,
): number | undefined => {
  const given = sources.nodeNumbers?.[role];
  if (given !== undefined) return given;
  const id = sources.entityIds?.[role];
  return id === undefined ? undefined : sources.networkIndex?.positionOf(id);
};

/**
 * How many edges the node in `role` has, in either direction: those of
 * `edgeType`, or all of them where there is none. A node that is not saved yet
 * has none. Undefined where no node is on screen in the role.
 */
export const numberOfEdgesOf = (
  sources: LogicSources,
  role: DynamicValueRole,
  edgeType: string | undefined,
): number | undefined => {
  if (sources.attributes[role] === undefined) return undefined;
  const id = sources.entityIds?.[role];
  return id === undefined
    ? 0
    : (sources.connectivity ?? EMPTY_CONNECTIVITY).degree(id, edgeType);
};

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** The characters of `text` as a reader counts them (grapheme clusters). */
const charactersOf = (text: string): string[] =>
  Array.from(graphemes.segment(text), ({ segment }) => segment);

/** A present value as text that a function can take characters from. */
const textOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(textOf).join(', ');
  return String(value);
};

/**
 * The reading of a function that changes the text of `input` with `change`:
 * missing where the input is, encrypted where the input is not decrypted
 * yet, and missing where the change leaves no answer.
 */
const changedText = (
  input: DynamicValueReading,
  change: (text: string) => string,
): DynamicValueReading => {
  if (input.missing) return MISSING;
  const { encrypted } = input;
  if (isLocked(input)) return { missing: false, value: undefined, encrypted };
  const value = change(textOf(input.value));
  if (isUnanswered(value)) return MISSING;
  return {
    missing: false,
    value,
    ...(encrypted !== undefined && { encrypted }),
  };
};

/** Reads the value that a parameter of a function names. */
type ReadName = (name: string) => DynamicValueReading;

/**
 * The answer to the value that a parameter names. Undefined where it names
 * none, and where the answer is missing or not decrypted yet.
 */
const answerOf = (
  parameter: FunctionParameterValue,
  read: ReadName,
): unknown => {
  if (!('value' in parameter)) return undefined;
  const reading = read(parameter.value);
  return reading.missing || isLocked(reading) ? undefined : reading.value;
};

/** The most characters that First letters keeps, whatever it is given. */
const MOST_LETTERS = 100;

/**
 * The number that a parameter gives: its fixed number, or the answer to the
 * value that it names. Nothing when the answer is missing, not decrypted yet,
 * or not a finite number: text that shows a number is not one.
 */
const numberFrom = (
  parameter: FunctionParameterValue,
  read: ReadName,
): number | undefined => {
  if ('number' in parameter) return parameter.number;
  const value = answerOf(parameter, read);
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
};

/** The day that a parameter gives: its fixed date, or that of the value it names. */
const dayFrom = (
  parameter: FunctionParameterValue,
  read: ReadName,
): CalendarDay | undefined =>
  calendarDayOf(
    'date' in parameter ? parameter.date : answerOf(parameter, read),
  );

/**
 * How many characters First letters keeps: the number that it is given,
 * truncated towards zero and at most 100. Nothing where that is below 1.
 */
const countOf = (
  count: FunctionParameterValue,
  read: ReadName,
): number | undefined => {
  const given = numberFrom(count, read);
  if (given === undefined) return undefined;
  const kept = Math.min(MOST_LETTERS, Math.trunc(given));
  return kept < 1 ? undefined : kept;
};

/**
 * The result of a calculation with `numbers`: missing where any of them is,
 * and where the result is not finite, as that of a division by 0 is not. A
 * result is kept to 15 significant digits, so that 0.1 and 0.2 add up to
 * exactly 0.3, and 0 has no sign.
 */
const calculated = (
  numbers: readonly (number | undefined)[],
  calculate: (numbers: readonly number[]) => number,
): DynamicValueReading => {
  const known = numbers.filter((number) => number !== undefined);
  if (known.length < numbers.length) return MISSING;
  // Rounding can take the largest numbers past what a number can be.
  const result = Number(calculate(known).toPrecision(15));
  return Number.isFinite(result) ? present(result) : MISSING;
};

/** The result of `functionResult`, without what describes it. */
const resultOf = (
  use: FunctionUse,
  sources: LogicSources,
  read: ReadName,
): DynamicValueReading => {
  const numbersOf = (parameters: readonly FunctionParameterValue[]) =>
    parameters.map((parameter) => numberFrom(parameter, read));
  switch (use.function) {
    case 'findAttribute': {
      const variables = variablesIn(use.about, sources) ?? {};
      for (const variableId of findAttributeCandidates(use.search, variables)) {
        const reading = readAttributeOf(sources, use.about, variableId);
        if (!reading.missing) return reading;
      }
      return MISSING;
    }
    case 'nodeNumber':
      return present(nodeNumberOf(sources, use.about));
    case 'numberOfNodes':
      return present(sources.networkIndex?.countOf(use.nodeType));
    case 'numberOfEdges':
      return present(numberOfEdgesOf(sources, use.about, use.edgeType));
    case 'firstLetters': {
      const count = countOf(use.count, read);
      if (count === undefined) return MISSING;
      return changedText(read(use.from.value), (text) =>
        charactersOf(text).slice(0, count).join(''),
      );
    }
    case 'initials':
      return changedText(read(use.from.value), (text) =>
        text
          .trim()
          .split(/\s+/u)
          .map((word) => charactersOf(word)[0] ?? '')
          .join(''),
      );
    case 'add':
      return calculated(numbersOf(use.values), sum);
    case 'subtract':
      return calculated(
        numbersOf([use.from, use.subtract]),
        ([from = 0, subtract = 0]) => from - subtract,
      );
    case 'multiply':
      return calculated(numbersOf(use.values), (numbers) =>
        numbers.reduce((product, number) => product * number, 1),
      );
    case 'divide':
      return calculated(
        numbersOf([use.dividend, use.divisor]),
        ([dividend = 0, divisor = 0]) => dividend / divisor,
      );
    case 'average':
      return calculated(numbersOf(use.values), mean);
    case 'yearsSince': {
      const from = dayFrom(use.date, read);
      const to = calendarDayOf(sources.today);
      return from === undefined || to === undefined
        ? MISSING
        : present(completedYears(from, to));
    }
    case 'today':
      return present(sources.today);
    case 'existingOrder': {
      const id = sources.entityIds?.[use.about];
      return present(
        id === undefined
          ? undefined
          : sources.networkIndex?.overallPositionOf(id),
      );
    }
    default: {
      const unhandled: never = use;
      throw new Error('Unhandled function', { cause: unhandled });
    }
  }
};

/**
 * What a use of a function gives, where `sources` describes what is on
 * screen, reading each value that its parameters name with `read`. A function
 * takes data and returns data, so it gives the same in text and in rules, and
 * in every language:
 * - Find attribute: among the text attributes of the node `about` that its
 *   search finds (`findAttributeCandidates`), the reading of the first that
 *   has an answer; an encrypted attribute has one, even before it is
 *   decrypted;
 * - Node number: the node's number (`nodeNumberOf`);
 * - Number of nodes: how many nodes of the type the network contains;
 * - Number of edges: how many edges of the type, or of any type, the node has
 *   (`numberOfEdgesOf`);
 * - First letters: the first `count` characters of the answer of `from`;
 * - Initials: the first character of each word of the answer of `from`;
 * - Add, Subtract, Multiply, Divide and Average: the result of the calculation
 *   (`calculated`);
 * - Years since: how many whole years are completed from the date to today,
 *   and nothing for a date after today (`completedYears`);
 * - Today's date: the date that `sources` gives;
 * - Existing order: the node's position among all the nodes of the network,
 *   whatever their type, so that no two nodes have the same one.
 */
export const functionResult = (
  use: FunctionUse,
  sources: LogicSources,
  read: ReadName,
): DynamicValueReading => {
  const result = resultOf(use, sources, read);
  return result.missing
    ? MISSING
    : {
        ...result,
        variable: { type: FUNCTION_DEFINITIONS[use.function].result },
      };
};

/**
 * What a rule about the function `functionId` of `functions` asks: `node`,
 * each node, where the function or any that it takes reads a node; else `edge`,
 * each edge, where one reads an edge; else `whole`, the whole network once.
 */
export const functionSubject = (
  functionId: string,
  functions: Functions,
): 'node' | 'edge' | 'whole' => {
  const roles = functionRolesRead(functionId, functions);
  if (roles.has('node')) return 'node';
  return roles.has('edge') ? 'edge' : 'whole';
};
