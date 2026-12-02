import { useMemo } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { Variable } from '@codaco/protocol-validation';

import { optionsShapeFor } from '../../codebook/variableOptions.ts';
import { parameterShapeFor } from '../../codebook/variableParameters.ts';
import DialogForm from '../../form/DialogForm.tsx';
import AttributeParameterFields, {
  ATTRIBUTE_PARAMETERS_FIELD,
} from '../AttributeParameterFields.tsx';
import AttributeValueFields, {
  ATTRIBUTE_OPTIONS_FIELD,
} from '../AttributeValueFields.tsx';
import { useFormStageEnvironment } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';

/**
 * What the dialog for a field's attribute shows: the attribute's options
 * (the choices of a categorical or an ordinal attribute, or the labels of a
 * Boolean attribute's two answers), or the settings of its input control
 * (the labels at the ends of a scale, a date picker's earliest and latest
 * dates). No kind of attribute has both. Undefined when the attribute has
 * neither, as with a text attribute, or a Boolean attribute collected with a
 * toggle, which shows no labels.
 *
 * The field's settings name the button that opens the dialog from this, and
 * the dialog names its title and its section from it, so all three use the
 * same name.
 */
export const fieldOptionsDialogContents = (
  variable: Readonly<Variable>,
  component: string | undefined,
): 'options' | 'settings' | undefined => {
  if (optionsShapeFor(variable.type, component) !== null) return 'options';
  return component !== undefined &&
    parameterShapeFor(variable.type, component) !== null
    ? 'settings'
    : undefined;
};

type FieldOptionsDialogProps = Readonly<{
  variableId: string;
  variable: Readonly<Variable>;
  /** The control the attribute is collected with now. */
  component: string;
  onClose: () => void;
}>;

/**
 * The options that a field's attribute offers, or the settings of its input
 * control (a scale's end labels, a date's precision), in a dialog of their
 * own: the controls that the form field dialog had for them, written to the
 * attribute when the dialog is saved. Like every codebook change made in a
 * stage editor, the change is kept with the stage until the stage is saved.
 */
export function FieldOptionsDialog({
  variableId,
  variable,
  component,
  onClose,
}: FieldOptionsDialogProps) {
  const intl = useAppIntl();
  const { subject, writes } = useFormStageEnvironment();
  const optionsAsOpened: unknown = Reflect.get(variable, 'options');
  const parametersAsOpened: unknown = Reflect.get(variable, 'parameters');
  const document = useMemo(
    () => ({
      ...(optionsAsOpened === undefined
        ? {}
        : { [ATTRIBUTE_OPTIONS_FIELD]: optionsAsOpened }),
      ...(parametersAsOpened === undefined
        ? {}
        : { [ATTRIBUTE_PARAMETERS_FIELD]: parametersAsOpened }),
    }),
    [optionsAsOpened, parametersAsOpened],
  );

  return (
    <DialogForm
      open
      onClose={onClose}
      title={intl.formatMessage(
        fieldOptionsDialogContents(variable, component) === 'options'
          ? messages.optionsDialogTitle
          : messages.controlSettingsDialogTitle,
        { attribute: variable.name },
      )}
      formId="field-options"
      submitLabel={intl.formatMessage(commonMessages.save)}
      document={document}
      onSubmit={async (values) => {
        const outcome = await writes.setOptionsAndSettings(variableId, {
          component,
          options: values[ATTRIBUTE_OPTIONS_FIELD],
          optionsAsOpened,
          parameters: values[ATTRIBUTE_PARAMETERS_FIELD],
        });
        if (outcome.status === 'refused') {
          return { formErrors: [outcome.message] };
        }
        return undefined;
      }}
    >
      <AttributeValueFields
        subject={subject}
        variableId={variableId}
        rowComponent={component}
        heading={intl.formatMessage(messages.optionsLabel)}
      />
      <AttributeParameterFields
        subject={subject}
        variableId={variableId}
        rowComponent={component}
      />
    </DialogForm>
  );
}
