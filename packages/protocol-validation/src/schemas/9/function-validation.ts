import { isRecord, valueAtPath } from '@codaco/shared-consts';

import { codebookOwnerOf, textOwnersOf } from '../../utils/textOwners.ts';
import {
  DEFAULT_NODE_LABEL,
  defaultNodeLabelValueNames,
} from './default-node-label.ts';
import {
  codebookDefinitionsOf,
  DEFAULT_LABEL,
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
  dynamicValueTypeOf,
  type DynamicValueSiteContext,
  functionsContextOf,
  parseDynamicValueName,
  stageRoleName,
} from './dynamic-values.ts';
import {
  attributesReadByFunction,
  describeFunction,
  findAttributeCandidates,
  type FunctionInput,
  functionInputs,
  functionNamed,
  functionParameterDefinition,
  type Functions,
  type FunctionUse,
  type FunctionValueType,
  valueReadsFunction,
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
  /** Where its functions' parameters read names (`readsEncryptedAttribute`). */
  scope: ReadScope;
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
      const context: DynamicValueSiteContext = {
        ...stageDynamicValueContext({
          codebook: protocol.codebook,
          stage: owner,
        }),
        ...stageRoles(stageIndex),
      };
      return [
        {
          path: [...path],
          functions,
          definitions: {},
          context,
          scope: stageReadScope(protocol.codebook, functions, context),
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
        scope: codebookReadScope(protocol.codebook, entity.entity, entity.type),
      },
    ];
  });
};

/**
 * Why a parameter refuses a value of another type, as the end of a sentence
 * that starts with the function's name: what it takes, and what can give
 * that. A codebook entity type's text cannot show an interview attribute.
 */
const wrongTypeProblem = (
  values: FunctionValueType,
  label: string,
  owner: FunctionOwner,
): string =>
  values === 'number'
    ? `can only take a number as "${label}": an attribute that contains a number, or the result of a function that gives a number`
    : `can only take text as "${label}": an attribute that contains text, a Label, a dynamic attribute, ${
        owner.self === undefined ? 'an interview attribute, ' : ''
      }or the result of a function that gives text`;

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
 * Why the owner cannot give the value `input.name` to the parameter
 * `input.key` of a use of a function, as the end of a sentence that starts
 * with the function's name, or undefined when it can. The value must refer
 * to something that the owner can read: a value of an entity whose values
 * the owner can show (a stage's function may read only the values of
 * entities that some text on the stage refers to, and a codebook entity
 * type's only its own entity's), an interview attribute that the owner's
 * text can show, or another of the owner's functions. Its type
 * (`dynamicValueTypeOf`) must be the type that the parameter takes. Whether
 * each site that shows the function can read it is checked where it is
 * shown (`dynamicValueStatus`).
 */
const parameterValueProblem = (
  use: FunctionUse,
  input: FunctionInput,
  owner: FunctionOwner,
): string | undefined => {
  const parsed = parseDynamicValueName(input.name);
  const { context } = owner;
  const label = parameterLabelOf(use, input);
  const wrongType = wrongTypeProblem(input.values, label, owner);
  if (parsed === undefined) return wrongType;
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
      if (
        variables === undefined ||
        !Object.hasOwn(variables, parsed.variableId)
      ) {
        return 'reads an attribute that no longer exists';
      }
      break;
    }
    case 'dynamicAttribute': {
      const definitions = context.dynamicAttributesFor?.(parsed.role);
      if (definitions === undefined || !Object.hasOwn(definitions, parsed.id)) {
        return 'reads a dynamic attribute that no longer exists';
      }
      break;
    }
    case 'function':
      if (!Object.hasOwn(owner.functions, parsed.id)) {
        return 'reads a function that no longer exists';
      }
      break;
    case 'intrinsic':
      if (
        context.intrinsics !== undefined &&
        !context.intrinsics.has(parsed.name)
      ) {
        return owner.self === undefined
          ? 'reads an interview attribute that this stage’s wording cannot show'
          : 'cannot read an interview attribute, because a dynamic attribute, including the Label, cannot show one';
      }
      break;
    case 'contextual':
      // Codebook text has no stage context (§18). A stage's function reads
      // the contextual value that the wording showing it binds to the name,
      // which each site that shows it checks (`dynamicValueStatus`).
      return owner.self === undefined
        ? undefined
        : 'cannot read a contextual attribute, because a node type’s Label and dynamic attributes cannot use one';
    case 'label':
    case 'condition':
    default:
      break;
  }
  return dynamicValueTypeOf(parsed, context) === input.values
    ? undefined
    : wrongType;
};

/** The English label of the parameter `input.key` of `use`. */
const parameterLabelOf = (use: FunctionUse, input: FunctionInput): string =>
  functionParameterDefinition(use.function, input.key)?.label ?? input.key;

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
 * The parameter of the owner's function `id` through which it reads its own
 * result: through the value that the parameter reads, the functions that
 * this reads, and the owner's Label and dynamic attributes that they read
 * (everything each one's text reads), at any depth. Undefined when it does
 * not.
 */
const parameterReadingItself = (
  id: string,
  use: FunctionUse,
  owner: FunctionOwner,
): FunctionInput | undefined =>
  functionInputs(use).find((input) =>
    valueReadsFunction(input.name, id, owner.functions, (name) => {
      const key = ownDefinitionKeyOf(name, owner.self);
      return key !== undefined && Object.hasOwn(owner.definitions, key)
        ? dynamicAttributeValueNames(owner.definitions[key])
        : [];
    }),
  );

/** A variable as the check of what a parameter reads sees it. */
type ReadVariable = Readonly<{
  type: string;
  name: string;
  encrypted: boolean;
}>;

/**
 * Where the names that a parameter reads are read, for the check that a
 * `control` parameter reads no encrypted attribute: the uses of functions
 * there; the variables of each entity type that a role's entity may be of,
 * with their own `encrypted` flags; and, for a Label or a dynamic attribute
 * of a role, the names that its text shows in each entity type that the
 * role's entity may be of, with where they are read.
 */
type ReadScope = Readonly<{
  key: string;
  functions: Functions;
  variablesFor: (
    role: DynamicValueRole,
  ) => readonly Readonly<Record<string, ReadVariable>>[];
  wordingOf: (
    role: DynamicValueRole,
    definition:
      | Readonly<{ kind: 'label' }>
      | Readonly<{ kind: 'dynamicAttribute'; id: string }>,
  ) => readonly Readonly<{ names: readonly string[]; scope: ReadScope }>[];
}>;

/** An entity type's variables, read leniently, with their own flags. */
const readVariablesOf = (
  definition: unknown,
): Readonly<Record<string, ReadVariable>> => {
  const variables = isRecord(definition) ? definition.variables : undefined;
  if (!isRecord(variables)) return {};
  return Object.fromEntries(
    Object.entries(variables).flatMap(([id, variable]) =>
      isRecord(variable) &&
      typeof variable.type === 'string' &&
      typeof variable.name === 'string'
        ? [
            [
              id,
              {
                type: variable.type,
                name: variable.name,
                encrypted: variable.encrypted === true,
              },
            ],
          ]
        : [],
    ),
  );
};

/** The kind of codebook entity that a role's entity is. */
const entityOfRole = (role: DynamicValueRole): 'ego' | 'node' | 'edge' =>
  role === 'ego' ? 'ego' : role === 'edge' ? 'edge' : 'node';

/**
 * Where the definitions of a codebook entity type read names: its own
 * entity only, with its own functions; a node type's Label is its own text,
 * or the default Label with its fixed functions.
 */
const codebookReadScope = (
  codebook: unknown,
  entity: 'ego' | 'node' | 'edge',
  type: string | undefined,
): ReadScope => {
  const definition =
    entity === 'ego'
      ? valueAtPath(codebook, ['ego'])
      : type === undefined
        ? undefined
        : valueAtPath(codebook, [entity, type]);
  const variables = [readVariablesOf(definition)];
  const definitions = codebookDefinitionsOf(definition);
  const scope: ReadScope = {
    key: `${entity} ${type ?? ''}`,
    functions:
      functionsContextOf(
        isRecord(definition) ? definition.functions : undefined,
      ) ?? {},
    variablesFor: (role) => (role === entity ? variables : []),
    wordingOf: (role, shown) => {
      if (role !== entity) return [];
      if (shown.kind === 'dynamicAttribute') {
        return Object.hasOwn(definitions, shown.id)
          ? [
              {
                names: dynamicAttributeValueNames(definitions[shown.id]),
                scope,
              },
            ]
          : [];
      }
      if (entity !== 'node') return [];
      const label = isRecord(definition) ? definition.label : undefined;
      return label === undefined || label === DEFAULT_LABEL
        ? [
            {
              names: defaultNodeLabelValueNames(),
              scope: {
                ...scope,
                key: `${scope.key} default label`,
                functions: DEFAULT_NODE_LABEL.functions,
              },
            },
          ]
        : [{ names: dynamicAttributeValueNames(label), scope }];
    },
  };
  return scope;
};

/**
 * Where a stage's functions read names: the stage's own functions, and the
 * entity types that each role's entity may be of (the one that the stage
 * names, or else every type of its kind).
 */
const stageReadScope = (
  codebook: unknown,
  functions: Functions,
  context: DynamicValueSiteContext,
): ReadScope => {
  const scopesFor = (role: DynamicValueRole): readonly ReadScope[] => {
    const entity = entityOfRole(role);
    if (entity === 'ego')
      return [codebookReadScope(codebook, 'ego', undefined)];
    const type = context.entityTypeOf?.(role);
    const ofKind = valueAtPath(codebook, [entity]);
    const types =
      type === undefined ? Object.keys(isRecord(ofKind) ? ofKind : {}) : [type];
    return types.map((each) => codebookReadScope(codebook, entity, each));
  };
  return {
    key: 'stage',
    functions,
    variablesFor: (role) =>
      scopesFor(role).flatMap((scope) =>
        scope.variablesFor(entityOfRole(role)),
      ),
    wordingOf: (role, shown) =>
      scopesFor(role).flatMap((scope) =>
        scope.wordingOf(entityOfRole(role), shown),
      ),
  };
};

/** Whether any of `ids` is an encrypted attribute among `variables`. */
const anyEncrypted = (
  variables: Readonly<Record<string, ReadVariable>>,
  ids: readonly string[],
): boolean =>
  ids.some(
    (id) => Object.hasOwn(variables, id) && variables[id]?.encrypted === true,
  );

/**
 * Whether the value `name`, read in `start`, may read an encrypted
 * attribute: directly; through a function, through every one of its
 * parameters, at any depth (each attribute that Find attribute looks at
 * counts, and every text attribute for a search taken from an answer); or
 * through a Label or a dynamic attribute whose text may show one. A
 * parameter that decides what a function reads or how much it keeps
 * (`control`) cannot read one: its value is not known before the
 * participant enters their passphrase, and an export never knows it.
 */
const readsEncryptedAttribute = (name: string, start: ReadScope): boolean => {
  const visited = new Set<string>();
  const pending = [{ name, scope: start }];
  while (pending.length > 0) {
    const next = pending.shift();
    if (next === undefined) continue;
    const key = `${next.scope.key}\u0000${next.name}`;
    if (visited.has(key)) continue;
    visited.add(key);
    const { scope } = next;
    const parsed = parseDynamicValueName(next.name);
    if (parsed === undefined) continue;
    switch (parsed.kind) {
      case 'attribute':
        if (
          scope
            .variablesFor(parsed.role)
            .some((variables) => anyEncrypted(variables, [parsed.variableId]))
        ) {
          return true;
        }
        break;
      case 'label':
      case 'dynamicAttribute':
        for (const shown of scope.wordingOf(
          parsed.role,
          parsed.kind === 'label'
            ? { kind: 'label' }
            : { kind: 'dynamicAttribute', id: parsed.id },
        )) {
          for (const each of shown.names) {
            pending.push({ name: each, scope: shown.scope });
          }
        }
        break;
      case 'function': {
        const use = Object.hasOwn(scope.functions, parsed.id)
          ? scope.functions[parsed.id]
          : undefined;
        if (use === undefined) break;
        if (use.function === 'findAttribute') {
          const { search } = use;
          for (const variables of scope.variablesFor(use.about)) {
            const looked =
              'value' in search
                ? Object.keys(variables).filter(
                    (id) => variables[id]?.type === 'text',
                  )
                : findAttributeCandidates(search, variables);
            if (anyEncrypted(variables, looked)) return true;
          }
        }
        for (const input of functionInputs(use)) {
          pending.push({ name: input.name, scope });
        }
        break;
      }
      case 'condition':
      case 'intrinsic':
      case 'contextual':
      default:
        break;
    }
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
  const read = attributesReadByFunction(id, functions, variablesFor).find(
    ({ variable }) => variable?.encrypted === true,
  );
  return read?.variable === undefined
    ? undefined
    : { name: read.variable.name, certain: read.certain };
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
 * - each parameter that reads a value reads one that the owner can show,
 *   of the type that the parameter takes (`parameterValueProblem`);
 * - a parameter that decides what a function reads or how much it keeps
 *   (`control`) reads no encrypted attribute, in any way
 *   (`readsEncryptedAttribute`);
 * - the result of a use is a parameter of at most one other use, so that
 *   the editor can show each use inside the one that reads it;
 * - no function reads its own result, through other functions, Labels or
 *   dynamic attributes;
 * - Number of nodes counts a node type of the codebook;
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
    // The uses whose result is already a parameter of another use.
    const parameterOf = new Set<string>();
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
      let inputProblem = false;
      for (const input of functionInputs(use)) {
        const inputPath = [...path, input.key, 'value'];
        const problem =
          parameterValueProblem(use, input, owner) ??
          (input.effect === 'control' &&
          readsEncryptedAttribute(input.name, owner.scope)
            ? `cannot use the answer to an encrypted attribute as "${parameterLabelOf(use, input)}", because that answer cannot be read without the participant’s passphrase`
            : undefined);
        if (problem !== undefined) {
          problems.push({
            path: inputPath,
            message: `${functionNamed(use)} ${problem}.`,
          });
          inputProblem = true;
          continue;
        }
        const parsed = parseDynamicValueName(input.name);
        if (parsed?.kind !== 'function') continue;
        if (parameterOf.has(parsed.id)) {
          problems.push({
            path: inputPath,
            message:
              'The result of a function can be a parameter of only one other function.',
          });
          inputProblem = true;
        } else {
          parameterOf.add(parsed.id);
        }
      }
      if (inputProblem) continue;
      const cycle = parameterReadingItself(id, use, owner);
      if (cycle !== undefined) {
        problems.push({
          path: [...path, cycle.key, 'value'],
          message:
            'A function cannot read its own result, either directly or through other functions or dynamic attributes.',
        });
      }
    }
  }
  return problems;
};
