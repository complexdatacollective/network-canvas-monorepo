import { z } from 'zod';

import { CodebookNameSchema, isRecord } from '@codaco/shared-consts';

import { dynamicValueNamesIn } from '../../localization/dynamicValueMessages.ts';
import { codebookTextOf } from './codebook/label.ts';
import { dynamicValueNameReference } from './dynamic-value-names.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
} from './protocol-object-id.ts';
import { isIsoDate } from './variables/date-resolution.ts';
import {
  categoricalOptionsSchema,
  type VariableOptions,
} from './variables/variable.ts';

/**
 * A dynamic attribute: an attribute that the researcher defines, whose value
 * is worked out whenever it is read and is never stored with the answers. It
 * has one type, and one definition for every language: it contains data, never
 * words for participants. A node type, an edge type, the participant or the
 * interview owns it (its `dynamicAttributes`), and it is used in the same ways
 * as an ordinary attribute of its type and owner: text shows it, rules compare
 * it, and it is exported.
 *
 * A definition reads only its own entity (for a node, also the edges of that
 * node), the interview's dynamic attributes, and the conditions and functions
 * that its owner declares beside it. It never reads a Label, an interview
 * attribute, or itself, directly or through others (`definition-graph.ts`).
 */

/** The types that a dynamic attribute can have, in the order they are offered. */
export const DYNAMIC_ATTRIBUTE_TYPES = [
  'text',
  'number',
  'boolean',
  'datetime',
  'categorical',
] as const;

export type DynamicAttributeType = (typeof DYNAMIC_ATTRIBUTE_TYPES)[number];

/**
 * A value read by name (see `dynamic-value-names.ts`): an attribute of the
 * owner, a dynamic attribute of the owner or of the interview, or one of the
 * owner's functions.
 */
export type NamedValue = { value: string };

/** The value of a Number: a named value, or a fixed number. */
export type NumberValue = NamedValue | { number: number };

/** The value of a Date: a named value, or a fixed date (`YYYY-MM-DD`). */
export type DateValue = NamedValue | { date: string };

/** The value of a Categorical: the `id` of one of its own options. */
export type OptionValue = { option: string };

/** A value that is not one of a Categorical's options. */
export type DynamicAttributeValue =
  | NamedValue
  | { number: number }
  | { date: string };

/**
 * One case of a dynamic attribute whose value depends on rules: the value that
 * it has when the condition `conditionId` of its owner is met (`met`) or is
 * not (`notMet`). The names are those of a version of conditional text
 * (`ConditionVersion`), which chooses in the same way.
 */
export type ValueCase<V> = {
  conditionId: string;
  when: 'met' | 'notMet';
  value: V;
};

/**
 * The cases of a dynamic attribute, of which the first that applies decides,
 * and the value that it has when none applies. Without `otherwise`, it then
 * has no value.
 */
export type ValueCases<V> = { cases: ValueCase<V>[]; otherwise?: V };

/**
 * The definition of a dynamic attribute: its name, which is unique among the
 * attributes that it is exported with (`exportedAttributes`), an optional note
 * for those who edit the protocol, and its value, which depends on its type.
 * Text has no fixed value, because that would be words that the researcher
 * wrote. A Boolean is true when its condition is met, and so always has a
 * value.
 */
export type CodebookDynamicAttribute = {
  name: string;
  description?: string;
} & (
  | { type: 'text'; value: NamedValue | ValueCases<NamedValue> }
  | { type: 'number'; value: NumberValue | ValueCases<NumberValue> }
  | { type: 'datetime'; value: DateValue | ValueCases<DateValue> }
  | { type: 'boolean'; conditionId: string }
  | {
      type: 'categorical';
      options: VariableOptions;
      value: ValueCases<OptionValue>;
    }
);

/** Whether the value of a dynamic attribute is given by cases. */
export const isValueCases = <V extends DynamicAttributeValue | OptionValue>(
  value: V | ValueCases<V>,
): value is ValueCases<V> => 'cases' in value;

const NamedValueSchema: z.ZodType<NamedValue> = z.strictObject({
  value: dynamicValueNameReference().refine((name) => name !== '', {
    error: 'Choose the value of this dynamic attribute.',
  }),
});

const NumberValueSchema: z.ZodType<NumberValue> = z.union([
  NamedValueSchema,
  z.strictObject({ number: z.number() }),
]);

const DateValueSchema: z.ZodType<DateValue> = z.union([
  NamedValueSchema,
  z.strictObject({
    date: z.string().refine(isIsoDate, {
      error: 'A fixed date must be a calendar date, written as YYYY-MM-DD.',
    }),
  }),
]);

const OptionValueSchema: z.ZodType<OptionValue> = z.strictObject({
  option: z.uuid(),
});

const valueCasesOf = <V>(value: z.ZodType<V>): z.ZodType<ValueCases<V>> =>
  z.strictObject({
    cases: z
      .array(
        z.strictObject({
          conditionId: z.uuid(),
          when: z.enum(['met', 'notMet']),
          value,
        }),
      )
      .min(1, {
        error: 'A value that depends on rules needs at least one case.',
      }),
    otherwise: value.optional(),
  });

const definitionFields = {
  name: CodebookNameSchema,
  description: z.string().regex(/\S/u).optional(),
};

/**
 * A dynamic attribute (`CodebookDynamicAttribute`). Whether what it names
 * exists, is in scope and has the right type is checked with the whole
 * codebook, not here. Declared with its type written out, as `Conditions` is:
 * the codebook contains it four times.
 */
export const CodebookDynamicAttributeSchema: z.ZodType<CodebookDynamicAttribute> =
  z.discriminatedUnion('type', [
    z.strictObject({
      ...definitionFields,
      type: z.literal('text'),
      value: z.union([NamedValueSchema, valueCasesOf(NamedValueSchema)]),
    }),
    z.strictObject({
      ...definitionFields,
      type: z.literal('number'),
      value: z.union([NumberValueSchema, valueCasesOf(NumberValueSchema)]),
    }),
    z.strictObject({
      ...definitionFields,
      type: z.literal('datetime'),
      value: z.union([DateValueSchema, valueCasesOf(DateValueSchema)]),
    }),
    z.strictObject({
      ...definitionFields,
      type: z.literal('boolean'),
      conditionId: z.uuid(),
    }),
    z.strictObject({
      ...definitionFields,
      type: z.literal('categorical'),
      options: categoricalOptionsSchema,
      value: valueCasesOf(OptionValueSchema),
    }),
  ]);

/** The dynamic attributes of one owner, by id. */
export type CodebookDynamicAttributes = Record<
  string,
  CodebookDynamicAttribute
>;

export const CodebookDynamicAttributesSchema: z.ZodType<CodebookDynamicAttributes> =
  z.record(z.uuid(), CodebookDynamicAttributeSchema, {
    error: (issue) =>
      issue.code === 'invalid_key'
        ? `The dynamic attribute id ${JSON.stringify(issue.input)} is not a UUID. Every dynamic attribute id must be a UUID.`
        : undefined,
  });

/** A new, random dynamic attribute id, for a dynamic attribute being created. */
export const createDynamicAttributeId = (): ProtocolObjectId =>
  createProtocolObjectId();

/**
 * Every value name that a node type's Label uses, in any language, each once:
 * attributes, dynamic attributes, functions, conditions and the rest, its
 * conditional text included. `definition` is read leniently, as a Label that
 * is still being written has it.
 */
export const dynamicAttributeValueNames = (
  definition: unknown,
): readonly string[] => {
  const names = new Set<string>();
  for (const message of Object.values(codebookTextOf(definition))) {
    for (const name of dynamicValueNamesIn(message)) names.add(name);
  }
  return [...names];
};

/**
 * The definitions of one owner, by id, read leniently. A node type's include
 * its Label under `LABEL_DEFINITION_KEY` (`codebookDefinitionsOf`).
 */
type Definitions = Readonly<Record<string, unknown>>;

/**
 * The key of a node type's Label among its definitions: no dynamic
 * attribute's id is this word, because every id is a UUID.
 */
export const LABEL_DEFINITION_KEY = 'label';

/**
 * A codebook entity type's definitions, by key (see `Definitions`): its
 * dynamic attributes and, for a node type, its Label. Read leniently.
 */
export const codebookDefinitionsOf = (
  entityDefinition: unknown,
): Definitions => {
  if (!isRecord(entityDefinition)) return {};
  const { dynamicAttributes, label } = entityDefinition;
  return {
    ...(isRecord(dynamicAttributes) ? dynamicAttributes : {}),
    ...(label === undefined ? {} : { [LABEL_DEFINITION_KEY]: label }),
  };
};
