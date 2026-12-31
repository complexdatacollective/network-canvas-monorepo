'use client';

import { debounce, isEqual } from 'es-toolkit';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useShallow } from 'zustand/react/shallow';

import { formatMessageError } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import type { PresentationalText } from '../../PresentationalText';
import { useFieldValueFormat } from '../ContentLocale';
import {
  type FieldElements,
  fieldDescribedBy,
  fieldElementIds,
} from '../Field/fieldElements';
import type {
  FieldSlotController,
  FieldValue,
  ValidationPropsCatalogue,
} from '../Field/types';
import {
  type FieldNameMode,
  resolveFieldName,
  resolveFieldPath,
  useFieldNamespace,
  useFieldNamespacePath,
} from '../FieldNamespace';
import { useFieldsDisabled } from '../FieldsDisabled';
import { useShouldDiscardFieldOnUnmount } from '../FieldUnmountPolicy';
import { useFormFieldScope } from '../store/formStoreProvider';
import type { FieldState, ValidationContext } from '../store/types';
import { validationPropKeys } from '../validation/functions';
import {
  makeValidationFunction,
  makeValidationHints,
} from '../validation/helpers';
import useFormStore from './useFormStore';

/**
 * Helper function to determine if a field should show an error message.
 *
 * For fields with validateOnChange: shows errors as soon as the field is dirty
 * and validation completes (no need to blur first).
 *
 * For fields without validateOnChange: shows errors after the field has been
 * blurred, is dirty, and validation has completed.
 */
export function shouldShowFieldError(
  fieldState: FieldState | undefined,
  fieldErrors: string[] | null,
  validateOnChange: boolean,
) {
  if (!fieldState) {
    return false;
  }

  const { meta } = fieldState;

  // Don't show errors while async validation is in progress
  if (meta.isValidating) {
    return false;
  }

  // Must have errors and be dirty
  if (!fieldErrors || fieldErrors.length === 0 || !meta.isDirty) {
    return false;
  }

  // With validateOnChange, show errors immediately after validation completes
  // Without it, wait until field has been blurred
  return validateOnChange || meta.isBlurred;
}

type UseFieldResult = {
  id: string;
  meta: {
    shouldShowError: boolean;
    errors: string[] | undefined;
    isValidating: boolean;
    isTouched: boolean;
    isBlurred: boolean;
    isDirty: boolean;
    isValid: boolean;
  };
  containerProps: {
    'data-field-name': string;
    'data-field-path': string; // Canonical internal key used to focus errors
    /** Which form this field belongs to; see `useFormFieldScope`. */
    'data-field-form': string | undefined;
    // Validate-on-blur is scoped to the whole field: this fires on focusout
    // bubbling from any descendant, so moving focus to an in-field control
    // (a slot button, a sibling radio…) does not validate prematurely.
    'onBlur': (e: React.FocusEvent<HTMLElement>) => void;
  };
  fieldProps: {
    /**
     * The stored value, verbatim — which is NOT necessarily a value of the
     * shape the control's own props declare.
     *
     * CONTRACT: a control connected through `Field`/`useField` MUST render
     * without throwing for any `FieldValue` shape it is handed.
     *
     * The form store owns the value, and the resets that follow a change of
     * type — an Architect rule swapping its attribute from boolean to
     * categorical, a cascade clearing a dependent field — run as observer
     * effects AFTER the render commits. So there is always a window of one
     * render in which a control is holding the previous field's value. A
     * control that throws during that render never commits it, the effect that
     * would have replaced the value never runs, and the value stays foreign:
     * the reset can only ever arrive behind a render that survived.
     *
     * Controls satisfy this by normalising for RENDERING alone —
     * `Array.isArray(v) ? v : []`, `typeof v === 'string' ? v : ''` — and
     * showing the empty/unselected state for that one pass. What `onChange`
     * emits for a real interaction is unaffected.
     *
     * Enforced for every control in `form/fields/**` by
     * `form/fields/__tests__/fieldValueContract.test.tsx`.
     */
    'value': FieldValue;
    'onChange': (value: FieldValue) => void;
    'disabled': boolean;
    'readOnly': boolean;
    'aria-required': boolean; // Indicates if the field is required
    'aria-invalid': boolean; // Indicates if the field is invalid
    // IDs of elements that provide additional information about the field.
    // `undefined` when the caller renders none of them, so the attribute is
    // omitted rather than emitted empty.
    'aria-describedby': string | undefined;
    // ID of the visible field label. `undefined` when the caller renders no
    // label element — a reference to one that does not exist would displace
    // the control's own `aria-label` and leave it unnamed.
    'aria-labelledby': string | undefined;
    'aria-disabled': boolean; // Indicates if the field is disabled
    'aria-readonly': boolean; // Indicates if the field is read-only
  };
  /**
   * Handle for controls rendered inside the field (slot buttons, etc.) to read
   * and set the value. Field delivers this to function slots via context.
   */
  controller: FieldSlotController;
  validationSummary?: ReactNode;
};

/** Default debounce delay for validateOnChange in milliseconds */
const DEFAULT_VALIDATE_ON_CHANGE_DELAY = 1000;

type UseFieldConfig = {
  name: string;
  nameMode?: FieldNameMode;
  initialValue?: FieldValue;
  showValidationHints?: boolean;
  /**
   * Context required for context-dependent validations like unique, sameAs, etc.
   */
  validationContext?: ValidationContext;
  disabled?: boolean;
  readOnly?: boolean;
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
   * Escape hatch: validate when focus moves to an in-field control (a slot
   * button, a sibling control…) instead of only when focus leaves the whole
   * field. Off by default — the field is the unit of focus.
   */
  validateOnControlBlur?: boolean;
  /**
   * The caller's own hint content, if any. Only its presence matters here:
   * it shares the `${id}-hint` element with the validation summary, and
   * `aria-describedby` must not name an element that was never rendered.
   */
  hint?: ReactNode | PresentationalText;
  /**
   * Which of the elements `fieldElementIds` names the caller actually renders.
   *
   * `fieldProps` points `aria-labelledby` and `aria-describedby` at those IDs,
   * and an IDREF that resolves to nothing is worse than no reference at all: a
   * dangling `aria-labelledby` outranks the control's own `aria-label` in the
   * accessible-name computation, so the control can end up with no name.
   *
   * Defaults to naming nothing, so a caller that spreads `fieldProps` onto
   * markup of its own is correct without knowing this option exists. `Field`,
   * which renders the control inside a `BaseField`, passes
   * `BASE_FIELD_ELEMENTS` from the same file as that markup; a caller that
   * renders only its own `FieldErrors` region passes `{ error: true }`.
   */
  renderedElements?: FieldElements;
} & Partial<ValidationPropsCatalogue>;

// A caller that says nothing renders none of BaseField's elements, so
// `fieldProps` names none of them. Hoisted so the default is one stable object.
const NO_FIELD_ELEMENTS: FieldElements = {};

/**
 * The rules the validators implement, typed as props a field takes. The
 * assignment does not compile while a rule is missing from
 * `ValidationPropsCatalogue`, which would leave a typed caller no way to set
 * it except through a type of its own.
 */
const catalogedRuleKeys: readonly (keyof ValidationPropsCatalogue)[] =
  validationPropKeys;

/**
 * Returns the previous `value` while the new one is equal to it by content.
 * Callers build array and object initial values inline (`initialValue={[]}`,
 * `initialValue={ids.map(...)}`), so identity changes on every render while
 * the content does not.
 */
function useStableByValue<T>(value: T): T {
  const [stable, setStable] = useState(() => value);
  if (stable !== value && !isEqual(stable, value)) {
    setStable(() => value);
    return value;
  }
  return stable;
}

export function useField(config: UseFieldConfig): UseFieldResult {
  const {
    name,
    nameMode = 'legacy',
    initialValue: initialValueProp,
    showValidationHints = false,
    validationContext,
    hint,
    renderedElements = NO_FIELD_ELEMENTS,
    ...validationProps
  } = config;

  // The field layer is where validation copy becomes text: the rules build
  // message descriptors, and this formatter (the host's when a provider is
  // mounted, an English one otherwise) renders them, so what reaches the form
  // store, `onSubmitInvalid`, and Zod issues stays a plain string.
  const intl = useAppIntl();
  // The language the field's values are shown in, which a value written into
  // a validation message is formatted in too.
  const valueLocale = useFieldValueFormat().locale;

  // The registration effect below depends on the initial value, and
  // re-registering a field first unregisters it, which drops its standing
  // errors. A caller that rebuilds an equal array on every render must
  // therefore not look like a changed initial value: compare by content, as
  // the validation props are compared.
  const initialValue = useStableByValue(initialValueProp);

  const namespace = useFieldNamespacePath();
  const namespaceName = useFieldNamespace();
  const resolvedPath = useMemo(
    () => resolveFieldPath(namespace, name, nameMode),
    [namespace, name, nameMode],
  );
  const resolvedName = resolveFieldName(namespace, name, nameMode);
  const publicResolvedName = namespaceName ? `${namespaceName}.${name}` : name;
  const resolvedValidationContext = useMemo(
    () =>
      namespace.length > 0 && validationContext
        ? {
            ...validationContext,
            formValueNamespace: namespaceName,
            formValueNamespacePath: namespace,
          }
        : validationContext,
    [namespace, namespaceName, validationContext],
  );

  const id = useId();

  // Memoize the validation function based on validation props
  // We serialize only the actual validation props (not component props like prefixComponent)
  // to create a stable dependency and avoid circular reference errors from React elements
  const validationOnlyProps: Record<string, unknown> = {};
  const validationPropsByName: Record<string, unknown> = validationProps;
  for (const key of catalogedRuleKeys) {
    if (key in validationPropsByName) {
      validationOnlyProps[key] = validationPropsByName[key];
    }
  }
  const validationPropsJson = JSON.stringify(validationOnlyProps);

  // Include validationContext in the props passed to makeValidationFunction
  const propsWithContext = {
    ...validationProps,
    validationContext: resolvedValidationContext,
  };

  // A formatter, custom schema or translated hint may change without the
  // field being unmounted. The registered validator reads the last committed
  // configuration, so those changes neither unregister the field nor erase
  // submitted refusals, values or touched/blurred metadata. Its next run uses
  // the current rules and language, including custom schemas with closures.
  const validationConfigRef = useRef({ propsWithContext, intl, valueLocale });
  useLayoutEffect(() => {
    validationConfigRef.current = { propsWithContext, intl, valueLocale };
  });

  // Separately remember the formatter used by errors already on screen; an
  // in-flight old-language validation still needs a corrective run when it
  // settles after a language switch.
  const intlRef = useRef({ intl, valueLocale });

  const validation = useCallback((formValues: Record<string, FieldValue>) => {
    const current = validationConfigRef.current;
    return makeValidationFunction(
      current.propsWithContext,
      current.intl,
      current.valueLocale,
    )(formValues);
  }, []);

  // Memoize the validation summary (only compute if showValidationHints is true)
  const validationSummary = useMemo(
    () =>
      showValidationHints
        ? // oxlint-disable-next-line react/memo-dependencies -- `validationPropsJson` and `resolvedValidationContext` stand for `propsWithContext`, which is a new object on every render
          makeValidationHints(propsWithContext, intl, valueLocale)
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `validationPropsJson` and `resolvedValidationContext` stand for `propsWithContext`, as above
    [
      showValidationHints,
      validationPropsJson,
      resolvedValidationContext,
      intl,
      valueLocale,
    ],
  );

  const fieldState = useFormStore((state) =>
    state.pathOperations
      ? state.pathOperations.getFieldState(resolvedPath)
      : state.getFieldState(publicResolvedName),
  );
  const isSubmitting = useFormStore((state) => state.isSubmitting);
  const isFormValidating = useFormStore((state) => state.isValidating);

  const fieldErrors = useFormStore(
    useShallow((state) =>
      state.pathOperations
        ? state.pathOperations.getFieldErrors(resolvedPath)
        : state.getFieldErrors(publicResolvedName),
    ),
  );
  const pathOperations = useFormStore((store) => store.pathOperations);
  const registerField = useFormStore((store) => store.registerField);
  const unregisterField = useFormStore((store) => store.unregisterField);
  const setFieldValue = useFormStore((store) => store.setFieldValue);
  const setFieldBlurred = useFormStore((store) => store.setFieldBlurred);
  const validateField = useFormStore((store) => store.validateField);
  const shouldDiscardOnUnmount = useShouldDiscardFieldOnUnmount();
  const fieldsDisabled = useFieldsDisabled();
  const fieldScope = useFormFieldScope();

  const isDisabled = isSubmitting || fieldsDisabled || config.disabled;
  const isReadOnly = config.readOnly;

  const validateOnChange = config.validateOnChange ?? false;
  const validateOnChangeDelay =
    config.validateOnChangeDelay ?? DEFAULT_VALIDATE_ON_CHANGE_DELAY;

  const shouldShowError = shouldShowFieldError(
    fieldState,
    fieldErrors,
    validateOnChange,
  );

  const validateResolvedField = useCallback(() => {
    const request = pathOperations
      ? pathOperations.validateField(resolvedPath)
      : validateField(publicResolvedName);
    void request;
  }, [pathOperations, publicResolvedName, resolvedPath, validateField]);

  // Errors reach the store as plain strings, formatted when validation last
  // ran, so a message already on screen stays in the language it was written
  // in. Re-run validation once the locale has actually changed to put it into
  // the new one. Only a field that is already showing something is
  // revalidated: validating a field nobody has touched yet would write errors
  // the person has not earned, and a language switch is no reason to accuse
  // them of anything.
  //
  // The ref records the locale the errors ON SCREEN were written in, not the
  // last locale this effect saw — which is why it only advances when there is
  // something to re-run. Advancing it on every change made a validation that
  // was in flight across the switch permanently stale: the effect ran while
  // `fieldErrors` was still empty, marked the new locale as seen, and then had
  // nothing left to compare against when the old-language result committed a
  // moment later. The field kept the previous language until some unrelated
  // edit revalidated it.
  // Whole-form validation also blocks field validation requests. Wait for it
  // to finish before acknowledging the locale, then revalidate any errors its
  // old-locale snapshot committed.
  useEffect(() => {
    const seen = intlRef.current;
    if (
      (seen.intl === intl && seen.valueLocale === valueLocale) ||
      isFormValidating
    )
      return;
    if (fieldErrors && fieldErrors.length > 0) {
      intlRef.current = { intl, valueLocale };
      // Submission errors carry their own descriptors and reformat in the
      // renderer. Revalidating locally would erase a server refusal even
      // though the user has not edited or resubmitted the field.
      if (
        fieldErrors.some(
          (error) => formatMessageError(error, intl) !== undefined,
        )
      )
        return;
      validateResolvedField();
    }
  }, [intl, valueLocale, fieldErrors, isFormValidating, validateResolvedField]);

  const setResolvedFieldValue = useCallback(
    (value: FieldValue) => {
      if (pathOperations) {
        pathOperations.setFieldValue(resolvedPath, value);
        return;
      }
      setFieldValue(publicResolvedName, value);
    },
    [pathOperations, publicResolvedName, resolvedPath, setFieldValue],
  );

  const setResolvedFieldBlurred = useCallback(() => {
    if (pathOperations) {
      pathOperations.setFieldBlurred(resolvedPath);
      return;
    }
    setFieldBlurred(publicResolvedName);
  }, [pathOperations, publicResolvedName, resolvedPath, setFieldBlurred]);

  // Create a debounced validation function for validateOnChange
  // This prevents excessive validation calls while the user is typing
  const debouncedValidate = useMemo(() => {
    return debounce(validateResolvedField, validateOnChangeDelay);
  }, [validateResolvedField, validateOnChangeDelay]);

  // Cancel debounced validation on unmount
  useEffect(() => {
    return () => {
      debouncedValidate.cancel();
    };
  }, [debouncedValidate]);

  // Register field on mount
  useEffect(() => {
    const submissionErrorKey =
      publicResolvedName !== resolvedName ? publicResolvedName : undefined;
    if (pathOperations) {
      pathOperations.registerField({
        name: resolvedPath,
        submissionErrorKey,
        initialValue,
        validation,
      });
    } else {
      registerField({
        name: publicResolvedName,
        submissionErrorKey,
        initialValue,
        validation,
      });
    }

    return () => {
      const options = {
        preserveValue: !(shouldDiscardOnUnmount?.() ?? false),
      };
      if (pathOperations) {
        pathOperations.unregisterField(resolvedPath, options);
        return;
      }
      unregisterField(publicResolvedName, options);
    };
  }, [
    resolvedPath,
    pathOperations,
    publicResolvedName,
    resolvedName,
    initialValue,
    validation,
    shouldDiscardOnUnmount,
    unregisterField,
    registerField,
  ]);

  // An email address has no spaces at either end. The ones that a paste or a
  // keyboard suggestion adds around an address are left out of the answer of
  // every field with the rule, as an email input (`type="email"`) leaves them
  // out, so that the rule judges the answer that is stored.
  const storesAnAddress = validationProps.email === true;
  const handleChange = useCallback(
    (value: FieldValue) => {
      setResolvedFieldValue(
        storesAnAddress && typeof value === 'string' ? value.trim() : value,
      );

      // If validateOnChange is enabled, use debounced validation
      // Otherwise, only validate after the field has been blurred once
      if (config.validateOnChange) {
        debouncedValidate();
      } else if (fieldState?.meta.isBlurred) {
        // After first blur, validate immediately on change (no debounce)
        validateResolvedField();
      }
    },
    [
      config.validateOnChange,
      setResolvedFieldValue,
      storesAnAddress,
      fieldState?.meta.isBlurred,
      validateResolvedField,
      debouncedValidate,
    ],
  );

  const handleContainerBlur = useCallback(
    (e: React.FocusEvent<HTMLElement>) => {
      // Focus moved to another control inside this field (a slot button, a
      // stepper, a sibling radio…) → the field is still active; don't validate
      // yet. The escape hatch validates on in-field focus moves anyway.
      if (
        !config.validateOnControlBlur &&
        e.currentTarget.contains(e.relatedTarget)
      ) {
        return;
      }

      // Skip validation if focus is going to a dialog close affordance.
      if (e.relatedTarget?.hasAttribute('data-dialog-close')) {
        return;
      }

      // Skip validation if this field is inside a dialog that's closing.
      const dialog = e.currentTarget.closest('dialog');
      if (dialog && !dialog.open) {
        return;
      }

      // Mark the field as having been blurred at least once
      setResolvedFieldBlurred();

      // For validateOnChange fields, don't validate on blur - the debounced
      // change validation handles it. For other fields, validate on blur.
      if (!config.validateOnChange) {
        validateResolvedField();
      }
    },
    [
      config.validateOnChange,
      config.validateOnControlBlur,
      setResolvedFieldBlurred,
      validateResolvedField,
    ],
  );

  // Show invalid styling when showing error text - keep them in sync
  const showInvalid = shouldShowError;

  // Fall back to initialValue only before the field is registered. Once
  // registered, honour the stored value verbatim — including an explicit
  // `undefined` from clearing the field.
  const currentValue = fieldState ? fieldState.value : initialValue;

  const controller = useMemo<FieldSlotController>(
    () => ({
      name: publicResolvedName,
      value: currentValue,
      setValue: handleChange,
      validate: validateResolvedField,
      focusInput: () => {
        document.getElementById(id)?.focus();
      },
    }),
    [publicResolvedName, currentValue, handleChange, validateResolvedField, id],
  );

  const result: UseFieldResult = {
    id,
    meta: {
      shouldShowError,
      errors: fieldErrors ?? undefined,
      isValid: fieldState?.meta.isValid ?? false,
      isTouched: fieldState?.meta.isTouched ?? false,
      isBlurred: fieldState?.meta.isBlurred ?? false,
      isDirty: fieldState?.meta.isDirty ?? false,
      isValidating: fieldState?.meta.isValidating ?? false,
    },
    containerProps: {
      'data-field-name': publicResolvedName,
      'data-field-path': resolvedName,
      'data-field-form': fieldScope,
      'onBlur': handleContainerBlur,
    },
    fieldProps: {
      // Honour the stored value verbatim once registered — including an
      // explicit `undefined` from clearing the field. Using `?? initialValue`
      // here re-applied the initial value on every clear, so a field with an
      // initialValue could never be cleared.
      'value': currentValue,
      'onChange': handleChange,
      'disabled': isDisabled ?? false,
      'readOnly': isReadOnly ?? false,
      'aria-required': !!validationProps.required,
      'aria-invalid': showInvalid,
      /**
       * Named only when the caller renders the label element. A caller that
       * does not — because it names its control with `aria-label` instead —
       * would otherwise carry an `aria-labelledby` pointing at nothing, and a
       * dangling `aria-labelledby` beats `aria-label` in the accessible-name
       * computation: the control ends up unnamed rather than named.
       */
      'aria-labelledby': renderedElements.label
        ? fieldElementIds(id).label
        : undefined,
      'aria-disabled': isDisabled ?? false,
      'aria-readonly': isReadOnly ?? false,
      /**
       * Assembled by the single owner of the list, from what the caller says
       * it renders (`renderedElements`, defaulting to nothing) and the field's
       * own state. The error region is named whenever it is rendered, message
       * or not: BaseField mounts it unconditionally and a connected field's
       * errors arrive asynchronously, so the control has to already describe
       * the region that is about to hold the message.
       *
       * Note: we cannot use aria-description yet, as it is not widely supported.
       */
      'aria-describedby':
        fieldDescribedBy(id, {
          required:
            renderedElements.required && Boolean(validationProps.required),
          // The same condition BaseField uses to render the Hint element.
          hint: renderedElements.hint && Boolean(hint ?? validationSummary),
          error: renderedElements.error,
        }) || undefined,
    },
    controller,
    validationSummary,
  };

  return result;
}
