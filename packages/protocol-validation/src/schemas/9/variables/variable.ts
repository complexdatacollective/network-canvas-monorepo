import { z } from 'zod';

import { CodebookNameSchema } from '@codaco/shared-consts';

import {
  findDuplicateName,
  getVariableNames,
} from '../../../utils/validation-helpers.ts';
import { codebookRecord, VariableIdSchema } from '../codebook-ids.ts';
import { localizedString, nonBlankText } from '../localized-string.ts';
import {
  createProtocolObjectId,
  type ProtocolObjectId,
  protocolObjectId,
} from '../protocol-object-id.ts';
import { contradictionSentence } from './contradiction-messages.ts';
import {
  DATE_RESOLUTION,
  isIsoDate,
  isValidDateAtResolution,
} from './date-resolution.ts';
import {
  type ComponentType,
  ComponentTypes,
  VariableTypes,
  type VariableType,
} from './types.ts';
import { findValidationContradictions } from './validation-contradictions.ts';
import { validations, type ValidationName } from './validation.ts';

/**
 * The validation rules a single variable type accepts. Keys are listed in the
 * order an authoring UI should offer them.
 */
type ValidationMask = Partial<Record<ValidationName, true>>;

const textValidations = {
  required: true,
  minLength: true,
  maxLength: true,
  email: true,
  pattern: true,
  unique: true,
  differentFrom: true,
  sameAs: true,
} as const satisfies ValidationMask;

const numberValidations = {
  required: true,
  minValue: true,
  maxValue: true,
  unique: true,
  differentFrom: true,
  sameAs: true,
  lessThanVariable: true,
  greaterThanVariable: true,
  lessThanOrEqualToVariable: true,
  greaterThanOrEqualToVariable: true,
} as const satisfies ValidationMask;

const datetimeValidations = {
  required: true,
  unique: true,
  differentFrom: true,
  sameAs: true,
  lessThanVariable: true,
  greaterThanVariable: true,
  lessThanOrEqualToVariable: true,
  greaterThanOrEqualToVariable: true,
} as const satisfies ValidationMask;

// A scalar response is recorded on a normalised 0-1 scale, so it takes no value
// bounds: the participant sees the whole scale, and a bound would refuse part
// of it without any mark on the scale to say which part. The comparison rules
// remain, since comparing two scalars on the same scale is meaningful.
const scalarValidations = {
  required: true,
  lessThanVariable: true,
  greaterThanVariable: true,
  lessThanOrEqualToVariable: true,
  greaterThanOrEqualToVariable: true,
} as const satisfies ValidationMask;

const booleanValidations = {
  required: true,
  unique: true,
  differentFrom: true,
  sameAs: true,
} as const satisfies ValidationMask;

// Ordinal is single-select, so minSelected/maxSelected (which expect an array
// value) do not apply — only categorical carries them.
const ordinalValidations = {
  required: true,
  unique: true,
  differentFrom: true,
  sameAs: true,
} as const satisfies ValidationMask;

const categoricalValidations = {
  required: true,
  minSelected: true,
  maxSelected: true,
  unique: true,
  differentFrom: true,
  sameAs: true,
} as const satisfies ValidationMask;

/**
 * The single source of truth for which validation rules each variable type
 * accepts. Every variable schema below picks its `validation` shape from its
 * entry here, and an authoring UI builds its per-type rule list from the same
 * record — so a UI can never offer a rule that would fail validation.
 *
 * Layout and location variables take no validation at all.
 */
export const VARIABLE_TYPE_VALIDATIONS = {
  text: textValidations,
  number: numberValidations,
  datetime: datetimeValidations,
  scalar: scalarValidations,
  boolean: booleanValidations,
  ordinal: ordinalValidations,
  categorical: categoricalValidations,
  layout: {},
  location: {},
} as const satisfies Record<VariableType, ValidationMask>;

// The input controls each variable type can be rendered with. Every variable
// schema below builds its own `component` field from these lists, so the
// record below cannot drift from what the schemas accept.
const textComponents = [ComponentTypes.Text, ComponentTypes.TextArea] as const;
const numberComponents = [ComponentTypes.Number] as const;
const scalarComponents = [ComponentTypes.VisualAnalogScale] as const;
const ordinalComponents = [
  ComponentTypes.RadioGroup,
  ComponentTypes.LikertScale,
] as const;
const categoricalComponents = [
  ComponentTypes.CheckboxGroup,
  ComponentTypes.ToggleButtonGroup,
] as const;
// datetime and boolean each split across TWO variable schemas (the control
// determines which `parameters`/`options` shape applies), so their lists are
// declared per schema and composed into the per-type record below.
const datePickerComponents = [ComponentTypes.DatePicker] as const;
const relativeDatePickerComponents = [
  ComponentTypes.RelativeDatePicker,
] as const;
const booleanChoiceComponents = [ComponentTypes.Boolean] as const;
const booleanToggleComponents = [ComponentTypes.Toggle] as const;

/**
 * The single source of truth for which input controls each variable type can
 * be rendered with — the component counterpart of
 * `VARIABLE_TYPE_VALIDATIONS`. The variable schemas above/below build their
 * `component` fields from the same lists, and the NetworkComposer stage-field
 * check (schema.ts) reads this record to reject a stage field whose own
 * `component` cannot render the codebook variable it writes (thirteenth-wave
 * Finding 3).
 *
 * Layout and location variables have no participant-facing control at all, so
 * their lists are empty.
 */
export const VARIABLE_TYPE_COMPONENTS = {
  text: textComponents,
  number: numberComponents,
  datetime: [...datePickerComponents, ...relativeDatePickerComponents],
  scalar: scalarComponents,
  boolean: [...booleanChoiceComponents, ...booleanToggleComponents],
  ordinal: ordinalComponents,
  categorical: categoricalComponents,
  layout: [],
  location: [],
} as const satisfies Record<VariableType, readonly ComponentType[]>;

export type VariableOptions = z.infer<typeof categoricalOptionsSchema>;
export type VariableOption = VariableOptions[number];
export type VariableOptionValue = VariableOption['value'];

// Variable Schema
const baseVariableSchema = z.strictObject({
  name: CodebookNameSchema,
  encrypted: z.boolean().optional(),
  // Marks a variable whose options an interface owns and the researcher may not
  // edit (e.g. a FamilyPedigree gender-identity/sex-assigned-at-birth/relationship-kind
  // value set). Set at creation; read by the shared options editors to render
  // the options read-only.
  readOnly: z.boolean().optional(),
});

const numberVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.number),
  component: z.enum(numberComponents).optional(),
  validation: z.strictObject(validations).pick(numberValidations).optional(),
});

const scalarVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.scalar),
  component: z.enum(scalarComponents).optional(),
  parameters: z
    .strictObject({
      minLabel: localizedString(nonBlankText(), {
        format: 'markdown',
        lines: 'single',
      }).optional(),
      maxLabel: localizedString(nonBlankText(), {
        format: 'markdown',
        lines: 'single',
      }).optional(),
    })
    .optional(),
  validation: z.strictObject(validations).pick(scalarValidations).optional(),
});

// Shared with NetworkComposer's per-stage-field parameters (see
// network-composer.ts's ComposerFormFieldSchema), which lets a NetworkComposer
// form field render a DatePicker with its own min/max/resolution window
// independent of the codebook variable's own component. Exported so that
// schema can re-validate the same shape without duplicating it.
export const datePickerParametersSchema = z
  .strictObject({
    type: z.enum(['full', 'month', 'year']).optional(),
    min: z.string().optional(),
    max: z.string().optional(),
  })
  .superRefine((parameters, ctx) => {
    const resolution = parameters.type ?? 'full';
    const { label } = DATE_RESOLUTION[resolution];
    for (const bound of ['min', 'max'] as const) {
      const value = parameters[bound];
      if (value === undefined) continue;
      if (!isValidDateAtResolution(value, resolution)) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `The ${bound === 'min' ? 'earliest' : 'latest'} date must be a real date, written as ${label} to match the date resolution.`,
          path: [bound],
        });
        continue;
      }
      // Eighth-wave Finding 2: the interview runtime builds a year/month
      // resolution DatePicker's selectable year options via `y.toString()`
      // (unpadded, e.g. `99`, not `'0099'`), so a stored value ('99') and a
      // zero-padded coarse-resolution bound ('0099') would never compare
      // equal even though a full-resolution YYYY-MM-DD string is always
      // zero-padded and round-trips correctly at any year (the wave-3
      // small-year fix). Reject small years at year/month resolution only.
      if (resolution !== 'full' && Number(value.slice(0, 4)) < 1000) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `When the date resolution is a month or a year, the ${bound === 'min' ? 'earliest' : 'latest'} date must be in the year 1000 or later.`,
          path: [bound],
        });
      }
      // Eleventh-wave Finding 1: '0000-12-31' is a real, round-tripping ISO
      // date (JS Date supports year 0), but the native HTML date input's
      // earliest selectable date is 0001-01-01, so a year-zero bound (e.g.
      // max '0000-12-31' on a required field) leaves no selectable value
      // that can ever pass. Years 0001-0999 stay valid at full resolution
      // (the wave-3 small-year support); coarse resolutions are already
      // floored at 1000 above.
      if (resolution === 'full' && Number(value.slice(0, 4)) === 0) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `The ${bound === 'min' ? 'earliest' : 'latest'} date must be in the year 1 or later, because the date picker cannot show an earlier year.`,
          path: [bound],
        });
      }
    }
    if (
      parameters.min !== undefined &&
      parameters.max !== undefined &&
      isValidDateAtResolution(parameters.min, resolution) &&
      isValidDateAtResolution(parameters.max, resolution) &&
      parameters.min > parameters.max
    ) {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'The earliest date must not be after the latest date.',
        path: ['max'],
      });
    }
  });

const dateTimeDatePickerSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.datetime),
  component: z.enum(datePickerComponents).optional(),
  parameters: datePickerParametersSchema.optional(),
  validation: z.strictObject(validations).pick(datetimeValidations).optional(),
});

// Shared with NetworkComposer's per-stage-field parameters, mirroring
// `datePickerParametersSchema` above.
export const relativeDatePickerParametersSchema = z
  .strictObject({
    anchor: z.string().optional(),
    before: z.number().int().optional(),
    after: z.number().int().optional(),
  })
  .superRefine((parameters, ctx) => {
    if (parameters.anchor !== undefined) {
      if (!isIsoDate(parameters.anchor)) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            'The anchor date must be a real date, written as YYYY-MM-DD.',
          path: ['anchor'],
        });
      } else if (Number(parameters.anchor.slice(0, 4)) === 0) {
        ctx.addIssue({
          code: 'custom' as const,
          message:
            'The anchor date must be in the year 1 or later, because the date picker cannot show an earlier year.',
          path: ['anchor'],
        });
      }
    }
    if (parameters.before !== undefined && parameters.before < 0) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'The number of days before the anchor date cannot be negative.',
        path: ['before'],
      });
    }
    if (parameters.after !== undefined && parameters.after < 0) {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'The number of days after the anchor date cannot be negative.',
        path: ['after'],
      });
    }
    // `before` and `after` are independent non-negative offsets in opposite
    // directions from the anchor (earliest = anchor - before, latest =
    // anchor + after; see RelativeDatePicker, default before=180/after=0), so
    // there is no `before < after` relationship to enforce.
  });

const dateTimeRelativeDatePickerSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.datetime),
  component: z.enum(relativeDatePickerComponents).optional(),
  parameters: relativeDatePickerParametersSchema.optional(),
  validation: z.strictObject(validations).pick(datetimeValidations).optional(),
});

const textVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.text),
  component: z.enum(textComponents).optional(),
  validation: z.strictObject(validations).pick(textValidations).optional(),
});

// Thirteenth-wave Finding 2: an explicitly empty array is not the same as no
// `options` at all. fresco-ui's BooleanField defaults to Yes/No only when the
// prop is `undefined` (a destructuring default), so `options: []` renders a
// control with no buttons — unanswerable, and fatal on a required variable.
// `findValidationContradictions`'s `booleanDomain` models the same
// distinction.
//
// Twenty-eighth-wave Finding 1: that only holds once `component: 'Boolean'`
// IS this variable's own rendering — the refinement below anchors the
// rejection there. A componentless boolean is renderable by EITHER control
// `VARIABLE_TYPE_COMPONENTS['boolean']` lists (`Boolean` and `Toggle`; see
// `rejectValidationContradictions`'s Twenty-first/Twenty-sixth-wave findings
// above `booleanDomain`), and which one a participant actually sees is
// decided solely by the rendering surface — a NetworkComposer field's own
// required `component`, independent of the codebook — which this SHAPE rule
// (run per-variable, with no stage in scope) can never know. Rejecting
// `options: []` here for a componentless variable exclusively rendered by
// `Toggle` (which takes no `options` prop and is unconditionally two-valued)
// is a false rejection, and blocked identical v7 protocols from importing
// before the strip below existed. The empty-array rejection is therefore
// scoped to variables that EXPLICITLY declare `component: 'Boolean'`
// themselves — their own declared rendering needs the options it can never
// fill. The genuinely broken stage-level case — a NetworkComposer field that
// RENDERS a boolean through the `Boolean` control over a variable whose
// options are empty, whatever the codebook declares — is instead caught in
// schema.ts's `validateComposerFieldComponents`, where the rendering is
// actually known.
const booleanOptionsSchema = z.array(
  z.strictObject({
    label: localizedString(nonBlankText(), {
      format: 'markdown',
      lines: 'single',
    }),
    value: z.boolean(),
    negative: z.boolean().optional(),
  }),
);

const booleanBooleanVariableSchema = baseVariableSchema
  .extend({
    type: z.literal(VariableTypes.boolean),
    component: z.enum(booleanChoiceComponents).optional(),
    validation: z.strictObject(validations).pick(booleanValidations).optional(),
    options: booleanOptionsSchema.optional(), // This is different from the categorical options!
  })
  .superRefine((variable, ctx) => {
    if (
      variable.component === ComponentTypes.Boolean &&
      variable.options !== undefined &&
      variable.options.length === 0
    ) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'This Boolean attribute is answered with buttons, so it needs at least one option to show as a button.',
        path: ['options'],
      });
    }
  });

const booleanToggleVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.boolean),
  component: z.enum(booleanToggleComponents).optional(),
  validation: z.strictObject(validations).pick(booleanValidations).optional(),
});

// Options Schema for categorical and ordinal variables. Option values are
// strings or integers — booleans are not selectable option values (a migration
// coerces any legacy boolean values to strings). A binning stage needs at least
// two options to be usable, so require a minimum of two.
export const MINIMUM_VARIABLE_OPTIONS = 2;

// A string value is a name a researcher typed, and becomes an export column
// name, so it is held to the same rule as any other codebook name.
export const categoricalOptionValueSchema = z.union([
  z.number().int(),
  CodebookNameSchema,
]);

/**
 * The form in which two option values are compared. Answers are stored by
 * value and export formats write values as text, so `1` and `"1"` are one
 * value. Exact otherwise, with no case or Unicode folding, for the reason
 * `findDuplicateName` gives: Architect's editor folds as a researcher types,
 * but here the rule decides whether a protocol can be opened at all.
 *
 * The 8 to 9 migration removes duplicates by the same comparison, so a
 * protocol it produces always passes this schema.
 */
export const optionValueKey = (value: string | number): string => String(value);

const isOptionValue = (value: unknown): value is string | number =>
  typeof value === 'string' || typeof value === 'number';

/**
 * Whether a stored answer is the option value `value`, compared as the
 * schema compares option values (`optionValueKey`): an answer of `"1"` is the
 * option whose value is `1`. A yes/no option's value is matched exactly.
 */
export const isSameOptionValue = (answer: unknown, value: unknown): boolean =>
  answer === value ||
  (isOptionValue(answer) &&
    isOptionValue(value) &&
    optionValueKey(answer) === optionValueKey(value));

/** A new, random option id, for a categorical or ordinal option being created. */
export const createOptionId = (): ProtocolObjectId => createProtocolObjectId();

// Each option has an id, by which text chooses a version for it (see
// `optionCaseKey`). Answers are still stored, and exported, by `value`.
const categoricalOptionsSchema = z
  .array(
    z.strictObject({
      id: protocolObjectId('option'),
      label: localizedString(nonBlankText(), {
        format: 'markdown',
        lines: 'single',
      }),
      value: categoricalOptionValueSchema,
    }),
  )
  .min(MINIMUM_VARIABLE_OPTIONS)
  // Two options with one value store the same answer, so the participant's
  // choice between them cannot be recovered, and their export columns
  // collide.
  .superRefine((options, ctx) => {
    const seen = new Set<string>();
    options.forEach((option, index) => {
      const key = optionValueKey(option.value);
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `Options contain duplicate value "${key}". Each option needs a value of its own; a number and text that read the same, such as 1 and "1", are the same value.`,
          path: [index, 'value'],
        });
      }
      seen.add(key);
    });
  });

const ordinalVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.ordinal),
  component: z.enum(ordinalComponents).optional(),
  options: categoricalOptionsSchema,
  validation: z.strictObject(validations).pick(ordinalValidations).optional(),
});

const categoricalVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.categorical),
  component: z.enum(categoricalComponents).optional(),
  options: categoricalOptionsSchema,
  validation: z
    .strictObject(validations)
    .pick(categoricalValidations)
    .optional(),
});

const layoutVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.layout),
});

const locationVariableSchema = baseVariableSchema.extend({
  type: z.literal(VariableTypes.location),
});

const variableSchemas = [
  textVariableSchema,
  numberVariableSchema,
  scalarVariableSchema,
  booleanBooleanVariableSchema,
  booleanToggleVariableSchema,
  ordinalVariableSchema,
  categoricalVariableSchema,
  dateTimeDatePickerSchema,
  dateTimeRelativeDatePickerSchema,
  layoutVariableSchema,
  locationVariableSchema,
] as const;
export const VariableSchema = z.union([...variableSchemas]);

export type Variable = z.infer<typeof VariableSchema>;

type VariablesRecord = Record<string, Variable>;

// `encrypted` is only meaningful on node text variables: decryption returns a
// string (so non-text values come back mistyped) and the ego/edge write paths
// never apply encryption. Reject it everywhere else; a migration strips it.
const rejectEncryptedOnNonTextNode = (
  variables: VariablesRecord,
  ctx: z.RefinementCtx,
) => {
  for (const [key, variable] of Object.entries(variables)) {
    if (variable.encrypted && variable.type !== 'text') {
      ctx.addIssue({
        code: 'custom' as const,
        message: 'Only a text attribute can be encrypted.',
        path: [key, 'encrypted'],
      });
    }
  }
};

const rejectEncrypted =
  (entity: 'Ego' | 'Edge') =>
  (variables: VariablesRecord, ctx: z.RefinementCtx) => {
    for (const [key, variable] of Object.entries(variables)) {
      if (variable.encrypted) {
        ctx.addIssue({
          code: 'custom' as const,
          message: `An attribute of ${entity === 'Ego' ? 'the ego' : 'an edge'} cannot be encrypted.`,
          path: [key, 'encrypted'],
        });
      }
    }
  };

// Ego variables cannot use 'unique' validation — the interview's unique check
// throws for the ego entity. A migration strips it from existing protocols.
const rejectEgoUnique = (variables: VariablesRecord, ctx: z.RefinementCtx) => {
  for (const [key, variable] of Object.entries(variables)) {
    if (
      'validation' in variable &&
      variable.validation &&
      'unique' in variable.validation &&
      variable.validation.unique
    ) {
      ctx.addIssue({
        code: 'custom' as const,
        message:
          'An attribute of the ego cannot use the Unique value rule, because there is only one ego.',
        path: [key, 'validation', 'unique'],
      });
    }
  }
};

// Contradictory validation-rule combinations (inverted bounds, impossible
// reference structures, disjoint bounds) are rejected at the record level —
// the analyser needs every sibling variable in scope. The v7→v8 migration
// strips the same combinations from existing protocols.
const rejectValidationContradictions = (
  variables: VariablesRecord,
  ctx: z.RefinementCtx,
) => {
  for (const contradiction of findValidationContradictions(variables)) {
    const anchor = contradiction.strips[0];
    ctx.addIssue({
      code: 'custom' as const,
      message: contradictionSentence(
        contradiction,
        contradiction.variableIds.map((id) => variables[id]?.name ?? id),
      ),
      path: [anchor.variableId, 'validation', anchor.rule],
    });
  }
};

type AllKeys<T> = T extends unknown ? keyof T : never;
export type VariablePropertyKey = AllKeys<Variable>;

type AllValues<T> = T extends unknown ? T[keyof T] : never;
export type VariablePropertyValue = AllValues<Variable>;

const checkDuplicateVariableNames = (
  variables: Record<string, Variable>,
  ctx: z.RefinementCtx,
) => {
  const variableNames = getVariableNames(variables);
  const duplicateVarName = findDuplicateName(variableNames);
  if (duplicateVarName) {
    ctx.addIssue({
      code: 'custom' as const,
      message: `Duplicate attribute name "${duplicateVarName}"`,
      path: [],
    });
  }
};
const variableRecord = () =>
  codebookRecord(VariableIdSchema, VariableSchema, 'variable');

export const VariablesSchema = variableRecord()
  .superRefine(checkDuplicateVariableNames)
  .superRefine(rejectEncryptedOnNonTextNode)
  .superRefine(rejectValidationContradictions);

export const EdgeVariablesSchema = variableRecord()
  .superRefine(checkDuplicateVariableNames)
  .superRefine(rejectEncrypted('Edge'))
  .superRefine(rejectValidationContradictions);

export const EgoVariablesSchema = variableRecord()
  .superRefine(checkDuplicateVariableNames)
  .superRefine(rejectEncrypted('Ego'))
  .superRefine(rejectEgoUnique)
  .superRefine(rejectValidationContradictions);
export type Variables = z.infer<typeof VariablesSchema>;
