'use client';

import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { type ComponentPropsWithoutRef, useId, useState } from 'react';

import {
  useDrawnOnTopWhenOpened,
  usePortalContainer,
} from '../../../PortalContainer';
import {
  presentationalTextProps,
  presentationalTextValue,
} from '../../../PresentationalText';
import {
  dropdownItemVariants,
  selectPopupVariants,
} from '../../../styles/controlVariants';
import { cx, type VariantProps } from '../../../utils/cva';
import type { FieldValueProps, InjectedFieldProps } from '../../Field/types';
import { useFormFeedback } from '../../FormFeedbackListener';
import { getInputState } from '../../utils/getInputState';
import {
  ColorDot,
  OptionBody,
  OptionGlyph,
  OptionGroupHeading,
} from './optionParts';
import {
  flattenSelectOptions,
  isSelectOptionGroup,
  type SelectOption,
  type SelectOptionGroup,
  type SelectOptionOrGroup,
  selectWrapperVariants,
} from './shared';

/** The height of each size (`heightVariants`), as the least height. */
const minHeightClass = {
  sm: 'min-h-10',
  md: 'min-h-12',
  lg: 'min-h-16',
  xl: 'min-h-20',
} as const;

type SelectProps = FieldValueProps<string | number> &
  InjectedFieldProps & {
    'placeholder'?: string;
    /**
     * A flat list, or a list of labelled groups (`Select.Group`, each named
     * by its label and drawn with its icon). Group and option may be mixed
     * in one list; only one level of nesting is supported.
     */
    'options': SelectOptionOrGroup[];
    'className'?: string;
    /**
     * Shows a chosen label that is wider than the trigger in full, on as many
     * lines as it needs, instead of cutting it off.
     */
    'wrapsValue'?: boolean;
    /** Names the trigger as where a refused save sends focus (`focusFirstError`). */
    'data-field-focus-target'?: string;
  } & Omit<
    ComponentPropsWithoutRef<typeof Select.Root>,
    | 'onValueChange'
    | 'items'
    | 'multiple'
    | 'value'
    | 'defaultValue'
    | 'name'
    | 'disabled'
  > &
  VariantProps<typeof selectWrapperVariants>;

function SelectField(props: SelectProps) {
  const {
    options,
    placeholder,
    size,
    className,
    wrapsValue = false,
    onChange,
    value,
    id,
    name,
    disabled,
    readOnly,
    onBlur,
    onFocus,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    'aria-required': ariaRequired,
    'aria-disabled': ariaDisabled,
    'aria-readonly': ariaReadOnly,
    'data-field-focus-target': focusTarget,
    ...rest
  } = props;

  const { onOptionToggle } = useFormFeedback();
  const descriptionId = useId();
  // Choosing and showing an option are about the options themselves, not
  // about how they are grouped, so every lookup reads the flattened list.
  const selectableOptions = flattenSelectOptions(options);

  // Base UI calls this only for the person's own choice.
  const handleValueChange = (newValue: unknown) => {
    if (newValue !== null && newValue !== undefined) {
      const isPrimitiveValue =
        typeof newValue === 'string' || typeof newValue === 'number';
      const selectedOption = selectableOptions.find(
        (option) =>
          Object.is(option.value, newValue) ||
          (isPrimitiveValue && String(option.value) === String(newValue)),
      );
      onChange?.(selectedOption?.value);
      onOptionToggle(true);
    }
  };

  const portalContainer = usePortalContainer();
  // Base UI can mount the list before it opens (to read an autofilled value),
  // so it is moved over the popups opened before it each time it opens.
  const [listOpen, setListOpen] = useState(rest.defaultOpen ?? false);
  const [portalNode, setPortalNode] = useState<HTMLDivElement | null>(null);
  const isOpen = rest.open ?? listOpen;
  useDrawnOnTopWhenOpened(isOpen, portalNode);

  // Rendering only: for one render the store can still hold the previous
  // field's value (see the render-tolerance contract on `useField`). Only a
  // primitive can name an option or be rendered as its own label — an object
  // reaching `Select.Value` below is thrown out as an invalid React child —
  // so anything else shows the placeholder.
  const selectedValue =
    typeof value === 'string' || typeof value === 'number' ? value : null;

  // Descriptions wrap within the trigger's width rather than setting the
  // list's width.
  const hasDescriptions = selectableOptions.some(
    (option) => option.description !== undefined,
  );

  const renderOption = (option: SelectOption) => {
    // Unique within the list, whichever group the option is in.
    const index = selectableOptions.indexOf(option);
    const label = presentationalTextValue(option.label);
    return (
      <Select.Item
        key={option.value}
        value={option.value}
        // What typing to find an option matches: the label alone, never
        // text drawn in its preview.
        label={label}
        disabled={option.disabled}
        // A disabled option dims its label alone: its description
        // says why it cannot be chosen, and stays readable.
        className={dropdownItemVariants({ disabledDims: 'name' })}
        {...(option.description !== undefined && {
          'aria-describedby': `${descriptionId}-${index}`,
        })}
      >
        <OptionBody
          option={option}
          descriptionId={`${descriptionId}-${index}`}
          // Drawn only while the list is open: Base UI can mount the list
          // before it opens, and a preview is often a whole control.
          drawsPreview={isOpen}
          Name={Select.ItemText}
        />
        <Select.ItemIndicator>
          <Check className="h-[1.2em] w-[1.2em]" />
        </Select.ItemIndicator>
      </Select.Item>
    );
  };

  const renderGroup = (group: SelectOptionGroup) => (
    <Select.Group
      // Keyed by label: a group carries no value, and its label is what
      // distinguishes it from its siblings.
      key={`group:${presentationalTextValue(group.label)}`}
      className="[&+&]:mt-2"
    >
      <Select.GroupLabel render={<OptionGroupHeading group={group} />} />
      {group.options.map(renderOption)}
    </Select.Group>
  );

  return (
    <Select.Root
      {...rest}
      // `null` — never `undefined`. Base UI decides controlled-ness by
      // `value !== undefined`, so an unanswered field would mount the select
      // UNCONTROLLED and then flip to controlled on the first choice, which is
      // the state React and Base UI both warn about. `null` is Base UI's own
      // "controlled, nothing selected", and `Select.Value`'s render prop below
      // already branches on it.
      value={selectedValue}
      onValueChange={handleValueChange}
      onOpenChange={(open, event) => {
        setListOpen(open);
        rest.onOpenChange?.(open, event);
      }}
      disabled={disabled}
      readOnly={readOnly}
      name={name}
    >
      <Select.Trigger
        id={id}
        onBlur={onBlur}
        onFocus={onFocus}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid || undefined}
        aria-required={ariaRequired}
        aria-disabled={ariaDisabled || disabled || undefined}
        aria-readonly={ariaReadOnly || readOnly || undefined}
        data-field-focus-target={focusTarget}
        className={selectWrapperVariants({
          size,
          className: cx(
            'w-full',
            wrapsValue && 'h-auto py-2 text-wrap',
            wrapsValue && minHeightClass[size ?? 'md'],
            className,
          ),
          state: getInputState(props),
        })}
      >
        <Select.Value
          className={cx(
            'min-w-0 flex-1 text-start',
            wrapsValue ? 'leading-snug wrap-break-word' : 'truncate',
          )}
        >
          {(currentValue: string | number | null) => {
            if (
              currentValue === null ||
              currentValue === undefined ||
              currentValue === ''
            ) {
              return (
                <span className="text-input-contrast/70 italic">
                  {placeholder}
                </span>
              );
            }
            const option = selectableOptions.find(
              (opt) =>
                Object.is(opt.value, currentValue) ||
                String(opt.value) === String(currentValue),
            );
            if (!option) return currentValue;
            const label =
              typeof option.label === 'string' ? (
                option.label
              ) : (
                <span {...presentationalTextProps(option.label)}>
                  {option.label.text}
                </span>
              );
            return option.color === undefined && option.glyph === undefined ? (
              label
            ) : (
              <span className="flex min-w-0 items-center gap-2">
                {option.color !== undefined && (
                  <ColorDot color={option.color} />
                )}
                {option.glyph !== undefined && (
                  <OptionGlyph>{option.glyph}</OptionGlyph>
                )}
                <span className={cx('min-w-0', !wrapsValue && 'truncate')}>
                  {label}
                </span>
              </span>
            );
          }}
        </Select.Value>
        <Select.Icon className="shrink-0">
          <ChevronDown className="h-[1.2em] w-[1.2em]" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal
        ref={setPortalNode}
        container={portalContainer ?? undefined}
      >
        {/*
          On the layer popovers are drawn on (`z-3000`), so a select inside a
          popover opens its list over it, as a combobox does.
        */}
        <Select.Positioner
          className="z-3000"
          alignItemWithTrigger={false}
          align="start"
        >
          <Select.Popup
            className={selectPopupVariants({
              width: hasDescriptions ? 'trigger' : 'content',
            })}
          >
            <Select.List className="p-1">
              {options.map((option) =>
                isSelectOptionGroup(option)
                  ? renderGroup(option)
                  : renderOption(option),
              )}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

export default SelectField;
