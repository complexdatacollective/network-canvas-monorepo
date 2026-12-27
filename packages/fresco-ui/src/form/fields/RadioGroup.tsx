'use client';

import { Radio } from '@base-ui/react/radio';
import { RadioGroup, type RadioGroupProps } from '@base-ui/react/radio-group';
import { motion } from 'motion/react';
import { type ReactNode, useId } from 'react';

import { springs } from '../../motion';
import OptionLabel from '../../OptionLabel';
import {
  isPresentationalText,
  type PresentationalText,
} from '../../PresentationalText';
import {
  controlLabelVariants,
  controlVariants,
  groupOptionVariants,
  groupSpacingVariants,
  inputControlVariants,
  interactiveStateVariants,
  orientationVariants,
  smallSizeVariants,
  stateVariants,
} from '../../styles/controlVariants';
import { cva, cx, type VariantProps } from '../../utils/cva';
import type { CreateFormFieldProps } from '../Field/types';
import { useFormFeedback } from '../FormFeedbackListener';
import { getInputState } from '../utils/getInputState';

const radioGroupWrapperOwnVariants = cva({
  base: 'items-start',
});

const radioGroupWrapperVariants = cva({
  composes: [
    controlVariants,
    inputControlVariants,
    groupSpacingVariants,
    stateVariants,
    interactiveStateVariants,
    orientationVariants,
    radioGroupWrapperOwnVariants,
  ],
});

const radioIndicatorOwnVariants = cva({
  base: cx(
    'flex aspect-square shrink-0! items-center justify-center',
    'rounded-full',
    'focusable',
  ),
});

const radioIndicatorVariants = cva({
  composes: [
    smallSizeVariants,
    controlVariants,
    inputControlVariants,
    stateVariants,
    radioIndicatorOwnVariants,
  ],
});

type RadioItemProps = {
  value: string | number;
  /** Strings and `PresentationalText` render as Markdown; other nodes as-is. */
  label: ReactNode | PresentationalText;
  disabled?: boolean;
  readOnly?: boolean;
  size?: VariantProps<typeof radioIndicatorVariants>['size'];
  id?: string;
  /** Extra classes for the wrapping `<label>` (e.g. layout overrides). */
  className?: string;
  /** Extra classes for the label text span (e.g. `@md:sr-only` to hide it). */
  labelClassName?: string;
  /**
   * Said about this option alone, such as why it is unavailable: the
   * option's accessible description. It is not shown, so a reason that
   * applies to several options can be shown once for the group (its hint).
   */
  description?: string;
};

export function RadioItem({
  value,
  label,
  disabled,
  readOnly,
  size = 'md',
  id,
  className,
  labelClassName,
  description,
}: RadioItemProps) {
  const generatedId = useId();
  const optionId = id ?? generatedId;
  const descriptionId = `${optionId}-description`;
  const optionValue = String(value);
  const indicatorState = disabled
    ? 'disabled'
    : readOnly
      ? 'readOnly'
      : 'normal';
  const labelClasses = cx(
    controlLabelVariants({ size }),
    'cursor-[inherit] transition-colors duration-200',
    disabled && 'opacity-50',
    labelClassName,
  );

  const item = (
    <label
      htmlFor={optionId}
      className={cx(groupOptionVariants({ size, disabled }), className)}
    >
      <motion.div
        whileTap={disabled ? undefined : { scale: 0.85 }}
        transition={springs.press}
        tabIndex={-1}
      >
        <Radio.Root
          value={optionValue}
          disabled={disabled}
          nativeButton
          render={(renderProps, state) => (
            <button
              {...renderProps}
              id={optionId}
              type="button"
              aria-describedby={description ? descriptionId : undefined}
              data-value={optionValue}
              className={radioIndicatorVariants({
                size,
                state: indicatorState,
              })}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="text-primary-ink size-full overflow-hidden rounded-full p-[0.1em]"
              >
                <motion.circle
                  cx="12"
                  cy="12"
                  r="10"
                  initial={false}
                  animate={{ scale: state.checked ? 1 : 0 }}
                  transition={springs.press}
                />
              </svg>
            </button>
          )}
        />
      </motion.div>
      {isPresentationalText(label) ? (
        <OptionLabel label={label} render={<span className={labelClasses} />} />
      ) : (
        <span className={labelClasses}>{label}</span>
      )}
    </label>
  );
  // Outside the label, which names the option, so the description is not
  // read as part of its name.
  return description ? (
    <>
      {item}
      <span id={descriptionId} className="sr-only">
        {description}
      </span>
    </>
  ) : (
    item
  );
}

type RadioOption = {
  value: string | number;
  label: ReactNode | PresentationalText;
  disabled?: boolean;
  /** Said about this option alone, such as why it is unavailable (see
   * `RadioItem`). */
  description?: string;
};

type RadioGroupFieldProps = CreateFormFieldProps<
  string | number,
  'div',
  Omit<
    RadioGroupProps,
    'size' | 'onChange' | 'onValueChange' | 'value' | 'defaultValue'
  > &
    VariantProps<typeof radioGroupWrapperVariants> & {
      options: RadioOption[];
      defaultValue?: string | number;
      orientation?: 'horizontal' | 'vertical';
      size?: 'sm' | 'md' | 'lg' | 'xl';
      useColumns?: boolean;
    }
>;

export default function RadioGroupField(props: RadioGroupFieldProps) {
  const {
    id,
    className,
    name,
    options,
    value,
    defaultValue,
    onChange,
    orientation = 'vertical',
    size = 'md',
    useColumns = false,
    disabled,
    readOnly,
    ...rest
  } = props;

  // base-ui compares and emits option values in their `String()` form, so map
  // the selection back to the original typed `option.value` to preserve number
  // (or string) type, matching LikertScale/CheckboxGroup/ToggleButtonGroup.
  const { onOptionToggle } = useFormFeedback();

  // Base UI calls this only for the person's own choice, never for a value
  // the program sets.
  const handleValueChange = (newValue: unknown) => {
    if (readOnly) return;
    const selectedOption = options.find(
      (option) => String(option.value) === String(newValue),
    );
    onChange?.(selectedOption ? selectedOption.value : undefined);
    if (selectedOption) onOptionToggle(true);
  };

  // Determine if controlled or uncontrolled mode
  // Controlled: onChange prop is provided (form system always uses this pattern)
  // We use onChange as the indicator because the form system may pass undefined
  // value initially while the store is hydrating, but will always provide onChange
  const isControlled = onChange !== undefined;
  // For controlled mode, use empty string as fallback to prevent uncontrolled->controlled switch
  const stringValue = isControlled
    ? value !== undefined
      ? String(value)
      : ''
    : undefined;
  const stringDefaultValue =
    !isControlled && defaultValue !== undefined
      ? String(defaultValue)
      : undefined;

  const optionIdPrefix = useId();

  return (
    // Only the columns layout queries this container. A size container
    // adds nothing to its parent's intrinsic width, so one made without
    // columns would let a popup sized to its content shrink past the
    // options.
    <div className={cx(useColumns && '@container', 'w-full')}>
      <RadioGroup
        {...rest}
        id={id}
        name={name}
        {...(isControlled
          ? { value: stringValue }
          : { defaultValue: stringDefaultValue })}
        onValueChange={handleValueChange}
        disabled={disabled}
        readOnly={readOnly}
        render={<fieldset />}
        className={radioGroupWrapperVariants({
          size,
          orientation,
          useColumns,
          state: getInputState(props),
          className,
        })}
        aria-label={rest['aria-label']}
        aria-labelledby={rest['aria-labelledby']}
        aria-describedby={rest['aria-describedby']}
        aria-invalid={rest['aria-invalid'] ?? undefined}
        aria-required={rest['aria-required']}
        aria-readonly={readOnly || undefined}
      >
        {options.map((option, index) => (
          <RadioItem
            key={String(option.value)}
            value={option.value}
            label={option.label}
            // An option is disabled when the whole field is disabled OR the
            // option itself is. Using `??` here dropped per-option `disabled`
            // whenever the field passed an explicit `disabled={false}`.
            disabled={Boolean(disabled) || Boolean(option.disabled)}
            readOnly={readOnly}
            size={size}
            // Positional, not the option's value: an option value is whatever
            // the researcher typed, and an element id may not contain
            // whitespace.
            id={`${optionIdPrefix}-${index}`}
            description={option.description}
          />
        ))}
      </RadioGroup>
    </div>
  );
}
