import {
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  useId,
} from 'react';

import {
  fieldDescribedBy,
  fieldElementIds,
} from '@codaco/fresco-ui/form/Field/fieldElements';
import FieldErrors from '@codaco/fresco-ui/form/FieldErrors';
import Checkbox from '@codaco/fresco-ui/form/fields/Checkbox';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import Hint from '@codaco/fresco-ui/form/Hint';
import {
  controlLabelVariants,
  groupOptionVariants,
} from '@codaco/fresco-ui/styles/controlVariants';
import { cx } from '@codaco/fresco-ui/utils/cva';

import VariablePickerField, {
  type VariablePickerOption,
} from '../../fields/VariablePickerField.tsx';
import { dateBoundControl } from '../components/VariableParameterFields.tsx';
import type { DateResolution } from '../variableParameters.ts';

/**
 * What a rule takes as its value, drawn at the end of its row.
 *
 * Always drawn, so the row does not move when its box is checked: disabled
 * and empty while the rule is off.
 */
export type RuleValueControl =
  | Readonly<{
      kind: 'number';
      text: string;
      /** Whether the number may be a decimal (a value, not a count). */
      decimal: boolean;
      onTextChange(text: string): void;
      /** Settles a value that a stepper has just written. */
      onCommit(text: string): void;
      /** Settles the typed value once the researcher has left the box. */
      onExit(text: string): void;
    }>
  | Readonly<{
      kind: 'attribute';
      value: string;
      options: readonly VariablePickerOption[];
      onChange(value: string): void;
      onExit(): void;
    }>
  | Readonly<{
      kind: 'date';
      resolution: DateResolution;
      value: string;
      onChange(value: string | undefined): void;
      onExit(): void;
    }>;

export type ValidationRuleProps = Readonly<{
  ruleKey: string;
  label: string;
  isOn: boolean;
  /**
   * Whether the rule cannot be switched on at all. `hint` says why, unless the
   * type has no other attribute that the rule could name.
   */
  isUnavailable?: boolean;
  /** Whether nothing on the row can be changed. */
  readOnly?: boolean;
  hint?: string;
  issues: readonly string[];
  /** What the rule takes as its value, if it takes one at the end of the row. */
  control?: RuleValueControl;
  onToggle(ruleKey: string, nextState: boolean): void;
  /**
   * What the rule asks for under its row while it is on, for a rule whose
   * value does not fit at the end of one line (a text pattern).
   */
  children?: ReactNode;
}>;

const NO_ACTIONS: readonly never[] = [];

/** Focus leaving the whole value control, not moving inside it. */
const leftControl =
  (onExit: () => void) => (event: FocusEvent<HTMLDivElement>) => {
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return;
    }
    onExit();
  };

/**
 * One validation rule: a checkbox and the rule's name, whatever value the rule
 * takes at the end of the row, and what is wrong with it under the row. What
 * the rule asks for under the row (`children`) says what is wrong with each of
 * its own boxes under that box.
 *
 * Laid out as an option of fresco-ui's `CheckboxGroup` is (one `<label>` with
 * the checkbox and the name), with the value control a sibling of the label
 * rather than inside it, so a label never contains two controls. The value
 * control always stays at the end of its rule's row: where the name and the
 * control do not fit on one line, the name wraps, as the label of an `inline`
 * field does, so that each control stands beside the name of its own rule.
 * Rows are spaced by their own margin, never by a gap on the list around
 * them.
 */
export default function ValidationRule({
  ruleKey,
  label,
  isOn,
  isUnavailable = false,
  readOnly = false,
  hint,
  issues,
  control,
  onToggle,
  children,
}: ValidationRuleProps) {
  const rowId = useId();
  // This row is not a BaseField, but it names the same elements around its
  // controls, so it takes both the IDs and the reference list from fresco-ui's
  // one owner of them rather than assembling `${rowId}-…` itself. `required`
  // is omitted because the row renders no such marker.
  const ids = fieldElementIds(rowId);
  const checkboxId = `${rowId}-rule`;

  const hasIssues = issues.length > 0;
  const valueDisabled = !isOn || isUnavailable;

  const describedBy =
    fieldDescribedBy(rowId, { hint: Boolean(hint), error: hasIssues }) ||
    undefined;

  const handleValueKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || control?.kind !== 'number') return;
    // Never the enclosing form's submit: this box is a rule about an
    // attribute, and Enter in it means "I have finished typing this number".
    event.preventDefault();
    control.onExit(control.text);
  };

  const valueControl = (() => {
    if (control === undefined) return null;
    if (control.kind === 'number') {
      return (
        <InputField
          name={`validation-value-${ruleKey}`}
          size="sm"
          className="w-36"
          aria-label={label}
          aria-invalid={(isOn && hasIssues) || undefined}
          aria-describedby={describedBy}
          disabled={valueDisabled}
          readOnly={readOnly}
          value={isOn ? control.text : ''}
          onChange={(value: string | undefined) =>
            control.onTextChange(value ?? '')
          }
          onBlur={() => control.onExit(control.text)}
          // A step always settles a complete number, and clicking a stepper
          // button moves focus out of the box — so the blur that follows
          // carries the value from BEFORE the step.
          onStep={(value: string) => control.onCommit(value)}
          stepperLabels={{
            increase: `Increase ${label}`,
            decrease: `Decrease ${label}`,
          }}
          onKeyDown={handleValueKeyDown}
          type="number"
          // A count is a whole number; a value bound may be a decimal, which
          // the box takes as typed (the steppers still move it by one).
          step={1}
          {...(control.decimal ? { inputMode: 'decimal' as const } : {})}
        />
      );
    }
    if (control.kind === 'attribute') {
      return (
        <div className="w-64" onBlur={leftControl(control.onExit)}>
          <VariablePickerField
            name={`validation-value-${ruleKey}`}
            options={control.options}
            // A picker with no attributes and no `actions` draws a sentence in
            // place of its control. The row always keeps the control.
            actions={NO_ACTIONS}
            {...(isOn && control.value !== '' ? { value: control.value } : {})}
            onChange={(next) => control.onChange(next ?? '')}
            disabled={valueDisabled}
            readOnly={readOnly}
            aria-labelledby={ids.label}
            aria-invalid={(isOn && hasIssues) || undefined}
            {...(describedBy === undefined
              ? {}
              : { 'aria-describedby': describedBy })}
          />
        </div>
      );
    }
    const { component: DateControl, ...dateProps } = dateBoundControl(
      control.resolution,
    );
    return (
      <div className="w-48" onBlur={leftControl(control.onExit)}>
        <DateControl
          {...dateProps}
          name={`validation-value-${ruleKey}`}
          id={`${rowId}-date`}
          size="sm"
          value={isOn ? control.value : ''}
          onChange={(next: unknown) =>
            control.onChange(
              typeof next === 'string' && next !== '' ? next : undefined,
            )
          }
          disabled={valueDisabled}
          // The coarse bound has no disabled state of its own.
          readOnly={readOnly || valueDisabled}
          aria-labelledby={ids.label}
          aria-invalid={(isOn && hasIssues) || undefined}
          aria-describedby={describedBy}
        />
      </div>
    );
  })();

  return (
    <div className="mb-0.5 min-w-0 last:mb-0" data-validation-rule={ruleKey}>
      <div className="flex min-h-10 min-w-0 items-center">
        <label
          htmlFor={checkboxId}
          className={cx(
            groupOptionVariants({
              disabled: isUnavailable,
              readOnly,
            }),
            'me-4 min-w-0 py-1.5',
          )}
        >
          <Checkbox
            id={checkboxId}
            name={`validation-${ruleKey}`}
            checked={isOn}
            readOnly={readOnly || isUnavailable}
            aria-readonly={readOnly || undefined}
            aria-disabled={isUnavailable || undefined}
            aria-labelledby={ids.label}
            aria-describedby={describedBy}
            onCheckedChange={(checked) => {
              if (isUnavailable || readOnly) return;
              onToggle(ruleKey, checked);
            }}
          />
          <span
            id={ids.label}
            className={cx(
              controlLabelVariants(),
              'cursor-[inherit]',
              isUnavailable && 'opacity-50',
            )}
          >
            {label}
          </span>
        </label>
        {valueControl !== null && (
          <div className="ms-auto shrink-0">{valueControl}</div>
        )}
      </div>

      {/* Under the rule's name, past the checkbox. */}
      {hint !== undefined && (
        <div className="ps-8 wrap-break-word whitespace-normal">
          <Hint id={ids.hint}>{hint}</Hint>
        </div>
      )}

      {/* Under the row that it describes, before what the rule asks for
          under the row: below that, it would be out of view in a popover. */}
      {hasIssues && (
        <div className="mt-2 w-full max-w-full min-w-0 wrap-break-word whitespace-normal">
          <FieldErrors id={ids.error} errors={[...issues]} show variant="box" />
        </div>
      )}

      {isOn && children !== undefined && (
        <div className="ps-8 pt-2">{children}</div>
      )}
    </div>
  );
}
