import { z } from 'zod';

import { isRecord } from '@codaco/shared-consts';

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
import type { VariableType } from './variables/types.ts';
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

/** A literal that a parameter can be given directly. */
export type FunctionParameterLiteralKind =
  | 'text'
  | 'pattern'
  | 'number'
  | 'nodeType';

/**
 * A function's result, and the type of the value that a parameter may read:
 * a subset of the codebook's `VariableType`, the one type vocabulary of the
 * dynamic-value system.
 */
export type FunctionValueType = Extract<VariableType, 'text' | 'number'>;

/**
 * A parameter's value, as a use stores it: literal text, a regular
 * expression's source (without slashes or flags), a whole number, or the
 * name of a value whose answer it reads (`dynamicValueNameReference`). The
 * node type that Number of nodes counts is stored bare, as a node type's key.
 */
export type FunctionParameterValue =
  | Readonly<{ text: string }>
  | Readonly<{ pattern: string }>
  | Readonly<{ number: number }>
  | Readonly<{ value: string }>;

export type FunctionParameterDefinition = Readonly<{
  key: string;
  /** English, for problems. The localized label is in `functionMessages`. */
  label: string;
  /** The literals that it accepts, in the order in which the editor offers them. */
  literals: readonly FunctionParameterLiteralKind[];
  /** The result type of a value that it may read instead of a literal; absent: literals only. */
  values?: FunctionValueType;
  /**
   * `subject`: the value whose answer the function changes (First letters,
   * Initials). It decides which entity's group of the Attribute menu lists
   * the function, and an encrypted attribute may be its source. `control`:
   * decides what the function reads or how much it keeps (Find attribute's
   * search, First letters' count, Number of nodes' node type). It never
   * reads an encrypted attribute.
   */
  effect: 'subject' | 'control';
  limits?: Readonly<{ maxLength?: number; min?: number; max?: number }>;
  /** The value that a new use starts with; absent: empty. */
  initial?: FunctionParameterValue;
}>;

export type FunctionDefinition = Readonly<{
  /** English name, for problems ("the "Initials" function"). */
  name: string;
  /** Whether a use is read on a node in context, stored as `about`. */
  about: boolean;
  result: FunctionValueType;
  parameters: readonly FunctionParameterDefinition[];
}>;

/**
 * Every function and its parameters: the one definition from which the
 * schema of a use, its problems, and every walk of what a use reads are
 * derived.
 * - `findAttribute`: among the text attributes of the node `about`, the
 *   answer of the first that has one, of those whose name `search` finds
 *   (`findAttributeCandidates`);
 * - `nodeNumber`: the position of the node `about` among the nodes of its
 *   type, in the order they were added (1, 2, 3…);
 * - `numberOfNodes`: how many nodes of the type `nodeType` the network
 *   contains;
 * - `firstLetters`: the first `count` characters of the answer of `from`;
 * - `initials`: the first letter of each word of the answer of `from`.
 */
export const FUNCTION_DEFINITIONS = {
  findAttribute: {
    name: 'Find attribute',
    about: true,
    result: 'text',
    parameters: [
      {
        key: 'search',
        label: 'Text to look for',
        literals: ['text', 'pattern'],
        values: 'text',
        effect: 'control',
        limits: { maxLength: 100 },
        initial: { text: '' },
      },
    ],
  },
  nodeNumber: {
    name: 'Node number',
    about: true,
    result: 'number',
    parameters: [],
  },
  numberOfNodes: {
    name: 'Number of nodes',
    about: false,
    result: 'number',
    parameters: [
      {
        key: 'nodeType',
        label: 'Node type',
        literals: ['nodeType'],
        effect: 'control',
      },
    ],
  },
  firstLetters: {
    name: 'First letters',
    about: false,
    result: 'text',
    parameters: [
      {
        key: 'from',
        label: 'Attribute',
        literals: [],
        values: 'text',
        effect: 'subject',
      },
      {
        key: 'count',
        label: 'How many letters',
        literals: ['number'],
        values: 'number',
        effect: 'control',
        limits: { min: 1, max: 100 },
        initial: { number: 1 },
      },
    ],
  },
  initials: {
    name: 'Initials',
    about: false,
    result: 'text',
    parameters: [
      {
        key: 'from',
        label: 'Attribute',
        literals: [],
        values: 'text',
        effect: 'subject',
      },
    ],
  },
} as const satisfies Readonly<Record<FunctionKind, FunctionDefinition>>;

type Definitions = typeof FUNCTION_DEFINITIONS;

/** What each literal kind stores. */
type LiteralValues = {
  text: { text: string };
  pattern: { pattern: string };
  number: { number: number };
  nodeType: string;
};

/** What a parameter stores: one of its literals, or a value's name. */
type ParameterValueOf<P extends FunctionParameterDefinition> =
  | LiteralValues[P['literals'][number]]
  | (P extends { values: FunctionValueType } ? { value: string } : never);

type Simplify<T> = { [K in keyof T]: T[K] };

/** A use of the function `K`, with its parameters, as the table declares them. */
type FunctionUseOf<K extends FunctionKind> = Simplify<
  { function: K } & (Definitions[K]['about'] extends true
    ? { about: FunctionNodeRole }
    : unknown) & {
      [
        P in Definitions[K]['parameters'][number] as P['key']
      ]: ParameterValueOf<P>;
    }
>;

/** One use of a function, with its parameters (see `FUNCTION_DEFINITIONS`). */
export type FunctionUse = {
  [K in FunctionKind]: FunctionUseOf<K>;
}[FunctionKind];

/** Why a literal parameter value is refused (`functionParameterProblem`). */
export type FunctionParameterProblem = Readonly<{
  code:
    | 'required'
    | 'spaces'
    | 'tooLong'
    | 'invalidPattern'
    | 'notWhole'
    | 'outOfRange';
  limits?: FunctionParameterDefinition['limits'];
}>;

/**
 * The flags with which Find attribute always matches a regular expression:
 * ignoring case, as it looks for text, and Unicode, so that a character
 * outside the Basic Multilingual Plane is one character.
 */
const PATTERN_FLAGS = 'iu';

/** Whether `source` compiles as a regular expression with Find attribute's flags. */
const compiles = (source: string): boolean =>
  compiledPattern(source) !== undefined;

/**
 * Why `value` cannot be the value of `parameter`, or undefined when it can:
 * blank or padded text, text or a regular expression beyond the parameter's
 * length, a regular expression that does not compile, a number that is not
 * whole or is outside the parameter's range, or an empty value name. The
 * schema refuses each with an English problem; the editor shows its own.
 */
export const functionParameterProblem = (
  parameter: FunctionParameterDefinition,
  value: FunctionParameterValue,
): FunctionParameterProblem | undefined => {
  const { limits } = parameter;
  if ('text' in value) {
    if (value.text.trim() === '') return { code: 'required' };
    if (value.text !== value.text.trim()) return { code: 'spaces' };
    if (
      limits?.maxLength !== undefined &&
      value.text.length > limits.maxLength
    ) {
      return { code: 'tooLong', limits };
    }
    return undefined;
  }
  if ('pattern' in value) {
    if (value.pattern === '') return { code: 'required' };
    if (
      limits?.maxLength !== undefined &&
      value.pattern.length > limits.maxLength
    ) {
      return { code: 'tooLong', limits };
    }
    return compiles(value.pattern) ? undefined : { code: 'invalidPattern' };
  }
  if ('number' in value) {
    if (!Number.isInteger(value.number)) return { code: 'notWhole' };
    if (
      (limits?.min !== undefined && value.number < limits.min) ||
      (limits?.max !== undefined && value.number > limits.max)
    ) {
      return { code: 'outOfRange', limits };
    }
    return undefined;
  }
  return value.value === '' ? { code: 'required' } : undefined;
};

/** The function, as a problem names it: `the "Initials" function`. */
const describeKind = (kind: FunctionKind): string =>
  `the "${FUNCTION_DEFINITIONS[kind].name}" function`;

/** The function, at the start of a sentence: `The "Initials" function`. */
const namedKind = (kind: FunctionKind): string =>
  `The "${FUNCTION_DEFINITIONS[kind].name}" function`;

/** The English problem of `problem`, for the parameter of `kind`. */
const parameterProblemMessage = (
  kind: FunctionKind,
  parameter: FunctionParameterDefinition,
  literal: 'text' | 'pattern' | 'number' | 'value',
  { code, limits }: FunctionParameterProblem,
): string => {
  const label = `"${parameter.label}"`;
  const within = `In ${describeKind(kind)}, `;
  switch (code) {
    case 'required':
      if (literal === 'pattern') {
        return `${namedKind(kind)} needs a regular expression in ${label}.`;
      }
      return literal === 'value'
        ? `${namedKind(kind)} needs a value in ${label}.`
        : `${namedKind(kind)} needs some text in ${label}.`;
    case 'spaces':
      return `${within}the text in ${label} cannot start or end with a space.`;
    case 'tooLong':
      return `${within}the ${literal === 'pattern' ? 'regular expression' : 'text'} in ${label} can be at most ${limits?.maxLength ?? 0} characters long.`;
    case 'invalidPattern':
      return `${within}the regular expression in ${label} is not valid.`;
    case 'notWhole':
      return `${within}${label} must be a whole number.`;
    case 'outOfRange':
    default:
      return `${within}${label} must be from ${limits?.min ?? 0} to ${limits?.max ?? 0}.`;
  }
};

/** What each kind a parameter accepts is, in a problem's list. */
const ACCEPTED_NAMES = {
  text: 'text',
  pattern: 'a regular expression',
  number: 'a whole number',
  value: 'the name of a value',
} as const;

/**
 * A literal value or value name: one strict object, checked by the table.
 * `refused` is the problem of a value that is not such an object at all.
 */
const parameterValueSchema = (
  kind: FunctionKind,
  parameter: FunctionParameterDefinition,
  literal: 'text' | 'pattern' | 'number' | 'value',
  refused: (input: unknown) => string,
) => {
  const shape =
    literal === 'text'
      ? { text: z.string() }
      : literal === 'pattern'
        ? { pattern: z.string() }
        : literal === 'number'
          ? { number: z.number() }
          : { value: dynamicValueNameReference() };
  return z
    .strictObject(shape, {
      error: (issue) =>
        issue.code === 'invalid_type' ? refused(issue.input) : undefined,
    })
    .superRefine((value, context) => {
      const problem = functionParameterProblem(parameter, value);
      if (problem !== undefined) {
        context.addIssue({
          code: 'custom',
          path: [literal],
          message: parameterProblemMessage(kind, parameter, literal, problem),
        });
      }
    });
};

/**
 * The schema of a parameter: Number of nodes' node type, a node type's key;
 * otherwise one strict object for each kind that it accepts, in the order
 * text, pattern, number, value.
 */
const parameterSchemaOf = (
  kind: FunctionKind,
  parameter: FunctionParameterDefinition,
): z.ZodType => {
  if (parameter.literals.includes('nodeType')) {
    return entityTypeReference({ entity: 'node' });
  }
  const accepted = [
    ...(['text', 'pattern', 'number'] as const).filter((literal) =>
      parameter.literals.includes(literal),
    ),
    ...(parameter.values === undefined ? [] : (['value'] as const)),
  ];
  const names = accepted.map((literal) => ACCEPTED_NAMES[literal]);
  const list =
    names.length > 1
      ? `${names.slice(0, -1).join(', ')} or ${names.at(-1) ?? ''}`
      : (names[0] ?? '');
  const refused = (input: unknown) =>
    input === undefined
      ? `${namedKind(kind)} needs "${parameter.label}".`
      : `${namedKind(kind)} can only take ${list} as "${parameter.label}".`;
  const [only, ...others] = accepted.map((literal) =>
    parameterValueSchema(kind, parameter, literal, refused),
  );
  if (only === undefined) return z.never();
  if (others.length === 0) return only;
  return z.union([only, ...others], {
    error: (issue) =>
      issue.code === 'invalid_union' ? refused(issue.input) : undefined,
  });
};

/**
 * The schema of a use of the function `kind`, built from its definition:
 * `about` where it is read on a node, and each parameter's schema.
 */
export const functionUseSchemaOf = (kind: FunctionKind) => {
  const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
  return z.strictObject({
    function: z.literal(kind),
    ...(definition.about && { about: FunctionNodeRoleSchema }),
    ...Object.fromEntries(
      definition.parameters.map((parameter) => [
        parameter.key,
        parameterSchemaOf(kind, parameter),
      ]),
    ),
  });
};

const FUNCTION_USE_SCHEMA = z.discriminatedUnion('function', [
  functionUseSchemaOf('findAttribute'),
  functionUseSchemaOf('nodeNumber'),
  functionUseSchemaOf('numberOfNodes'),
  functionUseSchemaOf('firstLetters'),
  functionUseSchemaOf('initials'),
]);

/**
 * One use of a function, with its parameters (see `FUNCTION_DEFINITIONS`).
 * Each option is built from the table, so its output is typed by the table
 * (`FunctionUse`).
 */
export const FunctionUseSchema: z.ZodType<FunctionUse> =
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the options are built from FUNCTION_DEFINITIONS, whose mapped type FunctionUse is; the guard test in functions.test.ts checks that each option's keys are the table's
  FUNCTION_USE_SCHEMA as z.ZodType<FunctionUse>;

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

/** The function, as a problem names it: `the "Initials" function`. */
export const describeFunction = (use: FunctionUse): string =>
  describeKind(use.function);

/** The function, at the start of a sentence: `The "Initials" function`. */
export const functionNamed = (use: FunctionUse): string =>
  namedKind(use.function);

/**
 * What each function gives: text, or a number. A rule compares a function's
 * result with the operators of its type, and only a number can choose a
 * version by its plural.
 */
export const FUNCTION_RESULT_TYPES: Readonly<
  Record<FunctionKind, FunctionValueType>
> = {
  findAttribute: FUNCTION_DEFINITIONS.findAttribute.result,
  nodeNumber: FUNCTION_DEFINITIONS.nodeNumber.result,
  numberOfNodes: FUNCTION_DEFINITIONS.numberOfNodes.result,
  firstLetters: FUNCTION_DEFINITIONS.firstLetters.result,
  initials: FUNCTION_DEFINITIONS.initials.result,
};

/** The stored value of the parameter `key` of `use`, read as an own property. */
const storedParameter = (use: FunctionUse, key: string): unknown =>
  Object.hasOwn(use, key) ? Reflect.get(use, key) : undefined;

/**
 * A value that a use of a function reads by name: the parameter that names
 * it (`key`), the name, and the parameter's effect (`subject` or `control`,
 * see `FunctionParameterDefinition`).
 */
export type FunctionInput = Readonly<{
  key: string;
  name: string;
  effect: FunctionParameterDefinition['effect'];
  /** The type of value that the parameter accepts. */
  values: FunctionValueType;
}>;

/**
 * Every value that a use of a function reads by name (each parameter stored
 * as `{ value }`), in the order of its definition's parameters.
 */
export const functionInputs = (use: FunctionUse): readonly FunctionInput[] => {
  const definition: FunctionDefinition = FUNCTION_DEFINITIONS[use.function];
  return definition.parameters.flatMap((parameter): FunctionInput[] => {
    const stored = storedParameter(use, parameter.key);
    return parameter.values !== undefined &&
      isRecord(stored) &&
      typeof stored.value === 'string'
      ? [
          {
            key: parameter.key,
            name: stored.value,
            effect: parameter.effect,
            values: parameter.values,
          },
        ]
      : [];
  });
};

/** The definition of the parameter `key` of the function `kind`. */
export const functionParameterDefinition = (
  kind: FunctionKind,
  key: string,
): FunctionParameterDefinition | undefined => {
  const definition: FunctionDefinition = FUNCTION_DEFINITIONS[kind];
  return definition.parameters.find((parameter) => parameter.key === key);
};

/** What Find attribute reads of a variable: its type and its name. */
type NamedVariable = Readonly<{ type: string; name: string }>;

/**
 * What Find attribute looks for among attribute names: text, or a regular
 * expression's source. A search taken from a value is looked for as text.
 */
export type FindAttributeSearch =
  | Readonly<{ text: string }>
  | Readonly<{ pattern: string }>;

/** A name as Find attribute compares it: composed, and ignoring case. */
const folded = (text: string): string => text.normalize('NFC').toLowerCase();

/** The compiled form of a pattern search, or undefined when it does not compile. */
const compiledPattern = (
  pattern: string,
): Readonly<{ some: RegExp; whole: RegExp }> | undefined => {
  try {
    return {
      some: new RegExp(pattern, PATTERN_FLAGS),
      whole: new RegExp(`^(?:${pattern})$`, PATTERN_FLAGS),
    };
  } catch {
    return undefined;
  }
};

/**
 * The candidates already worked out for a variables record, by search
 * (`text:<folded>` or `pattern:<source>`), so that a pattern runs once
 * against each attribute name for each codebook state, not once for each
 * node at each change.
 */
const candidatesCache = new WeakMap<object, Map<string, readonly string[]>>();

/**
 * The attributes that Find attribute (`search`) looks at among `variables`,
 * in the order in which it looks at them: the text attributes whose name
 * `search` finds, the ones that it finds whole first, then the others, each
 * in codebook order.
 * - Text finds a name that contains it, ignoring case (`folded`); whole is
 *   a name that is exactly the text.
 * - A regular expression finds a name that it matches, with the flags `iu`
 *   (ignoring case, Unicode); whole is a name that it matches entirely. A
 *   pattern that does not compile finds nothing.
 * The interview reads the first of them that has an answer; the editor lists
 * them.
 */
export const findAttributeCandidates = (
  search: FindAttributeSearch,
  variables: Readonly<Record<string, NamedVariable>>,
): readonly string[] => {
  const key =
    'text' in search
      ? `text:${folded(search.text)}`
      : `pattern:${search.pattern}`;
  let cached = candidatesCache.get(variables);
  const known = cached?.get(key);
  if (known !== undefined) return known;
  const matches = matcherOf(search);
  const whole: string[] = [];
  const others: string[] = [];
  for (const [variableId, variable] of Object.entries(variables)) {
    if (variable.type !== 'text') continue;
    const found = matches(variable.name);
    if (found === 'whole') whole.push(variableId);
    else if (found === 'some') others.push(variableId);
  }
  const candidates = [...whole, ...others];
  if (cached === undefined) {
    cached = new Map();
    candidatesCache.set(variables, cached);
  }
  cached.set(key, candidates);
  return candidates;
};

/** How `search` finds an attribute's name: whole, in part, or not at all. */
const matcherOf = (
  search: FindAttributeSearch,
): ((name: string) => 'whole' | 'some' | undefined) => {
  if ('text' in search) {
    const wanted = folded(search.text);
    return (name) => {
      const compared = folded(name);
      if (compared === wanted) return 'whole';
      return compared.includes(wanted) ? 'some' : undefined;
    };
  }
  const pattern = compiledPattern(search.pattern);
  if (pattern === undefined) return () => undefined;
  return (name) => {
    const compared = name.normalize('NFC');
    if (pattern.whole.test(compared)) return 'whole';
    return pattern.some.test(compared) ? 'some' : undefined;
  };
};

/**
 * The uses of `functions` that the use `id` reaches through its inputs, at
 * any depth, each once, with `id` first. A use that is not declared is left
 * out.
 */
const usesReachedFrom = (
  id: string,
  functions: Readonly<Record<string, FunctionUse>>,
): readonly Readonly<{ id: string; use: FunctionUse }>[] => {
  const reached: { id: string; use: FunctionUse }[] = [];
  const visited = new Set<string>();
  const pending = [id];
  while (pending.length > 0) {
    const next = pending.shift();
    if (next === undefined || visited.has(next)) continue;
    visited.add(next);
    const use = Object.hasOwn(functions, next) ? functions[next] : undefined;
    if (use === undefined) continue;
    reached.push({ id: next, use });
    for (const { name } of functionInputs(use)) {
      const parsed = parseDynamicValueName(name);
      if (parsed?.kind === 'function') pending.push(parsed.id);
    }
  }
  return reached;
};

/**
 * Whether the use of a function `id` of `functions` reads a dynamic attribute
 * or a Label through any of its parameters, directly or through the
 * functions that it reads, at any depth. Neither a rule nor logic can choose
 * by such a function's result: a dynamic attribute's value is words in the
 * participant's language, which a rule reads only through the attributes and
 * functions that it is built from, and which the interview works out from the
 * answers that logic shows.
 */
export const functionReadsDynamicAttribute = (
  id: string,
  functions: Readonly<Record<string, FunctionUse>>,
): boolean =>
  usesReachedFrom(id, functions).some(({ use }) =>
    functionInputs(use).some(({ name }) => {
      const parsed = parseDynamicValueName(name);
      return parsed?.kind === 'dynamicAttribute' || parsed?.kind === 'label';
    }),
  );

/**
 * Whether the value `name` reads the result of the use of a function `id`
 * of `functions`: it is that use, or a use that reads it through its
 * parameters at any depth, or a definition whose text reads it
 * (`definitionReads` gives the names that a Label's or dynamic attribute's
 * text reads, or nothing). One walk of what a value reads, for the editor
 * and validation alike.
 */
export const valueReadsFunction = (
  name: string,
  id: string,
  functions: Readonly<Record<string, FunctionUse>>,
  definitionReads: (name: string) => readonly string[] = () => [],
): boolean => {
  const visited = new Set<string>();
  const pending = [name];
  while (pending.length > 0) {
    const next = pending.pop();
    if (next === undefined || visited.has(next)) continue;
    visited.add(next);
    const parsed = parseDynamicValueName(next);
    if (parsed?.kind === 'function') {
      if (parsed.id === id) return true;
      const use = Object.hasOwn(functions, parsed.id)
        ? functions[parsed.id]
        : undefined;
      if (use !== undefined) {
        pending.push(...functionInputs(use).map((input) => input.name));
      }
      continue;
    }
    pending.push(...definitionReads(next));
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
     * False for an attribute that Find attribute looks at, whose result
     * comes from it only when it is the first of the attributes that it
     * looks at to have an answer.
     */
    certain: boolean;
  }>;

/**
 * Every attribute that the result of the use of a function `id` of
 * `functions` may come from or depends on, through every parameter of every
 * use that it reaches, at any depth:
 * - each attribute that a parameter reads (First letters' `from` and
 *   `count`, Initials' `from`, a search taken from an answer), `certain`;
 * - each attribute that Find attribute looks at, in each entity type that
 *   its node may be of, not `certain`: for text or a regular expression, the
 *   ones that it finds (`findAttributeCandidates`); for a search taken from
 *   an answer, every text attribute, because the answer decides which.
 * `variablesFor` gives the variables of each entity type that a role's
 * entity may be of.
 *
 * A parameter that reads a Label or a dynamic attribute reads no attribute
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
  const reads = new Map<string, FunctionAttributeRead<V>>();
  const add = (read: FunctionAttributeRead<V>) => {
    const key = `${read.role}\u0000${read.variableId}`;
    const known = reads.get(key);
    if (known === undefined || (read.certain && !known.certain)) {
      reads.set(key, read);
    }
  };
  for (const { use } of usesReachedFrom(id, functions)) {
    if (use.function === 'findAttribute') {
      const role = use.about;
      const { search } = use;
      for (const variables of variablesFor(role)) {
        const looked =
          'value' in search
            ? Object.keys(variables).filter(
                (variableId) => variables[variableId]?.type === 'text',
              )
            : findAttributeCandidates(search, variables);
        for (const variableId of looked) {
          const variable = Object.hasOwn(variables, variableId)
            ? variables[variableId]
            : undefined;
          add({
            role,
            variableId,
            ...(variable !== undefined && { variable }),
            certain: false,
          });
        }
      }
    }
    for (const { name } of functionInputs(use)) {
      const parsed = parseDynamicValueName(name);
      if (parsed?.kind !== 'attribute') continue;
      const { role, variableId } = parsed;
      const found = variablesFor(role).flatMap((variables) => {
        const variable = Object.hasOwn(variables, variableId)
          ? variables[variableId]
          : undefined;
        return variable === undefined ? [] : [variable];
      });
      if (found.length === 0) add({ role, variableId, certain: true });
      for (const variable of found) {
        add({ role, variableId, variable, certain: true });
      }
    }
  }
  return [...reads.values()];
};
