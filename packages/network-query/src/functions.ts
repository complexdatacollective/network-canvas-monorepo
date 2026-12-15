import type {
  DynamicValueRole,
  FindAttributeSearch,
  FunctionParameterValue,
  Functions,
  FunctionUse,
  FunctionValueType,
} from '@codaco/protocol-validation';
import {
  findAttributeCandidates,
  functionInputs,
  parseDynamicValueName,
} from '@codaco/protocol-validation/label-reading';
import { isUnanswered, readOwnProperty } from '@codaco/shared-consts';

import {
  type DynamicValueReading,
  isLocked,
  type LogicSources,
  MISSING,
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
  return id === undefined ? undefined : sources.network?.positionOf(id);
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

/**
 * How a function reads the value that a parameter names: `'text'` for the
 * text that its result is made from (First letters and Initials),
 * `'number'` for a number, and `'search'` for what Find attribute looks for.
 */
type ParameterReading = FunctionValueType | 'search';

/**
 * How a function reads the value that a parameter names (`as`). The caller
 * decides how text that a result is made from is read (as logic reads it, or
 * as text shows it). A number is always read as it is, never as text that
 * shows it, and so is a search: Find attribute finds the same attribute
 * wherever it is read, in text and in logic alike.
 */
export type ParameterReader = (
  name: string,
  as: ParameterReading,
) => DynamicValueReading;

/** The most characters that First letters keeps, whatever it is given. */
const MOST_LETTERS = 100;

/**
 * What Find attribute looks for: its text or regular expression, or the
 * answer to the value that it names, as it is stored, as text, trimmed. An answer is always
 * looked for as text, never as a regular expression, so participant data
 * cannot change the expression that runs. Nothing when the answer is
 * missing, not decrypted yet, or blank.
 */
const searchOf = (
  search: FunctionParameterValue,
  read: ParameterReader,
): FindAttributeSearch | undefined => {
  if ('text' in search) return search;
  if ('pattern' in search) return search;
  if (!('value' in search)) return undefined;
  const reading = read(search.value, 'search');
  if (reading.missing || isLocked(reading)) return undefined;
  const text = textOf(reading.value).trim();
  return text === '' ? undefined : { text };
};

/**
 * How many characters First letters keeps: its number, or the answer to the
 * number value that it names, truncated towards zero and at most 100.
 * Nothing when the answer is missing, not decrypted yet, not a finite
 * number, or below 1.
 */
const countOf = (
  count: FunctionParameterValue,
  read: ParameterReader,
): number | undefined => {
  let given: unknown;
  if ('number' in count) given = count.number;
  else if ('value' in count) {
    const reading = read(count.value, 'number');
    if (reading.missing || isLocked(reading)) return undefined;
    given = reading.value;
  }
  if (typeof given !== 'number' || !Number.isFinite(given)) return undefined;
  const kept = Math.min(MOST_LETTERS, Math.trunc(given));
  return kept < 1 ? undefined : kept;
};

/**
 * What a use of a function gives, where `sources` describes what is on
 * screen, reading each value that its parameters name with `read`:
 * - Find attribute: among the text attributes of the node `about` that its
 *   search finds (`findAttributeCandidates`), the reading of the first that
 *   has an answer; an encrypted attribute has one, even before it is
 *   decrypted;
 * - Node number: the node's number (`nodeNumberOf`);
 * - Number of nodes: how many nodes of the type the network contains;
 * - First letters: the first `count` characters of the answer of `from`;
 * - Initials: the first character of each word of the answer of `from`.
 */
export const functionResult = (
  use: FunctionUse,
  sources: LogicSources,
  read: ParameterReader,
): DynamicValueReading => {
  switch (use.function) {
    case 'findAttribute': {
      const search = searchOf(use.search, read);
      if (search === undefined) return MISSING;
      const variables = sources.variablesFor?.(use.about) ?? {};
      for (const variableId of findAttributeCandidates(search, variables)) {
        const reading = readAttributeOf(sources, use.about, variableId);
        if (!reading.missing) return reading;
      }
      return MISSING;
    }
    case 'nodeNumber': {
      const number = nodeNumberOf(sources, use.about);
      return number === undefined ? MISSING : { missing: false, value: number };
    }
    case 'numberOfNodes':
      return sources.network === undefined
        ? MISSING
        : { missing: false, value: sources.network.countOf(use.nodeType) };
    case 'firstLetters': {
      const count = countOf(use.count, read);
      if (count === undefined) return MISSING;
      return changedText(read(use.from.value, 'text'), (text) =>
        charactersOf(text).slice(0, count).join(''),
      );
    }
    case 'initials':
    default:
      return changedText(read(use.from.value, 'text'), (text) =>
        text
          .trim()
          .split(/\s+/u)
          .map((word) => charactersOf(word)[0] ?? '')
          .join(''),
      );
  }
};

/** What reading a function's result takes besides a node's own answers. */
export type FunctionReads = Readonly<{
  /** Whether it reads a node's position among the nodes of its type. */
  nodeOrder: boolean;
  /** Whether it reads how many nodes of a type there are. */
  counts: boolean;
}>;

const READS_NOTHING: FunctionReads = { nodeOrder: false, counts: false };

/**
 * What the function `functionId` of `functions` reads of the network,
 * directly or through the functions whose results its parameters take. One that is not
 * declared reads nothing, as it gives nothing.
 */
export const functionReads = (
  functionId: string,
  functions: Functions,
): FunctionReads => {
  let nodeOrder = false;
  let counts = false;
  const seen = new Set<string>();
  const pending = [functionId];
  while (pending.length > 0) {
    const id = pending.pop();
    if (id === undefined || seen.has(id)) continue;
    seen.add(id);
    const use = readOwnProperty(functions, id);
    if (use === undefined) continue;
    if (use.function === 'nodeNumber') nodeOrder = true;
    if (use.function === 'numberOfNodes') counts = true;
    for (const { name } of functionInputs(use)) {
      const parsed = parseDynamicValueName(name);
      if (parsed?.kind === 'function') pending.push(parsed.id);
    }
  }
  return nodeOrder || counts ? { nodeOrder, counts } : READS_NOTHING;
};
