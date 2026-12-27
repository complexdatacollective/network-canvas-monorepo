import {
  dynamicValueNameFor,
  type DynamicValueRole,
  FUNCTION_DEFINITIONS,
  type FunctionDefinition,
  type FunctionKind,
  type FunctionNodeRole,
  FunctionNodeRoleSchema,
  type FunctionParameterDefinition,
  type FunctionParameterValue,
  type Functions,
  type FunctionUse,
  FunctionUseSchema,
  isFunctionKind,
  parseDynamicValueName,
} from '@codaco/protocol-validation';
import { isRecord, readOwnProperty } from '@codaco/shared-consts';

import type { RuleEntityTarget } from '../../rules/ruleCodebook.ts';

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
 * A parameter's value while it is written: a stored value, the key of a node
 * type or an edge type, or a number as far as it is typed, where that is not
 * yet how the number is written (`-`, `1.`, `1.50`).
 */
export type FunctionParameterDraft =
  | FunctionParameterValue
  | Readonly<{ numberText: string }>
  | string;

/** A parameter's value, or, for a parameter that is a list, its values. */
export type ParameterDrafts =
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

export const definitionOf = (kind: FunctionKind): FunctionDefinition =>
  FUNCTION_DEFINITIONS[kind];

export const asNodeRole = (role: unknown): FunctionNodeRole | undefined => {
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

/** The literals that are not typed but are a type of the codebook, chosen. */
const TYPE_LITERALS = {
  nodeType: 'node',
  edgeType: 'edge',
} as const satisfies Partial<
  Record<FunctionParameterDefinition['literals'][number], RuleEntityTarget>
>;

type TypeLiteral = keyof typeof TYPE_LITERALS;

const isTypeLiteral = (literal: string): literal is TypeLiteral =>
  Object.hasOwn(TYPE_LITERALS, literal);

/**
 * The entity whose types `parameter` chooses from: a node for the node type of
 * Number of nodes, an edge for the edge type of Number of edges. Undefined for
 * any other parameter. The value of either is a type's key, which does not say
 * which of the two it is the key of, so the definition is always asked.
 */
export const typedEntityOf = (
  parameter: FunctionParameterDefinition,
): RuleEntityTarget | undefined => {
  const literal = parameter.literals.find(isTypeLiteral);
  return literal === undefined ? undefined : TYPE_LITERALS[literal];
};

/** A literal that a parameter is written as. */
export type LiteralKind = Exclude<
  FunctionParameterDefinition['literals'][number],
  TypeLiteral
>;

/** The literals that a parameter can be typed as. */
export const typedLiterals = (
  parameter: FunctionParameterDefinition,
): readonly LiteralKind[] =>
  parameter.literals.flatMap((literal): LiteralKind[] =>
    isTypeLiteral(literal) ? [] : [literal],
  );

/**
 * Whether a parameter is always typed: it reads no attribute, dynamic
 * attribute or function, so there is only the kind of literal to choose.
 */
export const isAlwaysTyped = (
  parameter: FunctionParameterDefinition,
): boolean =>
  parameter.values === undefined && typedLiterals(parameter).length > 0;

/**
 * An empty value of a parameter, which keeps its place in a list: an empty
 * literal of its first kind, or no value chosen.
 */
export const emptyDraftOf = (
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

export const isDraftList = (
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
  const given = readOwnProperty(use.parameters, parameter.key);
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
  const given = readOwnProperty(use.parameters, key);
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
export const numberIn = (text: string): number | undefined => {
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
export const literalText = (
  value: FunctionParameterDraft | undefined,
): string => {
  if (value === undefined || typeof value === 'string') return '';
  if ('text' in value) return value.text;
  if ('pattern' in value) return value.pattern;
  if ('number' in value) return typedNumber(value.number);
  if ('numberText' in value) return value.numberText;
  if ('date' in value) return value.date;
  return '';
};

/** What a slot of a kind contains once `text` is typed into it. */
export const typedDraft = (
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

/** Whether a parameter has no value: none, or the key of no type. */
export const isEmptyDraft = (value: ParameterDrafts | undefined): boolean =>
  value === undefined || value === '';

/**
 * The use that a draft describes, or undefined while it is not valid. A
 * parameter without a value has no key in it, as the protocol stores an
 * optional parameter that is left out.
 */
const storedUseOf = (draft: FunctionUseDraft): FunctionUse | undefined => {
  const parsed = FunctionUseSchema.safeParse({
    function: draft.function,
    ...(draft.about !== undefined && { about: draft.about }),
    ...Object.fromEntries(
      Object.entries(draft.parameters).flatMap(([key, given]) =>
        given === undefined || isEmptyDraft(given)
          ? []
          : [
              [
                key,
                isDraftList(given)
                  ? given.map(storedParameterValue)
                  : storedParameterValue(given),
              ],
            ],
      ),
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
export const reachedUses = (
  rootId: string,
  data: FunctionPillData,
): readonly string[] => {
  const reached: string[] = [];
  const pending = [rootId];
  while (pending.length > 0) {
    const id = pending.shift();
    if (id === undefined || reached.includes(id)) continue;
    const use = readOwnProperty(data.uses, id);
    if (use === undefined) continue;
    reached.push(id);
    pending.push(...nestedIdsOf(use));
  }
  return reached;
};

/** The data with only the uses that its pill reaches. */
export const withoutUnreached = (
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
  const uses = Object.fromEntries(
    Object.entries(functions).map(([id, use]) => [id, draftOfUse(use)]),
  );
  return {
    uses: Object.fromEntries(
      reachedUses(rootId, { uses }).flatMap((id) => {
        const use = uses[id];
        return use === undefined ? [] : [[id, use]];
      }),
    ),
  };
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
