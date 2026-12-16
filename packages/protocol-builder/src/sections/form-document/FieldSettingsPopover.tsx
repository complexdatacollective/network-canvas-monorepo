import { type RefObject, useMemo, useState } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import ToggleField from '@codaco/fresco-ui/form/fields/ToggleField';
import type { Variable } from '@codaco/protocol-validation';

import CodebookVariableValidationSection from '../../codebook/validation/CodebookVariableValidationSection.tsx';
import { optionsShapeFor } from '../../codebook/variableOptions.ts';
import { BlockSettingsPopover } from '../../fields/BlockSettingsPopover.tsx';
import VariablePickerField, {
  type CreateOptionOutcome,
} from '../../fields/VariablePickerField.tsx';
import AttributeValueFields from '../AttributeValueFields.tsx';
import { useSubjectVariableScope } from '../canvas/codebookChoices.ts';
import { controlOf } from './fieldDefinition.ts';
import {
  FIELD_PICKER_UNAVAILABLE_DISPLAY,
  fieldAttributeGroup,
  roleMapFor,
  useFormDocumentEnvironment,
  useFormStageEnvironment,
} from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import {
  fieldCollecting,
  sharedFieldSettingsOf,
  variablesPlacedBy,
} from './formDocumentValue.ts';
import { InlineAttributeDraft } from './InlineAttributeDraft.tsx';
import {
  NewAttributeTypeStep,
  useNewFieldAttribute,
} from './NewAttributeTypeStep.tsx';

type FieldAttributes = Readonly<{
  fieldId: string;
  variable: string;
  showValidationHints: boolean;
  inline: boolean;
}>;

type UpdateField = (changes: Partial<FieldAttributes>) => void;

type FieldSettingsPopoverProps = Readonly<{
  attributes: FieldAttributes;
  variable: Readonly<Variable>;
  update: UpdateField;
  /** Selects the field and leaves focus where it is, as the settings open. */
  selectKeepingFocus: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Given the panel of the settings while they are drawn, for the block. */
  panelRef?: RefObject<HTMLElement | null>;
}>;

/**
 * The settings button of a field (in the row at the top of its box) and the
 * field's settings, attached to the button: the attribute that the field
 * collects; the attribute's options, for a categorical or an ordinal
 * attribute, edited in place; the attribute's validation; whether the
 * field shows its validation hints; and whether its question is beside its
 * answer or above it. A change to the options or the
 * validation is a change to the attribute, kept with the stage until the
 * stage is saved. The input control and its own settings are chosen on the
 * field's control (`FieldControlPicker`), which also shows the field as the
 * participant meets it, and the field is deleted by the button beside this
 * one. Placed as an asset block's settings are (`BlockSettingsPopover`):
 * below the button where they fit, aligned to its end, over the field.
 * They may cover the field, which they are taller than in a short window:
 * kept clear of it, they would be cut down to the little room left above or
 * below it.
 *
 * The button is drawn for every field that has an attribute; what the
 * settings contain is drawn only while they are open.
 */
export function FieldSettingsPopover({
  attributes,
  variable,
  update,
  selectKeepingFocus,
  open,
  onOpenChange,
  panelRef,
}: FieldSettingsPopoverProps) {
  const stage = useFormStageEnvironment();
  // The name of the attribute being created, while its type is chosen.
  const [creating, setCreating] = useState<string | undefined>(undefined);
  const newAttribute = useNewFieldAttribute(
    stage.writes.createAttribute,
    (created) => {
      setCreating(undefined);
      update({ variable: created });
    },
  );
  // The type step is part of what the settings show, and goes with them:
  // closed however they close, they open again on the field's settings, not
  // on the step of an attribute that was given up. The button (drawn while
  // they are closed) keeps this component, and so this state, mounted.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) {
      setCreating(undefined);
      newAttribute.clearRefusal();
    }
  }

  return (
    <>
      <BlockSettingsPopover
        name="Field settings"
        open={open}
        onOpenChange={onOpenChange}
        select={selectKeepingFocus}
        hidden={newAttribute.editor !== null}
        {...(panelRef !== undefined && { panelRef })}
        popupProps={{ 'data-field-settings': attributes.fieldId }}
      >
        {creating !== undefined ? (
          <div className="w-[36rem] max-w-full">
            <NewAttributeTypeStep
              name={creating}
              refusal={newAttribute.refusal}
              onBack={() => {
                setCreating(undefined);
                newAttribute.clearRefusal();
              }}
              onChoose={(type) => void newAttribute.createAs(creating, type)}
            />
          </div>
        ) : (
          <FieldSettings
            attributes={attributes}
            variable={variable}
            update={update}
            // The picker's create row, as the list of a new field takes it:
            // the name is kept, and the settings ask for the type of the new
            // attribute in place of everything else (`NewAttributeTypeStep`).
            startCreate={(name) => {
              setCreating(name);
              return Promise.resolve({ status: 'created' });
            }}
          />
        )}
      </BlockSettingsPopover>
      {newAttribute.editor}
    </>
  );
}

/**
 * What the settings of a field contain, drawn only while they are open: the
 * attribute list here is worked out from the whole codebook and the form,
 * which no closed field needs.
 */
function FieldSettings({
  attributes,
  variable,
  update,
  startCreate,
}: Readonly<{
  attributes: FieldAttributes;
  variable: Readonly<Variable>;
  update: UpdateField;
  startCreate: (name: string) => Promise<CreateOptionOutcome>;
}>) {
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const stage = useFormStageEnvironment();
  const nameScope = useSubjectVariableScope(stage.subject);
  const {
    fieldId,
    variable: variableId,
    showValidationHints,
    inline,
  } = attributes;

  const roleMap = useMemo(
    () => roleMapFor(stage.protocolContext, stage.rules.answeredFor),
    [stage.protocolContext, stage.rules.answeredFor],
  );
  const message = environment.content[environment.locale];
  const attributeGroup = useMemo(
    () =>
      fieldAttributeGroup({
        intl,
        subject: stage.subject,
        codebook: stage.protocolContext.codebook,
        variables: environment.variables,
        roleMap,
        rules: stage.rules,
        taken: variablesPlacedBy(environment.fields, message).filter(
          (placed) => placed !== variableId,
        ),
        held: variableId,
      }),
    [
      environment.fields,
      stage.protocolContext.codebook,
      stage.rules,
      stage.subject,
      environment.variables,
      intl,
      message,
      roleMap,
      variableId,
    ],
  );

  const component = controlOf(variable);
  // The options of a categorical or an ordinal attribute are edited here; a
  // Boolean attribute's two answers belong to its control (Boolean Choice),
  // and are edited with the control's other settings.
  const editsOptions =
    component !== undefined &&
    optionsShapeFor(variable.type, component) === 'choice';

  return (
    // The fields are spaced by their own margins, as every list of fields
    // is, in a block whose margins collapse into each other; what is not a
    // field keeps the same space below it.
    <div className="w-[36rem] max-w-full">
      {/* Full width: an attribute's name can be long. */}
      <UnconnectedField
        name={`${fieldId}-attribute`}
        component={VariablePickerField}
        label={intl.formatMessage(messages.attributeLabel)}
        groups={[attributeGroup]}
        unavailableDisplay={FIELD_PICKER_UNAVAILABLE_DISPLAY}
        onCreateOption={startCreate}
        {...(nameScope !== undefined && { nameScope })}
        value={variableId}
        onChange={(next) => {
          if (typeof next !== 'string' || next === variableId) {
            return;
          }
          // The form's field for that attribute in another language is this
          // field from now on, with the settings that every language shares.
          const existing = fieldCollecting(environment.fields, next);
          const nextFieldId = existing === undefined ? fieldId : existing.id;
          update(
            existing === undefined || nextFieldId === fieldId
              ? { variable: next }
              : {
                  variable: next,
                  fieldId: nextFieldId,
                  ...sharedFieldSettingsOf(existing),
                },
          );
          // An attribute stored with no input control takes its type's
          // first, so that the field never shows a control that is not
          // stored; a refusal opens the field's input control popup.
          void (async () => {
            const outcome = await stage.writes.setDefaultControl(next);
            if (outcome.status === 'refused') {
              environment.showControlRefusal(nextFieldId, outcome.message);
            }
          })();
        }}
      />
      {component === undefined && (
        <p className="text-destructive mb-8 text-sm">
          {intl.formatMessage(messages.noInputControl)}
        </p>
      )}
      {editsOptions && (
        <InlineAttributeDraft
          variableId={variableId}
          variable={variable}
          component={component}
        >
          <AttributeValueFields
            subject={stage.subject}
            variableId={variableId}
            rowComponent={component}
            heading={intl.formatMessage(messages.optionsLabel)}
            density="compact"
          />
        </InlineAttributeDraft>
      )}
      <CodebookVariableValidationSection
        subject={stage.subject}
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
