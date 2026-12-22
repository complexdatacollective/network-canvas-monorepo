import {
  createMessageError,
  defineMessages,
  type IntlShape,
} from '@codaco/app-i18n/messages';
import type {
  InlineValueLeaving,
  InlineValuePart,
  InlineValueSlot,
  InlineValueSlotEntry,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  type Codebook,
  codebookDefinitionsOf,
  createFunctionId,
  dynamicAttributeValueNames,
  type DynamicValueRole,
  dynamicValueNameFor,
  FUNCTION_DEFINITIONS,
  FUNCTION_KINDS,
  type FunctionDefinition,
  type FunctionKind,
  type FunctionNodeRole,
  FunctionNodeRoleSchema,
  type FunctionParameterDefinition,
  functionParameterProblem,
  type FunctionParameterValue,
  type Functions,
  type FunctionUse,
  FunctionUseSchema,
  functionInputs,
  LABEL_DEFINITION_KEY,
  parseDynamicValueName,
  valueReadsFunction,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { TextOwner } from './editorEnvironment.ts';
import {
  type FunctionValueNames,
  functionParameterMessages,
  functionPieces,
  functionUseWords,
  parameterValueText,
} from './functionCatalog.ts';

/**
 * A function's parameters in the editor. A use's parameters are stored with
 * its owner (`Functions`), but while they are written they are part of the
 * text: the pill of a function carries its use, and every use nested in its
 * parameters, as the data of its inline value (`FunctionPillData`). Every
 * change of a parameter is a change of the document, undone and redone with
 * the text; the editor writes the uses to the owner whenever they are all
 * valid (`pillUses`).
 */

/** A parameter's value while it is written: a stored value, or a node type's key. */
export type FunctionParameterDraft = FunctionParameterValue | string;

/**
 * A use of a function while its parameters are written: any parameter may
 * be missing, or refused by `functionParameterProblem`.
 */
export type FunctionUseDraft = Readonly<{
  function: FunctionKind;
  about?: FunctionNodeRole;
  /**
   * The entity whose values its `subject` parameter offers, for a use put in
   * from that entity's group before the parameter is chosen. Not stored.
   */
  role?: DynamicValueRole;
  parameters: Readonly<Partial<Record<string, FunctionParameterDraft>>>;
}>;

/**
 * The data of a function's pill: its own use, by the pill's function id,
 * and every use nested in its parameters, by theirs.
 */
export type FunctionPillData = Readonly<{
  uses: Readonly<Record<string, FunctionUseDraft>>;
}>;

const definitionOf = (kind: FunctionKind): FunctionDefinition =>
  FUNCTION_DEFINITIONS[kind];

const kinds: ReadonlySet<unknown> = new Set(FUNCTION_KINDS);
const isFunctionKind = (value: unknown): value is FunctionKind =>
  kinds.has(value);

const asNodeRole = (role: unknown): FunctionNodeRole | undefined => {
  const parsed = FunctionNodeRoleSchema.safeParse(role);
  return parsed.success ? parsed.data : undefined;
};

/** The name that text gives a use of a function. */
export const functionValueName = (id: string): string =>
  dynamicValueNameFor({ kind: 'function', id });

/** The id of the use of a function that a value name names, if it names one. */
export const functionIdOf = (name: string): string | undefined => {
  const parsed = parseDynamicValueName(name);
  return parsed?.kind === 'function' ? parsed.id : undefined;
};

/** A parameter's draft value, read leniently. */
const asParameterDraft = (
  value: unknown,
): FunctionParameterDraft | undefined => {
  if (typeof value === 'string') return value;
  if (!isRecord(value) || Object.keys(value).length !== 1) return undefined;
  if (typeof value.text === 'string') return { text: value.text };
  if (typeof value.pattern === 'string') return { pattern: value.pattern };
  if (typeof value.number === 'number') return { number: value.number };
  if (typeof value.value === 'string') return { value: value.value };
  return undefined;
};

const asUseDraft = (value: unknown): FunctionUseDraft | undefined => {
  if (!isRecord(value) || !isFunctionKind(value.function)) return undefined;
  const about = asNodeRole(value.about);
  const role =
    asNodeRole(value.role) ?? (value.role === 'ego' ? 'ego' : undefined);
  const stored = isRecord(value.parameters) ? value.parameters : {};
  const parameters: Record<string, FunctionParameterDraft> = {};
  for (const parameter of definitionOf(value.function).parameters) {
    const draft = asParameterDraft(stored[parameter.key]);
    if (draft !== undefined) parameters[parameter.key] = draft;
  }
  return {
    function: value.function,
    ...(about !== undefined && { about }),
    ...(role !== undefined && { role }),
    parameters,
  };
};

/** The data of a function's pill, read leniently: undefined if it is not one. */
export const functionPillDataOf = (
  value: unknown,
): FunctionPillData | undefined => {
  if (!isRecord(value) || !isRecord(value.uses)) return undefined;
  const uses: Record<string, FunctionUseDraft> = {};
  for (const [id, use] of Object.entries(value.uses)) {
    const draft = asUseDraft(use);
    if (draft === undefined) return undefined;
    uses[id] = draft;
  }
  return { uses };
};

/** A stored use, as it is written. */
export const draftOfUse = (use: FunctionUse): FunctionUseDraft => {
  const parameters: Record<string, FunctionParameterDraft> = {};
  for (const parameter of definitionOf(use.function).parameters) {
    const stored = Object.hasOwn(use, parameter.key)
      ? asParameterDraft(Reflect.get(use, parameter.key))
      : undefined;
    if (stored !== undefined) parameters[parameter.key] = stored;
  }
  return {
    function: use.function,
    ...('about' in use && { about: use.about }),
    parameters,
  };
};

/** The use that a draft describes, or undefined while it is not valid. */
const storedUseOf = (draft: FunctionUseDraft): FunctionUse | undefined => {
  const parsed = FunctionUseSchema.safeParse({
    function: draft.function,
    ...(draft.about !== undefined && { about: draft.about }),
    ...draft.parameters,
  });
  return parsed.success ? parsed.data : undefined;
};

/** The uses that a draft reads through its parameters, by id. */
const nestedIdsOf = (draft: FunctionUseDraft): string[] =>
  Object.values(draft.parameters).flatMap((value) =>
    value !== undefined && typeof value !== 'string' && 'value' in value
      ? (() => {
          const id = functionIdOf(value.value);
          return id === undefined ? [] : [id];
        })()
      : [],
  );

/**
 * The ids of the uses of `data` that the use `rootId` reaches through its
 * parameters, at any depth, `rootId` first, each once.
 */
const reachedUses = (
  rootId: string,
  data: FunctionPillData,
): readonly string[] => {
  const reached: string[] = [];
  const pending = [rootId];
  while (pending.length > 0) {
    const id = pending.shift();
    if (id === undefined || reached.includes(id)) continue;
    const use = Object.hasOwn(data.uses, id) ? data.uses[id] : undefined;
    if (use === undefined) continue;
    reached.push(id);
    pending.push(...nestedIdsOf(use));
  }
  return reached;
};

/** The data with only the uses that its pill reaches. */
const withoutUnreached = (
  rootId: string,
  data: FunctionPillData,
): FunctionPillData => {
  const reached = new Set(reachedUses(rootId, data));
  return {
    uses: Object.fromEntries(
      Object.entries(data.uses).filter(([id]) => reached.has(id)),
    ),
  };
};

/**
 * The data of the pill of the owner's use `rootId`: the use, and every use
 * that it reaches through its parameters, read from `functions`. Undefined
 * where the owner does not declare it.
 */
export const pillDataFor = (
  rootId: string,
  functions: Readonly<Record<string, FunctionUse>>,
): FunctionPillData | undefined => {
  if (!Object.hasOwn(functions, rootId)) return undefined;
  const uses: Record<string, FunctionUseDraft> = {};
  const pending = [rootId];
  while (pending.length > 0) {
    const id = pending.shift();
    if (id === undefined || Object.hasOwn(uses, id)) continue;
    const use = Object.hasOwn(functions, id) ? functions[id] : undefined;
    if (use === undefined) continue;
    uses[id] = draftOfUse(use);
    for (const { name } of functionInputs(use)) {
      const nested = functionIdOf(name);
      if (nested !== undefined) pending.push(nested);
    }
  }
  return { uses };
};

/**
 * The entity whose values a use's subject parameter offers: the entity that
 * it was put in from, the node that it is read on, or the entity of the
 * value that its subject parameter reads now (through a nested function).
 */
export const subjectRoleOf = (
  use: FunctionUseDraft,
  data: FunctionPillData,
  seen: ReadonlySet<FunctionUseDraft> = new Set(),
): DynamicValueRole | undefined => {
  if (use.role !== undefined) return use.role;
  if (use.about !== undefined) return use.about;
  if (seen.has(use)) return undefined;
  const subject = definitionOf(use.function).parameters.find(
    (parameter) => parameter.effect === 'subject',
  );
  const value = subject === undefined ? undefined : use.parameters[subject.key];
  if (value === undefined || typeof value === 'string' || !('value' in value)) {
    return undefined;
  }
  const nested = functionIdOf(value.value);
  if (nested !== undefined) {
    const nestedUse = data.uses[nested];
    return nestedUse === undefined
      ? undefined
      : subjectRoleOf(nestedUse, data, new Set([...seen, use]));
  }
  const parsed = parseDynamicValueName(value.value);
  return parsed !== undefined && 'role' in parsed ? parsed.role : undefined;
};

/**
 * The values that the text of the owner's Label or dynamic attribute
 * `name` shows, for a codebook owner, read from the codebook. The
 * definition being edited is read as showing the pill `rootId`, which it
 * contains before the codebook does. A stage's functions are never shown by
 * a definition, whose text declares its own.
 */
const ownDefinitionReads =
  (
    owner: TextOwner,
    codebook: Readonly<Codebook> | undefined,
    rootId: string,
  ) =>
  (name: string): readonly string[] => {
    if (owner.kind !== 'codebook') return [];
    const parsed = parseDynamicValueName(name);
    const key =
      parsed?.kind === 'label' && parsed.role === owner.entity
        ? LABEL_DEFINITION_KEY
        : parsed?.kind === 'dynamicAttribute' && parsed.role === owner.entity
          ? parsed.id
          : undefined;
    if (key === undefined) return [];
    if (key === owner.definition) return [functionValueName(rootId)];
    const entityDefinition =
      owner.entity === 'ego'
        ? codebook?.ego
        : owner.type === undefined
          ? undefined
          : codebook?.[owner.entity]?.[owner.type];
    const definitions = codebookDefinitionsOf(entityDefinition);
    return Object.hasOwn(definitions, key)
      ? dynamicAttributeValueNames(definitions[key])
      : [];
  };

/**
 * Whether a value reads the pill `rootId`, so that none of the pill's
 * parameters can read it: a function that reads it, or a Label or dynamic
 * attribute of a codebook owner whose text shows it.
 */
export const readsPill =
  (
    rootId: string,
    functions: Readonly<Record<string, FunctionUse>>,
    owner: TextOwner,
    codebook: Readonly<Codebook> | undefined,
  ) =>
  (name: string): boolean =>
    valueReadsFunction(
      name,
      rootId,
      functions,
      ownDefinitionReads(owner, codebook, rootId),
    );

/**
 * The uses of the pill `rootId`, ready to store, when every use that it
 * reaches is valid and every function that one of them reads is among them;
 * otherwise undefined.
 */
export const pillUses = (
  rootId: string,
  data: FunctionPillData,
): Functions | undefined => {
  const reached = reachedUses(rootId, data);
  if (!reached.includes(rootId)) return undefined;
  const uses: Functions = {};
  for (const id of reached) {
    const draft = data.uses[id];
    const use = draft === undefined ? undefined : storedUseOf(draft);
    if (use === undefined || draft === undefined) return undefined;
    if (nestedIdsOf(draft).some((nested) => !reached.includes(nested))) {
      return undefined;
    }
    uses[id] = use;
  }
  return uses;
};

/**
 * A new use of `kind`, read on the entity `role` (its `about`, or the entity
 * whose values its subject parameter offers), with the initial values of its
 * parameters. A node type to count is chosen already where the codebook has
 * only one.
 */
const newUseDraft = (
  kind: FunctionKind,
  role: DynamicValueRole | undefined,
  nodeTypes: readonly string[],
): FunctionUseDraft => {
  const definition = definitionOf(kind);
  const about = definition.about ? asNodeRole(role) : undefined;
  const parameters: Record<string, FunctionParameterDraft> = {};
  for (const parameter of definition.parameters) {
    if (parameter.literals.includes('nodeType')) {
      const [only, ...others] = nodeTypes;
      if (only !== undefined && others.length === 0) {
        parameters[parameter.key] = only;
      }
      continue;
    }
    if (parameter.initial !== undefined) {
      parameters[parameter.key] = parameter.initial;
    }
  }
  return {
    function: kind,
    ...(about !== undefined && { about }),
    ...(!definition.about && role !== undefined && { role }),
    parameters,
  };
};

/** The data of a new pill for a use of `kind` (`newUseDraft`), and its id. */
export const newPill = (
  kind: FunctionKind,
  role: DynamicValueRole | undefined,
  nodeTypes: readonly string[],
): Readonly<{ id: string; data: FunctionPillData }> => {
  const id = createFunctionId();
  return { id, data: { uses: { [id]: newUseDraft(kind, role, nodeTypes) } } };
};

// ---------------------------------------------------------------------------
// Slots: where each parameter is written
// ---------------------------------------------------------------------------

/** The key of the slot of the parameter `key` of the use `useId`. */
export const slotKeyOf = (useId: string, key: string): string =>
  `${useId}:${key}`;

/** The use and the parameter of a slot. */
export const parseSlotKey = (
  slotKey: string,
): Readonly<{ useId: string; key: string }> => {
  const at = slotKey.lastIndexOf(':');
  return { useId: slotKey.slice(0, at), key: slotKey.slice(at + 1) };
};

/** A literal that a parameter is written as. */
type LiteralKind = 'text' | 'pattern' | 'number';

const typedLiterals = (
  parameter: FunctionParameterDefinition,
): readonly LiteralKind[] =>
  parameter.literals.flatMap((literal): LiteralKind[] =>
    literal === 'nodeType' ? [] : [literal],
  );

/** The literal that a value is, if it is one. */
const literalOf = (
  value: FunctionParameterDraft | undefined,
): LiteralKind | undefined => {
  if (value === undefined || typeof value === 'string') return undefined;
  if ('text' in value) return 'text';
  if ('pattern' in value) return 'pattern';
  if ('number' in value) return 'number';
  return undefined;
};

/**
 * What a slot is: an input for a literal of the kind it is written as, a
 * chip for a value or a node type, or a nested function.
 */
export type SlotShape =
  | Readonly<{ kind: 'literal'; literal: LiteralKind; text: string }>
  | Readonly<{ kind: 'value'; name: string | undefined }>
  | Readonly<{ kind: 'nested'; id: string }>
  | Readonly<{ kind: 'nodeType'; type: string | undefined }>;

export const slotShapeOf = (
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
  data: FunctionPillData,
): SlotShape => {
  if (parameter.literals.includes('nodeType')) {
    return {
      kind: 'nodeType',
      type: typeof value === 'string' && value !== '' ? value : undefined,
    };
  }
  if (value !== undefined && typeof value !== 'string' && 'value' in value) {
    const nested = functionIdOf(value.value);
    if (nested !== undefined && Object.hasOwn(data.uses, nested)) {
      return { kind: 'nested', id: nested };
    }
    return { kind: 'value', name: value.value };
  }
  const literal = literalOf(value) ?? typedLiterals(parameter)[0];
  if (literal === undefined) return { kind: 'value', name: undefined };
  if (value === undefined || typeof value === 'string') {
    return { kind: 'literal', literal, text: '' };
  }
  const text =
    'text' in value
      ? value.text
      : 'pattern' in value
        ? value.pattern
        : 'number' in value
          ? String(value.number)
          : '';
  return { kind: 'literal', literal, text };
};

/** Why a parameter's value is refused, as the editor names it. */
export type ParameterProblemCode =
  | 'searchRequired'
  | 'searchHasSpaces'
  | 'searchTooLong'
  | 'patternRequired'
  | 'patternInvalid'
  | 'patternTooLong'
  | 'countInvalid'
  | 'valueRequired'
  | 'nodeTypeRequired';

export type ParameterProblem = Readonly<{
  code: ParameterProblemCode;
  limits?: FunctionParameterDefinition['limits'];
}>;

/** Why a parameter's draft value is refused, or undefined when it is not. */
export const parameterProblemOf = (
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
): ParameterProblem | undefined => {
  const { limits } = parameter;
  if (parameter.literals.includes('nodeType')) {
    return typeof value === 'string' && value !== ''
      ? undefined
      : { code: 'nodeTypeRequired' };
  }
  if (value === undefined || typeof value === 'string') {
    const first = typedLiterals(parameter)[0];
    if (first === 'number') return { code: 'countInvalid', limits };
    if (first === 'text') return { code: 'searchRequired' };
    if (first === 'pattern') return { code: 'patternRequired' };
    return { code: 'valueRequired' };
  }
  const problem = functionParameterProblem(parameter, value);
  if (problem === undefined) return undefined;
  if ('pattern' in value) {
    if (problem.code === 'required') return { code: 'patternRequired' };
    if (problem.code === 'tooLong') return { code: 'patternTooLong', limits };
    return { code: 'patternInvalid' };
  }
  if ('number' in value) return { code: 'countInvalid', limits };
  if ('value' in value) return { code: 'valueRequired' };
  if (problem.code === 'spaces') return { code: 'searchHasSpaces' };
  if (problem.code === 'tooLong') return { code: 'searchTooLong', limits };
  return { code: 'searchRequired' };
};

const parameterProblemMessages = defineMessages({
  searchRequired: {
    id: 'protocolBuilder.functions.searchRequired',
    defaultMessage: 'Enter the text to look for.',
    description:
      'Shown under the text that the function Find attribute looks for, while it is empty.',
  },
  searchHasSpaces: {
    id: 'protocolBuilder.functions.searchHasSpaces',
    defaultMessage: 'The text cannot start or end with a space.',
    description:
      'Shown under the text that the function Find attribute looks for, when the text starts or ends with a space.',
  },
  searchTooLong: {
    id: 'protocolBuilder.functions.searchTooLong',
    defaultMessage:
      'The text can be at most {maxLength, plural, one {# character} other {# characters}} long.',
    description:
      'Shown under the text that the function Find attribute looks for, when the text is longer than the protocol allows. maxLength is the largest number of characters allowed, such as 100.',
  },
  patternRequired: {
    id: 'protocolBuilder.functions.patternRequired',
    defaultMessage: 'Enter a regular expression.',
    description:
      'Shown under the regular expression that the function Find attribute looks for, while it is empty. A regular expression is a pattern of text written in a standard notation.',
  },
  patternInvalid: {
    id: 'protocolBuilder.functions.patternInvalid',
    defaultMessage: 'This regular expression is not valid.',
    description:
      'Shown under the regular expression that the function Find attribute looks for, when it is not written correctly.',
  },
  patternTooLong: {
    id: 'protocolBuilder.functions.patternTooLong',
    defaultMessage:
      'The regular expression can be at most {maxLength, plural, one {# character} other {# characters}} long.',
    description:
      'Shown under the regular expression that the function Find attribute looks for, when it is longer than the protocol allows. maxLength is the largest number of characters allowed, such as 100.',
  },
  countInvalid: {
    id: 'protocolBuilder.functions.countInvalid',
    defaultMessage: 'Enter a whole number from {min} to {max}.',
    description:
      'Shown under the field for the number of letters that the function First letters keeps, when what is entered is not a whole number in the range that the protocol allows. min and max are the smallest and largest numbers allowed, such as 1 and 100.',
  },
  valueRequired: {
    id: 'protocolBuilder.functions.valueRequired',
    defaultMessage: 'Choose an attribute.',
    description:
      'Shown under the attribute parameter of the functions First letters and Initials while no attribute is chosen.',
  },
  nodeTypeRequired: {
    id: 'protocolBuilder.functions.nodeTypeRequired',
    defaultMessage: 'Choose a node type.',
    description:
      'Shown under the node type parameter of the function Number of nodes while no node type is chosen.',
  },
});

const problemValues = (limits: ParameterProblem['limits']) => ({
  maxLength: limits?.maxLength ?? 0,
  min: limits?.min ?? 0,
  max: limits?.max ?? 0,
});

/** A parameter's problem, in the language of the interface. */
export const parameterProblemText = (
  intl: IntlShape,
  { code, limits }: ParameterProblem,
): string =>
  intl.formatMessage(parameterProblemMessages[code], problemValues(limits));

/** Why a pill would be removed or put back, as a screen reader says it. */
const PROBLEM_REASONS: Readonly<Record<ParameterProblemCode, string>> = {
  searchRequired: 'it needs some text to look for',
  searchHasSpaces: 'the text that it looks for starts or ends with a space',
  searchTooLong: 'the text that it looks for is too long',
  patternRequired: 'it needs a regular expression',
  patternInvalid: 'the regular expression is not valid',
  patternTooLong: 'the regular expression is too long',
  countInvalid: 'the number of letters must be a whole number from 1 to 100',
  valueRequired: 'it needs an attribute',
  nodeTypeRequired: 'it needs a node type',
};

/** The first problem of the uses that the pill `rootId` reaches. */
const firstProblemOf = (
  rootId: string,
  data: FunctionPillData,
): ParameterProblem | undefined => {
  for (const id of reachedUses(rootId, data)) {
    const use = data.uses[id];
    if (use === undefined) continue;
    for (const parameter of definitionOf(use.function).parameters) {
      const problem = parameterProblemOf(
        parameter,
        use.parameters[parameter.key],
      );
      if (problem !== undefined) return problem;
    }
  }
  return undefined;
};

/**
 * The first problem of the uses that the pill `rootId` reaches, encoded for a
 * form field to show (`createMessageError`), or undefined when there is none.
 */
export const pillProblemError = (
  rootId: string,
  data: FunctionPillData,
): string | undefined => {
  const problem = firstProblemOf(rootId, data);
  return problem === undefined
    ? undefined
    : createMessageError(
        parameterProblemMessages[problem.code],
        problemValues(problem.limits),
      );
};

/**
 * What happens to the pill `rootId` as it is left: it stays when its uses
 * are valid; otherwise it is taken back when the owner has no valid use for
 * it (it has just been put in), or put back to the owner's use. The
 * announcement is plain English, as everything that only a screen reader
 * reads is.
 */
export const pillLeaving = (
  rootId: string,
  data: FunctionPillData,
  stored: Readonly<Record<string, FunctionUse>>,
): InlineValueLeaving => {
  if (pillUses(rootId, data) !== undefined) return { outcome: 'keep' };
  const use = data.uses[rootId];
  const name =
    use === undefined ? 'The function' : definitionOf(use.function).name;
  const problem = firstProblemOf(rootId, data);
  const reason =
    problem === undefined
      ? 'its parameters are not complete'
      : PROBLEM_REASONS[problem.code];
  const before = pillDataFor(rootId, stored);
  if (before === undefined || pillUses(rootId, before) === undefined) {
    return {
      outcome: 'takeBack',
      announcement: `${name} was removed, because ${reason}.`,
    };
  }
  return {
    outcome: 'revert',
    data: before,
    announcement: `${name} was put back to its last parameters, because ${reason}.`,
  };
};

/** The data with the parameter `key` of the use `useId` set to `value`. */
const withParameter = (
  data: FunctionPillData,
  useId: string,
  key: string,
  value: FunctionParameterDraft | undefined,
): FunctionPillData => {
  const use = data.uses[useId];
  if (use === undefined) return data;
  const parameters: Record<string, FunctionParameterDraft> = {};
  for (const [each, given] of Object.entries(use.parameters)) {
    if (each !== key && given !== undefined) parameters[each] = given;
  }
  if (value !== undefined) parameters[key] = value;
  return { uses: { ...data.uses, [useId]: { ...use, parameters } } };
};

const parameterOf = (
  data: FunctionPillData,
  slotKey: string,
):
  | Readonly<{
      useId: string;
      use: FunctionUseDraft;
      parameter: FunctionParameterDefinition;
      value: FunctionParameterDraft | undefined;
    }>
  | undefined => {
  const { useId, key } = parseSlotKey(slotKey);
  const use = Object.hasOwn(data.uses, useId) ? data.uses[useId] : undefined;
  if (use === undefined) return undefined;
  const parameter = definitionOf(use.function).parameters.find(
    (each) => each.key === key,
  );
  if (parameter === undefined) return undefined;
  return { useId, use, parameter, value: use.parameters[key] };
};

/**
 * The data after `text` is typed into a slot: the literal that the slot is
 * written as, with what was typed. A number keeps only its digits; with none
 * left, the slot is empty.
 */
export const typedIntoSlot = (
  rootId: string,
  data: FunctionPillData,
  slotKey: string,
  text: string,
): FunctionPillData => {
  const found = parameterOf(data, slotKey);
  if (found === undefined) return data;
  const { useId, parameter, value } = found;
  const literal = literalOf(value) ?? typedLiterals(parameter)[0];
  if (literal === undefined) return data;
  let next: FunctionParameterDraft | undefined;
  if (literal === 'number') {
    const digits = text.replace(/\D/gu, '');
    next = digits === '' ? undefined : { number: Number(digits) };
  } else {
    next = literal === 'text' ? { text } : { pattern: text };
  }
  return withoutUnreached(
    rootId,
    withParameter(data, useId, parameter.key, next),
  );
};

/**
 * The data after a slot is cleared: a slot that takes a literal becomes an
 * empty one of its first kind; any other becomes empty. A function that it
 * contained goes with it.
 */
export const clearedSlot = (
  rootId: string,
  data: FunctionPillData,
  slotKey: string,
): FunctionPillData => {
  const found = parameterOf(data, slotKey);
  if (found === undefined) return data;
  const literal = typedLiterals(found.parameter)[0];
  const next: FunctionParameterDraft | undefined =
    literal === 'text'
      ? { text: '' }
      : literal === 'pattern'
        ? { pattern: '' }
        : undefined;
  return withoutUnreached(
    rootId,
    withParameter(data, found.useId, found.parameter.key, next),
  );
};

/** What can be chosen in a slot's menu (`FunctionParameterMenu`). */
export type SlotChoice =
  | Readonly<{ kind: 'literal'; literal: LiteralKind }>
  | Readonly<{ kind: 'value'; name: string }>
  | Readonly<{
      kind: 'function';
      function: FunctionKind;
      role: DynamicValueRole | undefined;
    }>
  | Readonly<{ kind: 'nodeType'; type: string }>;

/**
 * The data after `choice` is made in a slot, and the slot that takes the
 * keyboard next: a new function's first slot, or this one.
 * - A literal keeps what was typed, written as the other kind.
 * - A function is a new use, nested in this pill, with its initial values.
 */
export const chosenInSlot = (
  rootId: string,
  data: FunctionPillData,
  slotKey: string,
  choice: SlotChoice,
  nodeTypes: readonly string[],
): Readonly<{ data: FunctionPillData; focus: string }> => {
  const found = parameterOf(data, slotKey);
  if (found === undefined) return { data, focus: slotKey };
  const { useId, parameter, value } = found;
  const set = (next: FunctionParameterDraft | undefined, into = data) =>
    withoutUnreached(rootId, withParameter(into, useId, parameter.key, next));
  switch (choice.kind) {
    case 'literal': {
      const shape = slotShapeOf(parameter, value, data);
      const text = shape.kind === 'literal' ? shape.text : '';
      if (choice.literal === 'number') {
        const digits = text.replace(/\D/gu, '');
        return {
          data: set(digits === '' ? undefined : { number: Number(digits) }),
          focus: slotKey,
        };
      }
      return {
        data: set(choice.literal === 'text' ? { text } : { pattern: text }),
        focus: slotKey,
      };
    }
    case 'value':
      return { data: set({ value: choice.name }), focus: slotKey };
    case 'nodeType':
      return { data: set(choice.type), focus: slotKey };
    case 'function':
    default: {
      const { id, data: nested } = newPill(
        choice.function,
        choice.role,
        nodeTypes,
      );
      const withNested: FunctionPillData = {
        uses: { ...data.uses, ...nested.uses },
      };
      const next = set({ value: functionValueName(id) }, withNested);
      const first = definitionOf(choice.function).parameters[0];
      return {
        data: next,
        focus: first === undefined ? slotKey : slotKeyOf(id, first.key),
      };
    }
  }
};

/**
 * A pasted pill, as it arrives in the owner `stored`: a use that the owner
 * declares is the same use, with the owner's parameters; a valid use that
 * it does not declare becomes a new use (and so does each use nested in
 * it), with the same parameters; anything else arrives as it is, and is
 * reported as a function that no longer exists.
 */
export const pastedPill = (
  name: string,
  value: unknown,
  stored: Readonly<Record<string, FunctionUse>>,
): Readonly<{ id: string; data: unknown }> => {
  const rootId = functionIdOf(name);
  if (rootId === undefined) return { id: name, data: value };
  const owned = pillDataFor(rootId, stored);
  if (owned !== undefined) return { id: name, data: owned };
  const data = functionPillDataOf(value);
  if (data === undefined || pillUses(rootId, data) === undefined) {
    return { id: name, data: value };
  }
  const renamed = new Map(
    reachedUses(rootId, data).map((id) => [id, createFunctionId()]),
  );
  const rename = (draftValue: FunctionParameterDraft | undefined) => {
    if (
      draftValue === undefined ||
      typeof draftValue === 'string' ||
      !('value' in draftValue)
    ) {
      return draftValue;
    }
    const nested = functionIdOf(draftValue.value);
    const next = nested === undefined ? undefined : renamed.get(nested);
    return next === undefined ? draftValue : { value: functionValueName(next) };
  };
  const uses: Record<string, FunctionUseDraft> = {};
  for (const [from, to] of renamed) {
    const use = data.uses[from];
    if (use === undefined) continue;
    uses[to] = {
      ...use,
      parameters: Object.fromEntries(
        Object.entries(use.parameters).map(([key, given]) => [
          key,
          rename(given),
        ]),
      ),
    };
  }
  const newRoot = renamed.get(rootId) ?? rootId;
  return { id: functionValueName(newRoot), data: { uses } };
};

// ---------------------------------------------------------------------------
// Drawing a pill's slots
// ---------------------------------------------------------------------------

/** A DOM specification, as fresco-ui draws a chip's value with it. */
export type SlotSpec = NonNullable<
  Extract<InlineValueSlotEntry, { kind: 'chip' }>['display']
>;

/** What a pill's slots are drawn with. */
export type PillDrawing = Readonly<{
  intl: IntlShape;
  names: FunctionValueNames;
  /** How a chosen value is drawn in its chip. */
  valueSpec: (name: string) => SlotSpec;
  /** How a node type is drawn in its chip. */
  nodeTypeSpec: (type: string) => SlotSpec;
  /** The frame of a nested function's pill, with a content hole. */
  nestedFrame: () => SlotSpec;
  /** A function read on one of two nodes: its words, said of that node. */
  ofEntity: (role: DynamicValueRole, text: string) => string;
  /** Said while a slot has focus, such as that parameters are shared. */
  note?: string;
}>;

const PREFIX_MARK = '';

/** The words of a function's pill and the places of its slots. */
const partsOfUse = (
  useId: string,
  data: FunctionPillData,
  drawing: PillDrawing,
): InlineValuePart[] => {
  const use = data.uses[useId];
  if (use === undefined) return [];
  const { parameters } = definitionOf(use.function);
  // The words that join the parameters are chosen by what each slot shows,
  // as in the pill that cannot be edited (`functionUseText`).
  const parts: InlineValuePart[] = functionPieces(
    drawing.intl,
    use.function,
    functionUseWords(drawing.intl, use, drawing.names),
  ).map((piece) => {
    if (typeof piece === 'string') return piece;
    const parameter = parameters[piece];
    return parameter === undefined
      ? ''
      : { slot: slotKeyOf(useId, parameter.key) };
  });
  if (use.about === undefined) return parts;
  // On one of two nodes, the words say which, round the whole function.
  const [before = '', after = ''] = drawing
    .ofEntity(use.about, PREFIX_MARK)
    .split(PREFIX_MARK);
  return [before, ...parts, after].filter((part) => part !== '');
};

/** The parts of the pill `rootId` (`RichTextInlineValueSlots.parts`). */
export const pillParts = (
  rootId: string,
  data: FunctionPillData,
  drawing: PillDrawing,
): readonly InlineValuePart[] => partsOfUse(rootId, data, drawing);

/** Plain English: the slot's parameter, its function, and those it is in. */
const slotLabelOf = (
  parameter: FunctionParameterDefinition,
  use: FunctionUseDraft,
  within: readonly string[],
): string =>
  [
    `${parameter.label}, ${definitionOf(use.function).name}`,
    ...within.map((outer) => `in ${outer}`),
  ].join(', ');

/** Every slot of the pill `rootId`, nested ones too, in order. */
export const pillSlots = (
  rootId: string,
  data: FunctionPillData,
  drawing: PillDrawing,
): readonly InlineValueSlot[] => {
  const slots: InlineValueSlot[] = [];
  const { intl, names } = drawing;
  const visit = (
    useId: string,
    within: readonly string[],
    seen: Set<string>,
  ) => {
    if (seen.has(useId)) return;
    seen.add(useId);
    const use = data.uses[useId];
    if (use === undefined) return;
    const definition = definitionOf(use.function);
    for (const parameter of definition.parameters) {
      const value = use.parameters[parameter.key];
      const shape = slotShapeOf(parameter, value, data);
      const key = slotKeyOf(useId, parameter.key);
      const label = slotLabelOf(parameter, use, within);
      const problem = parameterProblemOf(parameter, value);
      const placeholderMessage = functionParameterMessages(
        use.function,
        parameter.key,
      )?.placeholder;
      const placeholder =
        placeholderMessage === undefined
          ? ''
          : intl.formatMessage(placeholderMessage);
      const menu =
        parameter.values !== undefined ||
        typedLiterals(parameter).length > 1 ||
        parameter.literals.includes('nodeType');
      const common = {
        key,
        menu,
        menuLabel: `Choose a value for ${parameter.label}, ${definition.name}`,
        ...(drawing.note !== undefined && { note: drawing.note }),
      };
      const problemText =
        problem === undefined ? undefined : parameterProblemText(intl, problem);
      switch (shape.kind) {
        case 'literal':
          slots.push({
            ...common,
            label,
            ...(problemText !== undefined && { problem: problemText }),
            entry: {
              kind: 'text',
              value: shape.text,
              placeholder,
              ...(shape.literal === 'number' && { inputMode: 'numeric' }),
              ...(shape.literal === 'pattern' && { prefix: '/', suffix: '/' }),
              ...(parameter.limits?.maxLength !== undefined && {
                maxLength: parameter.limits.maxLength,
              }),
            },
          });
          break;
        case 'nested': {
          const nested = data.uses[shape.id];
          slots.push({
            ...common,
            label,
            entry: {
              kind: 'nested',
              frame: drawing.nestedFrame(),
              parts: partsOfUse(shape.id, data, drawing),
            },
          });
          if (nested !== undefined) {
            visit(
              shape.id,
              [`${parameter.label}, ${definition.name}`, ...within],
              seen,
            );
          }
          break;
        }
        case 'nodeType':
        case 'value':
        default: {
          const chosen = shape.kind === 'nodeType' ? shape.type : shape.name;
          const valueText =
            chosen === undefined
              ? undefined
              : parameterValueText(
                  intl,
                  shape.kind === 'nodeType' ? chosen : { value: chosen },
                  names,
                );
          slots.push({
            ...common,
            label:
              valueText === undefined
                ? `${label}. Press Enter or Alt+Down Arrow to choose it.`
                : `${label}: ${valueText}. Press Enter or Alt+Down Arrow to change it, or Delete to clear it.`,
            ...(problemText !== undefined && { problem: problemText }),
            entry: {
              kind: 'chip',
              display:
                chosen === undefined
                  ? null
                  : shape.kind === 'nodeType'
                    ? drawing.nodeTypeSpec(chosen)
                    : drawing.valueSpec(chosen),
              placeholder,
            },
          });
        }
      }
    }
  };
  visit(rootId, [], new Set());
  return slots;
};

/**
 * The pill `rootId` in words, as one that cannot be edited shows it
 * (`functionUseText`): a nested function by its own words.
 */
export const pillText = (
  rootId: string,
  data: FunctionPillData,
  names: FunctionValueNames,
  ofEntity: (role: DynamicValueRole, text: string) => string,
  textOf: (use: FunctionUseDraft, names: FunctionValueNames) => string,
): string => {
  const seen = new Set<string>();
  const wordsOf = (id: string): string => {
    const use = data.uses[id];
    if (use === undefined || seen.has(id)) return '';
    seen.add(id);
    const text = textOf(use, {
      ...names,
      valueName: (name) => {
        const nested = functionIdOf(name);
        return nested !== undefined && Object.hasOwn(data.uses, nested)
          ? wordsOf(nested)
          : names.valueName(name);
      },
    });
    return use.about === undefined ? text : ofEntity(use.about, text);
  };
  return wordsOf(rootId);
};
