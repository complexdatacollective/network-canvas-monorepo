import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { codebookOwnerOf, textOwnersOf } from '../../utils/textOwners.ts';
import {
  codebookDefinitionsOf,
  dynamicAttributeValueNames,
  LABEL_DEFINITION_KEY,
} from './dynamic-attributes.ts';
import type { DynamicValueRole } from './dynamic-value-names.ts';
import {
  stageDynamicValueContext,
  stageRolesOf,
} from './dynamic-value-validation.ts';
import {
  CODEBOOK_OWN_ENTITY,
  codebookDefinitionValueContext,
  type DynamicValueSiteContext,
  functionsContextOf,
  isLabelledDynamicValueRole,
  parseDynamicValueName,
  stageRoleName,
} from './dynamic-values.ts';
import {
  describeFunction,
  findAttributeCandidates,
  FUNCTION_RESULT_TYPES,
  functionInputName,
  functionNamed,
  type Functions,
  type FunctionUse,
} from './functions.ts';
import type { Variable } from './variables/variable.ts';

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

/**
 * The owners of functions in a protocol. A stage's functions may be about,
 * and read, only the roles that some text on the stage refers to
 * (`stageRolesOf`, from the protocol's localized strings `hits`).
 */
const ownersOf = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  hits: Parameters<typeof stageRolesOf>[1],
): FunctionOwner[] => {
  const stageRoles = stageRolesOf(protocol, hits);
  return textOwnersOf(protocol).flatMap((path): FunctionOwner[] => {
    const owner = valueAtPath(protocol, path);
    if (!isRecord(owner)) return [];
    const functions = functionsContextOf(owner.functions);
    if (functions === undefined) return [];
    const [root, stageIndex] = path;
    if (root === 'stages' && typeof stageIndex === 'number') {
      return [
        {
          path: [...path],
          functions,
          definitions: {},
          context: {
            ...stageDynamicValueContext({
              codebook: protocol.codebook,
              stage: owner,
            }),
            ...stageRoles(stageIndex),
          },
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
        context: codebookDefinitionValueContext({
          codebook: protocol.codebook,
          entity: entity.entity,
          ...(entity.type === undefined ? {} : { type: entity.type }),
        }),
      },
    ];
  });
};

const NOT_TEXT =
  'can only read an attribute that contains text, a Label, a dynamic attribute, or the result of a function that gives text';

/**
 * Why a codebook entity type's function cannot read a value of another
 * entity: its definitions describe only their own.
 */
const notOwnEntity = (self: 'node' | 'edge' | 'ego'): string =>
  `can only read a value of ${CODEBOOK_OWN_ENTITY[self]}`;

/**
 * Why a stage's function cannot be about, or read a value of, `role`: no
 * text on the stage refers to it, so the function could never be read
 * during the interview.
 */
const notOnStage = (role: DynamicValueRole): string =>
  `${stageRoleName(role)}, but no wording on this stage refers to ${
    role === 'ego' ? 'them' : role === 'edge' ? 'that edge' : 'that node'
  }`;

/**
 * Why the owner cannot give `name` to First letters or Initials, or
 * undefined when it can: a text attribute, a Label or a dynamic attribute of
 * an entity whose values the owner can show, or another function of the
 * owner whose result is text. A stage's function may read only the values
 * of entities that some text on the stage refers to; whether each site that
 * shows it can read it is checked where it is shown (`dynamicValueStatus`).
 * A codebook entity type's may read only its own entity's values.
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
    return owner.self === undefined
      ? `reads a value of ${notOnStage(role)}`
      : notOwnEntity(owner.self);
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
 * Label and dynamic attributes that they read (everything each one's text
 * reads), at any depth.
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

/**
 * The encrypted attribute that the result of the function `id` of
 * `functions` comes from, directly or through the functions that it reads,
 * at any depth, or undefined when it comes from none. `certain` is false for
 * Find attribute, which reads an encrypted attribute only when that is the
 * first of the attributes that it looks at to have an answer.
 * `variablesFor` gives the variables of each entity type that a role's
 * entity may be of.
 *
 * Without the participant's passphrase, such a result has no value that a
 * rule can compare (the interview has not decrypted the attribute yet, and
 * an export never does), so a rule may only check whether there is one.
 */
export const encryptedAttributeReadBy = (
  id: string,
  functions: Functions,
  variablesFor: (
    role: DynamicValueRole,
  ) => readonly Readonly<Record<string, Variable>>[],
): Readonly<{ name: string; certain: boolean }> | undefined => {
  const visited = new Set<string>();
  let next: string | undefined = id;
  while (next !== undefined && !visited.has(next)) {
    visited.add(next);
    const use = Object.hasOwn(functions, next) ? functions[next] : undefined;
    if (use === undefined) return undefined;
    if (use.function === 'findAttribute') {
      for (const variables of variablesFor(use.about)) {
        const encrypted = findAttributeCandidates(use.search, variables)
          .map((variableId) => variables[variableId])
          .find((variable) => variable?.encrypted === true);
        if (encrypted !== undefined) {
          return { name: encrypted.name, certain: false };
        }
      }
      return undefined;
    }
    const input = functionInputName(use);
    if (input === undefined) return undefined;
    const parsed = parseDynamicValueName(input);
    if (parsed?.kind === 'function') {
      next = parsed.id;
      continue;
    }
    if (parsed?.kind !== 'attribute') return undefined;
    for (const variables of variablesFor(parsed.role)) {
      const variable = Object.hasOwn(variables, parsed.variableId)
        ? variables[parsed.variableId]
        : undefined;
      if (variable?.encrypted === true) {
        return { name: variable.name, certain: true };
      }
    }
    return undefined;
  }
  return undefined;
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
 * - a stage's function is about a role that some text on the stage refers
 *   to (`stageRolesOf`), since no other could ever be read during the
 *   interview.
 *
 * A use that nothing reads is not refused for that alone: a save leaves it
 * out (`withoutUnusedTextDefinitions`). Whether a stage's text can read a
 * function where it shows it (the node that it is about is on screen) is
 * checked where it is shown (`findDynamicValueProblems`). `hits` are the
 * protocol's localized strings (`collectLocalizedStrings`).
 */
export const findFunctionProblems = (
  protocol: Readonly<{ codebook: unknown; stages: readonly unknown[] }>,
  hits: Parameters<typeof stageRolesOf>[1],
): FunctionProblem[] => {
  const problems: FunctionProblem[] = [];
  for (const owner of ownersOf(protocol, hits)) {
    for (const [id, use] of Object.entries(owner.functions)) {
      const path = [...owner.path, 'functions', id];
      if (
        owner.self === undefined &&
        'about' in use &&
        !owner.context.roles.has(use.about)
      ) {
        problems.push({
          path: [...path, 'about'],
          message: `${functionNamed(use)} is about ${notOnStage(use.about)}.`,
        });
        continue;
      }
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
