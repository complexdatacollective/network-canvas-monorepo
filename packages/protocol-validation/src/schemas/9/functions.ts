import { z } from 'zod';

import {
  type DynamicValueRole,
  dynamicValueNameReference,
  parseDynamicValueName,
} from './dynamic-value-names.ts';
import { entityTypeReference } from './entity-type-reference.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
} from './protocol-object-id.ts';
import type { Variable } from './variables/variable.ts';

/**
 * Functions: calculations that Network Canvas provides, which text shows,
 * rules compare, and other functions take as a parameter. The list of
 * functions belongs to the schema version, as interface text does: a protocol
 * that uses one needs an interview that knows it.
 *
 * A use of a function, with its parameters, is stored by id beside its
 * owner's conditions (a stage's `functions`, or a codebook entity type's),
 * and text names it as `function_<id>` (see `dynamic-value-names.ts`),
 * because a message's argument cannot carry parameters. Today's date is not
 * stored: it is the value the interview knows as `now`, which the editor
 * presents as a function.
 */

/** Every function, by the name a use of one stores. */
export const FUNCTION_KINDS = [
  'findAttribute',
  'nodeNumber',
  'numberOfNodes',
  'firstLetters',
  'initials',
] as const;

export type FunctionKind = (typeof FUNCTION_KINDS)[number];

/**
 * Which node or edge on screen a function that is about one is read on: the
 * node a form or a node type's definition is about (`node`), the two nodes of
 * a pair (`dyadSource`, `dyadTarget`), the focal node of a one-to-many census
 * (`focal`), or the two nodes that an edge joins (`edgeFrom`, `edgeTo`).
 */
export const FunctionNodeRoleSchema = z.enum([
  'node',
  'dyadSource',
  'dyadTarget',
  'focal',
  'edgeFrom',
  'edgeTo',
]);

export type FunctionNodeRole = z.infer<typeof FunctionNodeRoleSchema>;

/** The longest text that Find attribute may search for. */
const SEARCH_MAX_LENGTH = 100;

/** The most characters that First letters may keep. */
const FIRST_LETTERS_MAX_COUNT = 100;

/**
 * One use of a function, with its parameters:
 * - `findAttribute`: among the text attributes of the node `about` whose
 *   name contains `search` (ignoring case), the answer of the first that has
 *   one; an attribute whose name is exactly `search` comes first, then the
 *   others in codebook order;
 * - `nodeNumber`: the position of the node `about` among the nodes of its
 *   type, in the order they were added (1, 2, 3…);
 * - `numberOfNodes`: how many nodes of the type `nodeType` the network
 *   contains;
 * - `firstLetters`: the first `count` characters of the answer of `value`;
 * - `initials`: the first letter of each word of the answer of `value`.
 *
 * `value` is the name of a value that text can show: an attribute, a dynamic
 * attribute, or another function's result (`function_<id>`).
 */
export const FunctionUseSchema = z.discriminatedUnion('function', [
  z.strictObject({
    function: z.literal('findAttribute'),
    about: FunctionNodeRoleSchema,
    // Stored as typed, trimmed: spaces around it would change what it
    // matches without showing.
    search: z
      .string()
      .refine((search) => search.trim() !== '', {
        message: 'Find attribute needs some text to look for.',
      })
      .refine((search) => search.trim() === '' || search === search.trim(), {
        message:
          'The text that Find attribute looks for cannot start or end with a space.',
      })
      .max(SEARCH_MAX_LENGTH, {
        message: `The text that Find attribute looks for can be at most ${SEARCH_MAX_LENGTH} characters long.`,
      }),
  }),
  z.strictObject({
    function: z.literal('nodeNumber'),
    about: FunctionNodeRoleSchema,
  }),
  z.strictObject({
    function: z.literal('numberOfNodes'),
    nodeType: entityTypeReference({ entity: 'node' }),
  }),
  z.strictObject({
    function: z.literal('firstLetters'),
    value: dynamicValueNameReference(),
    count: z
      .int()
      .min(1, { message: 'First letters must keep at least 1 character.' })
      .max(FIRST_LETTERS_MAX_COUNT, {
        message: `First letters can keep at most ${FIRST_LETTERS_MAX_COUNT} characters.`,
      }),
  }),
  z.strictObject({
    function: z.literal('initials'),
    value: dynamicValueNameReference(),
  }),
]);

export type FunctionUse = z.infer<typeof FunctionUseSchema>;

/**
 * Uses of functions by id. Declared with its type written out, as
 * `Conditions` is: every stage schema contains it.
 */
export type Functions = Record<string, FunctionUse>;

export const FunctionsSchema: z.ZodType<Functions> = z.record(
  z.uuid(),
  FunctionUseSchema,
  {
    error: (issue) =>
      issue.code === 'invalid_key'
        ? `The function id ${JSON.stringify(issue.input)} is not a UUID. Every function id must be a UUID.`
        : undefined,
  },
);

/** A new, random function id, for a use of a function being created. */
export const createFunctionId = (): ProtocolObjectId =>
  createProtocolObjectId();

/** The functions, by the names that the editor shows them with. */
const FUNCTION_NAMES: Readonly<Record<FunctionKind, string>> = {
  findAttribute: 'Find attribute',
  nodeNumber: 'Node number',
  numberOfNodes: 'Number of nodes',
  firstLetters: 'First letters',
  initials: 'Initials',
};

/** The function, as a problem names it: `the "Initials" function`. */
export const describeFunction = (use: FunctionUse): string =>
  `the "${FUNCTION_NAMES[use.function]}" function`;

/** The function, at the start of a sentence: `The "Initials" function`. */
export const functionNamed = (use: FunctionUse): string =>
  `The "${FUNCTION_NAMES[use.function]}" function`;

/**
 * What each function gives: text, or a number. A rule compares a function's
 * result with the operators of its type, and only a number can choose a
 * version by its plural.
 */
export const FUNCTION_RESULT_TYPES: Readonly<
  Record<FunctionKind, 'text' | 'number'>
> = {
  findAttribute: 'text',
  nodeNumber: 'number',
  numberOfNodes: 'number',
  firstLetters: 'text',
  initials: 'text',
};

/**
 * The name of the value whose answer a use of a function reads (First
 * letters' and Initials' `value`), or undefined for a function that reads
 * none by name.
 */
export const functionInputName = (use: FunctionUse): string | undefined =>
  use.function === 'firstLetters' || use.function === 'initials'
    ? use.value
    : undefined;

/** What Find attribute reads of a variable: its type and its name. */
type NamedVariable = Readonly<{ type: string; name: string }>;

/** A name as Find attribute compares it: composed, and ignoring case. */
const folded = (text: string): string => text.normalize('NFC').toLowerCase();

/**
 * The attributes that Find attribute (`search`) looks at among `variables`,
 * in the order in which it looks at them: the text attributes whose name
 * contains `search`, ignoring case; one whose name is exactly `search`
 * first, then the others in codebook order. The interview reads the first
 * of them that has an answer; the editor lists them.
 */
export const findAttributeCandidates = (
  search: string,
  variables: Readonly<Record<string, NamedVariable>>,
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
 * Whether the use of a function `id` of `functions` reads a dynamic attribute
 * or a Label, directly or through the functions that it reads, at any depth.
 * Neither a rule nor logic can choose by such a function's result: a dynamic
 * attribute's value is words in the participant's language, which a rule
 * reads only through the attributes and functions that it is built from, and
 * which the interview works out from the answers that logic shows.
 */
export const functionReadsDynamicAttribute = (
  id: string,
  functions: Readonly<Record<string, FunctionUse>>,
): boolean => {
  const visited = new Set<string>();
  let next: string | undefined = id;
  while (next !== undefined && !visited.has(next)) {
    visited.add(next);
    const use = Object.hasOwn(functions, next) ? functions[next] : undefined;
    const input = use === undefined ? undefined : functionInputName(use);
    if (input === undefined) return false;
    const parsed = parseDynamicValueName(input);
    if (parsed?.kind === 'dynamicAttribute' || parsed?.kind === 'label') {
      return true;
    }
    next = parsed?.kind === 'function' ? parsed.id : undefined;
  }
  return false;
};

/**
 * An attribute that the result of a use of a function may come from
 * (`attributesReadByFunction`).
 */
export type FunctionAttributeRead<V extends NamedVariable = Variable> =
  Readonly<{
    role: DynamicValueRole;
    variableId: string;
    /**
     * The attribute's variable, in one of the entity types that the role's
     * entity may be of; absent where none of them has it.
     */
    variable?: V;
    /**
     * False for Find attribute, whose result comes from an attribute only
     * when that is the first of the attributes it looks at to have an answer.
     */
    certain: boolean;
  }>;

/**
 * Every attribute that the result of the use of a function `id` of
 * `functions` may come from, directly or through the functions whose results
 * it takes, at any depth: the attribute that First letters or Initials
 * reads, and each attribute that Find attribute looks at
 * (`findAttributeCandidates`) in each entity type that its node may be of.
 * `variablesFor` gives the variables of each entity type that a role's
 * entity may be of.
 *
 * A function that reads a Label or a dynamic attribute reads no attribute
 * here: neither a rule nor logic can choose by one (`function-validation.ts`,
 * `dynamic-values.ts`). Number of nodes and Node number read none.
 *
 * Every check of what a rule or logic depends on follows a function this
 * way: whether a form's logic reads its own fields, and whether a rule reads
 * an encrypted attribute.
 */
export const attributesReadByFunction = <V extends NamedVariable>(
  id: string,
  functions: Readonly<Record<string, FunctionUse>>,
  variablesFor: (
    role: DynamicValueRole,
  ) => readonly Readonly<Record<string, V>>[],
): FunctionAttributeRead<V>[] => {
  const visited = new Set<string>();
  let next: string | undefined = id;
  while (next !== undefined && !visited.has(next)) {
    visited.add(next);
    const use = Object.hasOwn(functions, next) ? functions[next] : undefined;
    if (use === undefined) return [];
    if (use.function === 'findAttribute') {
      const role = use.about;
      return variablesFor(role).flatMap((variables) =>
        findAttributeCandidates(use.search, variables).flatMap(
          (variableId): FunctionAttributeRead<V>[] => {
            const variable = Object.hasOwn(variables, variableId)
              ? variables[variableId]
              : undefined;
            return [
              {
                role,
                variableId,
                ...(variable !== undefined && { variable }),
                certain: false,
              },
            ];
          },
        ),
      );
    }
    const input = functionInputName(use);
    if (input === undefined) return [];
    const parsed = parseDynamicValueName(input);
    if (parsed?.kind === 'function') {
      next = parsed.id;
      continue;
    }
    if (parsed?.kind !== 'attribute') return [];
    const { role, variableId } = parsed;
    const reads = variablesFor(role).flatMap(
      (variables): FunctionAttributeRead<V>[] => {
        const variable = Object.hasOwn(variables, variableId)
          ? variables[variableId]
          : undefined;
        return variable === undefined
          ? []
          : [{ role, variableId, variable, certain: true }];
      },
    );
    return reads.length > 0 ? reads : [{ role, variableId, certain: true }];
  }
  return [];
};
