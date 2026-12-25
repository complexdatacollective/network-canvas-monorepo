import type { IntlShape } from '@codaco/app-i18n/messages';
import type {
  InlineValuePart,
  InlineValueSlot,
  InlineValueSlotEntry,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import {
  type Codebook,
  createFunctionId,
  type DynamicValueRole,
  type FunctionKind,
  type FunctionParameterDefinition,
  type FunctionUse,
  parseDynamicValueName,
  valueReadsFunction,
} from '@codaco/protocol-validation';
import { readOwnProperty } from '@codaco/shared-consts';

import type { RuleEntityTarget } from '../../rules/ruleCodebook.ts';
import { definitionOwnerOf, mayReadValue } from './definitionReads.ts';
import type { TextOwner } from './editorEnvironment.ts';
import {
  functionParameterMessages,
  functionPieces,
  functionReading,
  functionUseText,
  functionUseWords,
  type FunctionValueNames,
  parameterValueText,
} from './functionCatalog.ts';
import {
  asNodeRole,
  definitionOf,
  emptyDraftOf,
  functionIdOf,
  type FunctionParameterDraft,
  type FunctionPillData,
  functionPillDataOf,
  type FunctionUseDraft,
  functionValueName,
  isDraftList,
  type LiteralKind,
  literalOf,
  literalText,
  nestedIdOf,
  type ParameterDrafts,
  parameterValueOf,
  parameterValuesOf,
  pillDataFor,
  pillUses,
  reachedUses,
  typedDraft,
  typedEntityOf,
  typedLiterals,
  type ValueDraft,
  withoutUnreached,
} from './functionDraft.ts';
import {
  parameterProblemOf,
  parameterProblemText,
} from './functionProblems.ts';

/**
 * The pill of a function: where each of its parameters is written (its slots),
 * what choosing, typing and pasting change in its data (`FunctionPillData`), and
 * how it is drawn.
 */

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
    return (
      definitionOwner !== undefined &&
      !mayReadValue(codebook ?? {}, {
        owner: definitionOwner,
        kind: 'function',
        id: rootId,
      })(name)
    );
  };

/**
 * A new use of `kind`, read on the entity `role` (its `about`, or the entity
 * whose values its subject parameter offers), with the initial values of its
 * parameters. A node type to count is chosen already where the codebook has
 * only one; an edge type never is, because Number of edges counts the edges of
 * every type until one is chosen. A list starts with as many empty values as
 * the function needs (`parameterValuesOf`).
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

/**
 * What a slot is: an input for a literal of the kind it is written as, a
 * chip for a value, a node type or an edge type, or a nested function.
 */
export type SlotShape =
  | Readonly<{ kind: 'literal'; literal: LiteralKind; text: string }>
  | Readonly<{ kind: 'value'; name: string | undefined }>
  | Readonly<{ kind: 'nested'; id: string }>
  | Readonly<{
      kind: 'entityType';
      entity: RuleEntityTarget;
      type: string | undefined;
    }>;

export const slotShapeOf = (
  parameter: FunctionParameterDefinition,
  value: FunctionParameterDraft | undefined,
  data: FunctionPillData,
): SlotShape => {
  const entity = typedEntityOf(parameter);
  if (entity !== undefined) {
    return {
      kind: 'entityType',
      entity,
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
  const use = readOwnProperty(data.uses, useId);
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
  /** A node type or an edge type; undefined for one of any type. */
  | Readonly<{ kind: 'entityType'; type: string | undefined }>;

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
    case 'entityType':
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
  /** How a node type or an edge type is drawn in its chip. */
  entityTypeSpec: (entity: RuleEntityTarget, type: string) => SlotSpec;
  /** The frame of a nested function's pill, with a content hole. */
  nestedFrame: () => SlotSpec;
  /** A function read on one of two nodes: its words, said of that node. */
  ofEntity: (role: DynamicValueRole, text: string) => string;
  /** Said while a slot has focus, such as that parameters are shared. */
  note?: string;
}>;

const PREFIX_MARK = '';

/**
 * The words of the pill of the use `useId` and the places of its slots
 * (`RichTextInlineValueSlots.parts`).
 */
export const pillParts = (
  useId: string,
  data: FunctionPillData,
  drawing: PillDrawing,
): readonly InlineValuePart[] => {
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
        typedEntityOf(parameter) !== undefined;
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
              parts: pillParts(shape.id, data, drawing),
            },
          });
          if (nested !== undefined) {
            visit(shape.id, [ownName, ...within], seen);
          }
          break;
        }
        case 'entityType':
        case 'value':
        default: {
          const chosen = shape.kind === 'entityType' ? shape.type : shape.name;
          const valueText =
            chosen === undefined
              ? undefined
              : parameterValueText(intl, parameter, value, names);
          slots.push({
            ...common,
            label:
              valueText !== undefined
                ? `${label}: ${valueText}. Press Enter or Alt+Down Arrow to change it, or Delete to clear it.`
                : parameter.optional === true
                  ? // Its placeholder says what it means to leave it empty.
                    `${label}: ${placeholder}. Press Enter or Alt+Down Arrow to change it.`
                  : `${label}. Press Enter or Alt+Down Arrow to choose it.`,
            ...(problemText !== undefined && { problem: problemText }),
            entry: {
              kind: 'chip',
              display:
                chosen === undefined
                  ? null
                  : shape.kind === 'entityType'
                    ? drawing.entityTypeSpec(shape.entity, chosen)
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
  intl: IntlShape,
  rootId: string,
  data: FunctionPillData,
  names: FunctionValueNames,
  ofEntity: (role: DynamicValueRole, text: string) => string,
): string => {
  const seen = new Set<string>();
  const wordsOf = (id: string): string => {
    const use = data.uses[id];
    if (use === undefined || seen.has(id)) return '';
    seen.add(id);
    const text = functionUseText(intl, use, {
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
