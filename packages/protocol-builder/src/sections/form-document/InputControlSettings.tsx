import { useAppIntl } from '@codaco/app-i18n/react';
import type { Variable } from '@codaco/protocol-validation';

import { optionsShapeFor } from '../../codebook/variableOptions.ts';
import { parameterShapeFor } from '../../codebook/variableParameters.ts';
import AttributeParameterFields from '../AttributeParameterFields.tsx';
import AttributeValueFields from '../AttributeValueFields.tsx';
import { useFormStageEnvironment } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import { InlineAttributeDraft } from './InlineAttributeDraft.tsx';

/**
 * The answers and the settings of the input control that a field's attribute
 * is collected with, edited in the field's settings and written as they are
 * edited (`InlineAttributeDraft`): the options of a categorical or an ordinal
 * attribute, the labels of a Boolean Choice's two answers, the labels at the
 * ends of a scale, a date picker's resolution, or the window of a relative
 * date picker. Nothing for a control that has none of these.
 */
export function InputControlSettings({
  variableId,
  variable,
  component,
}: Readonly<{
  variableId: string;
  /** The attribute as the stage's codebook has it now. */
  variable: Readonly<Variable>;
  /** The input control that the attribute is collected with now. */
  component: string;
}>) {
  const intl = useAppIntl();
  const { subject } = useFormStageEnvironment();
  const options = optionsShapeFor(variable.type, component);
  const editsOptions = options === 'choice' || options === 'boolean';
  if (!editsOptions && parameterShapeFor(variable.type, component) === null) {
    return null;
  }
  return (
    <InlineAttributeDraft
      variableId={variableId}
      variable={variable}
      component={component}
    >
      {editsOptions && (
        <AttributeValueFields
          subject={subject}
          variableId={variableId}
          rowComponent={component}
          density="compact"
          {...(options === 'choice' && {
            heading: intl.formatMessage(messages.optionsLabel),
          })}
        />
      )}
      <AttributeParameterFields
        subject={subject}
        variableId={variableId}
        rowComponent={component}
        density="compact"
      />
    </InlineAttributeDraft>
  );
}
