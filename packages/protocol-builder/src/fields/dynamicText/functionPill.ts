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
  createFunctionId,
  definitionMayRead,
  type DefinitionOwner,
  type DefinitionRef,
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
  parseDynamicValueName,
  valueReadsFunction,
} from '@codaco/protocol-validation';
import { isRecord } from '@codaco/shared-consts';

import type { TextOwner } from './editorEnvironment.ts';
import {
  type FunctionValueNames,
  functionParameterMessages,
  functionPieces,
  functionReading,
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

/**
 * A parameter's value while it is written: a stored value, a node type's key,
 * or a number as far as it is typed, where that is not yet how the number is
 * written (`-`, `1.`, `1.50`).
 */
export type FunctionParameterDraft =
  | FunctionParameterValue
  | Readonly<{ numberText: string }>
  | string;

/** A parameter's value, or, for a parameter that is a list, its values. */
type ParameterDrafts =
  | FunctionParameterDraft
  | readonly FunctionParameterDraft[];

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
  parameters: Readonly<Partial<Record<string, ParameterDrafts>>>;
}>;

/**
 * The data of a function's pill: its own use, by the pill's function id,
 * and every use nested in its parameters, by theirs.
 */
export type FunctionPillData = Readonly<{
  uses: Readonly<Record<string, FunctionUseDraft>>;
}>;

/**
 * A value with the uses of functions that it reads, if it is the result of
 * one: what a parameter, or the value of a dynamic attribute, is while it is
 * chosen.
 */
export type ValueDraft = FunctionPillData &
  Readonly<{ value: FunctionParameterDraft | undefined }>;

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
  if (typeof value.numberText === 'string') {
    return { numberText: value.numberText };
  }
  if (typeof value.date === 'string') return { date: value.date };
  if (typeof value.value === 'string') return { value: value.value };
  return undefined;
};

/** A literal that a parameter is written as. */
export type LiteralKind = Exclude<
  FunctionParameterDefinition['literals'][number],
  'nodeType'
>;

/** The literals that a parameter can be typed as. */
export const typedLiterals = (
  parameter: FunctionParameterDefinition,
): readonly LiteralKind[] =>
  parameter.literals.flatMap((literal): LiteralKind[] =>
    literal === 'nodeType' ? [] : [literal],
  );

/**
 * An empty value of a parameter, which keeps its place in a list: an empty
 * literal of its first kind, or no value chosen.
 */
const emptyDraftOf = (
  parameter: FunctionParameterDefinition,
): FunctionParameterDraft => {
  switch (typedLiterals(parameter)[0]) {
    case 'text':
      return { text: '' };
    case 'pattern':
      return { pattern: '' };
    case 'number':
      return { numberText: '' };
    case 'date':
      return { date: '' };
    case undefined:
    default:
      return { value: '' };
  }
};

const isDraftList = (
  value: ParameterDrafts | undefined,
): value is readonly FunctionParameterDraft[] => Array.isArray(value);

/**
 * The values of a parameter of a use, each as its own field and its own slot:
 * the one value of an ordinary parameter, which may be missing, or those of a
 * list, of which there are always at least as many as the function needs.
 */
export const parameterValuesOf = (
  use: Pick<FunctionUseDraft, 'parameters'>,
  parameter: FunctionParameterDefinition,
): readonly (FunctionParameterDraft | undefined)[] => {
  if (parameter.repeated === undefined) {
    return [parameterValueOf(use, parameter.key)];
  }
  const given = Object.hasOwn(use.parameters, parameter.key)
    ? use.parameters[parameter.key]
    : undefined;
  const values = isDraftList(given)
    ? given
    : given === undefined
      ? []
      : [given];
  return Array.from(
    { length: Math.max(values.length, parameter.repeated.min) },
    (_, index) => values[index] ?? emptyDraftOf(parameter),
  );
};

/** The value of the parameter `key` of a use, where it is not a list. */
export const parameterValueOf = (
  use: Pick<FunctionUseDraft, 'parameters'>,
  key: string,
): FunctionParameterDraft | undefined => {
  const given = Object.hasOwn(use.parameters, key)
    ? use.parameters[key]
    : undefined;
  return isDraftList(given) ? undefined : given;
};

/** Every value that a use's parameters have, those of a list one by one. */
const draftsIn = (draft: FunctionUseDraft): FunctionParameterDraft[] =>
  Object.values(draft.parameters).flatMap((given) =>
    given === undefined ? [] : isDraftList(given) ? [...given] : [given],
  );

/** A parameter's stored or pasted value, read leniently. */
const asParameterDrafts = (
  parameter: FunctionParameterDefinition,
  value: unknown,
): ParameterDrafts | undefined =>
  parameter.repeated !== undefined && Array.isArray(value)
    ? value.map((each) => asParameterDraft(each) ?? emptyDraftOf(parameter))
    : asParameterDraft(value);

const asUseDraft = (value: unknown): FunctionUseDraft | undefined => {
  if (!isRecord(value) || !isFunctionKind(value.function)) return undefined;
  const about = asNodeRole(value.about);
  const role =
    asNodeRole(value.role) ?? (value.role === 'ego' ? 'ego' : undefined);
  const stored = isRecord(value.parameters) ? value.parameters : {};
  const parameters: Record<string, ParameterDrafts> = {};
  for (const parameter of definitionOf(value.function).parameters) {
    const draft = asParameterDrafts(parameter, stored[parameter.key]);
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
  const parameters: Record<string, ParameterDrafts> = {};
  for (const parameter of definitionOf(use.function).parameters) {
    const stored = Object.hasOwn(use, parameter.key)
      ? asParameterDrafts(parameter, Reflect.get(use, parameter.key))
      : undefined;
    if (stored !== undefined) parameters[parameter.key] = stored;
  }
  return {
    function: use.function,
    ...('about' in use && { about: use.about }),
    parameters,
  };
};

/**
 * What is typed for a number, as it is kept: digits, with a minus sign and one
 * decimal point where the parameter takes a number that is not whole. A comma
 * is read as the decimal point that it is on many keyboards.
 */
const numberTextOf = (
  { limits }: FunctionParameterDefinition,
  text: string,
): string => {
  if (limits?.whole === true) return text.replace(/\D/gu, '');
  const kept = text
    .replace(/[,٫]/gu, '.')
    .replace(/[−–]/gu, '-')
    .replace(/[^\d.-]/gu, '');
  const sign = kept.startsWith('-') ? '-' : '';
  const [whole = '', ...decimals] = kept.replaceAll('-', '').split('.');
  return `${sign}${whole}${decimals.length === 0 ? '' : `.${decimals.join('')}`}`;
};

/** A stored number, as it is typed: never with an exponent (`1e21`). */
const typedNumber = (value: number): string => {
  const text = String(value);
  return text.includes('e')
    ? value.toLocaleString('en-US', {
        useGrouping: false,
        maximumFractionDigits: 20,
      })
    : text;
};

/** The number that `text` is, or undefined while it is not one. */
const numberIn = (text: string): number | undefined => {
  if (!/\d/u.test(text)) return undefined;
  const value = Number(text);
  // -0 is 0.
  return Number.isFinite(value) ? value + 0 : undefined;
};

/** A number as far as it is typed; undefined where nothing of one is left. */
const numberDraftOf = (
  parameter: FunctionParameterDefinition,
  text: string,
): FunctionParameterDraft | undefined => {
  const kept = numberTextOf(parameter, text);
  if (kept === '') return undefined;
  if (parameter.limits?.whole === true) return { number: Number(kept) };
  const value = numberIn(kept);
  return value !== undefined && typedNumber(value) === kept
    ? { number: value }
    : { numberText: kept };
};

/** A value as it is stored, which a number that is still typed may not be. */
export const storedParameterValue = (
  draft: FunctionParameterDraft | undefined,
): unknown => {
  if (
    draft === undefined ||
    typeof draft === 'string' ||
    !('numberText' in draft)
  )
    return draft;
  const value = numberIn(draft.numberText);
  return value === undefined ? undefined : { number: value };
};

/** The use that a draft describes, or undefined while it is not valid. */
const storedUseOf = (draft: FunctionUseDraft): FunctionUse | undefined => {
  const parsed = FunctionUseSchema.safeParse({
    function: draft.function,
    ...(draft.about !== undefined && { about: draft.about }),
    ...Object.fromEntries(
      Object.entries(draft.parameters).map(([key, given]) => [
        key,
        given === undefined
          ? undefined
          : isDraftList(given)
            ? given.map(storedParameterValue)
            : storedParameterValue(given),
      ]),
    ),
  });
  return parsed.success ? parsed.data : undefined;
};

/** The id of the use that a parameter's value reads, if it reads one. */
export const nestedIdOf = (
  value: FunctionParameterDraft | undefined,
): string | undefined =>
  value !== undefined && typeof value !== 'string' && 'value' in value
    ? functionIdOf(value.value)
    : undefined;

/** The uses that a draft reads through its parameters, by id. */
const nestedIdsOf = (draft: FunctionUseDraft): string[] =>
  draftsIn(draft).flatMap((value) => nestedIdOf(value) ?? []);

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

/**
 * Whether the use `useId` of `data` is nested, at any depth, in a parameter
 * that determines which answer a function reads (`control`), such as the text
 * that Find attribute looks for. Nothing that it reads may be encrypted.
 */
export const isWithinControl = (
  data: FunctionPillData,
  useId: string,
): boolean =>
  Object.values(data.uses).some((use) =>
    definitionOf(use.function).parameters.some(
      (parameter) =>
        parameter.effect === 'control' &&
        parameterValuesOf(use, parameter).some((value) => {
          const nested = nestedIdOf(value);
          return (
            nested !== undefined && reachedUses(nested, data).includes(useId)
          );
        }),
    ),
  );

/** The data with only the uses that its pill reaches. */
const withoutUnreached = (
  rootId: string | undefined,
  data: FunctionPillData,
): FunctionPillData => {
  const reached = new Set(
    rootId === undefined ? [] : reachedUses(rootId, data),
  );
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
 * value that its subject parameter reads now (through a nested function). A
 * function that is not of one entity, such as Add, offers those of every
 * entity.
 */
export const subjectRoleOf = (
  use: FunctionUseDraft,
  data: FunctionPillData,
  seen: ReadonlySet<FunctionUseDraft> = new Set(),
): DynamicValueRole | undefined => {
  if (functionReading(use.function) === 'none') return undefined;
  if (use.role !== undefined) return use.role;
  if (use.about !== undefined) return use.about;
  if (seen.has(use)) return undefined;
  const subject = definitionOf(use.function).parameters.find(
    (parameter) => parameter.effect === 'subject',
  );
  const value =
    subject === undefined ? undefined : parameterValueOf(use, subject.key);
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

/** The codebook's owner that a text belongs to; undefined for a stage. */
const definitionOwnerOf = (owner: TextOwner): DefinitionOwner | undefined => {
  if (owner.kind !== 'codebook') return undefined;
  if (owner.entity === 'ego' || owner.entity === 'interview') {
    return { entity: owner.entity };
  }
  return owner.type === undefined
    ? undefined
    : { entity: owner.entity, type: owner.type };
};

/** The definition that `name` names in a text of the codebook's `owner`. */
const definitionNamed = (
  owner: DefinitionOwner,
  name: string,
): DefinitionRef | undefined => {
  const parsed = parseDynamicValueName(name);
  switch (parsed?.kind) {
    case 'function':
      return { owner, kind: 'function', id: parsed.id };
    case 'dynamicAttribute':
      return parsed.role === owner.entity
        ? { owner, kind: 'dynamicAttribute', id: parsed.id }
        : undefined;
    case 'interviewDynamicAttribute':
      return {
        owner: { entity: 'interview' },
        kind: 'dynamicAttribute',
        id: parsed.id,
      };
    // No parameter can read a Label.
    case 'label':
    case 'attribute':
    case 'condition':
    case 'contextual':
    case 'intrinsic':
    case undefined:
    default:
      return undefined;
  }
};

/**
 * Whether a value reads the pill `rootId`, so that none of the pill's
 * parameters can read it: the function itself, a function that reads it, or,
 * for a codebook owner, a dynamic attribute that does. A stage's functions are
 * never read by a definition of the codebook, which declares its own.
 */
export const readsPill =
  (
    rootId: string,
    functions: Readonly<Record<string, FunctionUse>>,
    owner: TextOwner,
    codebook: Readonly<Codebook> | undefined,
  ) =>
  (name: string): boolean => {
    if (valueReadsFunction(name, rootId, functions)) return true;
    const definitionOwner = definitionOwnerOf(owner);
    if (definitionOwner === undefined) return false;
    const read = definitionNamed(definitionOwner, name);
    return (
      read !== undefined &&
      !definitionMayRead(
        codebook ?? {},
        { owner: definitionOwner, kind: 'function', id: rootId },
        read,
      )
    );
  };

/**
 * Whether a value reads the dynamic attribute `id` of `owner`, directly or
 * through others, so that its own value cannot be that value.
 */
export const readsDynamicAttribute =
  (codebook: Readonly<Codebook>, owner: DefinitionOwner, id: string) =>
  (name: string): boolean => {
    const read = definitionNamed(owner, name);
    return (
      read !== undefined &&
      !definitionMayRead(
        codebook,
        { owner, kind: 'dynamicAttribute', id },
        read,
      )
    );
  };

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
 * only one. A list starts with as many empty values as the function needs
 * (`parameterValuesOf`).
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
    ...(functionReading(kind) === 'value' && role !== undefined && { role }),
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

/**
 * The new use `use` with the values of `before`, the use that it replaces,
 * that its own parameters accept in the same places: the numbers of Add are
 * kept for Average, and the two numbers of Subtract for Divide.
 */
const withKeptValues = (
  use: FunctionUseDraft,
  before: FunctionUseDraft,
): FunctionUseDraft => {
  const given = definitionOf(before.function).parameters.flatMap((parameter) =>
    parameterValuesOf(before, parameter).map((value) => ({ parameter, value })),
  );
  const keptAt = (
    parameter: FunctionParameterDefinition,
    place: number,
  ): FunctionParameterDraft | undefined => {
    const kept = given[place];
    if (
      kept?.value === undefined ||
      typeof kept.value === 'string' ||
      kept.parameter.values !== parameter.values ||
      kept.parameter.effect !== parameter.effect
    ) {
      return undefined;
    }
    const literal = literalOf(kept.value);
    return literal === undefined || typedLiterals(parameter).includes(literal)
      ? kept.value
      : undefined;
  };
  const parameters: Record<string, ParameterDrafts> = {};
  for (const [place, parameter] of definitionOf(
    use.function,
  ).parameters.entries()) {
    const own = use.parameters[parameter.key];
    if (parameter.repeated === undefined) {
      const value = keptAt(parameter, place) ?? own;
      if (value !== undefined) parameters[parameter.key] = value;
      continue;
    }
    parameters[parameter.key] = Array.from(
      {
        length: Math.max(given.length - place, parameter.repeated.min),
      },
      (_, index) => keptAt(parameter, place + index) ?? emptyDraftOf(parameter),
    );
  }
  return { ...use, parameters };
};

/**
 * What has been chosen or typed in the use `rootId` and the uses nested in its
 * parameters, each as text: not what is empty, nor what the function started
 * with.
 */
const valuesSetIn = (rootId: string, data: FunctionPillData): string[] =>
  reachedUses(rootId, data).flatMap((id) => {
    const use = data.uses[id];
    if (use === undefined) return [];
    return definitionOf(use.function).parameters.flatMap((parameter) =>
      parameterValuesOf(use, parameter).flatMap((value) => {
        if (
          value === undefined ||
          value === '' ||
          nestedIdOf(value) !== undefined
        ) {
          return [];
        }
        if (typeof value === 'string') return [value];
        const written = JSON.stringify(value);
        return Object.values(value).includes('') ||
          written === JSON.stringify(parameter.initial)
          ? []
          : [written];
      }),
    );
  });

/**
 * Whether `after` lacks something that was set in the parameters of the
 * function that `before` is, at any depth, so that the change asks first.
 */
export const losesValues = (before: ValueDraft, after: ValueDraft): boolean => {
  const rootId = nestedIdOf(before.value);
  if (rootId === undefined) return false;
  const nextId = nestedIdOf(after.value);
  const kept = nextId === undefined ? [] : valuesSetIn(nextId, after);
  return valuesSetIn(rootId, before).some((value) => {
    const at = kept.indexOf(value);
    if (at === -1) return true;
    kept.splice(at, 1);
    return false;
  });
};

// ---------------------------------------------------------------------------
// Slots: where each parameter is written
// ---------------------------------------------------------------------------

/**
 * The key of the slot of the parameter `key` of the use `useId`, and, for a
 * parameter that is a list, of its value at `index`.
 */
export const slotKeyOf = (
  useId: string,
  key: string,
  index?: number,
): string =>
  index === undefined ? `${useId}:${key}` : `${useId}:${key}:${index}`;

/** The key of a parameter's value at `index`, a list's or its only one. */
const slotKeyAt = (
  useId: string,
  parameter: FunctionParameterDefinition,
  index: number,
): string =>
  slotKeyOf(
    useId,
    parameter.key,
    parameter.repeated === undefined ? undefined : index,
  );

/** The use, the parameter, and the place in its list, of a slot. */
const parseSlotKey = (
  slotKey: string,
): Readonly<{ useId: string; key: string; index: number }> => {
  const [useId = '', key = '', index = '0'] = slotKey.split(':');
  return { useId, key, index: Number(index) };
};

/** The literal that a value is, if it is one. */
export const literalOf = (
  value: FunctionParameterDraft | undefined,
): LiteralKind | undefined => {
  if (value === undefined || typeof value === 'string') return undefined;
  if ('text' in value) return 'text';
  if ('pattern' in value) return 'pattern';
  if ('number' in value || 'numberText' in value) return 'number';
  if ('date' in value) return 'date';
  return undefined;
};

/** What a literal shows where it is typed. */
const literalText = (value: FunctionParameterDraft | undefined): string => {
  if (value === undefined || typeof value === 'string') return '';
  if ('text' in value) return value.text;
  if ('pattern' in value) return value.pattern;
  if ('number' in value) return typedNumber(value.number);
  if ('numberText' in value) return value.numberText;
  if ('date' in value) return value.date;
  return '';
};

/** What a slot of a kind contains once `text` is typed into it. */
const typedDraft = (
  parameter: FunctionParameterDefinition,
  literal: LiteralKind,
  text: string,
): FunctionParameterDraft | undefined => {
  switch (literal) {
    case 'number':
      return numberDraftOf(parameter, text);
    case 'pattern':
      return { pattern: text };
    case 'date':
      return { date: text.trim() };
    case 'text':
    default:
      return { text };
  }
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
    return {
      kind: 'value',
      name: value.value === '' ? undefined : value.value,
    };
  }
  const literal = literalOf(value) ?? typedLiterals(parameter)[0];
  return literal === undefined
    ? { kind: 'value', name: undefined }
    : { kind: 'literal', literal, text: literalText(value) };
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
  | 'numberRequired'
  | 'numberZero'
  | 'dateRequired'
  | 'dateInvalid'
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
    if (first === 'number') {
      return limits?.whole === true
        ? { code: 'countInvalid', limits }
        : { code: 'numberRequired' };
    }
    if (first === 'date') return { code: 'dateRequired' };
    if (first === 'text') return { code: 'searchRequired' };
    if (first === 'pattern') return { code: 'patternRequired' };
    return { code: 'valueRequired' };
  }
  if ('numberText' in value) {
    const typed = numberIn(value.numberText);
    return typed === undefined
      ? { code: 'numberRequired' }
      : parameterProblemOf(parameter, { number: typed });
  }
  const problem = functionParameterProblem(parameter, value);
  if (problem === undefined) return undefined;
  if ('pattern' in value) {
    if (problem.code === 'required') return { code: 'patternRequired' };
    if (problem.code === 'tooLong') return { code: 'patternTooLong', limits };
    return { code: 'patternInvalid' };
  }
  if ('number' in value) {
    if (problem.code === 'zero') return { code: 'numberZero' };
    return limits?.whole === true
      ? { code: 'countInvalid', limits }
      : { code: 'numberRequired' };
  }
  if ('date' in value) {
    return {
      code: problem.code === 'required' ? 'dateRequired' : 'dateInvalid',
    };
  }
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
  numberRequired: {
    id: 'protocolBuilder.functions.numberRequired',
    defaultMessage: 'Enter a number or choose a value.',
    description:
      'Shown under a number that a function such as Add, Subtract or Divide calculates with, while it is empty or is not a number yet. The researcher can type a number, or choose a value that is a number: an attribute, a dynamic attribute or another function.',
  },
  numberZero: {
    id: 'protocolBuilder.functions.numberZero',
    defaultMessage: 'A number cannot be divided by 0.',
    description:
      'Shown under the number that the function Divide divides by, when it is 0.',
  },
  dateRequired: {
    id: 'protocolBuilder.functions.dateRequired',
    defaultMessage: 'Enter a date or choose a value.',
    description:
      'Shown under the date from which the function Years since counts, while it is empty. The researcher can type a date, or choose a value that is a date: an attribute, a dynamic attribute or another function.',
  },
  dateInvalid: {
    id: 'protocolBuilder.functions.dateInvalid',
    defaultMessage:
      'Enter a date that exists, as year-month-day, such as 1990-12-31.',
    description:
      'Shown under the date from which the function Years since counts, when what is typed is not a date of the calendar written with four digits for the year, two for the month and two for the day. Keep the example date as it is.',
  },
  valueRequired: {
    id: 'protocolBuilder.functions.valueRequired',
    defaultMessage: 'Choose a value.',
    description:
      'Shown under the text parameter of the functions First letters and Initials while no value is chosen. The value can be an attribute, a dynamic attribute or another function.',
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

/** A parameter's problem, encoded for a form field to show. */
export const parameterProblemError = ({
  code,
  limits,
}: ParameterProblem): string =>
  createMessageError(parameterProblemMessages[code], problemValues(limits));

/** Why a pill would be removed or put back, as a screen reader says it. */
const PROBLEM_REASONS: Readonly<Record<ParameterProblemCode, string>> = {
  searchRequired: 'it needs some text to look for',
  searchHasSpaces: 'the text that it looks for starts or ends with a space',
  searchTooLong: 'the text that it looks for is too long',
  patternRequired: 'it needs a regular expression',
  patternInvalid: 'the regular expression is not valid',
  patternTooLong: 'the regular expression is too long',
  countInvalid: 'the number of letters must be a whole number from 1 to 100',
  numberRequired: 'it needs a number or a value',
  numberZero: 'a number cannot be divided by 0',
  dateRequired: 'it needs a date or a value',
  dateInvalid: 'its date is not a calendar date',
  valueRequired: 'it needs a value',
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
      for (const value of parameterValuesOf(use, parameter)) {
        const problem = parameterProblemOf(parameter, value);
        if (problem !== undefined) return problem;
      }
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
  return problem === undefined ? undefined : parameterProblemError(problem);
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
  value: ParameterDrafts | undefined,
): FunctionPillData => {
  const use = data.uses[useId];
  if (use === undefined) return data;
  const parameters: Record<string, ParameterDrafts> = {};
  for (const [each, given] of Object.entries(use.parameters)) {
    if (each !== key && given !== undefined) parameters[each] = given;
  }
  if (value !== undefined) parameters[key] = value;
  return { uses: { ...data.uses, [useId]: { ...use, parameters } } };
};

/** A slot of a pill: whose it is, and what it contains. */
type FoundSlot = Readonly<{
  useId: string;
  use: FunctionUseDraft;
  parameter: FunctionParameterDefinition;
  /** The place of its value in a parameter that is a list; 0 in any other. */
  index: number;
  value: FunctionParameterDraft | undefined;
}>;

/** The slot `slotKey` of a pill, or undefined where the pill has none. */
export const slotAt = (
  data: FunctionPillData,
  slotKey: string,
): FoundSlot | undefined => {
  const { useId, key, index } = parseSlotKey(slotKey);
  const use = Object.hasOwn(data.uses, useId) ? data.uses[useId] : undefined;
  if (use === undefined) return undefined;
  const parameter = definitionOf(use.function).parameters.find(
    (each) => each.key === key,
  );
  if (parameter === undefined) return undefined;
  const values = parameterValuesOf(use, parameter);
  return index < values.length
    ? { useId, use, parameter, index, value: values[index] }
    : undefined;
};

/**
 * The data with a slot set to `value`. An empty value of a list keeps its
 * place.
 */
const withSlot = (
  data: FunctionPillData,
  { useId, use, parameter, index }: FoundSlot,
  value: FunctionParameterDraft | undefined,
): FunctionPillData =>
  withParameter(
    data,
    useId,
    parameter.key,
    parameter.repeated === undefined
      ? value
      : parameterValuesOf(use, parameter).map((given, at) =>
          at === index
            ? (value ?? emptyDraftOf(parameter))
            : (given ?? emptyDraftOf(parameter)),
        ),
  );

/** The data with an empty value added at the end of the list `key`. */
export const withAddedValue = (
  data: FunctionPillData,
  useId: string,
  key: string,
): FunctionPillData => {
  const found = slotAt(data, slotKeyOf(useId, key, 0));
  if (found?.parameter.repeated === undefined) return data;
  const empty = emptyDraftOf(found.parameter);
  return withParameter(data, useId, key, [
    ...parameterValuesOf(found.use, found.parameter).map(
      (value) => value ?? empty,
    ),
    empty,
  ]);
};

/**
 * The data without the value of a slot of a list, and without the functions
 * nested in it. The same data where the function needs the value's place.
 */
export const withoutValueAt = (
  rootId: string,
  data: FunctionPillData,
  slotKey: string,
): FunctionPillData => {
  const found = slotAt(data, slotKey);
  if (found?.parameter.repeated === undefined) return data;
  const values = parameterValuesOf(found.use, found.parameter);
  if (values.length <= found.parameter.repeated.min) return data;
  return withoutUnreached(
    rootId,
    withParameter(
      data,
      found.useId,
      found.parameter.key,
      values.flatMap((value, at) =>
        at === found.index ? [] : [value ?? emptyDraftOf(found.parameter)],
      ),
    ),
  );
};

/**
 * The data after `text` is typed into a slot: the literal that the slot is
 * written as, with what was typed. A number keeps only what a number can have
 * (`numberTextOf`); with nothing left, the slot is empty.
 */
export const typedIntoSlot = (
  rootId: string,
  data: FunctionPillData,
  slotKey: string,
  text: string,
): FunctionPillData => {
  const found = slotAt(data, slotKey);
  if (found === undefined) return data;
  const { parameter, value } = found;
  const literal = literalOf(value) ?? typedLiterals(parameter)[0];
  if (literal === undefined) return data;
  return withoutUnreached(
    rootId,
    withSlot(data, found, typedDraft(parameter, literal, text)),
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
  const found = slotAt(data, slotKey);
  if (found === undefined) return data;
  const literal = typedLiterals(found.parameter)[0];
  const next =
    literal === undefined
      ? undefined
      : typedDraft(found.parameter, literal, '');
  return withoutUnreached(rootId, withSlot(data, found, next));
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
 * The value `draft` of `parameter` after `choice` is made for it.
 * - A literal keeps what was typed, written as the other kind.
 * - A function is a new use, with its initial values, and those of the
 *   function that it replaces that it accepts too.
 */
export const chosenValue = (
  parameter: FunctionParameterDefinition,
  draft: ValueDraft,
  choice: SlotChoice,
  nodeTypes: readonly string[],
): ValueDraft => {
  switch (choice.kind) {
    case 'literal':
      return {
        uses: {},
        value: writtenDraft(
          parameter,
          choice.literal,
          literalText(draft.value),
        ),
      };
    case 'value':
      return { uses: {}, value: { value: choice.name } };
    case 'nodeType':
      return { uses: {}, value: choice.type };
    case 'function':
    default: {
      const { id, data } = newPill(choice.function, choice.role, nodeTypes);
      const beforeId = nestedIdOf(draft.value);
      const before = beforeId === undefined ? undefined : draft.uses[beforeId];
      const made = data.uses[id];
      const uses =
        made === undefined ||
        before === undefined ||
        subjectRoleOf(before, draft) !== choice.role
          ? data.uses
          : { [id]: withKeptValues(made, before) };
      return {
        ...withoutUnreached(id, { uses: { ...draft.uses, ...uses } }),
        value: { value: functionValueName(id) },
      };
    }
  }
};

/**
 * What a literal contains once `text` is typed as it. An empty number is
 * still a number, so that the box that it is typed in stays.
 */
const writtenDraft = (
  parameter: FunctionParameterDefinition,
  literal: LiteralKind,
  text: string,
): FunctionParameterDraft | undefined =>
  typedDraft(parameter, literal, text) ??
  (literal === 'number' && parameter.limits?.whole !== true
    ? { numberText: '' }
    : undefined);

/** The value `draft` of `parameter` after `text` is typed as it. */
export const typedValue = (
  parameter: FunctionParameterDefinition,
  draft: ValueDraft,
  text: string,
): ValueDraft => {
  const literal = literalOf(draft.value) ?? typedLiterals(parameter)[0];
  return literal === undefined
    ? draft
    : { uses: {}, value: writtenDraft(parameter, literal, text) };
};

/** The value in the slot `slotKey`, with the uses that it reads. */
export const valueInSlot = (
  data: FunctionPillData,
  slotKey: string,
): ValueDraft => ({ ...data, value: slotAt(data, slotKey)?.value });

/** The data with the value in the slot `slotKey` replaced by `draft`. */
export const withValueInSlot = (
  rootId: string,
  data: FunctionPillData,
  slotKey: string,
  { value, uses }: ValueDraft,
): FunctionPillData => {
  const found = slotAt(data, slotKey);
  return found === undefined
    ? data
    : withoutUnreached(
        rootId,
        withSlot({ uses: { ...data.uses, ...uses } }, found, value),
      );
};

/**
 * The data after `choice` is made in a slot (`chosenValue`), and the slot that
 * takes the keyboard next: a new function's first slot, or this one.
 */
export const chosenInSlot = (
  rootId: string,
  data: FunctionPillData,
  slotKey: string,
  choice: SlotChoice,
  nodeTypes: readonly string[],
): Readonly<{ data: FunctionPillData; focus: string }> => {
  const found = slotAt(data, slotKey);
  if (found === undefined) return { data, focus: slotKey };
  const chosen = chosenValue(
    found.parameter,
    { ...data, value: found.value },
    choice,
    nodeTypes,
  );
  const id = nestedIdOf(chosen.value);
  const first =
    choice.kind === 'function'
      ? definitionOf(choice.function).parameters[0]
      : undefined;
  return {
    data: withValueInSlot(rootId, data, slotKey, chosen),
    focus:
      id === undefined || first === undefined
        ? slotKey
        : slotKeyAt(id, first, 0),
  };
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
  const rename = (
    draftValue: FunctionParameterDraft,
  ): FunctionParameterDraft => {
    if (typeof draftValue === 'string' || !('value' in draftValue)) {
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
          given === undefined
            ? undefined
            : isDraftList(given)
              ? given.map(rename)
              : rename(given),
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
  // One place for each value, those of a list one by one, as
  // `functionUseWords` gives their words.
  const places = definitionOf(use.function).parameters.flatMap((parameter) =>
    parameterValuesOf(use, parameter).map((_, index) =>
      slotKeyAt(useId, parameter, index),
    ),
  );
  // The words that join the parameters are chosen by what each slot shows,
  // as in the pill that cannot be edited (`functionUseText`).
  const parts: InlineValuePart[] = functionPieces(
    drawing.intl,
    use.function,
    functionUseWords(drawing.intl, use, drawing.names),
  ).map((piece) => {
    if (typeof piece === 'string') return piece;
    const slot = places[piece];
    return slot === undefined ? '' : { slot };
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

/**
 * Plain English: a parameter and its function ("Divide by, Divide"), with the
 * number of the value where the parameter is a list ("Value 2, Add").
 */
const slotNameOf = (
  parameter: FunctionParameterDefinition,
  index: number,
  use: FunctionUseDraft,
): string =>
  `${parameter.label}${parameter.repeated === undefined ? '' : ` ${index + 1}`}, ${definitionOf(use.function).name}`;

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
    const { parameters } = definitionOf(use.function);
    const given = parameters.flatMap((parameter) =>
      parameterValuesOf(use, parameter).map((value, index) => ({
        parameter,
        value,
        index,
      })),
    );
    for (const { parameter, value, index } of given) {
      const shape = slotShapeOf(parameter, value, data);
      const key = slotKeyAt(useId, parameter, index);
      const ownName = slotNameOf(parameter, index, use);
      const label = [ownName, ...within.map((outer) => `in ${outer}`)].join(
        ', ',
      );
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
        menuLabel: `Choose a value for ${ownName}`,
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
              ...(shape.literal === 'number' && {
                inputMode:
                  parameter.limits?.whole === true ? 'numeric' : 'decimal',
              }),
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
            visit(shape.id, [ownName, ...within], seen);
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
