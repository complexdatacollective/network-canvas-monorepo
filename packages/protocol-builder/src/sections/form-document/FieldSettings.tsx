import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import type { Variable } from '@codaco/protocol-validation';

import CodebookVariableValidationSection from '../../codebook/validation/CodebookVariableValidationSection.tsx';
import { controlOf } from './fieldDefinition.ts';
import { useFormStageEnvironment } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import { InputControlSettings } from './InputControlSettings.tsx';

type FieldAttributes = Readonly<{
  fieldId: string;
  variable: string;
  showValidationHints: boolean;
  inline: boolean;
}>;

/**
 * What a field's shelf (`BlockShelf`) shows, under the field, drawn only
 * while it is open: the attribute's options and the settings of its input
 * control (`InputControlSettings`); the attribute's validation; whether the
 * field shows its validation hints; and whether its question is beside its
 * answer or above it. A change to the options, the control's settings or the
 * validation is a change to the attribute, kept with the stage until the
 * stage is saved. The attribute itself is chosen from the field's pill
 * (`FieldInsertPicker`), its input control from the drawn control
 * (`FieldControlButton`), and the field is deleted from its tab
 * (`BlockTab`).
 */
export function FieldSettings({
  attributes,
  variable,
  update,
}: Readonly<{
  attributes: FieldAttributes;
  variable: Readonly<Variable>;
  update: (changes: Partial<FieldAttributes>) => void;
}>) {
  const intl = useAppIntl();
  const { subject } = useFormStageEnvironment();
  const {
    fieldId,
    variable: variableId,
    showValidationHints,
    inline,
  } = attributes;
  const component = controlOf(variable);
  return (
    // The fields are spaced by their own margins, as every list of fields
    // is, in a block whose margins collapse into each other; what is not a
    // field keeps the same space below it.
    <div>
      {component === undefined ? (
        <p className="text-destructive mb-8 text-sm">
          {intl.formatMessage(messages.noInputControl)}
        </p>
      ) : (
        <InputControlSettings
          variableId={variableId}
          variable={variable}
          component={component}
        />
      )}
      <CodebookVariableValidationSection
        subject={subject}
        variableId={variableId}
        density="compact"
      />
      <UnconnectedField
        name={`${fieldId}-validation-hints`}
        component={ToggleField}
        label={intl.formatMessage(messages.validationHintsLabel)}
        hint={intl.formatMessage(messages.validationHintsHint)}
        inline
        value={showValidationHints}
        onChange={(next) => update({ showValidationHints: next === true })}
      />
      <UnconnectedField
        name={`${fieldId}-inline`}
        component={ToggleField}
        label={intl.formatMessage(messages.inlineLabel)}
        hint={intl.formatMessage(messages.inlineHint)}
        inline
        value={inline}
        onChange={(next) => update({ inline: next === true })}
      />
    </div>
  );
}
