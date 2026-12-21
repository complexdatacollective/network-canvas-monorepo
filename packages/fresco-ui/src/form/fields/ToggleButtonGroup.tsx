'use client';

import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { AnimatePresence, motion } from 'motion/react';

import { useAnimationsDisabled } from '../../hooks/useSafeAnimate';
import { springs } from '../../motion';
import OptionLabel, { optionLabelText } from '../../OptionLabel';
import {
  type PresentationalText,
  presentationalTextProps,
} from '../../PresentationalText';
import {
  controlVariants,
  groupSpacingVariants,
  inertReadOnlyVariants,
  inputControlVariants,
  interactiveStateVariants,
  stateVariants,
} from '../../styles/controlVariants';
import { cva, cx, type VariantProps } from '../../utils/cva';
import type { CreateFormFieldProps } from '../Field/types';
import { useFormFeedback } from '../FormFeedbackListener';
import { getInputState } from '../utils/getInputState';
import { omitWidgetOnlyAria } from '../utils/omitWidgetOnlyAria';

const CAT_COLOR_INDEXES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

const toggleButtonGroupOwnVariants = cva({
  base: 'w-full flex-wrap items-start justify-center',
});

// Compose fieldset wrapper variants
const toggleButtonGroupComposedVariants = cva({
  composes: [
    controlVariants,
    inputControlVariants,
    groupSpacingVariants,
    stateVariants,
    interactiveStateVariants,
    toggleButtonGroupOwnVariants,
  ],
});

const toggleButtonOwnVariants = cva({
  base: cx(
    'relative isolate inline-flex items-center justify-center',
    'shrink-0 cursor-pointer rounded-full',
    'overflow-hidden text-center font-medium',
    'border-4 bg-transparent',
    'focusable',
    'disabled:cursor-not-allowed disabled:opacity-50',
    'elevation-low',
  ),
  variants: {
    selected: {
      true: 'text-white',
      false: 'text-current',
    },
    catColor: {
      1: 'border-cat-1 focus-visible:outline-cat-1',
      2: 'border-cat-2 focus-visible:outline-cat-2',
      3: 'border-cat-3 focus-visible:outline-cat-3',
      4: 'border-cat-4 focus-visible:outline-cat-4',
      5: 'border-cat-5 focus-visible:outline-cat-5',
      6: 'border-cat-6 focus-visible:outline-cat-6',
      7: 'border-cat-7 focus-visible:outline-cat-7',
      8: 'border-cat-8 focus-visible:outline-cat-8',
      9: 'border-cat-9 focus-visible:outline-cat-9',
      10: 'border-cat-10 focus-visible:outline-cat-10',
    },
    size: {
      sm: 'size-24 p-2 text-xs',
      md: 'size-36 p-3 text-sm',
      lg: 'size-48 p-4 text-base',
      xl: 'size-60 p-5 text-lg',
    },
  },
  defaultVariants: {
    selected: false,
    catColor: 1,
    size: 'md',
  },
});

// Individual toggle button variants. Composes `inertReadOnlyVariants` (via a
// `state` prop, distinct from the `disabled`/`catColor`/`size` variants below)
// rather than `stateVariants`, since toggle buttons don't want stateVariants'
// disabled background/invalid border — the native `disabled` attribute and
// `disabled:` pseudo-classes already cover the disabled treatment.
const toggleButtonVariants = cva({
  composes: [inertReadOnlyVariants, toggleButtonOwnVariants],
});

// Fill indicator variants for the animated background
const fillIndicatorVariants = cva({
  base: 'absolute inset-1 rounded-full',
  variants: {
    catColor: {
      1: 'bg-cat-1',
      2: 'bg-cat-2',
      3: 'bg-cat-3',
      4: 'bg-cat-4',
      5: 'bg-cat-5',
      6: 'bg-cat-6',
      7: 'bg-cat-7',
      8: 'bg-cat-8',
      9: 'bg-cat-9',
      10: 'bg-cat-10',
    },
  },
  defaultVariants: {
    catColor: 1,
  },
});

type ToggleButtonOption = {
  value: string | number;
  label: PresentationalText;
  disabled?: boolean;
};

type ToggleButtonGroupProps = CreateFormFieldProps<
  (string | number)[],
  'fieldset',
  {
    options?: ToggleButtonOption[];
    defaultValue?: (string | number)[];
    orientation?: 'horizontal' | 'vertical';
    size?: 'sm' | 'md' | 'lg' | 'xl';
    useColumns?: boolean;
  }
> &
  VariantProps<typeof toggleButtonGroupComposedVariants>;

const getCatColorIndex = (index: number) => {
  return CAT_COLOR_INDEXES[index % 10] ?? 1;
};

export default function ToggleButtonGroupField(props: ToggleButtonGroupProps) {
  const {
    id,
    className,
    name,
    options = [],
    value,
    defaultValue,
    onChange,
    size = 'md',
    disabled,
    readOnly,
    ...fieldsetProps
  } = props;

  const { onOptionToggle } = useFormFeedback();
  const animationsDisabled = useAnimationsDisabled();

  const handleToggleOption = (optionValue: string | number) => {
    if (readOnly) return;
    if (onChange) {
      const currentValues = Array.isArray(value) ? value : [];
      const isSelected = currentValues.includes(optionValue);
      const newValues = isSelected
        ? currentValues.filter((v) => v !== optionValue)
        : [...currentValues, optionValue];
      onChange(newValues);
      onOptionToggle(!isSelected);
    }
  };

  // Determine if this is controlled or uncontrolled
  const isControlled = value !== undefined;
  const suppliedValues = isControlled ? value : (defaultValue ?? []);
  const currentValues = Array.isArray(suppliedValues) ? suppliedValues : [];

  return (
    <fieldset
      id={id}
      // A `<fieldset>` is `role="group"`, which allows neither `aria-readonly`
      // nor `aria-required`. Each toggle below carries the read-only state;
      // the group's required-ness stays with the label's marker and the
      // "Required" element named in `aria-describedby`, because it is the
      // answer that is required, not any one toggle.
      {...omitWidgetOnlyAria(fieldsetProps)}
      className={toggleButtonGroupComposedVariants({
        state: getInputState(props),
        className,
      })}
      disabled={disabled}
      {...(fieldsetProps['aria-labelledby']
        ? { 'aria-labelledby': fieldsetProps['aria-labelledby'] }
        : {})}
      {...(fieldsetProps['aria-label']
        ? { 'aria-label': fieldsetProps['aria-label'] }
        : {})}
    >
      {options.map((option, index) => {
        const isOptionDisabled = Boolean(disabled) || Boolean(option.disabled);
        const isChecked = currentValues.includes(option.value);
        const catColor = getCatColorIndex(index);

        return (
          <BaseCheckbox.Root
            key={String(option.value)}
            name={name}
            value={String(option.value)}
            checked={isChecked}
            onCheckedChange={() => {
              if (!isOptionDisabled && !readOnly) {
                handleToggleOption(option.value);
              }
            }}
            disabled={isOptionDisabled}
            // On the button rather than the text span: the accessible name
            // comes from `aria-label`, which takes the element's own language.
            {...presentationalTextProps(option.label)}
            aria-label={optionLabelText(option.label)}
            aria-readonly={readOnly || undefined}
            nativeButton
            render={
              <motion.button
                className={toggleButtonVariants({
                  selected: isChecked,
                  catColor,
                  size,
                  state: readOnly ? 'readOnly' : 'normal',
                })}
                whileTap={
                  isOptionDisabled || readOnly ? undefined : { scale: 0.95 }
                }
                transition={springs.press}
              />
            }
          >
            <AnimatePresence initial={false} mode="wait">
              {isChecked && (
                <motion.div
                  key={`fill-${option.value}`}
                  className={fillIndicatorVariants({ catColor })}
                  initial={
                    animationsDisabled ? false : { scale: 0, opacity: 0 }
                  }
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  transition={springs.press}
                />
              )}
            </AnimatePresence>
            <OptionLabel
              label={option.label}
              render={
                <span className="relative z-10 line-clamp-3 max-w-full leading-tight text-balance" />
              }
            />
          </BaseCheckbox.Root>
        );
      })}
    </fieldset>
  );
}
