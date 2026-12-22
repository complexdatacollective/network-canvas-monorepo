import { useEffect, useRef, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import type { Variable } from '@codaco/protocol-validation';

import CodebookVariableValidationSection from '../../codebook/validation/CodebookVariableValidationSection.tsx';
import { variableTypeForComponent } from '../../codebook/variableValidation.ts';
import type { CreateOptionOutcome } from '../../fields/VariablePickerField.tsx';
import {
  type FieldBlock,
  StageAttributePicker,
  useChooseAttribute,
} from './FieldAttributePicker.tsx';
import { controlOf } from './fieldDefinition.ts';
import { useFormStageEnvironment } from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import { InputControlSettings } from './InputControlSettings.tsx';
import {
  NewAttributeTypeStep,
  useNewFieldAttribute,
} from './NewAttributeTypeStep.tsx';

/**
 * What a field's settings show, in the popover at the settings button of the
 * field's tab (`FieldTab`): the attribute that the field collects
 * (`StageAttributePicker`); and, once it has one, the attribute's options and
 * the settings of its input control (`InputControlSettings`), the attribute's
 * validation, whether the field shows its validation hints, and whether its
 * question is beside its answer or above it. A change to the options, the
 * control's settings or the validation is a change to the attribute, kept
 * with the stage until the stage is saved. The input control is chosen from
 * the drawn control (`FieldControlButton`), and the field is deleted from its
 * tab.
 *
 * Creating an attribute asks for its type in place of everything else
 * (`NewAttributeTypeStep`), unless an input control was chosen for the field
 * first: every input control collects exactly one type.
 */
export function FieldSettings({
  block,
  variable,
}: Readonly<{
  block: FieldBlock;
  /** The field's attribute; undefined while it has none, or a deleted one. */
  variable: Readonly<Variable> | undefined;
}>) {
  const { writes } = useFormStageEnvironment();
  const chooseAttribute = useChooseAttribute(block);
  // The name of the attribute being created, while its type is chosen.
  const [creating, setCreating] = useState<string | undefined>(undefined);
  // How many times the type step was left with its Back button, which goes
  // back to the attribute list: the picker is drawn afresh, with its list
  // open.
  const [returns, setReturns] = useState(0);
  // How many times a create ended here, with an attribute or cancelled in the
  // codebook's editor. What had the keyboard has gone after each, so it goes
  // to the type that opened the editor or, once the type step has gone, to
  // the picker, which shows the new attribute.
  const [ended, setEnded] = useState(0);
  const newAttribute = useNewFieldAttribute(
    writes.createAttribute,
    (variableId) => {
      setCreating(undefined);
      setEnded((count) => count + 1);
      chooseAttribute(variableId, true);
    },
    () => setEnded((count) => count + 1),
  );
  const settings = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ended === 0) return;
    const type = settings.current?.querySelector<HTMLElement>(
      '[data-type-step] [role="menuitem"][tabindex="0"]',
    );
    const picker = settings.current?.querySelector<HTMLElement>(
      '[data-field-focus-target]',
    );
    (type ?? picker)?.focus();
  }, [ended]);

  const { component } = block.attributes;
  const controlType =
    component === '' ? undefined : variableTypeForComponent(component);
  const startCreate = (name: string): Promise<CreateOptionOutcome> => {
    if (controlType !== undefined) {
      return newAttribute.createAs(name, controlType, component);
    }
    setCreating(name);
    return Promise.resolve({ status: 'created' });
  };

  return (
    <div ref={settings} className="@container">
      {creating !== undefined && (
        <NewAttributeTypeStep
          name={creating}
          refusal={newAttribute.refusal}
          onBack={() => {
            setReturns((count) => count + 1);
            setCreating(undefined);
            newAttribute.clearRefusal();
          }}
          onChoose={(type) => void newAttribute.createAs(creating, type)}
        />
      )}
      {/* Hidden, and not taken away, while the type step stands in its place.
          The attribute list, as it closes, looks for the picker that it was
          opened from; without it, the list would give the keyboard to the
          form's text, behind the popover.

          The fields are spaced by their own margins, as every list of fields
          is, in a block whose margins collapse into each other. */}
      <div hidden={creating !== undefined}>
        <StageAttributePicker
          key={returns}
          block={block}
          opensAtOnce={returns > 0 || variable === undefined}
          onCreate={startCreate}
        />
        {variable !== undefined && (
          <AttributeSettings block={block} variable={variable} />
        )}
      </div>
      {newAttribute.editor}
    </div>
  );
}

/** The settings of a field that has an attribute, after the attribute itself. */
function AttributeSettings({
  block: { attributes, update },
  variable,
}: Readonly<{ block: FieldBlock; variable: Readonly<Variable> }>) {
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
    <>
      {component === undefined ? (
        // Not a field, but it keeps the same space below it.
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
    </>
  );
}
