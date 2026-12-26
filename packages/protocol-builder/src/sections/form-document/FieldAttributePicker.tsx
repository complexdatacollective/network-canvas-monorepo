import { useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import UnconnectedField from '@codaco/fresco-ui/form/Field/UnconnectedField';
import type { RichTextFieldBlockViewProps } from '@codaco/fresco-ui/form/fields/RichTextEditor';

import { buildVariableRoleMap } from '../../codebook/variableRoles.ts';
import VariablePickerField, {
  type CreateOptionOutcome,
} from '../../fields/VariablePickerField.tsx';
import type { VariablePickerGroup } from '../../fields/VariablePickerList.tsx';
import { useSubjectVariableScope } from '../canvas/codebookChoices.ts';
import {
  fieldAttributeGroup,
  formFieldsGroup,
  useFormDocumentEnvironment,
  useFormStageEnvironment,
} from './formDocumentEnvironment.ts';
import { formDocumentMessages as messages } from './formDocumentMessages.ts';
import { fieldCollecting, variablesPlacedBy } from './formDocumentValue.ts';

/** What the settings of a field read of the field's block, and do to it. */
export type FieldBlock = Pick<
  RichTextFieldBlockViewProps,
  'attributes' | 'update' | 'select'
>;

/**
 * Gives the field of `block` the attribute that is chosen for it. An
 * attribute that a field of this form collects in another language's document
 * makes the block that field, with the settings that every language shares.
 */
const useTakeAttribute = ({ attributes, update }: FieldBlock) => {
  const environment = useFormDocumentEnvironment();
  /** Answers with the id of the field that the block is now. */
  return (variableId: string): string => {
    const existing = fieldCollecting(environment.fields, variableId);
    if (existing === undefined || existing.id === attributes.fieldId) {
      // An input control chosen before the attribute is the attribute's from
      // now on, and no longer the field's.
      update({ variable: variableId, component: '' });
      return attributes.fieldId;
    }
    // A field that had no attribute is still being put in, as that field.
    if (attributes.variable === '') environment.startField(existing.id);
    environment.takeField(attributes.fieldId, existing.id, variableId);
    return existing.id;
  };
};

/**
 * Gives a field in a stage editor the attribute that is chosen for it, with
 * an input control: the one chosen for the field before its attribute, or
 * else the first that the attribute's type offers, where the attribute is
 * stored with none. A refused write is shown under the input control in the
 * field's block, with the attribute kept and its own control still in use.
 */
export const useChooseAttribute = (block: FieldBlock) => {
  const environment = useFormDocumentEnvironment();
  const { writes } = useFormStageEnvironment();
  const takeAttribute = useTakeAttribute(block);
  const { variable, component } = block.attributes;
  /**
   * `created` for an attribute created here, which is already collected with
   * the control chosen, or with its type's first.
   */
  return (variableId: string, created = false) => {
    if (variableId === variable) return;
    const fieldId = takeAttribute(variableId);
    if (created) return;
    void (async () => {
      const outcome =
        component === ''
          ? await writes.setDefaultControl(variableId)
          : await writes.setControl(variableId, component);
      if (outcome.status === 'refused') {
        environment.showControlRefusal(fieldId, variableId, outcome.message);
      }
    })();
  };
};

/** The labelled control, for the attributes in `group`. */
function PickerField({
  block,
  group,
  choose,
  opensAtOnce,
  creation,
}: Readonly<{
  block: FieldBlock;
  group: VariablePickerGroup;
  choose: (variableId: string) => void;
  opensAtOnce: boolean;
  creation?: Readonly<{
    onCreateOption: (name: string) => Promise<CreateOptionOutcome>;
    nameScope: ReturnType<typeof useSubjectVariableScope>;
  }>;
}>) {
  const intl = useAppIntl();
  const { fieldId, variable } = block.attributes;
  return (
    <UnconnectedField
      name={`${fieldId}-attribute`}
      component={VariablePickerField}
      label={intl.formatMessage(messages.attributeLabel)}
      groups={[group]}
      opensAtOnce={opensAtOnce}
      {...(creation !== undefined && {
        onCreateOption: creation.onCreateOption,
        ...(creation.nameScope !== undefined && {
          nameScope: creation.nameScope,
        }),
      })}
      value={variable}
      onChange={(next) => {
        if (typeof next === 'string') choose(next);
      }}
    />
  );
}

/**
 * The attribute that a field collects, first in the field's settings in a
 * stage editor: the attributes of the form's subject, with those that cannot
 * be chosen among them, and a row that creates an attribute from the name
 * typed in the search box (`onCreate`).
 *
 * Where an input control was chosen for the field before its attribute, only
 * attributes of the type that the control collects can be chosen.
 */
export function StageAttributePicker({
  block,
  opensAtOnce,
  onCreate,
}: Readonly<{
  block: FieldBlock;
  opensAtOnce: boolean;
  onCreate: (name: string) => Promise<CreateOptionOutcome>;
}>) {
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const stage = useFormStageEnvironment();
  const nameScope = useSubjectVariableScope(stage.subject);
  const choose = useChooseAttribute(block);
  const { variable, component } = block.attributes;
  const message = environment.content[environment.locale];
  const roleMap = useMemo(
    () => buildVariableRoleMap(stage.protocolContext, stage.rules.answeredFor),
    [stage.protocolContext, stage.rules.answeredFor],
  );
  const group = useMemo(
    () =>
      fieldAttributeGroup({
        intl,
        subject: stage.subject,
        codebook: stage.protocolContext.codebook,
        variables: environment.variables,
        roleMap,
        rules: stage.rules,
        taken: variablesPlacedBy(environment.fields, message).filter(
          (placed) => placed !== variable,
        ),
        held: variable === '' ? undefined : variable,
        control: component,
      }),
    [
      component,
      environment.fields,
      environment.variables,
      intl,
      message,
      roleMap,
      stage.protocolContext.codebook,
      stage.rules,
      stage.subject,
      variable,
    ],
  );
  return (
    <PickerField
      block={block}
      group={group}
      choose={choose}
      opensAtOnce={opensAtOnce}
      creation={{ onCreateOption: onCreate, nameScope }}
    />
  );
}

/**
 * The settings of a field in the translation table that has no attribute
 * yet: which of the form's own fields it is. New attributes and fields are
 * made in the stage editor. Choosing one closes the settings, as there is
 * nothing else to set here, and selects the field, since its question is not
 * typed in its block.
 */
export function TranslationFieldSettings({
  block,
}: Readonly<{ block: FieldBlock }>) {
  const intl = useAppIntl();
  const environment = useFormDocumentEnvironment();
  const takeAttribute = useTakeAttribute(block);
  const message = environment.content[environment.locale];
  const group = useMemo(
    () =>
      formFieldsGroup({
        intl,
        variables: environment.variables,
        fields: environment.fields,
        placed: variablesPlacedBy(environment.fields, message),
      }),
    [environment.fields, environment.variables, intl, message],
  );
  return (
    <PickerField
      block={block}
      group={group}
      choose={(variableId) => {
        takeAttribute(variableId);
        block.select();
        environment.closeSettings({ focusText: true });
      }}
      opensAtOnce
    />
  );
}
