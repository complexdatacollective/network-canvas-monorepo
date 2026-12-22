'use client';

import { Select } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import {
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
  useId,
  useState,
} from 'react';

import { ArrowSvg, BaseUISharedPopoverContainer } from '../../../Popover';
import {
  POPOVER_ARROW_CLASS_NAME,
  POPOVER_ARROW_PADDING,
} from '../../../popoverArrow';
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
  popupWidthVariants,
  selectPopupVariants,
} from '../../../styles/controlVariants';
import { cx, type VariantProps } from '../../../utils/cva';
import type { FieldValueProps, InjectedFieldProps } from '../../Field/types';
import { useFormFeedback } from '../../FormFeedbackListener';
import { getInputState } from '../../utils/getInputState';
import {
  flattenSelectOptions,
  isSelectOptionGroup,
  type SelectOption,
  type SelectOptionGroup,
  type SelectOptionOrGroup,
  selectWrapperVariants,
} from './shared';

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
    /** Names the trigger as where a refused save sends focus (`focusFirstError`). */
    'data-field-focus-target'?: string;
    /**
     * A button that opens the list in place of the select's own box, such as
     * one drawn over a picture of what is chosen. It draws and names what is
     * chosen itself: `placeholder`, `size` and `className` are for the box. The
     * list is then drawn as a popover, with an arrow that points at the
     * button.
     */
    'trigger'?: ReactElement;
    /** Where focus goes as the list closes; to the trigger by default. */
    'finalFocus'?: ComponentPropsWithoutRef<typeof Select.Popup>['finalFocus'];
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

/** The colour that an option stands for, drawn before its label. */
function ColorDot({ color }: Readonly<{ color: string }>) {
  return (
    <span
      aria-hidden
      // Dimmed with the label when the option cannot be chosen.
      data-option-name
      className="size-3 shrink-0 rounded-full"
      style={{ backgroundColor: color }}
    />
  );
}

/** An option's glyph, drawn before its label. */
function OptionGlyph({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <span
      aria-hidden
      // Dimmed with the label when the option cannot be chosen.
      data-option-name
      className="flex shrink-0"
    >
      {children}
    </span>
  );
}

/** The select's own box, or the button that opens the list in its place. */
function SelectTrigger({
  trigger,
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof Select.Trigger> &
  Readonly<{ trigger: ReactElement | undefined }>) {
  return trigger === undefined ? (
    <Select.Trigger {...props} className={className}>
      {children}
    </Select.Trigger>
  ) : (
    <Select.Trigger {...props} render={trigger} />
  );
}

/**
 * What the list is drawn in: a plain list under the select's own box, or a
 * popover that points at the button that opened it (`asPopover`), with the
 * surface and the arrow of every other popover.
 */
function SelectPopup({
  asPopover,
  width,
  finalFocus,
  children,
}: Readonly<{
  asPopover: boolean;
  width: 'trigger' | 'content';
  finalFocus: SelectProps['finalFocus'];
  children: ReactNode;
}>) {
  if (!asPopover) {
    return (
      <Select.Popup
        finalFocus={finalFocus}
        className={selectPopupVariants({ width })}
      >
        <Select.List className="p-1">{children}</Select.List>
      </Select.Popup>
    );
  }
  return (
    <Select.Popup
      finalFocus={finalFocus}
      render={
        <BaseUISharedPopoverContainer
          animation="enter"
          className={cx(
            'flex max-h-[min(24rem,var(--available-height))] flex-col',
            popupWidthVariants({ width }),
          )}
          arrow={
            <Select.Arrow className={POPOVER_ARROW_CLASS_NAME}>
              <ArrowSvg />
            </Select.Arrow>
          }
        />
      }
    >
      <Select.List className="min-h-0 overflow-y-auto">{children}</Select.List>
    </Select.Popup>
  );
}

function SelectField(props: SelectProps) {
  const {
    options,
    placeholder,
    size,
    className,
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
    trigger,
    finalFocus,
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
        {option.color !== undefined && <ColorDot color={option.color} />}
        {option.glyph !== undefined && (
          <OptionGlyph>{option.glyph}</OptionGlyph>
        )}
        {/*
          Drawn only while the list is open: Base UI can mount the list
          before it opens, and a preview is often a whole control. Hidden
          from assistive technology and inert, so it is neither part of the
          option's name nor a stop of its own.
        */}
        {isOpen && option.preview !== undefined && (
          <span
            aria-hidden
            inert
            data-option-preview=""
            // Dimmed with the label when the option cannot be chosen.
            data-option-name
            className="flex shrink-0"
          >
            {option.preview}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Select.ItemText
            className={cx(
              'wrap-break-word whitespace-normal',
              // A label with a description under it is the
              // option's heading.
              option.description !== undefined && 'font-heading font-bold',
            )}
            data-option-name
            {...presentationalTextProps(option.label)}
          >
            {label}
          </Select.ItemText>
          {option.description !== undefined && (
            <span
              id={`${descriptionId}-${index}`}
              // Read as the option's description rather than as
              // part of its name.
              aria-hidden
              className="text-sm whitespace-normal text-current/70"
            >
              {option.description}
            </span>
          )}
        </span>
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
      <Select.GroupLabel className="flex items-center gap-2 px-4 py-1.5 text-sm font-semibold">
        {group.icon !== undefined && (
          <span aria-hidden className="flex shrink-0">
            {group.icon}
          </span>
        )}
        <span {...presentationalTextProps(group.label)}>
          {presentationalTextValue(group.label)}
        </span>
      </Select.GroupLabel>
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
      <SelectTrigger
        trigger={trigger}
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
          className: cx('w-full', className),
          state: getInputState(props),
        })}
      >
        <Select.Value className="min-w-0 flex-1 truncate text-start">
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
                <span className="min-w-0 truncate">{label}</span>
              </span>
            );
          }}
        </Select.Value>
        <Select.Icon className="shrink-0">
          <ChevronDown className="h-[1.2em] w-[1.2em]" />
        </Select.Icon>
      </SelectTrigger>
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
          {...(trigger !== undefined && {
            sideOffset: 10,
            arrowPadding: POPOVER_ARROW_PADDING,
          })}
        >
          <SelectPopup
            asPopover={trigger !== undefined}
            width={hasDescriptions ? 'trigger' : 'content'}
            finalFocus={finalFocus}
          >
            {options.map((option) =>
              isSelectOptionGroup(option)
                ? renderGroup(option)
                : renderOption(option),
            )}
          </SelectPopup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

export default SelectField;
