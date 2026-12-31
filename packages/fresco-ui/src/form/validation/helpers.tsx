import { z } from 'zod/mini';

import { commonMessages } from '@codaco/app-i18n/common';
import {
  createAppIntl,
  formatMessageError,
  type IntlShape,
} from '@codaco/app-i18n/messages';

import { UnorderedList } from '../../typography/UnorderedList';
import type {
  CustomFieldValidation,
  FieldValidationFunction,
  FieldValue,
  ValidationContext,
  ValidationResult,
} from '../store/types';
import { validations } from './functions';
import isUnanswered from './utils/isUnanswered';

let defaultHelperIntl: IntlShape | undefined;

// English fallback for callers that thread no intl — see the seam note on
// `ValidationFunction` in ./functions.ts.
const helperIntl = (intl?: IntlShape): IntlShape => {
  if (intl) return intl;
  defaultHelperIntl ??= createAppIntl({ locale: 'en' });
  return defaultHelperIntl;
};

/**
 * Validates a field value against a validation schema.
 *
 * This function handles both static Zod schemas and dynamic validation functions
 * that generate schemas based on form state. It uses Zod's `safeParseAsync` for
 * non-throwing validation that returns a discriminated union result.
 *
 * @template T - The Zod schema type, defaults to `z.ZodMiniType`
 *
 * @param value - The field value to validate
 * @param validation - Either a Zod schema directly, or a function that receives
 *   the current form values and returns a Zod schema (sync or async)
 * @param formValues - Current values of all form fields, used when validation
 *   depends on other field values (e.g., sameAs, differentFrom validations)
 *
 * @returns A promise resolving to a `ValidationResult<T>`:
 *   - On success: `{ success: true, data: T }` where data is the parsed value
 *   - On failure: `{ success: false, error: z.ZodError }` containing validation issues
 */
export async function validateFieldValue<T extends z.ZodMiniType>(
  value: unknown,
  validation: FieldValidationFunction,
  formValues: Record<string, FieldValue>,
): Promise<ValidationResult<T>> {
  const schema =
    typeof validation === 'function'
      ? await validation(formValues)
      : validation;

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the validation is a ZodMiniType of the caller's T, but the compiler only sees the base type, so it cannot tie the parse result back to ValidationResult<T>
  return (await schema.safeParseAsync(value)) as ValidationResult<T>;
}

/**
 * A rule that judges a whole field value and answers with the message to show,
 * or nothing when the value passes.
 *
 * The shape a rule takes when it is a piece of domain reasoning rather than a
 * constraint from this catalogue — "every option needs a unique value", "every
 * row needs a value in each column". Such a rule has no parameter to name and
 * no hint to render; it has an explanation, and the explanation is its result.
 */
export type MessageRule = (
  value: unknown,
  formValues: Record<string, FieldValue>,
) => string | undefined;

/**
 * Turns plain message rules into the `custom` entry `Field` accepts.
 *
 * Exported because a consumer that owns rules like these — an array editor
 * whose whole list is one field value, above all — would otherwise need Zod as
 * a dependency purely to say "this value is wrong, and here is why". The rules
 * themselves stay plain functions, so they can be read, reused and tested
 * without a schema in sight.
 *
 * The first failing rule wins, matching how a field reports one error at a
 * time: a value that is both incomplete and malformed should say what is
 * missing before it is told the missing part is wrong.
 */
export function messageRuleValidation(
  rules: readonly MessageRule[],
  hint?: string,
): CustomFieldValidation {
  return {
    schema: (formValues: Record<string, FieldValue>) =>
      z.unknown().check(
        z.superRefine((value, ctx) => {
          for (const rule of rules) {
            const message = rule(value, formValues);
            if (message === undefined) continue;
            ctx.addIssue({
              code: 'custom',
              input: value,
              message,
              path: [],
            });
            return;
          }
        }),
      ),
    // Omitted rather than empty when the caller has nothing to promise up
    // front: a hint is a sentence shown to a person, and the absence of one is
    // "this rule has nothing to say until it fails", not "it says nothing".
    ...(hint !== undefined ? { hint } : {}),
  };
}

type ValidationName = keyof typeof validations;

const isValidationName = (key: string): key is ValidationName =>
  Object.hasOwn(validations, key);

/**
 * The validation context a field's props carry. `props` is the untyped bag of
 * everything a field was given, but `validationContext` is declared as a
 * `ValidationContext` on every route that fills it in.
 */
const validationContextOf = (
  props: Record<string, unknown>,
): ValidationContext | undefined =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the field props that fill this bag declare validationContext as ValidationContext | undefined; only the bag itself is untyped
  props.validationContext as ValidationContext | undefined;

/**
 * The `custom` validations a field's props carry, as the list `Field` accepts
 * them in either a single or array form.
 */
const customValidationsOf = (
  props: Record<string, unknown>,
): CustomFieldValidation[] => {
  if (!('custom' in props) || !props.custom) return [];
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the field props that fill this bag declare custom as CustomFieldValidation | CustomFieldValidation[]; only the bag itself is untyped
  const custom = props.custom as
    | CustomFieldValidation
    | CustomFieldValidation[];
  return Array.isArray(custom) ? custom : [custom];
};

/**
 * Builds the schema for one built-in validation from its prop value.
 */
const buildValidation = (
  name: ValidationName,
  parameter: unknown,
  formValues: Record<string, FieldValue>,
  context: ValidationContext | undefined,
  intl: IntlShape | undefined,
  valueLocale: string | undefined,
) => {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each factory is declared for its own parameter type, and a field's props are keyed by validation name, so the value under `name` is the one that factory documents
  const factory = validations[name] as (
    parameter: unknown,
    context?: ValidationContext,
    intl?: IntlShape,
    valueLocale?: string,
  ) => (formValues: Record<string, FieldValue>) => z.ZodMiniType;
  return factory(parameter, context, intl, valueLocale)(formValues);
};

/**
 * Helper function that parses component props and converts them into a validation
 * using functions from ~/components/ui/form/validation/index.ts.
 *
 * Exported for use by UnconnectedField.
 */
export function makeValidationFunction(
  props: Record<string, unknown>,
  intl?: IntlShape,
  valueLocale?: string,
) {
  const validationContext = validationContextOf(props);

  return (formValues: Record<string, FieldValue>) =>
    z.unknown().check(
      z.superRefine(async (fieldValue, ctx) => {
        let context = validationContext;
        // Every check that compares with the network passes an unanswered
        // field, so the network is not resolved for one. A network that
        // cannot be resolved (answers it holds are locked) then fails only
        // the fields that have an answer to compare.
        if (validationContext?.resolveNetwork && !isUnanswered(fieldValue)) {
          try {
            context = {
              ...validationContext,
              network: await validationContext.resolveNetwork(),
            };
          } catch (error) {
            // A host that can say why the network is unavailable rejects with
            // a message error, which the field shows, in the participant's
            // language, in place of the generic failure.
            const reason =
              error instanceof Error &&
              formatMessageError(error.message, helperIntl(intl)) !== undefined
                ? error.message
                : undefined;
            ctx.addIssue({
              code: 'custom',
              message:
                reason ??
                helperIntl(intl).formatMessage(commonMessages.genericError),
            });
            return;
          }
        }

        // Handle built-in validations from the validations object
        const validationEntries = Object.entries(props).flatMap(
          ([key, parameter]) =>
            isValidationName(key) && key !== 'custom'
              ? [[key, parameter] as const]
              : [],
        );

        for (const [validationName, parameter] of validationEntries) {
          try {
            const validationFn = buildValidation(
              validationName,
              parameter,
              formValues,
              context,
              intl,
              valueLocale,
            );

            const result = await validationFn.safeParseAsync(fieldValue);

            if (!result.success && result.error) {
              result.error.issues.forEach((issue) => {
                ctx.addIssue({
                  code: 'custom',
                  message: issue.message,
                  path: [...issue.path],
                });
              });
            }
          } catch (error) {
            // eslint-disable-next-line no-console -- the field shows only a general message, so the cause is logged
            console.error('Error while validating:', error);
            ctx.addIssue({
              code: 'custom',
              message: helperIntl(intl).formatMessage(
                commonMessages.genericError,
              ),
            });
          }
        }

        // Handle custom validations (single or array)
        for (const { schema } of customValidationsOf(props)) {
          try {
            // Resolve schema if it's a function
            const resolvedSchema =
              typeof schema === 'function'
                ? await schema(formValues, context)
                : schema;

            const result = await resolvedSchema.safeParseAsync(fieldValue);

            if (!result.success && result.error) {
              result.error.issues.forEach((issue) => {
                ctx.addIssue({
                  code: 'custom',
                  message: issue.message,
                  path: [...issue.path],
                });
              });
            }
          } catch (error) {
            // eslint-disable-next-line no-console -- the field shows only a general message, so the cause is logged
            console.log('custom validation error', error);
            ctx.addIssue({
              code: 'custom',
              message: helperIntl(intl).formatMessage(
                commonMessages.genericError,
              ),
            });
          }
        }
      }),
    );
}

/**
 * Helper function that generates a human readable summary of the validation rules
 * applied to a field by extracting hint metadata from each validation schema.
 *
 * Exported for use by UnconnectedField.
 */
export function makeValidationHints(
  props: Record<string, unknown>,
  intl?: IntlShape,
  valueLocale?: string,
) {
  const validationContext = validationContextOf(props);

  const validationEntries = Object.entries(props).flatMap(([key, parameter]) =>
    isValidationName(key) && key !== 'custom'
      ? [[key, parameter] as const]
      : [],
  );

  const hints: string[] = [];

  for (const [validationName, parameter] of validationEntries) {
    // Skip required=false or other falsy values that indicate no validation
    if (validationName === 'required' && parameter !== true) {
      continue;
    }

    try {
      // Pass empty object as formValues since we just need metadata
      const validationFn = buildValidation(
        validationName,
        parameter,
        {},
        validationContext,
        intl,
        valueLocale,
      );

      // Extract hint from the schema's metadata via global registry
      const meta = z.globalRegistry.get(validationFn);
      if (meta?.hint) {
        hints.push(meta.hint);
      }
    } catch {
      // If we can't get the hint (e.g., missing context for some validations),
      // skip this validation's hint
      // eslint-disable-next-line no-console
      console.warn(`Could not extract hint for validation: ${validationName}`);
    }
  }

  // Handle custom validation hints
  for (const { hint } of customValidationsOf(props)) {
    // A rule with nothing to promise up front contributes no bullet — an
    // absent or empty hint would otherwise render as an empty list item, and
    // a field whose only rule is such a one would grow a list holding
    // nothing at all.
    if (hint) {
      hints.push(hint);
    }
  }

  if (hints.length === 0) {
    return null;
  }

  return (
    <UnorderedList className="mb-0!">
      {hints.map((hint, index) => (
        <li key={index}>{hint}</li>
      ))}
    </UnorderedList>
  );
}

/**
 * Validation keys that are also valid HTML attributes and should reach the
 * underlying component for native constraint UI (e.g. `<input type="date">`
 * honouring `min`/`max` in its picker) in addition to driving validation.
 */
const DUAL_USE_VALIDATION_KEYS = new Set(['min', 'max']);

export function filterValidationProps(
  props: Record<string, unknown>,
): Record<string, unknown> {
  const filtered: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (!isValidationName(key) || DUAL_USE_VALIDATION_KEYS.has(key)) {
      filtered[key] = value;
    }
  }
  return filtered;
}
