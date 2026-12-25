import type { FocusEvent, ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';
import FieldErrors from '@codaco/fresco-ui/form/FieldErrors';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import NativeSelectField from '@codaco/fresco-ui/form/fields/Select/Native';
import SelectField from '@codaco/fresco-ui/form/fields/Select/Styled';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import {
  type DynamicAttributeType,
  dynamicAttributeTypesFor,
  isDynamicAttributeType,
} from '@codaco/protocol-validation';

import {
  asBooleanDraft,
  asOptionCases,
  asValueCases,
  asValueDraft,
  type BooleanDraft,
  type CasesDraft,
  chosenOption,
  isNoValue,
  type OptionOutcome,
  type ValueOutcome,
  type ValueType,
} from '../../codebook/dynamicAttributes/attributeForm.ts';
import { OwnerEnvironment } from '../../codebook/dynamicAttributes/OwnerEnvironment.tsx';
import type { EditedAttribute } from '../../codebook/dynamicAttributes/ownerValues.ts';
import { ValueCases } from '../../codebook/dynamicAttributes/ValueCases.tsx';
import { noValueMessage } from '../../codebook/dynamicAttributes/ValuePicker.tsx';
import { ValueRows } from '../../codebook/dynamicAttributes/ValueRows.tsx';
import { variableTypeLabel } from '../../codebook/variableTypeLabels.ts';
import type { OptionValue } from '../../form/arrayFields/Options.tsx';
import { asConditionDraft } from '../../localization/conditionText.ts';
import { useLocalizedText } from '../../localization/ProtocolLocalization.tsx';
import type { CodebookSubject } from '../../protocol-context.ts';
import { CaseRules } from '../dynamicText/CaseRules.tsx';
import {
  type TextDefinitions,
  useDynamicTextEnvironment,
} from '../dynamicText/editorEnvironment.ts';
import { writeConditionsTo } from '../dynamicText/LogicSettingsControls.tsx';
import { useDefinitionsDraft } from '../dynamicText/useDefinitionsDraft.ts';

const messages = defineMessages({
  chooseOption: {
    id: 'protocolBuilder.dynamicAttribute.chooseOption',
    defaultMessage: 'Choose an option.',
    description:
      'Shown under a case of a categorical dynamic attribute when none of the options has been chosen for it.',
  },
  optionPlaceholder: {
    id: 'protocolBuilder.dynamicAttribute.optionPlaceholder',
    defaultMessage: 'Select an option',
    description:
      'Shown in the control that chooses the option that a case of a categorical dynamic attribute gives, while nothing has been chosen.',
  },
});

const NO_DEFINITIONS: TextDefinitions = Object.freeze({
  conditions: {},
  functions: {},
});

/**
 * The lists of the controls, and the dialogs that they open, are drawn over the
 * page, outside the field: the keyboard moving between a control and one of
 * them has not left the field, so the field is not judged yet.
 */
const keepInField = (event: FocusEvent<HTMLDivElement>) => {
  const { currentTarget, target, relatedTarget } = event;
  const form = currentTarget.closest('form');
  if (
    (relatedTarget instanceof Element &&
      form?.contains(relatedTarget) === false) ||
    !currentTarget.contains(target)
  ) {
    event.stopPropagation();
  }
};

/**
 * A field whose controls open lists and dialogs over the page.
 *
 * Not a <fieldset>: Chromium stops drawing rows that are sized by a container
 * query when one inside it changes.
 */
function FieldGroup({
  children,
  ...labelled
}: Readonly<{
  'aria-labelledby'?: string | undefined;
  'aria-describedby'?: string | undefined;
  'children': ReactNode;
}>) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/prefer-tag-over-role -- see above; the focus events bubble up from the controls inside
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- see above
      role="group"
      className="min-w-0"
      onBlur={keepInField}
      {...labelled}
    >
      {children}
    </div>
  );
}

/** What the types of dynamic attributes are called. */
export const useTypeName = () => {
  const intl = useAppIntl();
  return (type: DynamicAttributeType): string => {
    const label = variableTypeLabel(type);
    return label === undefined ? type : intl.formatMessage(label);
  };
};

/**
 * Chooses the type of a dynamic attribute, from those that one of its owner can
 * have, once what the change would delete has been confirmed. A type that cannot be changed is shown, not offered: a
 * list of types reads as a choice.
 */
export function TypeField({
  value,
  onChange,
  owner,
  beforeChange,
  size: _size,
  ...props
}: CreateFormFieldProps<
  string,
  'select',
  {
    placeholder?: string;
    owner: CodebookSubject;
    /** Makes the change with `change`, at once or after asking. */
    beforeChange: (next: DynamicAttributeType, change: () => void) => void;
  }
>) {
  const typeName = useTypeName();
  if (props.readOnly === true) {
    return (
      <InputField
        id={props.id}
        name={props.name}
        aria-labelledby={props['aria-labelledby']}
        aria-describedby={props['aria-describedby']}
        value={isDynamicAttributeType(value) ? typeName(value) : ''}
        readOnly
      />
    );
  }
  return (
    <NativeSelectField
      {...props}
      value={value}
      options={dynamicAttributeTypesFor(owner.entity).map((type) => ({
        value: type,
        label: typeName(type),
      }))}
      onChange={(next) => {
        if (!isDynamicAttributeType(next) || next === value) return;
        beforeChange(next, () => onChange?.(next));
      }}
    />
  );
}

/**
 * Whether the value depends on rules, once what the change would delete has
 * been confirmed.
 */
export function ByRulesField({
  onChange,
  beforeChange,
  ...props
}: CreateFormFieldProps<
  boolean,
  'button',
  {
    /** Makes the change with `change`, at once or after asking. */
    beforeChange: (next: boolean, change: () => void) => void;
  }
>) {
  return (
    <ToggleField
      {...props}
      onChange={(next) => beforeChange(next === true, () => onChange?.(next))}
    />
  );
}

/** The value of a Text, Number or Date dynamic attribute, where it is one. */
export function ValueField({
  value,
  onChange,
  valueType,
  edited,
  disabled = false,
  'aria-invalid': ariaInvalid = false,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: CreateFormFieldProps<
  Record<string, unknown>,
  'div',
  { valueType: ValueType; edited: EditedAttribute }
>) {
  return (
    <FieldGroup aria-labelledby={labelledBy} aria-describedby={describedBy}>
      <OwnerEnvironment
        edited={edited}
        definitions={NO_DEFINITIONS}
        disabled={disabled}
      >
        <ValueRows
          value={asValueDraft(value)}
          type={valueType}
          edited={edited}
          onChange={(next) => onChange?.(next)}
          showsProblems={ariaInvalid}
          inline
          disabled={disabled}
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
        />
      </OwnerEnvironment>
    </FieldGroup>
  );
}

/** The value of a Text, Number or Date dynamic attribute that rules choose. */
export function CasesField({
  name = 'cases',
  value,
  onChange,
  valueType,
  edited,
  disabled = false,
  'aria-invalid': ariaInvalid = false,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: CreateFormFieldProps<
  Record<string, unknown>,
  'div',
  { valueType: ValueType; edited: EditedAttribute }
>) {
  const cases = asValueCases(value);
  if (cases === undefined) return null;
  return (
    <FieldGroup aria-labelledby={labelledBy} aria-describedby={describedBy}>
      <ValueCases<ValueOutcome>
        name={name}
        cases={cases}
        onChange={(next: CasesDraft<ValueOutcome>) => onChange?.(next)}
        edited={edited}
        showsProblems={ariaInvalid}
        disabled={disabled}
        renderOutcome={(chosen, choose, { key, otherwise }) => (
          <ValueRows
            value={chosen}
            type={valueType}
            edited={edited}
            onChange={choose}
            offersNoValue={otherwise}
            showsProblems={ariaInvalid}
            problemId={`${name}-${key}-problem`}
            disabled={disabled}
            aria-labelledby={labelledBy}
          />
        )}
      />
    </FieldGroup>
  );
}

const NO_VALUE_OPTION = 'noValue';

/** The option of a Categorical dynamic attribute that rules choose. */
export function OptionCasesField({
  name = 'cases',
  value,
  onChange,
  options,
  edited,
  disabled = false,
  'aria-invalid': ariaInvalid = false,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: CreateFormFieldProps<
  Record<string, unknown>,
  'div',
  { options: readonly OptionValue[]; edited: EditedAttribute }
>) {
  const intl = useAppIntl();
  const localize = useLocalizedText();
  const cases = asOptionCases(value);
  if (cases === undefined) return null;
  const choices = options.flatMap(({ id, label, value: stored }) => {
    if (id === undefined) return [];
    const { text } = localize(label);
    const shown =
      text.trim() === '' && stored !== undefined ? String(stored) : text;
    return shown.trim() === '' ? [] : [{ value: id, label: shown }];
  });
  return (
    <FieldGroup aria-labelledby={labelledBy} aria-describedby={describedBy}>
      <ValueCases<OptionOutcome>
        name={name}
        cases={cases}
        onChange={(next: CasesDraft<OptionOutcome>) => onChange?.(next)}
        edited={edited}
        showsProblems={ariaInvalid}
        disabled={disabled}
        renderOutcome={(chosen, choose, { key, otherwise }) => {
          const none = isNoValue(chosen);
          const option = chosenOption(chosen, options);
          const invalid = ariaInvalid && !none && option === undefined;
          const problemId = `${name}-${key}-problem`;
          return (
            <div className="min-w-0">
              <SelectField
                name={`${name}-${key}`}
                // Read only by a screen reader, so English.
                aria-label="Option"
                aria-describedby={invalid ? problemId : undefined}
                aria-invalid={invalid}
                {...(invalid && { 'data-field-focus-target': 'invalid' })}
                disabled={disabled}
                placeholder={intl.formatMessage(messages.optionPlaceholder)}
                options={[
                  ...choices,
                  ...(otherwise
                    ? [
                        {
                          value: NO_VALUE_OPTION,
                          label: intl.formatMessage(noValueMessage),
                        },
                      ]
                    : []),
                ]}
                value={none ? NO_VALUE_OPTION : (option ?? '')}
                onChange={(next) => {
                  if (typeof next !== 'string' || next === '') return;
                  choose(
                    next === NO_VALUE_OPTION
                      ? { none: true }
                      : { option: next },
                  );
                }}
              />
              <FieldErrors
                id={problemId}
                errors={
                  invalid ? [intl.formatMessage(messages.chooseOption)] : []
                }
                show={invalid}
              />
            </div>
          );
        }}
      />
    </FieldGroup>
  );
}

/** The rules of a Boolean dynamic attribute, which is true when they match. */
export function BooleanRulesField({
  name = 'rules',
  value,
  onChange,
  edited,
  disabled = false,
  'aria-invalid': ariaInvalid = false,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: CreateFormFieldProps<
  Record<string, unknown>,
  'div',
  { edited: EditedAttribute }
>) {
  const draft = asBooleanDraft(value);
  if (draft === undefined) return null;
  return (
    <FieldGroup aria-labelledby={labelledBy} aria-describedby={describedBy}>
      <BooleanRules
        name={name}
        draft={draft}
        onChange={(next) => onChange?.(next)}
        edited={edited}
        showsProblem={ariaInvalid}
        disabled={disabled}
      />
    </FieldGroup>
  );
}

function BooleanRules({
  draft,
  onChange,
  edited,
  disabled,
  ...rules
}: Readonly<{
  name: string;
  draft: BooleanDraft;
  onChange: (draft: BooleanDraft) => void;
  edited: EditedAttribute;
  showsProblem: boolean;
  disabled: boolean;
}>) {
  const { writeDefinitions } = useDefinitionsDraft(draft, onChange);
  return (
    <OwnerEnvironment
      edited={edited}
      definitions={draft}
      writeDefinitions={writeDefinitions}
      disabled={disabled}
    >
      <ConditionRules
        {...rules}
        conditionId={draft.conditionId}
        disabled={disabled}
      />
    </OwnerEnvironment>
  );
}

/** The rules of one condition of the owner. */
function ConditionRules({
  name,
  conditionId,
  showsProblem,
  disabled,
}: Readonly<{
  name: string;
  conditionId: string;
  showsProblem: boolean;
  disabled: boolean;
}>) {
  const environment = useDynamicTextEnvironment();
  return (
    <CaseRules
      name={name}
      condition={asConditionDraft(environment.conditions.values[conditionId])}
      readOnly={disabled}
      showsProblem={showsProblem}
      onChange={(condition) =>
        writeConditionsTo(environment, { [conditionId]: condition })
      }
    />
  );
}
