import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import {
  createFunctionId,
  FUNCTION_KINDS,
  FUNCTION_RESULT_TYPES,
  type FunctionKind,
  type Functions,
  type FunctionUse,
  FunctionUseSchema,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { TextDefinitions } from './editorEnvironment.ts';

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
 * lists it:
 * - `node`: a node in context, which the use names as its `about` (Find
 *   attribute, Node number), listed in that node's group;
 * - `value`: a value of an entity in context, which the use names as its
 *   `value` (First letters, Initials), listed in that entity's group;
 * - `none`: nothing in context (Number of nodes, Today's date), listed in the
 *   Functions group.
 */
export type FunctionReading = 'node' | 'value' | 'none';

/** A setting of a function, in the order in which its settings are shown. */
export type FunctionParameter = 'search' | 'value' | 'count' | 'nodeType';

export type FunctionCatalogEntry = Readonly<{
  reads: FunctionReading;
  parameters: readonly FunctionParameter[];
  /** What the function gives: text, a number or a date. */
  result: 'text' | 'number' | 'datetime';
}>;

export const FUNCTION_CATALOG: Readonly<
  Record<CatalogFunction, FunctionCatalogEntry>
> = {
  findAttribute: {
    reads: 'node',
    parameters: ['search'],
    result: FUNCTION_RESULT_TYPES.findAttribute,
  },
  nodeNumber: {
    reads: 'node',
    parameters: [],
    result: FUNCTION_RESULT_TYPES.nodeNumber,
  },
  numberOfNodes: {
    reads: 'none',
    parameters: ['nodeType'],
    result: FUNCTION_RESULT_TYPES.numberOfNodes,
  },
  firstLetters: {
    reads: 'value',
    parameters: ['value', 'count'],
    result: FUNCTION_RESULT_TYPES.firstLetters,
  },
  initials: {
    reads: 'value',
    parameters: ['value'],
    result: FUNCTION_RESULT_TYPES.initials,
  },
  [TODAY]: { reads: 'none', parameters: [], result: 'datetime' },
};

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

export const functionNameMessages = defineMessages({
  findAttribute: {
    id: 'protocolBuilder.functions.findAttribute',
    defaultMessage: 'Find attribute',
    description:
      'Name of a function that a researcher can insert into text that a participant reads. It shows the answer to the first of a node’s text attributes whose name contains some text that the researcher chooses, such as “name”. A function is a calculation that Network Canvas provides.',
  },
  nodeNumber: {
    id: 'protocolBuilder.functions.nodeNumber',
    defaultMessage: 'Node number',
    description:
      'Name of a function that a researcher can insert into text that a participant reads: the position of a node among the nodes of its type, in the order in which they were added (1, 2, 3…). A node is one entity in the network, which may not be a person.',
  },
  numberOfNodes: {
    id: 'protocolBuilder.functions.numberOfNodes',
    defaultMessage: 'Number of nodes',
    description:
      'Name of a function that a researcher can insert into text that a participant reads: how many nodes of one type the network contains.',
  },
  firstLetters: {
    id: 'protocolBuilder.functions.firstLetters',
    defaultMessage: 'First letters',
    description:
      'Name of a function that a researcher can insert into text that a participant reads: the first few letters of the answer to an attribute.',
  },
  initials: {
    id: 'protocolBuilder.functions.initials',
    defaultMessage: 'Initials',
    description:
      'Name of a function that a researcher can insert into text that a participant reads: the first letter of each word of the answer to an attribute.',
  },
  [TODAY]: {
    id: 'protocolBuilder.dynamicText.today',
    defaultMessage: 'Today’s date',
    description:
      'A value a researcher can insert into text a participant reads: the date on the day the participant reads it. Presented as a function, a calculation that Network Canvas provides.',
  },
});

/**
 * How the Insert attribute menu lists a function that has settings, before
 * they are chosen: its name, with the names of its settings in brackets.
 */
const menuLabelMessages = defineMessages({
  findAttribute: {
    id: 'protocolBuilder.functions.findAttributeMenu',
    defaultMessage: 'Find attribute (text to look for)',
    description:
      'An entry in the list of what a researcher can insert into text: the function Find attribute, with the name of its one setting, the text that it looks for in the names of the node’s attributes, in brackets.',
  },
  numberOfNodes: {
    id: 'protocolBuilder.functions.numberOfNodesMenu',
    defaultMessage: 'Number of nodes (node type)',
    description:
      'An entry in the list of what a researcher can insert into text: the function Number of nodes, with the name of its one setting, the node type whose nodes it counts, in brackets.',
  },
  firstLetters: {
    id: 'protocolBuilder.functions.firstLettersMenu',
    defaultMessage: 'First letters (attribute, how many)',
    description:
      'An entry in the list of what a researcher can insert into text: the function First letters, with the names of its two settings, the attribute whose answer it shortens and how many letters it keeps, in brackets.',
  },
  initials: {
    id: 'protocolBuilder.functions.initialsMenu',
    defaultMessage: 'Initials (attribute)',
    description:
      'An entry in the list of what a researcher can insert into text: the function Initials, with the name of its one setting, the attribute whose answer it takes the initials of, in brackets.',
  },
});

/** How a pill names a use of a function, with its settings in brackets. */
const useLabelMessages = defineMessages({
  findAttribute: {
    id: 'protocolBuilder.functions.findAttributeUse',
    defaultMessage: 'Find attribute ({search})',
    description:
      'What the pill of the function Find attribute shows in a researcher’s text. search is the text that it looks for in the names of the node’s attributes, as the researcher typed it, such as “name”.',
  },
  numberOfNodes: {
    id: 'protocolBuilder.functions.numberOfNodesUse',
    defaultMessage: 'Number of nodes ({nodeType})',
    description:
      'What the pill of the function Number of nodes shows in a researcher’s text. nodeType is the name of the node type whose nodes it counts, such as “Person”.',
  },
  firstLetters: {
    id: 'protocolBuilder.functions.firstLettersUse',
    defaultMessage: 'First letters ({attribute}, {count, number})',
    description:
      'What the pill of the function First letters shows in a researcher’s text. attribute is the name of the attribute whose answer it shortens, such as “nickname”; count is how many letters it keeps.',
  },
  initials: {
    id: 'protocolBuilder.functions.initialsUse',
    defaultMessage: 'Initials ({attribute})',
    description:
      'What the pill of the function Initials shows in a researcher’s text. attribute is the name of the attribute whose answer it takes the initials of, such as “name”.',
  },
});

/** The name of a function. */
export const functionName = (intl: IntlShape, kind: CatalogFunction): string =>
  intl.formatMessage(functionNameMessages[kind]);

/**
 * How the Insert attribute menu lists a function: with the names of its
 * settings in brackets, or its name alone where it has none.
 */
export const functionMenuLabel = (
  intl: IntlShape,
  kind: CatalogFunction,
): string => {
  switch (kind) {
    case 'findAttribute':
    case 'numberOfNodes':
    case 'firstLetters':
    case 'initials':
      return intl.formatMessage(menuLabelMessages[kind]);
    case 'nodeNumber':
    case TODAY:
    default:
      return functionName(intl, kind);
  }
};

/** How a use of a function is named, with its settings in brackets. */
export const functionUseLabel = (
  intl: IntlShape,
  use: FunctionUse,
  names: Readonly<{
    /** What a value that a function reads is called. */
    valueName: (name: string) => string;
    /** What a node type is called. */
    nodeTypeName: (type: string) => string;
  }>,
): string => {
  switch (use.function) {
    case 'findAttribute':
      return intl.formatMessage(useLabelMessages.findAttribute, {
        search: use.search,
      });
    case 'numberOfNodes':
      return intl.formatMessage(useLabelMessages.numberOfNodes, {
        nodeType: names.nodeTypeName(use.nodeType),
      });
    case 'firstLetters':
      return intl.formatMessage(useLabelMessages.firstLetters, {
        attribute: names.valueName(use.value),
        count: use.count,
      });
    case 'initials':
      return intl.formatMessage(useLabelMessages.initials, {
        attribute: names.valueName(use.value),
      });
    case 'nodeNumber':
    default:
      return functionName(intl, use.function);
  }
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

/**
 * A new use of a function: its id (a new one unless `id` is given), and the
 * change that adds it to the owner's definitions. Each one that is put in is
 * its own use, even with the same settings as another, so that changing the
 * settings of one pill never changes another pill, or a rule that compares
 * it.
 */
export const functionUseAddition = (
  use: FunctionUse,
  id: string = createFunctionId(),
): Readonly<{
  id: string;
  add: (current: TextDefinitions) => TextDefinitions;
}> => ({
  id,
  add: (current) => ({
    ...current,
    functions: { ...current.functions, [id]: use },
  }),
});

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
