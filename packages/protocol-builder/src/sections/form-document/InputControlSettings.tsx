import type { Variable } from '@codaco/protocol-validation';

import { optionsShapeFor } from '../../codebook/variableOptions.ts';
import { parameterShapeFor } from '../../codebook/variableParameters.ts';
import AttributeParameterFields from '../AttributeParameterFields.tsx';
import AttributeValueFields from '../AttributeValueFields.tsx';
import { useFormStageEnvironment } from './formDocumentEnvironment.ts';
import { InlineAttributeDraft } from './InlineAttributeDraft.tsx';

/** Whether `component` has settings of its own for an attribute of `type`. */
const hasControlSettings = (type: string, component: string): boolean =>
  optionsShapeFor(type, component) === 'boolean' ||
  parameterShapeFor(type, component) !== null;

/**
 * The settings of the input control that a field's attribute is collected
 * with, edited in the field's input control popup under the list of
 * controls, and written as they are edited (`InlineAttributeDraft`): the
 * labels of a Boolean Choice's two answers, the labels at the ends of a
 * scale, a date picker's resolution, or the window of a relative date
 * picker. Nothing for a control that has no settings. The options of a
 * categorical or ordinal attribute are edited in the field's settings, not
 * here.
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
  const { subject } = useFormStageEnvironment();
  if (!hasControlSettings(variable.type, component)) return null;
  return (
    <InlineAttributeDraft
      variableId={variableId}
      variable={variable}
      component={component}
    >
      {optionsShapeFor(variable.type, component) === 'boolean' && (
        <AttributeValueFields
          subject={subject}
          variableId={variableId}
          rowComponent={component}
          density="compact"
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
