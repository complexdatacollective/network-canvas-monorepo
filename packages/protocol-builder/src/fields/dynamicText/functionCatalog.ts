import {
  defineMessages,
  formatListParts,
  type IntlShape,
  isolatedInPlaceOf,
} from '@codaco/app-i18n/messages';
import {
  FUNCTION_DEFINITIONS,
  FUNCTION_KINDS,
  type FunctionDefinition,
  type FunctionKind,
  type FunctionParameterDefinition,
  type Functions,
  type FunctionUse,
  FunctionUseSchema,
  type FunctionValueType,
} from '@codaco/protocol-validation';
import {
  functionMessages,
  functionWithParametersMessage,
} from '@codaco/protocol-validation/messages';
import { isRecord } from '@codaco/shared-consts';

import type {
  FunctionParameterDraft,
  FunctionUseDraft,
} from './functionPill.ts';

/**
 * The functions that the editor offers: the schema's list
 * (`FUNCTION_KINDS`), and Today's date, which the interview knows as the
 * value `now` and which the editor presents as a function. A use of Today's
 * date stores nothing: text names it as `{now}`.
 */
export const TODAY = 'today';

export type CatalogFunction = FunctionKind | typeof TODAY;

/**
 * What a function is read on, which decides where the Insert attribute menu
 * lists it, derived from its definition (`FUNCTION_DEFINITIONS`):
 * - `node`: a node in context, which the use names as its `about` (Find
 *   attribute, Node number), listed in that node's group;
 * - `value`: a value of an entity in context, which its `subject` parameter
 *   reads (First letters, Initials), listed in that entity's group;
 * - `none`: nothing in context (Number of nodes, Today's date), listed in the
 *   Functions group.
 */
export type FunctionReading = 'node' | 'value' | 'none';

/** What a function is read on (`FunctionReading`). */
export const functionReading = (kind: CatalogFunction): FunctionReading => {
  if (kind === TODAY) return 'none';
  const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
  if (definition.about) return 'node';
  return definition.parameters.some(({ effect }) => effect === 'subject')
    ? 'value'
    : 'none';
};

/** The parameters of a function, in order; Today's date has none. */
export const functionParameters = (
  kind: CatalogFunction,
): readonly FunctionParameterDefinition[] =>
  kind === TODAY ? [] : FUNCTION_DEFINITIONS[kind].parameters;

/** What a function gives: text, a number, or (Today's date) a date. */
export const functionResult = (
  kind: CatalogFunction,
): FunctionValueType | 'datetime' =>
  kind === TODAY ? 'datetime' : FUNCTION_DEFINITIONS[kind].result;

/**
 * The functions read on an entity, in the order in which an entity's group
 * lists them (mockup 04): Node number, Find attribute, First letters,
 * Initials.
 */
export const ENTITY_FUNCTIONS: readonly FunctionKind[] = [
  'nodeNumber',
  'findAttribute',
  'firstLetters',
  'initials',
];

/** The functions of the Functions group, which are about no entity. */
export const CONTEXT_FREE_FUNCTIONS: readonly CatalogFunction[] = [
  'numberOfNodes',
  TODAY,
];

const catalogFunctions: ReadonlySet<string> = new Set<string>([
  ...FUNCTION_KINDS,
  TODAY,
]);

export const isCatalogFunction = (value: unknown): value is CatalogFunction =>
  typeof value === 'string' && catalogFunctions.has(value);

export const todayMessages = defineMessages({
  name: {
    id: 'protocolBuilder.dynamicText.today',
    defaultMessage: 'Today’s date',
    description:
      'A value that a researcher can insert into text that a participant reads: the date of the day on which the participant reads it. Presented as a function, a calculation that Network Canvas provides.',
  },
});

const functionDescriptionMessages = defineMessages({
  nodeNumber: {
    id: 'protocolBuilder.functions.nodeNumberSummary',
    defaultMessage:
      'Shows the node’s position in the order in which the nodes of its type were added.',
    description:
      'Says what the function Node number does, under its name in lists of attributes and functions. The first node that was added is 1, the second is 2, and so on.',
  },
  findAttribute: {
    id: 'protocolBuilder.functions.findAttributeSummary',
    defaultMessage:
      'Finds a Text attribute of the node by its name, and shows its answer.',
    description:
      'Says what the function Find attribute does, under its name in lists of attributes and functions. The function looks for an attribute whose name contains certain text, such as “name”. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation.',
  },
  numberOfNodes: {
    id: 'protocolBuilder.functions.numberOfNodesDescription',
    defaultMessage: 'How many nodes of the chosen type the network contains.',
    description:
      'Explains the function Number of nodes above its parameters, and under its name in lists of attributes and functions.',
  },
  firstLetters: {
    id: 'protocolBuilder.functions.firstLettersDescription',
    defaultMessage: 'Shows the first letters of the answer to an attribute.',
    description:
      'Explains the function First letters above its parameters, and under its name in lists of attributes and functions.',
  },
  initials: {
    id: 'protocolBuilder.functions.initialsDescription',
    defaultMessage:
      'Shows the first letter of each word of the answer to an attribute. Words are separated by spaces.',
    description:
      'Explains the function Initials above its parameters, and under its name in lists of attributes and functions. A word is any part of the answer between spaces, so an answer written without spaces, as Chinese and Japanese names usually are, gives only its first character.',
  },
  today: {
    id: 'protocolBuilder.functions.todayDescription',
    defaultMessage:
      'The date on the day of the interview, written in the way that is usual in the participant’s language.',
    description:
      'Explains the function Today’s date in the popover that its pill opens, and under its name in lists of attributes and functions.',
  },
}) satisfies Record<CatalogFunction, unknown>;

/** What a function does, in a sentence or two: the line under its pill. */
export const functionDescription = (
  intl: IntlShape,
  kind: CatalogFunction,
): string => intl.formatMessage(functionDescriptionMessages[kind]);

/** The name of a function. */
export const functionName = (intl: IntlShape, kind: CatalogFunction): string =>
  intl.formatMessage(
    kind === TODAY ? todayMessages.name : functionMessages[kind].name,
  );

/** The localized label and placeholder of a parameter of `kind`. */
export const functionParameterMessages = (kind: FunctionKind, key: string) => {
  const parameters: Readonly<
    Record<
      string,
      (typeof functionMessages)['firstLetters']['parameters']['from']
    >
  > = functionMessages[kind].parameters;
  return Object.hasOwn(parameters, key) ? parameters[key] : undefined;
};

// Marks the place of each parameter in a formatted name, so that the words
// round them come from the translatable string and each parameter can be
// drawn in its place.
const MARK_START = '\uE000';
const MARK_END = '\uE001';
const MARKED = /\uE000(\d+)\uE001/u;

/**
 * A function's name with its parameters in brackets, as the language of the
 * interface writes them (`functionWithParametersMessage`), cut into the
 * words and the places of the parameters, in order: each place is its
 * index. `parameterWords` are the words that each parameter shows (its value
 * or its placeholder), by which a language chooses the words that join them
 * (Spanish writes "nombre e Isabel"). A function with no parameters is its
 * name alone.
 */
export const functionPieces = (
  intl: IntlShape,
  kind: CatalogFunction,
  parameterWords: readonly string[],
): readonly (string | number)[] => {
  const name = functionName(intl, kind);
  if (parameterWords.length === 0) return [name];
  const text = intl.formatMessage(functionWithParametersMessage, {
    function: name,
    // Each place is isolated as the words that it shows would be, not as
    // its marker would be: a marker has no direction of its own, so "Team!"
    // in Arabic would keep the sentence's direction and show "!Team".
    parameters: formatListParts(
      intl,
      parameterWords,
      (words, index) =>
        isolatedInPlaceOf(
          `${MARK_START}${index}${MARK_END}`,
          words,
          intl.direction,
        ),
      { type: 'unit', style: 'short' },
    ).join(''),
  });
  const pieces: (string | number)[] = [];
  let rest = text;
  for (;;) {
    const found = MARKED.exec(rest);
    if (found === null) {
      if (rest !== '') pieces.push(rest);
      return pieces;
    }
    if (found.index > 0) pieces.push(rest.slice(0, found.index));
    pieces.push(Number(found[1]));
    rest = rest.slice(found.index + found[0].length);
  }
};

/** Joins pieces (`functionPieces`), each place given by `fill`. */
const joinPieces = (
  pieces: readonly (string | number)[],
  fill: (index: number) => string,
): string =>
  pieces
    .map((piece) => (typeof piece === 'number' ? fill(piece) : piece))
    .join('');

/**
 * How the Insert attribute menu lists a function: with the placeholders of
 * its parameters in brackets ("First letters (attribute, how many)"), or
 * its name alone where it has none.
 */
export const functionMenuLabel = (
  intl: IntlShape,
  kind: CatalogFunction,
): string => {
  if (kind === TODAY) return functionName(intl, kind);
  const words = functionParameters(kind).map(({ key }) => {
    const placeholder = functionParameterMessages(kind, key)?.placeholder;
    return placeholder === undefined ? key : intl.formatMessage(placeholder);
  });
  return joinPieces(
    functionPieces(intl, kind, words),
    (index) => words[index] ?? '',
  );
};

/** What the values and node types that a function reads are called. */
export type FunctionValueNames = Readonly<{
  /** What a value that a parameter reads is called. */
  valueName: (name: string) => string;
  /** What a node type is called. */
  nodeTypeName: (type: string) => string;
}>;

/**
 * A parameter's value in words: its text, a regular expression between
 * slashes, a number, a value's name, or a node type's name. Empty for a
 * parameter without a value, which shows its placeholder instead.
 */
export const parameterValueText = (
  intl: IntlShape,
  value: FunctionParameterDraft | undefined,
  names: FunctionValueNames,
): string => {
  if (value === undefined) return '';
  if (typeof value === 'string') return names.nodeTypeName(value);
  if ('text' in value) return value.text;
  if ('pattern' in value) return `/${value.pattern}/`;
  if ('number' in value) return intl.formatNumber(value.number);
  return names.valueName(value.value);
};

/**
 * A use of a function in words, with its parameters in brackets, as a pill
 * that cannot be edited shows it: "Find attribute (name)", "Find attribute
 * (/^name$/)", "First letters (nickname, 1)". A parameter without a value
 * shows its placeholder.
 */
export const functionUseText = (
  intl: IntlShape,
  use: Pick<FunctionUseDraft, 'function' | 'parameters'>,
  names: FunctionValueNames,
): string => {
  const words = functionUseWords(intl, use, names);
  return joinPieces(
    functionPieces(intl, use.function, words),
    (index) => words[index] ?? '',
  );
};

/**
 * The words that each parameter of a use of a function shows, in order: its
 * value in words (`parameterValueText`), or its placeholder where it has no
 * value.
 */
export const functionUseWords = (
  intl: IntlShape,
  use: Pick<FunctionUseDraft, 'function' | 'parameters'>,
  names: FunctionValueNames,
): string[] =>
  functionParameters(use.function).map((parameter) => {
    const value = Object.hasOwn(use.parameters, parameter.key)
      ? use.parameters[parameter.key]
      : undefined;
    const text = parameterValueText(intl, value, names);
    if (text !== '') return text;
    const placeholder = functionParameterMessages(
      use.function,
      parameter.key,
    )?.placeholder;
    return placeholder === undefined ? '' : intl.formatMessage(placeholder);
  });

/** A stored use of a function, read leniently: undefined if it is not one. */
const asFunctionUse = (value: unknown): FunctionUse | undefined => {
  const parsed = FunctionUseSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
};

/** An owner's uses of functions, read leniently: those that are valid. */
export const functionsOf = (value: unknown): Functions =>
  isRecord(value)
    ? Object.fromEntries(
        Object.entries(value).flatMap(([id, use]) => {
          const parsed = asFunctionUse(use);
          return parsed === undefined ? [] : [[id, parsed]];
        }),
      )
    : {};

const graphemes = (text: string, locale: string): string[] =>
  Array.from(
    new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(text),
    ({ segment }) => segment,
  );

/** The first `count` characters of `text`, as First letters keeps them. */
export const firstLettersOf = (
  text: string,
  count: number,
  locale: string,
): string => graphemes(text, locale).slice(0, count).join('');

/** The first character of each word of `text`, as Initials takes them. */
export const initialsOf = (text: string, locale: string): string =>
  text
    .split(/\s+/u)
    .filter((word) => word !== '')
    .map((word) => graphemes(word, locale)[0] ?? '')
    .join('');
