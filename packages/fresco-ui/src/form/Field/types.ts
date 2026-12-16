import type { JSONContent } from '@tiptap/core';
import type { ReactNode } from 'react';

import type { Variable } from '@codaco/protocol-validation';

import type { PresentationalText } from '../../PresentationalText';
import type { FieldNameMode } from '../FieldNamespace';
import type { CustomFieldValidation, ValidationContext } from '../store/types';
import type { ValidationPropKey } from '../validation/functions';
import type { InlineControlWidth } from './fieldLayout';

/**
 * Parameter type for variable comparison validations
 * (greaterThanVariable, lessThanVariable, greaterThanOrEqualToVariable, lessThanOrEqualToVariable)
 */
type VariableComparisonParam = {
  attribute: string;
  type: Variable['type'];
};

/**
 * Type representing all possible values for a form field.
 *
 * A connected control declares a narrower value type than this union, but is
 * handed the stored value verbatim and must render any shape of it without
 * throwing — see the contract on `useField`'s `fieldProps.value`.
 */
export type FieldValue =
  | string
  | (string | number | boolean | Record<string, unknown>)[]
  | number
  | boolean
  | Record<string, unknown>
  | JSONContent //
  | undefined;

// ═══════════════════════════════════════════════════════════════
// Type utilities for field component validation
// ═══════════════════════════════════════════════════════════════

/**
 * Extract value type from a component's props.
 * Uses direct property access instead of conditional type inference
 * to properly handle optional value properties.
 * Returns `never` if the component doesn't have a value prop.
 */
export type ExtractValue<C extends ValidFieldComponent> =
  'value' extends keyof React.ComponentProps<C>
    ? Exclude<React.ComponentProps<C>['value'], undefined>
    : never;

/**
 * Constraint for valid field components. Concrete field components have
 * narrower value types (e.g. InputField only accepts string|number) than
 * the FieldValue union, and contravariance in React.ComponentType<P> means
 * any non-`any` constraint forces consumers to handle the entire union.
 * The `any` here is load-bearing: Field/UnconnectedField are still generic
 * over `C extends ValidFieldComponent`, so `React.ComponentProps<C>`
 * recovers the consumer's concrete prop shape at every call site.
 */
// oxlint-disable-next-line typescript/no-explicit-any -- see comment above
export type ValidFieldComponent = React.ComponentType<any>;

// ═══════════════════════════════════════════════════════════════
// Value-based validation prop inference
// ═══════════════════════════════════════════════════════════════

/**
 * Common validation props available for all field value types.
 * These validations make sense regardless of the underlying data type.
 */
type CommonValidationProps = {
  required?: boolean | string;
  custom?: CustomFieldValidation | CustomFieldValidation[];
  unique?: string;
  sameAs?: string;
  differentFrom?: string;
  greaterThanVariable?: VariableComparisonParam;
  lessThanVariable?: VariableComparisonParam;
  greaterThanOrEqualToVariable?: VariableComparisonParam;
  lessThanOrEqualToVariable?: VariableComparisonParam;
};

/**
 * Validation props specific to string values.
 */
type StringValidationProps = {
  minLength?: number;
  maxLength?: number;
  /** The answer must be an email address. `false` applies no rule. */
  email?: boolean;
  pattern?: { regex: string; hint: string; errorMessage: string };
};

/**
 * Validation props specific to number values.
 */
type NumberValidationProps = {
  minValue?: number;
  maxValue?: number;
};

/**
 * Validation props specific to array values.
 */
type ArrayValidationProps = {
  minSelected?: number;
  maxSelected?: number;
};

/**
 * Validation props shared by ordered-value fields: HTML date/month/week/time/
 * datetime-local use ISO strings, number/range use numbers. Matches the
 * semantics of the `min`/`max` HTML attributes.
 */
type OrderedValidationProps = {
  min?: string | number;
  max?: string | number;
};

/**
 * Combined catalogue of all validation props
 */
export type ValidationPropsCatalogue = CommonValidationProps &
  StringValidationProps &
  NumberValidationProps &
  ArrayValidationProps &
  OrderedValidationProps;

/**
 * Infers the appropriate validation props based on the field's value type.
 * - All fields get CommonValidationProps (required, custom, unique, sameAs, etc.)
 * - String fields additionally get minLength, maxLength, email, pattern, min, max
 * - Number fields additionally get minValue, maxValue, min, max
 * - Array fields additionally get minSelected, maxSelected
 */
export type ValidationPropsForValue<V> = CommonValidationProps &
  (V extends string
    ? StringValidationProps & OrderedValidationProps
    : unknown) &
  (V extends number
    ? NumberValidationProps & OrderedValidationProps
    : unknown) &
  (V extends unknown[] ? ArrayValidationProps : unknown);

// ═══════════════════════════════════════════════════════════════
// Utility type for creating field component prop definitions
// ═══════════════════════════════════════════════════════════════

/**
 * Utility type for defining field component props.
 *
 * Combines:
 * - FieldValueProps<V> - value and onChange with the specified value type
 * - InjectedFieldProps - aria props, onBlur, disabled, readOnly
 * - Element props from TElement (minus conflicts)
 * - Custom props via TCustom
 *
 * Note: Validation props are NOT included here - they are handled by the
 * Field component and passed to useField. Field components don't receive
 * validation props directly.
 *
 * @example
 * ```typescript
 * type InputFieldProps = CreateFormFieldProps<
 *   string,
 *   'input',
 *   { size?: 'sm' | 'md' | 'lg'; prefixComponent?: ReactNode; }
 * >;
 * ```
 */
export type CreateFormFieldProps<
  V extends FieldValue,
  TElement extends keyof React.JSX.IntrinsicElements,
  TCustom = unknown,
> = FieldValueProps<V> &
  InjectedFieldProps &
  Omit<
    React.JSX.IntrinsicElements[TElement],
    keyof FieldValueProps<V> | keyof InjectedFieldProps | keyof TCustom
  > &
  TCustom;

// ═══════════════════════════════════════════════════════════════
// Field component prop types
// ═══════════════════════════════════════════════════════════════

/**
 * Props that Field injects into field components.
 *
 * These props are marked optional because field components need to support
 * two usage patterns:
 *
 * 1. **Within Field** (primary pattern): Field always provides these props
 *    via useField hook. Components receive id, name, aria-describedby, etc.
 *    automatically. (Validation-on-blur is handled at the field container,
 *    so onBlur is not injected.)
 *
 * 2. **Standalone** (secondary pattern): Components like InputField, SelectField,
 *    and ToggleField are sometimes used outside of Field for simple controlled
 *    inputs (e.g., in data tables, settings panels). In these cases, the
 *    consumer provides only value/onChange and optionally disabled/readOnly.
 *
 * Because field components use the CreateFormFieldProps utility type, they
 * must accept these props as optional to support both patterns.
 * Making these optional allows both patterns while maintaining type safety.
 * The Field component guarantees these are always provided in pattern 1.
 */
export type InjectedFieldProps = {
  'id'?: string;
  'name'?: string;
  /**
   * Validate-on-blur is now container-scoped: Field listens for focusout on
   * the field container, so components no longer need to forward a blur to
   * their focusable element to drive validation. This remains available for
   * standalone use (a native blur passed by a consumer outside Field).
   */
  'onBlur'?: (e: React.FocusEvent) => void;
  'onFocus'?: (e: React.FocusEvent) => void;
  'aria-label'?: string;
  'aria-required'?: boolean;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  'aria-labelledby'?: string;
  'aria-disabled'?: boolean;
  'aria-readonly'?: boolean;
  'disabled'?: boolean;
  'readOnly'?: boolean;
};

/**
 * Value/onChange props for field components. Must be implemented by all
 * field components (ensured via CreateFormFieldProps utility type).
 */
export type FieldValueProps<V extends FieldValue> = {
  value?: V | undefined;
  onChange?: (value: V | undefined) => void;
};

/**
 * Handle a control rendered inside a field's slot (e.g. a prefix/suffix
 * "Generate" button) can use to read and set the field's value without
 * importing the form store or knowing the field name. Delivered to function
 * slots via FieldController context.
 */
export type FieldSlotController = {
  /** Fully-resolved field name (including any namespace prefix). */
  name: string;
  /** Current field value. */
  value: FieldValue;
  /**
   * Set the field value. Routes through the field's change handler, so a
   * pre-existing error clears immediately once the field has been blurred.
   */
  setValue: (value: FieldValue) => void;
  /** Validate the field now. */
  validate: () => void;
  /** Move DOM focus to the field's primary input. */
  focusInput: () => void;
};

/**
 * Props for the Field component itself.
 * Generic over C (the component type) to enable type inference.
 */
type FieldOwnProps<C extends ValidFieldComponent> = {
  /** Unique field name, used as the key in form state. */
  name: string;
  /**
   * Interpret `name` as a structural path or as one opaque output key.
   * Protocol-authored variable IDs must use `opaque`.
   * `legacy` preserves the historical dot and terminal numeric-bracket rules.
   * @default legacy
   */
  nameMode?: FieldNameMode;
  /**
   * Strings retain protocol Markdown; React nodes support literal rich labels.
   * A `PresentationalText` object is Markdown shown under its own `lang`/`dir`.
   */
  label: ReactNode | PresentationalText;
  /** Supplementary text rendered below the label. */
  hint?: ReactNode | PresentationalText;
  /**
   * Visually hide the label while keeping it as the control's accessible name.
   * Use when a surrounding heading already names the field, so the redundant
   * visible label is dropped without stripping the screen-reader name.
   * @default false
   */
  labelHidden?: boolean;
  /**
   * When true, renders the label and control on the same horizontal row
   * with the hint grouped beneath the label.
   * @default false
   */
  inline?: boolean;
  /**
   * How an `inline` field divides its width between its label and its
   * control while they are side by side: as wide as the control is drawn
   * (`'content'`), or half each (`'half'`), for a control that fills the
   * width it is given.
   * @default 'content'
   */
  inlineControlWidth?: InlineControlWidth;
  /** Value the field starts with before user interaction. */
  initialValue?: ExtractValue<C> | undefined;
  /**
   * When true, renders a human-readable summary of the field's validation
   * rules (e.g. "required", "between 8 and 64 characters") below the hint.
   * @default false
   */
  showValidationHints?: boolean;
  /** Prevents user interaction and dims the control. */
  disabled?: boolean;
  /** Allows the value to be read but not changed. */
  readOnly?: boolean;
  /**
   * Context required for context-dependent validations like unique, sameAs, etc.
   */
  validationContext?: ValidationContext;
  /**
   * When true, validates the field on change instead of waiting for blur.
   * Validation is debounced to avoid excessive calls while typing.
   * Useful for async validation where immediate feedback is desired.
   */
  validateOnChange?: boolean;
  /**
   * Debounce delay in milliseconds for validateOnChange.
   * Only applies when validateOnChange is true.
   * @default 300
   */
  validateOnChangeDelay?: number;
  /**
   * Escape hatch: validate when focus moves to an in-field control instead of
   * only when focus leaves the whole field.
   * @default false
   */
  validateOnControlBlur?: boolean;
};

/**
 * Full props for Field, combining Field's own props with the component's props.
 * Excludes value/onChange/InjectedFieldProps since Field provides these.
 * Also excludes validation prop keys to avoid conflicts with native HTML attributes
 * (e.g., HTML input's `pattern` attribute vs our validation `pattern` object).
 * Validation props are inferred based on the component's value type.
 */
export type FieldProps<C extends ValidFieldComponent> = FieldOwnProps<C> &
  // The field shows its own label and hint and never hands them to the
  // control, so a control's own `label` (a Boolean's legend) does not narrow
  // what the field can show.
  Omit<
    React.ComponentProps<C>,
    | keyof InjectedFieldProps
    | keyof FieldValueProps<FieldValue>
    | ValidationPropKey
    | 'label'
    | 'hint'
  > &
  ValidationPropsForValue<ExtractValue<C>> & {
    component: C;
  };
