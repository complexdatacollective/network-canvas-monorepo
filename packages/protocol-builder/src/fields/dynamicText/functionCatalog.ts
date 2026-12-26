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
  isValidDateAtResolution,
} from '@codaco/protocol-validation';
import {
  functionMessages,
  functionWithParametersMessage,
} from '@codaco/protocol-validation/messages';
import { isRecord, readOwnProperty } from '@codaco/shared-consts';

import {
  type FunctionParameterDraft,
  type FunctionUseDraft,
  parameterValuesOf,
  typedEntityOf,
} from './functionDraft.ts';

/**
 * What a function is read on, which decides where the Insert attribute menu
 * lists it, derived from its definition (`FUNCTION_DEFINITIONS`):
 * - `node`: a node in context, which the use names as its `about` (Find
 *   attribute, Node number, Number of edges, Existing order), listed in that node's group;
 * - `value`: a value of an entity in context, which its `subject` parameter
 *   has to read, because it takes no literal (First letters, Initials), listed
 *   in that entity's group;
 * - `none`: nothing in context, or values that may all be literals (Number of
 *   nodes, Add, Years since, Today's date), listed in the Functions group.
 */
export type FunctionReading = 'node' | 'value' | 'none';

/** What a function is read on (`FunctionReading`). */
export const functionReading = (kind: FunctionKind): FunctionReading => {
  const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
  if (definition.about) return 'node';
  return definition.parameters.some(
    ({ effect, literals }) => effect === 'subject' && literals.length === 0,
  )
    ? 'value'
    : 'none';
};

/**
 * Whether a rule can compare the function's result for a node with its results
 * for the other nodes of the same type (`comparisons`).
 */
export const comparesNodes = (kind: FunctionKind): boolean => {
  const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
  return definition.comparisons !== undefined;
};

/** The parameters of a function, in order. */
export const functionParameters = (
  kind: FunctionKind,
): readonly FunctionParameterDefinition[] =>
  FUNCTION_DEFINITIONS[kind].parameters;

/** What a function gives: text, a number or a date. */
export const functionResult = (kind: FunctionKind): FunctionValueType =>
  FUNCTION_DEFINITIONS[kind].result;

/**
 * The functions read on an entity, in the order in which an entity's group
 * lists them (mockup 04): Node number, Number of edges, Find attribute, First
 * letters, Initials. "Existing order" is not among them, because only a sort rule can
 * use it (`isSortOnly`).
 */
export const ENTITY_FUNCTIONS: readonly FunctionKind[] = [
  'nodeNumber',
  'numberOfEdges',
  'findAttribute',
  'firstLetters',
  'initials',
];

/**
 * The functions of the Functions group, which need no entity, in the order in
 * which the group lists them.
 */
export const CONTEXT_FREE_FUNCTIONS: readonly FunctionKind[] = [
  'numberOfNodes',
  'add',
  'subtract',
  'multiply',
  'divide',
  'average',
  'yearsSince',
  'today',
];

/** The functions that only a sort rule can use. */
export const SORT_ONLY_FUNCTIONS: readonly FunctionKind[] =
  FUNCTION_KINDS.filter((kind) => {
    const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
    return definition.sortOnly === true;
  });

const functionDescriptionMessages = defineMessages({
  nodeNumber: {
    id: 'protocolBuilder.functions.nodeNumberPosition',
    defaultMessage:
      'The node’s position in the order in which the nodes of its type were added.',
    description:
      'Says what the function Node number gives, under its name in lists of attributes and functions, which are used for text, rules, the parameters of functions and the values of dynamic attributes. The first node that was added is 1, the second is 2, and so on.',
  },
  findAttribute: {
    id: 'protocolBuilder.functions.findAttributeAnswer',
    defaultMessage:
      'The answer to a Text attribute of the node, which is found by its name.',
    description:
      'Says what the function Find attribute gives, under its name in lists of attributes and functions, which are used for text, rules, the parameters of functions and the values of dynamic attributes. It is the attribute that is found by its name. The function looks for an attribute whose name contains certain text, such as “name”. “Text” is the name that Architect gives to the type of attribute that stores text, and must match its own translation.',
  },
  numberOfNodes: {
    id: 'protocolBuilder.functions.numberOfNodesDescription',
    defaultMessage: 'How many nodes of the chosen type the network contains.',
    description:
      'Explains the function Number of nodes above its parameters, and under its name in lists of attributes and functions.',
  },
  numberOfEdges: {
    id: 'protocolBuilder.functions.numberOfEdgesDescription',
    defaultMessage:
      'How many edges the node has, of the chosen type or of any type.',
    description:
      'Explains the function Number of edges above its parameter, and under its name in lists of attributes and functions. An edge is a relationship between two nodes. The function counts the edges of one type, or of every type where the researcher chooses no type.',
  },
  firstLetters: {
    id: 'protocolBuilder.functions.firstLettersOfText',
    defaultMessage:
      'The first letters of some text, such as the answer to an attribute.',
    description:
      'Explains the function First letters above its parameters, and under its name in lists of attributes and functions. The text can be the answer to an attribute, or the value of a dynamic attribute or of another function.',
  },
  initials: {
    id: 'protocolBuilder.functions.initialsOfText',
    defaultMessage:
      'The first letter of each word of some text, such as the answer to an attribute. Words are separated by spaces.',
    description:
      'Explains the function Initials above its parameters, and under its name in lists of attributes and functions. The text can be the answer to an attribute, or the value of a dynamic attribute or of another function. A word is any part of the text between spaces, so a name written without spaces, as Chinese and Japanese names usually are, gives only its first character.',
  },
  add: {
    id: 'protocolBuilder.functions.addDescription',
    defaultMessage: 'Adds two or more numbers together.',
    description:
      'Explains the function Add above its parameters, and under its name in lists of attributes and functions.',
  },
  subtract: {
    id: 'protocolBuilder.functions.subtractDescription',
    defaultMessage: 'Subtracts one number from another.',
    description:
      'Explains the function Subtract above its parameters, and under its name in lists of attributes and functions.',
  },
  multiply: {
    id: 'protocolBuilder.functions.multiplyDescription',
    defaultMessage: 'Multiplies two or more numbers.',
    description:
      'Explains the function Multiply above its parameters, and under its name in lists of attributes and functions.',
  },
  divide: {
    id: 'protocolBuilder.functions.divideDescription',
    defaultMessage: 'Divides one number by another.',
    description:
      'Explains the function Divide above its parameters, and under its name in lists of attributes and functions.',
  },
  average: {
    id: 'protocolBuilder.functions.averageDescription',
    defaultMessage: 'Gives the average (mean) of two or more numbers.',
    description:
      'Explains the function Average above its parameters, and under its name in lists of attributes and functions.',
  },
  yearsSince: {
    id: 'protocolBuilder.functions.yearsSinceDescription',
    defaultMessage:
      'Counts the whole years from a date to the day of the interview, such as an age from a date of birth.',
    description:
      'Explains the function Years since above its parameters, and under its name in lists of attributes and functions.',
  },
  today: {
    id: 'protocolBuilder.functions.todayDate',
    defaultMessage: 'The date on which the interview takes place.',
    description:
      'Explains the function Today’s date in the popover that its pill opens, and under its name in lists of attributes and functions, which are used for text, rules, the parameters of functions and the values of dynamic attributes.',
  },
  existingOrder: {
    id: 'protocolBuilder.functions.existingOrderDescription',
    defaultMessage: 'The order in which the nodes were added to the interview.',
    description:
      'Says what the function Existing order gives, under its name in the list of what a sort rule can sort by. Only a sort rule can use this function. The nodes of every type are counted together.',
  },
}) satisfies Record<FunctionKind, unknown>;

/** What a function does, in a sentence or two: the line under its pill. */
export const functionDescription = (
  intl: IntlShape,
  kind: FunctionKind,
): string => intl.formatMessage(functionDescriptionMessages[kind]);

/** The name of a function. */
export const functionName = (intl: IntlShape, kind: FunctionKind): string =>
  intl.formatMessage(functionMessages[kind].name);

/** The localized label and placeholder of a parameter of `kind`. */
export const functionParameterMessages = (kind: FunctionKind, key: string) => {
  const parameters: Readonly<
    Record<
      string,
      (typeof functionMessages)['firstLetters']['parameters']['from']
    >
  > = functionMessages[kind].parameters;
  return readOwnProperty(parameters, key);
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
  kind: FunctionKind,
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
 * its parameters in brackets ("First letters (text, how many)"), or
 * its name alone where it has none. A parameter that is a list of values is
 * listed as many times as it has to have values ("Add (value, value)").
 */
export const functionMenuLabel = (
  intl: IntlShape,
  kind: FunctionKind,
): string => {
  const words = functionUseWords(
    intl,
    { function: kind, parameters: {} },
    NO_VALUE_NAMES,
  );
  return joinPieces(
    functionPieces(intl, kind, words),
    (index) => words[index] ?? '',
  );
};

/**
 * A use of a function whose parameters are read, not edited: each is a value,
 * or the list of the values of a repeated parameter.
 */
type FunctionUseWords = Pick<FunctionUseDraft, 'function' | 'parameters'>;

/** What the values, node types and edge types that a function reads are called. */
export type FunctionValueNames = Readonly<{
  /** What a value that a parameter reads is called. */
  valueName: (name: string) => string;
  /** What a node type is called. */
  nodeTypeName: (type: string) => string;
  /** What an edge type is called. */
  edgeTypeName: (type: string) => string;
}>;

/** Names for a use whose parameters have no values, which asks for none. */
const NO_VALUE_NAMES: FunctionValueNames = {
  valueName: (name) => name,
  nodeTypeName: (type) => type,
  edgeTypeName: (type) => type,
};

/**
 * A date (`YYYY-MM-DD`) in words. One that is still being typed, so that it is
 * not a date yet, is given as it is.
 */
export const dateText = (intl: IntlShape, date: string): string =>
  isValidDateAtResolution(date, 'full')
    ? intl.formatDate(date, { dateStyle: 'long', timeZone: 'UTC' })
    : date;

/**
 * A parameter's value in words: its text, a regular expression between
 * slashes, a number, a date, a value's name, or the name of a node type or an
 * edge type. Empty for a parameter without a value, which shows its placeholder
 * instead.
 */
export const parameterValueText = (
  intl: IntlShape,
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
  names: FunctionValueNames,
): string => {
  if (value === undefined || value === '') return '';
  if (typeof value === 'string') {
    return typedEntityOf(parameter) === 'edge'
      ? names.edgeTypeName(value)
      : names.nodeTypeName(value);
  }
  if ('text' in value) return value.text;
  if ('pattern' in value) return `/${value.pattern}/`;
  if ('numberText' in value) return value.numberText;
  if ('number' in value) return intl.formatNumber(value.number);
  if ('date' in value) return dateText(intl, value.date);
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
  use: FunctionUseWords,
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
 * value. Each value of a parameter that is a list of values is one of them, and
 * the list has at least as many as the function needs.
 */
export const functionUseWords = (
  intl: IntlShape,
  use: FunctionUseWords,
  names: FunctionValueNames,
): string[] =>
  functionParameters(use.function).flatMap((parameter) => {
    const placeholder = functionParameterMessages(
      use.function,
      parameter.key,
    )?.placeholder;
    return parameterValuesOf(use, parameter).map((value) => {
      const text = parameterValueText(intl, parameter, value, names);
      if (text !== '') return text;
      return placeholder === undefined ? '' : intl.formatMessage(placeholder);
    });
  });

/**
 * A part of a function in words: words as they are, or a node type or an edge
 * type that one of its parameters names, which its pill draws with a mark.
 */
export type FunctionUsePart =
  | string
  | Readonly<{ entity: 'node' | 'edge'; type: string; name: string }>;

/**
 * A use of a function in the same words as `functionUseText`, with each node
 * type and edge type that its parameters name as a part of its own.
 */
export const functionUseParts = (
  intl: IntlShape,
  use: FunctionUseWords,
  names: FunctionValueNames,
): readonly FunctionUsePart[] => {
  const words = functionUseWords(intl, use, names);
  const types = functionParameters(use.function).flatMap((parameter) => {
    const entity = typedEntityOf(parameter);
    return parameterValuesOf(use, parameter).map((value) =>
      entity !== undefined && typeof value === 'string' && value !== ''
        ? { entity, type: value }
        : undefined,
    );
  });
  return functionPieces(intl, use.function, words).map((piece) => {
    if (typeof piece === 'string') return piece;
    const name = words[piece] ?? '';
    const type = types[piece];
    return type === undefined ? name : { ...type, name };
  });
};

const PARTS_MARK = '\uE002';

/**
 * The parts of a function that is read on one of two nodes, inside the words
 * that `ofEntity` puts round it to say which node.
 */
export const partsOfEntity = <Part>(
  parts: readonly Part[],
  ofEntity: (text: string) => string,
): readonly (Part | string)[] => {
  const [before = '', after = ''] = ofEntity(PARTS_MARK).split(PARTS_MARK);
  return [before, ...parts, after].filter((part) => part !== '');
};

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
