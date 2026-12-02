import { useId, type KeyboardEvent } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  fieldDescribedBy,
  fieldElementIds,
} from '@codaco/fresco-ui/form/Field/fieldElements';
import FieldErrors from '@codaco/fresco-ui/form/FieldErrors';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import Hint from '@codaco/fresco-ui/form/Hint';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { MULTI_SELECT_RULE_CLASSES } from '../../form/arrayFields/MultiSelect.tsx';
import {
  isValidationWithListValue,
  isValidationWithNumberValue,
} from '../variableValidation.ts';

const messages = defineMessages({
  selectTarget: {
    id: 'protocolBuilder.variableValidation.selectTarget',
    defaultMessage: 'Select an attribute',
    description:
      'The unchosen entry of the control naming which other attribute a comparison rule judges this one against.',
  },
});

export type TargetOption = Readonly<{ label: string; value: string }>;

export type ValidationRuleProps = Readonly<{
  ruleKey: string;
  label: string;
  isOn: boolean;
  /** Whether the rule cannot be switched on at all, with `hint` saying why. */
  isUnavailable?: boolean;
  hint?: string;
  text: string;
  issues: readonly string[];
  targetOptions?: readonly TargetOption[];
  onToggle(ruleKey: string, nextState: boolean): void;
  onTextChange(ruleKey: string, text: string): void;
  onCommit(ruleKey: string, text: string): void;
  onValueExit(ruleKey: string, text: string): void;
  /** What else describes the rule, such as a note under its group's heading. */
  describedBy?: string;
}>;

// Rows are spaced by their own margin, in a list or in two columns; the
// list takes it away under its last row.
const ROW_BASE =
  'flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded px-3 py-1.5 whitespace-normal transition-colors duration-300 ease-in-out';
const ROW_ON = cx(MULTI_SELECT_RULE_CLASSES, ROW_BASE);

/**
 * One validation rule: a switch, whatever value the rule takes, and what is
 * wrong with it.
 *
 * Architect's row (`components/Validations/ValidationRule.tsx`) as it stood,
 * connected to this package's controlled rule map rather than to a Redux form.
 * The switch carries the rule's ON state, the number box holds typing until
 * the researcher leaves it, and the comparison control offers only targets the
 * rule could actually be satisfied against.
 */
export default function ValidationRule({
  ruleKey,
  label,
  isOn,
  isUnavailable = false,
  hint,
  text,
  issues,
  targetOptions,
  onToggle,
  onTextChange,
  onCommit,
  onValueExit,
  describedBy: describedByAlso,
}: ValidationRuleProps) {
  const intl = useAppIntl();
  const rowId = useId();
  // This row is not a BaseField, but it names the same elements around its
  // controls, so it takes both the IDs and the reference list from fresco-ui's
  // one owner of them rather than assembling `${rowId}-…` itself. `required`
  // is omitted because the row renders no such marker.
  const ids = fieldElementIds(rowId);

  const hasIssues = issues.length > 0;
  const takesNumber = isValidationWithNumberValue(ruleKey);
  const takesTarget = isValidationWithListValue(ruleKey);

  const describedBy =
    [
      fieldDescribedBy(rowId, { hint: Boolean(hint), error: hasIssues }),
      describedByAlso,
    ]
      .filter(Boolean)
      .join(' ') || undefined;

  const handleValueKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    // Never the enclosing form's submit: this box is a rule about an
    // attribute, and Enter in it means "I have finished typing this number".
    event.preventDefault();
    onValueExit(ruleKey, text);
  };

  return (
    <div className={cx(isOn ? ROW_ON : ROW_BASE, 'mb-2')}>
      <div className="flex flex-1 items-center gap-3">
        <ToggleField
          name={`validation-${ruleKey}`}
          value={isOn}
          readOnly={isUnavailable}
          aria-disabled={isUnavailable || undefined}
          aria-labelledby={ids.label}
          aria-describedby={describedBy}
          onChange={(nextState) => {
            if (isUnavailable) return;
            onToggle(ruleKey, nextState === true);
          }}
        />
        <span id={ids.label}>{label}</span>
      </div>

      {/* Under the rule's name, as wide as its column. */}
      {isOn && takesNumber && (
        <div className="w-full basis-full">
          <InputField
            name={`validation-value-${ruleKey}`}
            className="w-full"
            aria-label={label}
            aria-invalid={hasIssues || undefined}
            aria-describedby={describedBy}
            value={text}
            onChange={(value: string | undefined) =>
              onTextChange(ruleKey, value ?? '')
            }
            onBlur={() => onValueExit(ruleKey, text)}
            // A step always settles a complete number, and clicking a stepper
            // button moves focus out of the box — so the blur that follows
            // carries the value from BEFORE the step.
            onStep={(value: string) => onCommit(ruleKey, value)}
            stepperLabels={{
              increase: `Increase ${label}`,
              decrease: `Decrease ${label}`,
            }}
            onKeyDown={handleValueKeyDown}
            type="number"
            step={1}
          />
        </div>
      )}

      {isOn && takesTarget && (
        <div className="w-72">
          <NativeSelectField
            options={[...(targetOptions ?? [])]}
            name={`validation-value-${ruleKey}`}
            aria-label={label}
            aria-invalid={hasIssues || undefined}
            aria-describedby={describedBy}
            value={text === '' ? undefined : text}
            onChange={(value) => {
              const next = typeof value === 'string' ? value : '';
              onTextChange(ruleKey, next);
              onCommit(ruleKey, next);
            }}
            onBlur={() => onValueExit(ruleKey, text)}
            placeholder={intl.formatMessage(messages.selectTarget)}
          />
        </div>
      )}

      {hint !== undefined && (
        <div
          className={cx(
            'w-full max-w-full min-w-0 basis-full wrap-break-word whitespace-normal',
            // A hint is set at 70% of the text colour, which on the filled row
            // of a rule that is on is 3.4:1 against the fill. Full strength
            // is 5.2:1.
            isOn && '[&>div]:text-current',
          )}
        >
          <Hint id={ids.hint}>{hint}</Hint>
        </div>
      )}

      {hasIssues && (
        <div className="mt-2 w-full max-w-full min-w-0 basis-full wrap-break-word whitespace-normal">
          <FieldErrors id={ids.error} errors={[...issues]} show variant="box" />
        </div>
      )}
    </div>
  );
}
