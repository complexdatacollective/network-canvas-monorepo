import {
  type DynamicValueRole,
  functionInputName,
  type Functions,
  type FunctionUse,
  parseDynamicValueName,
  type Variable,
} from '@codaco/protocol-validation';
import { isUnanswered, readOwnProperty } from '@codaco/shared-consts';

import {
  type DynamicValueReading,
  isLocked,
  type LogicSources,
  MISSING,
  readAttributeOf,
} from './sources.ts';

/** A name as Find attribute compares it: composed, and ignoring case. */
const folded = (text: string): string => text.normalize('NFC').toLowerCase();

/**
 * The attributes Find attribute (`search`) looks at among `variables`, in
 * the order it looks at them: the text attributes whose name contains
 * `search`, ignoring case; one whose name is exactly `search` first, then the
 * others in codebook order.
 */
export const findAttributeCandidates = (
  search: string,
  variables: Readonly<Record<string, Variable>>,
): readonly string[] => {
  const wanted = folded(search);
  const exact: string[] = [];
  const others: string[] = [];
  for (const [variableId, variable] of Object.entries(variables)) {
    if (variable.type !== 'text') continue;
    const name = folded(variable.name);
    if (name === wanted) exact.push(variableId);
    else if (name.includes(wanted)) others.push(variableId);
  }
  return [...exact, ...others];
};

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
 * What a use of a function gives, where `sources` describes what is on
 * screen, reading the value that First letters and Initials take with
 * `readInput` (the caller decides how a value is read: as logic reads it, or
 * as text shows it):
 * - Find attribute: among the text attributes of the node `about`
 *   (`findAttributeCandidates`), the reading of the first that has an
 *   answer; an encrypted attribute has one, even before it is decrypted;
 * - Node number: the node's number (`nodeNumberOf`);
 * - Number of nodes: how many nodes of the type the network contains;
 * - First letters: the first `count` characters of the input's text;
 * - Initials: the first character of each word of the input's text.
 */
export const functionResult = (
  use: FunctionUse,
  sources: LogicSources,
  readInput: (name: string) => DynamicValueReading,
): DynamicValueReading => {
  switch (use.function) {
    case 'findAttribute': {
      const variables = sources.variablesFor?.(use.about) ?? {};
      for (const variableId of findAttributeCandidates(use.search, variables)) {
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
    case 'firstLetters':
      return changedText(readInput(use.value), (text) =>
        charactersOf(text).slice(0, use.count).join(''),
      );
    case 'initials':
    default:
      return changedText(readInput(use.value), (text) =>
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
 * directly or through the functions whose results it takes. One that is not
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
    const input = functionInputName(use);
    const parsed =
      input === undefined ? undefined : parseDynamicValueName(input);
    if (parsed?.kind === 'function') pending.push(parsed.id);
  }
  return nodeOrder || counts ? { nodeOrder, counts } : READS_NOTHING;
};
