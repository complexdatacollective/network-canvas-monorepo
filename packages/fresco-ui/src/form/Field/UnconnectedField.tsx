'use client';

import { LayoutGroup } from 'motion/react';
import { createElement, type ReactNode, useId } from 'react';

import type { PresentationalText } from '../../PresentationalText';
import type { ValidationContext } from '../store/types';
import type { ValidationPropKey } from '../validation/functions';
import { BaseField } from './BaseField';
import { fieldDescribedBy, fieldElementIds } from './fieldElements';
import type { InlineControlWidth } from './fieldLayout';
import type {
  ExtractValue,
  ValidationPropsForValue,
  ValidFieldComponent,
} from './types';

// Keys that UnconnectedField injects into the component —
// only these need to be omitted from the consumer-facing type.
type ManagedKeys = 'id' | 'aria-required' | 'aria-describedby';

/**
 * Props for the Field component itself.
 * Generic over C (the component type) to enable type inference.
 */
type FieldOwnProps<C extends ValidFieldComponent> = {
  name: string;
  label: ReactNode | PresentationalText;
  /**
   * Visually hide the label while keeping it as the control's accessible name.
   * Use when a surrounding heading already names the field.
   */
  labelHidden?: boolean;
  hint?: ReactNode | PresentationalText;
  inline?: boolean;
  /** See `InlineControlWidth`. */
  inlineControlWidth?: InlineControlWidth;
  initialValue?: ExtractValue<C> | undefined;
  showValidationHints?: boolean;
  disabled?: boolean;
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
};

type UnconnectedFieldProps<C extends ValidFieldComponent> = FieldOwnProps<C> &
  Omit<React.ComponentProps<C>, ValidationPropKey | ManagedKeys> &
  ValidationPropsForValue<ExtractValue<C>> & {
    component: C;
    errors?: string[];
    showErrors?: boolean;
  };

/**
 * UnconnectedField renders a field with consistent styling but without
 * connecting to form context. Use this for standalone fields or when
 * managing state externally.
 *
 * For fields that should connect to form context, use Field instead.
 *
 * @example
 * ```tsx
 * <UnconnectedField
 *   label="Username"
 *   component={Input}
 *   value={username}
 *   onChange={setUsername}
 * />
 * ```
 */
export default function UnconnectedField<C extends ValidFieldComponent>({
  name,
  label,
  labelHidden,
  hint,
  inline,
  inlineControlWidth,
  errors,
  showErrors,
  component,
  ...componentProps
}: UnconnectedFieldProps<C>) {
  const id = useId();
  const required = Boolean(componentProps.required);

  // Names exactly the elements BaseField renders below, through the same owner
  // the connected field uses. Unlike a connected field, this one is handed its
  // `errors` as a prop by a caller that already knows them, so the error region
  // is named only when it holds a message — there is no asynchronous arrival to
  // have already described.
  const describedBy = fieldDescribedBy(id, {
    required,
    hint: Boolean(hint),
    error: Boolean(errors?.length),
  });

  // Use createElement instead of JSX so we can hand React the merged props
  // without TS demanding they match the narrow ValidFieldComponent shape.
  // ValidFieldComponent only encodes the minimum required by Field — the
  // concrete component declared by the consumer accepts these merged props
  // because UnconnectedFieldProps is built from React.ComponentProps<C>.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- C is a generic component type, so TypeScript cannot see that these merged props are the ones its ComponentProps<C> accepts
  const mergedProps: React.ComponentProps<C> = {
    ...componentProps,
    id,
    name,
    'aria-required': required,
    'aria-labelledby':
      componentProps['aria-labelledby'] ?? fieldElementIds(id).label,
    'aria-describedby': describedBy || undefined,
  } as React.ComponentProps<C>;

  return (
    <LayoutGroup id={id}>
      <BaseField
        id={id}
        name={name}
        label={label}
        labelHidden={labelHidden}
        hint={hint}
        inline={inline}
        inlineControlWidth={inlineControlWidth}
        required={required}
        errors={errors}
        showErrors={showErrors}
        containerProps={{ 'data-field-name': name }}
      >
        {createElement(component, mergedProps)}
      </BaseField>
    </LayoutGroup>
  );
}
