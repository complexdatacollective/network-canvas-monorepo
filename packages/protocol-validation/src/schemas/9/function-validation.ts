import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { codebookOwnerOf, textOwnersOf } from '../../utils/textOwners.ts';
import {
  codebookDefinitionsOf,
  dynamicAttributeValueNames,
  LABEL_DEFINITION_KEY,
} from './dynamic-attributes.ts';
import {
  codebookDefinitionValidationContext,
  functionsContextOf,
  stageDynamicValueContext,
} from './dynamic-value-validation.ts';
import {
  type DynamicValueSiteContext,
  isLabelledDynamicValueRole,
  parseDynamicValueName,
} from './dynamic-values.ts';
import {
  FUNCTION_RESULT_TYPES,
  functionInputName,
  type Functions,
  type FunctionUse,
} from './functions.ts';

type Path = (string | number)[];

type FunctionProblem = Readonly<{ path: Path; message: string }>;

/**
 * An owner of functions: a stage, or a codebook entity type (`self` is the
 * role by which its definitions name it), with what its text can show.
 */
type FunctionOwner = Readonly<{
  path: Path;
  self?: 'node' | 'edge' | 'ego';
  functions: Functions;
  /** The owner's own definitions (a codebook entity type's), by key. */
  definitions: Readonly<Record<string, unknown>>;
  context: DynamicValueSiteContext;
}>;

const ownersOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
): FunctionOwner[] =>
  textOwnersOf(protocol).flatMap((path): FunctionOwner[] => {
    const owner = valueAtPath(protocol, path);
    if (!isRecord(owner)) return [];
    const functions = functionsContextOf(owner.functions);
    if (functions === undefined) return [];
    if (path[0] === 'stages') {
      return [
        {
          path: [...path],
          functions,
          definitions: {},
          context: stageDynamicValueContext({
            codebook: protocol.codebook,
            stage: owner,
          }),
        },
      ];
    }
    const entity = codebookOwnerOf(path);
    if (entity === undefined) return [];
    return [
      {
        path: [...path],
        self: entity.entity,
        functions,
        definitions: codebookDefinitionsOf(owner),
        context: codebookDefinitionValidationContext(
          protocol.codebook,
          entity.entity,
          entity.type,
        ),
      },
    ];
  });

/** The functions as researchers know them. */
const FUNCTION_NAMES: Readonly<Record<FunctionUse['function'], string>> = {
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
const functionNamed = (use: FunctionUse): string =>
  `The "${FUNCTION_NAMES[use.function]}" function`;

const NOT_TEXT =
  'can only read an attribute that contains text, a Label, a dynamic attribute, or the result of a function that gives text';

/**
 * Why a codebook entity type's function cannot read a value of another
 * entity: its definitions describe only their own.
 */
const NOT_OWN_ENTITY: Readonly<Record<'node' | 'edge' | 'ego', string>> = {
  node: 'can only read a value of the node that this node type’s Label and dynamic attributes describe',
  edge: 'can only read a value of the edge that this edge type’s dynamic attributes describe',
  ego: 'can only read a value of the participant',
};

/**
 * Why the owner cannot give `name` to First letters or Initials, or
 * undefined when it can: a text attribute, a Label or a dynamic attribute of
 * an entity whose values the owner can show, or another function of the
 * owner whose result is text. Whether every site that shows the function
 * can read it is checked where it is shown (`dynamicValueStatus`), so a
 * stage's function that reads a value of an entity that the stage does not
 * show is reported there, where the text shows it; a codebook entity type's
 * may read only its own entity's values.
 */
const inputProblem = (
  name: string,
  owner: FunctionOwner,
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  const { context } = owner;
  if (parsed === undefined) return NOT_TEXT;
  const role =
    parsed.kind === 'attribute' ||
    parsed.kind === 'label' ||
    parsed.kind === 'dynamicAttribute'
      ? parsed.role
      : undefined;
  if (role !== undefined && !context.roles.has(role)) {
    return owner.self === undefined ? undefined : NOT_OWN_ENTITY[owner.self];
  }
  switch (parsed.kind) {
    case 'attribute': {
      const variables = context.variablesFor(parsed.role);
      const variable =
        variables !== undefined && Object.hasOwn(variables, parsed.variableId)
          ? variables[parsed.variableId]
          : undefined;
      if (variable === undefined)
        return 'reads an attribute that no longer exists';
      return variable.type === 'text' ? undefined : NOT_TEXT;
    }
    case 'label':
      return isLabelledDynamicValueRole(parsed.role) ? undefined : NOT_TEXT;
    case 'dynamicAttribute': {
      // LEGACY(W3-E): a stage's own dynamic attribute is not read by one.
      if (parsed.role === undefined) return NOT_TEXT;
      const definitions = context.dynamicAttributesFor?.(parsed.role);
      return definitions !== undefined && Object.hasOwn(definitions, parsed.id)
        ? undefined
        : 'reads a dynamic attribute that no longer exists';
    }
    case 'function': {
      if (!Object.hasOwn(owner.functions, parsed.id)) {
        return 'reads a function that no longer exists';
      }
      const use = owner.functions[parsed.id];
      return use !== undefined && FUNCTION_RESULT_TYPES[use.function] === 'text'
        ? undefined
        : NOT_TEXT;
    }
    case 'condition':
    case 'intrinsic':
    case 'participant':
    default:
      return NOT_TEXT;
  }
};

/**
 * The key, among a codebook entity type's own definitions, of the one that
 * `name` names (`<self>_label`, `<self>_dynamic_<id>`), or undefined.
 */
const ownDefinitionKeyOf = (
  name: string,
  self: FunctionOwner['self'],
): string | undefined => {
  const parsed = parseDynamicValueName(name);
  if (self === undefined) return undefined;
  if (parsed?.kind === 'dynamicAttribute' && parsed.role === self) {
    return parsed.id;
  }
  return parsed?.kind === 'label' && parsed.role === self
    ? LABEL_DEFINITION_KEY
    : undefined;
};

/**
 * Whether the function `id` of the owner reads its own result: through the
 * value that it reads, the functions that this reads, and the owner's
 * Labels and dynamic attributes that they read (everything each one's
 * logic and wording reads), at any depth.
 */
const readsItself = (id: string, owner: FunctionOwner): boolean => {
  const visited = new Set<string>();
  const start = functionInputOf(id, owner);
  const pending = start === undefined ? [] : [start];
  while (pending.length > 0) {
    const name = pending.pop();
    if (name === undefined || visited.has(name)) continue;
    visited.add(name);
    const parsed = parseDynamicValueName(name);
    if (parsed?.kind === 'function') {
      if (parsed.id === id) return true;
      const input = functionInputOf(parsed.id, owner);
      if (input !== undefined) pending.push(input);
      continue;
    }
    const key = ownDefinitionKeyOf(name, owner.self);
    if (key !== undefined && Object.hasOwn(owner.definitions, key)) {
      pending.push(...dynamicAttributeValueNames(owner.definitions[key]));
    }
  }
  return false;
};

/** The name of the value that the owner's function `id` reads, if any. */
const functionInputOf = (
  id: string,
  owner: Pick<FunctionOwner, 'functions'>,
): string | undefined => {
  const use = Object.hasOwn(owner.functions, id)
    ? owner.functions[id]
    : undefined;
  return use === undefined ? undefined : functionInputName(use);
};

/**
 * Whether the function `id` of `functions` reads a dynamic attribute or a
 * Label, directly or through the functions that it reads, at any depth. A
 * rule cannot compare such a function's result: a dynamic attribute's value
 * is words in the participant's language, and rules read only the
 * attributes and functions that it is built from.
 */
export const functionReadsDynamicAttribute = (
  id: string,
  functions: Functions,
): boolean => {
  const visited = new Set<string>();
  let next: string | undefined = id;
  while (next !== undefined && !visited.has(next)) {
    visited.add(next);
    const input = functionInputOf(next, { functions });
    if (input === undefined) return false;
    const parsed = parseDynamicValueName(input);
    if (parsed?.kind === 'dynamicAttribute' || parsed?.kind === 'label') {
      return true;
    }
    next = parsed?.kind === 'function' ? parsed.id : undefined;
  }
  return false;
};

/** Why a codebook entity type cannot use `use`, or undefined when it can. */
const codebookUseProblem = (
  use: FunctionUse,
  self: 'node' | 'edge' | 'ego',
): string | undefined => {
  if (use.function !== 'findAttribute' && use.function !== 'nodeNumber') {
    return undefined;
  }
  if (self === 'node') {
    return use.about === 'node'
      ? undefined
      : `In a node type’s Label and dynamic attributes, ${describeFunction(use)} must be about the node that they describe.`;
  }
  return `${functionNamed(use)} is about a node, so ${
    self === 'edge' ? 'an edge type’s' : 'the participant’s'
  } dynamic attributes cannot use it.`;
};

/**
 * Every problem with the uses of functions that the protocol's stages and
 * codebook entity types declare (see `functions.ts`):
 * - in a codebook entity type, Find attribute and Node number are about the
 *   node itself, and only a node type can use them;
 * - First letters and Initials read text that the owner can show: a text
 *   attribute, a Label, a dynamic attribute, or another of its functions
 *   whose result is text;
 * - no function reads its own result, through other functions, Labels or
 *   dynamic attributes.
 *
 * - Number of nodes counts a node type of the codebook.
 *
 * A use that nothing reads is not refused: a save leaves it out
 * (`withoutUnusedTextDefinitions`). Whether a stage's text can read a
 * function where it shows it (the node that it is about is on screen) is
 * checked where it is shown (`findDynamicValueProblems`).
 */
export const findFunctionProblems = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
): FunctionProblem[] => {
  const problems: FunctionProblem[] = [];
  for (const owner of ownersOf(protocol)) {
    for (const [id, use] of Object.entries(owner.functions)) {
      const path = [...owner.path, 'functions', id];
      if (owner.self !== undefined) {
        const problem = codebookUseProblem(use, owner.self);
        if (problem !== undefined) {
          problems.push({
            path: [...path, owner.self === 'node' ? 'about' : 'function'],
            message: problem,
          });
          continue;
        }
      }
      if (
        use.function === 'numberOfNodes' &&
        !isRecord(valueAtPath(protocol.codebook, ['node', use.nodeType]))
      ) {
        problems.push({
          path: [...path, 'nodeType'],
          message: `${functionNamed(use)} counts the nodes of a node type that no longer exists.`,
        });
        continue;
      }
      const input = functionInputName(use);
      if (input === undefined) continue;
      const problem = inputProblem(input, owner);
      if (problem !== undefined) {
        problems.push({
          path: [...path, 'value'],
          message: `${functionNamed(use)} ${problem}.`,
        });
        continue;
      }
      if (readsItself(id, owner)) {
        problems.push({
          path: [...path, 'value'],
          message:
            'A function cannot read its own result, either directly or through other functions or dynamic attributes.',
        });
      }
    }
  }
  return problems;
};
