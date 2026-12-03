import { invariant } from 'es-toolkit';

import type { ValidationPropsCatalogue } from '@codaco/fresco-ui/form/Field/types';
import {
  type LocalizedString,
  type PatternRule,
  type Variable,
  VARIABLE_REFERENCE_VALIDATIONS,
} from '@codaco/protocol-validation';

type ValidatedField = {
  type: Variable['type'];
  variable: string;
  validation?: Record<string, unknown>;
};

/**
 * Read a rule off the protocol's untyped validation object, asserting its
 * type rather than casting it. A malformed value cannot survive schema
 * validation, so reaching one of these invariants means the protocol
 * bypassed the schema — fail loudly and name the culprit rather than feeding
 * a bad parameter to a validator that would report a generic
 * "An error occurred while validating."
 */
function readRule<T>(
  validation: Record<string, unknown>,
  key: string,
  variable: string,
  expected: string,
  isValid: (value: unknown) => value is T,
): T | undefined {
  const value = validation[key];
  if (value === undefined) return undefined;
  invariant(
    isValid(value),
    `Variable "${variable}" declares a "${key}" validation of ${typeof value}, but ${expected} is required.`,
  );
  return value;
}

type ReferenceRule = (typeof VARIABLE_REFERENCE_VALIDATIONS)[number];

/**
 * `sameAs` and `differentFrom` pass the referenced variable id straight to the
 * validator; every other reference rule compares values and needs the id
 * wrapped with the owning variable's type. Deriving the comparison keys from
 * the schema's canonical list means a reference rule added there cannot be
 * silently dropped here — it arrives in this loop, and only a rule the Field
 * catalogue also knows about typechecks.
 */
const isComparisonRule = (
  rule: ReferenceRule,
): rule is Exclude<ReferenceRule, 'sameAs' | 'differentFrom'> =>
  rule !== 'sameAs' && rule !== 'differentFrom';

const COMPARISON_RULES =
  VARIABLE_REFERENCE_VALIDATIONS.filter(isComparisonRule);

const isBoolean = (value: unknown): value is boolean =>
  typeof value === 'boolean';
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && !Number.isNaN(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isLocalizedString = (value: unknown): value is LocalizedString =>
  isRecord(value) &&
  Object.keys(value).length > 0 &&
  Object.values(value).every(isString);
const isPatternRule = (value: unknown): value is PatternRule =>
  isRecord(value) &&
  isString(value.regex) &&
  value.regex.length > 0 &&
  isLocalizedString(value.hint) &&
  isLocalizedString(value.errorMessage);

/**
 * The Field validation props a protocol field takes: the catalogue Field
 * documents, and `email`, which fresco-ui validates (its `email` rule) but
 * which the catalogue does not list.
 */
export type FieldValidationProps = Partial<ValidationPropsCatalogue> & {
  email?: boolean;
};

/**
 * The words a field shows the participant, in the language of the interview.
 * The protocol's own sentences (a pattern rule's hint and error) are
 * translatable strings, so the caller, which knows the language, resolves
 * them.
 */
export type ResolveFieldText = (text: LocalizedString) => string;

/**
 * Map a codebook variable's validation object onto Field validation props.
 * Extracted from useProtocolForm so the synthetic-data conformance test can
 * assert against exactly the props the interview renders with.
 */
export function buildFieldValidationProps(
  field: ValidatedField,
  resolveText: ResolveFieldText,
): FieldValidationProps {
  const props: FieldValidationProps = {};
  const validation = field.validation;
  if (!validation) return props;

  const { variable } = field;
  const bool = (key: string) =>
    readRule(validation, key, variable, 'a boolean', isBoolean);
  const num = (key: string) =>
    readRule(validation, key, variable, 'a number', isNumber);
  const ref = (key: string) =>
    readRule(validation, key, variable, 'a variable id', isString);

  const required = bool('required');
  if (required !== undefined) props.required = required;

  for (const key of [
    'minLength',
    'maxLength',
    'minValue',
    'maxValue',
    'minSelected',
    'maxSelected',
  ] as const) {
    const value = num(key);
    if (value !== undefined) props[key] = value;
  }

  if (bool('email') === true) props.email = true;

  // The participant cannot read the expression, so the rule carries the
  // sentences shown in its place, in each of the protocol's languages.
  const pattern = readRule(
    validation,
    'pattern',
    variable,
    'a regular expression with a hint and an error message',
    isPatternRule,
  );
  if (pattern !== undefined) {
    props.pattern = {
      regex: pattern.regex,
      hint: resolveText(pattern.hint),
      errorMessage: resolveText(pattern.errorMessage),
    };
  }

  // The protocol stores `unique` as a boolean, but the validator needs the
  // attribute name to collect other entities' values.
  if (bool('unique') === true) props.unique = variable;

  const differentFrom = ref('differentFrom');
  if (differentFrom !== undefined) props.differentFrom = differentFrom;

  const sameAs = ref('sameAs');
  if (sameAs !== undefined) props.sameAs = sameAs;

  for (const key of COMPARISON_RULES) {
    const attribute = ref(key);
    if (attribute !== undefined) props[key] = { attribute, type: field.type };
  }

  return props;
}
