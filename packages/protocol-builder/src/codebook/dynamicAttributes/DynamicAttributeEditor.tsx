import { isEqual } from 'es-toolkit';
import { useMemo, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { DialogProps } from '@codaco/fresco-ui/dialogs/Dialog';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';
import { messageRuleValidation } from '@codaco/fresco-ui/form/validation/helpers';
import { dynamicAttributeUses } from '@codaco/protocol-builder-core/derived/dynamicAttributes';
import {
  type Codebook,
  createDynamicAttributeId,
  type DynamicAttributeType,
  isDynamicAttributeType,
  ownerDefinitionOf,
} from '@codaco/protocol-validation';
import { normalizeCodebookName, readOwnProperty } from '@codaco/shared-consts';

import {
  BooleanRulesField,
  ByRulesField,
  CasesField,
  OptionCasesField,
  TypeField,
  useTypeName,
  ValueField,
} from '../../fields/dynamicAttributes/ValueFields.tsx';
import type { TextDefinitions } from '../../fields/dynamicText/editorEnvironment.ts';
import { variableNameScope } from '../../fields/variableNameRules.ts';
import { VariableKindMark } from '../../fields/VariablePill.tsx';
import type { OptionExportColumns } from '../../form/arrayFields/cellRules.ts';
import {
  isOptionList,
  type OptionValue,
} from '../../form/arrayFields/Options.tsx';
import DialogForm, { type DialogFormErrors } from '../../form/DialogForm.tsx';
import { OTHERWISE_VERSION } from '../../localization/messageDocument.ts';
import { useEditingLanguage } from '../../localization/ProtocolLocalization.tsx';
import type { DynamicAttributeResult } from '../../localization/useCodebookDynamicAttributes.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { OptionsFieldSection } from '../../sections/OptionsSection.tsx';
import { useProtocolContext } from '../../state/protocolContext.ts';
import { changedDefinitions } from '../changedDefinitions.ts';
import { recordOf } from '../codebookOwners.ts';
import { useStageUnderEdit } from '../useStageUnderEdit.ts';
import {
  asValueCases,
  asValueDraft,
  type AttributeForm,
  attributeFromForm,
  dependsOnRules,
  FORM_FIELDS,
  type FormField,
  formFromAttribute,
  hasValue,
  isChosen,
  isNoValue,
  startingCases,
  startingRules,
  UNCHOSEN,
  VALUE_FIELDS,
  type ValueOutcome,
  type ValueType,
} from './attributeForm.ts';
import { ownerTypeName, placesText } from './attributePlaces.ts';
import {
  attributeNameProblem,
  attributeValueProblem,
  codebookWithResult,
  encryptedUseProblem,
  nameRequiredError,
  typeRequiredError,
} from './attributeProblems.ts';
import { DefinitionSentence } from './DefinitionValue.tsx';
import { definitionMessages } from './describeDefinition.ts';
import type { EditedAttribute } from './ownerValues.ts';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.dynamicAttribute.title',
    defaultMessage:
      '{owner, select, node {Dynamic attribute for {type} nodes} edge {Dynamic attribute for {type} edges} ego {Dynamic attribute for the ego} other {Dynamic attribute for the interview}}',
    description:
      'Title of the dialog that creates or changes a dynamic attribute: an attribute whose value is calculated during the interview instead of answered. owner is what it belongs to: node, edge, ego (the person being interviewed) or interview. type is the name of the node or edge type, such as “Person”.',
  },
  nameLabel: {
    id: 'protocolBuilder.dynamicAttribute.nameLabel',
    defaultMessage: 'Name',
    description:
      'Label of the field for the researcher’s own name for a dynamic attribute.',
  },
  nameHint: {
    id: 'protocolBuilder.dynamicAttribute.nameHint',
    defaultMessage:
      'This name is used in the codebook and in exported data. Participants never see it.',
    description:
      'Guidance under the name of a dynamic attribute. The codebook is the list of the types and attributes of the protocol.',
  },
  descriptionLabel: {
    id: 'protocolBuilder.dynamicAttribute.descriptionLabel',
    defaultMessage: 'Description (optional)',
    description:
      'Label of the field for the researcher’s own note about a dynamic attribute.',
  },
  descriptionHint: {
    id: 'protocolBuilder.dynamicAttribute.descriptionHint',
    defaultMessage:
      'A note for the people who edit this protocol, shown with the attribute in the codebook. Participants never see it.',
    description:
      'Guidance under the description of a dynamic attribute. The codebook is the list of the types and attributes of the protocol.',
  },
  typeLabel: {
    id: 'protocolBuilder.dynamicAttribute.typeLabel',
    defaultMessage: 'Type',
    description:
      'Label of the control that chooses the type of a dynamic attribute: Text, Number, Boolean, Date or Categorical.',
  },
  typePlaceholder: {
    id: 'protocolBuilder.dynamicAttribute.typePlaceholder',
    defaultMessage: 'Select a type',
    description:
      'Shown in the control that chooses the type of a dynamic attribute while none has been chosen.',
  },
  typeFixed: {
    id: 'protocolBuilder.dynamicAttribute.typeFixed',
    defaultMessage:
      'The type cannot be changed, because this attribute is used by {places}.',
    description:
      'Shown under the type of a dynamic attribute, which can then only be read. places is a list of what uses the dynamic attribute, such as: the stage “Who knows whom”, the label of this node type, and the dynamic attribute “Nickname”.',
  },
  changeTypeTitle: {
    id: 'protocolBuilder.dynamicAttribute.changeTypeTitle',
    defaultMessage: 'Change the type?',
    description:
      'Title of the dialog that asks a researcher to confirm a change of the type of a dynamic attribute that already has a value.',
  },
  changeTypeDescription: {
    id: 'protocolBuilder.dynamicAttribute.changeTypeDescription',
    defaultMessage:
      'The value that you have set is for the type {before}. If you change the type to {after}, that value is deleted.',
    description:
      'Explanation in the dialog that asks a researcher to confirm a change of the type of a dynamic attribute. before and after are names of types, such as Number and Date.',
  },
  changeTypeConfirm: {
    id: 'protocolBuilder.dynamicAttribute.changeTypeConfirm',
    defaultMessage: 'Change type',
    description:
      'Button that confirms a change of the type of a dynamic attribute, which deletes its value.',
  },
  dropCasesTitle: {
    id: 'protocolBuilder.dynamicAttribute.dropCasesTitle',
    defaultMessage: 'Delete the cases?',
    description:
      'Title of the dialog that asks a researcher to confirm switching off “This value depends on rules” for a dynamic attribute that has cases.',
  },
  dropCasesDescription: {
    id: 'protocolBuilder.dynamicAttribute.dropCasesDescription',
    defaultMessage:
      'The rules and values of the cases that you have set are deleted. The value beside Otherwise is kept.',
    description:
      'Explanation in the dialog that asks a researcher to confirm switching off “This value depends on rules” for a dynamic attribute that has cases. “Otherwise” is the name of the last case.',
  },
  dropCasesConfirm: {
    id: 'protocolBuilder.dynamicAttribute.dropCasesConfirm',
    defaultMessage: 'Delete cases',
    description:
      'Button that confirms switching off “This value depends on rules” for a dynamic attribute, which deletes its cases.',
  },
  valueLabel: {
    id: 'protocolBuilder.dynamicAttribute.valueLabel',
    defaultMessage: 'Value',
    description:
      'Label of the part of the dialog in which a researcher sets the value of a dynamic attribute.',
  },
  valueHint: {
    id: 'protocolBuilder.dynamicAttribute.valueHint',
    defaultMessage:
      '{type, select, text {Choose an attribute or a function.} number {Choose an attribute or a function, or enter a number.} other {Choose an attribute or a function, or enter a date.}}',
    description:
      'Guidance above the control that chooses the value of a dynamic attribute. type is text, number or datetime (a date).',
  },
  optionsHint: {
    id: 'protocolBuilder.dynamicAttribute.optionsHint',
    defaultMessage: 'Define the values that this dynamic attribute can have.',
    description:
      'Guidance under the “Options” heading in the editor of a categorical dynamic attribute. The participant does not choose one of these options: rules choose one during the interview.',
  },
  casesHint: {
    id: 'protocolBuilder.dynamicAttribute.casesHint',
    defaultMessage:
      'The value is taken from the first case whose rules match. If none of them match, it is the value beside Otherwise.',
    description:
      'Guidance above the cases of a dynamic attribute whose value depends on rules. “Otherwise” is the name of the last case.',
  },
  byRules: {
    id: 'protocolBuilder.dynamicAttribute.byRules',
    defaultMessage: 'This value depends on rules',
    description:
      'Label of a switch in the editor of a Text, Number or Date dynamic attribute. When it is on, the researcher sets several values, and rules choose between them.',
  },
  byRulesHint: {
    id: 'protocolBuilder.dynamicAttribute.byRulesHint',
    defaultMessage: 'Set several values, and use rules to choose between them.',
    description:
      'Guidance under the switch “This value depends on rules” in the editor of a dynamic attribute.',
  },
  trueWhen: {
    id: 'protocolBuilder.dynamicAttribute.trueWhen',
    defaultMessage: 'This attribute is true when…',
    description:
      'Label above the rules of a Boolean dynamic attribute. The rules under it complete the sentence.',
  },
  trueWhenHint: {
    id: 'protocolBuilder.dynamicAttribute.trueWhenHint',
    defaultMessage: 'The attribute is false when the rules do not match.',
    description: 'Guidance above the rules of a Boolean dynamic attribute.',
  },
});

type DynamicAttributeEditorProps = Readonly<{
  open: boolean;
  onClose: () => void;
  /** The codebook, with the owner as it is being edited. */
  codebook: Readonly<Codebook>;
  owner: CodebookSubject;
  /** The id of the attribute to change; absent, a new one is created. */
  attributeId?: string | undefined;
  /**
   * Keeps the attribute, with the conditions and functions that were changed or
   * added with it, and says what stopped it, if anything did.
   */
  onSave: (
    id: string,
    result: DynamicAttributeResult,
  ) => void | DialogFormErrors | Promise<void | DialogFormErrors>;
  /** Why the attribute cannot be saved at the moment (see `DialogForm`). */
  unavailable?: string | undefined;
  finalFocus?: DialogProps['finalFocus'];
}>;

/**
 * The dialog that creates or changes a dynamic attribute: its name, its type,
 * and how its value is found. Nothing is kept until Save. One that something
 * uses keeps its type, and cannot begin to read an encrypted answer that what
 * uses it could not read. Mount it afresh for each opening.
 */
export function DynamicAttributeEditor({
  open,
  onClose,
  codebook,
  owner,
  attributeId,
  onSave,
  unavailable,
  finalFocus,
}: DynamicAttributeEditorProps) {
  const intl = useAppIntl();
  const { interfaceText } = useProtocolContext();
  const { judgedStages, searchedStages } = useStageUnderEdit();
  const [id] = useState(() => attributeId ?? createDynamicAttributeId());
  const stored = ownerDefinitionOf(codebook, owner);
  // The attribute as the dialog opened. Only the researcher's own changes are
  // written: a change made elsewhere meanwhile is not one of them.
  const [opened] = useState(() => {
    const attribute = readOwnProperty(stored?.dynamicAttributes, id);
    const definitions: TextDefinitions = {
      conditions: recordOf(stored?.conditions),
      functions: recordOf(stored?.functions),
    };
    return {
      attribute,
      definitions,
      form: formFromAttribute(attribute, definitions),
    };
  });
  const edited = useMemo(
    (): EditedAttribute => ({ codebook, owner, id }),
    [codebook, owner, id],
  );
  const uses = useMemo(
    () =>
      dynamicAttributeUses({
        codebook,
        stages: searchedStages(),
        interfaceText,
      }).get(id) ?? [],
    [codebook, searchedStages, interfaceText, id],
  );

  /** What the form's values make, with only the definitions changed here. */
  const resultOf = (
    values: AttributeForm,
  ): DynamicAttributeResult | undefined => {
    const result = attributeFromForm(values, opened.definitions);
    return result === undefined
      ? undefined
      : {
          attribute: result.attribute,
          ...changedDefinitions(result, opened.definitions, stored),
        };
  };

  return (
    <DialogForm
      open={open}
      onClose={onClose}
      size="editor"
      title={intl.formatMessage(messages.title, {
        owner: owner.entity,
        type: ownerTypeName(codebook, owner),
      })}
      formId="dynamic-attribute"
      document={opened.form}
      submitLabel={intl.formatMessage(commonMessages.save)}
      unavailable={unavailable}
      finalFocus={finalFocus}
      validate={(values) => {
        const result = resultOf(values);
        if (result === undefined || uses.length === 0) return undefined;
        // A dialog around this one can still save or cancel its row.
        const problem =
          encryptedUseProblem(intl, edited, result, judgedStages()) ??
          encryptedUseProblem(intl, edited, result, judgedStages('cancelled'));
        return problem === undefined ? undefined : { formErrors: [problem] };
      }}
      onSubmit={async (values) => {
        const result = resultOf(values);
        // Every field has been validated, so there is one.
        if (result === undefined) return undefined;
        if (
          isEqual(result.attribute, opened.attribute) &&
          isEqual(result.conditions, {}) &&
          isEqual(result.functions, {})
        ) {
          return undefined;
        }
        return onSave(id, result);
      }}
    >
      <NameField
        edited={edited}
        initialValue={opened.form.name}
        autoFocus={attributeId === undefined}
      />
      <Definition
        edited={edited}
        opened={opened.form}
        definitions={opened.definitions}
        usedBy={
          uses.length === 0
            ? undefined
            : placesText(intl, uses, owner, codebook)
        }
      />
    </DialogForm>
  );
}

function NameField({
  edited,
  initialValue,
  autoFocus,
}: Readonly<{
  edited: EditedAttribute;
  initialValue: unknown;
  autoFocus: boolean;
}>) {
  const intl = useAppIntl();
  return (
    <Field
      name="name"
      label={intl.formatMessage(messages.nameLabel)}
      hint={intl.formatMessage(messages.nameHint)}
      component={InputField}
      initialValue={typeof initialValue === 'string' ? initialValue : ''}
      autoFocus={autoFocus}
      required={nameRequiredError}
      custom={messageRuleValidation([
        (value, { type }) =>
          typeof value === 'string'
            ? attributeNameProblem(
                intl,
                value,
                edited,
                typeof type === 'string' ? type : undefined,
              )
            : undefined,
      ])}
    />
  );
}

/** What the field `name` starts with, or undefined where nothing is stored. */
const initialOf = (opened: AttributeForm, name: FormField) =>
  opened[name] === undefined ? undefined : recordOf(opened[name]);

type DefinitionProps = Readonly<{
  edited: EditedAttribute;
  opened: AttributeForm;
  definitions: TextDefinitions;
  /** What uses the attribute, in words, if anything does. */
  usedBy: string | undefined;
}>;

/** The type, the value that the type asks for, and what they make. */
function Definition({ edited, opened, definitions, usedBy }: DefinitionProps) {
  const intl = useAppIntl();
  const typeName = useTypeName();
  const { confirm } = useDialog();
  const setFieldValue = useFormStore((state) => state.setFieldValue);
  const clearValue = useFormStore((state) => state.clearValue);
  const form: AttributeForm = useFormValue(FORM_FIELDS);
  const type = isDynamicAttributeType(form.type) ? form.type : undefined;

  const beforeTypeChange = (next: DynamicAttributeType, change: () => void) => {
    const make = () => {
      if (type !== undefined) {
        for (const name of VALUE_FIELDS[type]) clearValue(name);
      }
      if (next === 'boolean') {
        setFieldValue('rules', startingRules(definitions));
      } else if (next === 'categorical') {
        setFieldValue('optionCases', startingCases(definitions));
      } else {
        setFieldValue(`${next}ByRules`, false);
        setFieldValue(`${next}Value`, UNCHOSEN);
      }
      change();
    };
    if (type === undefined || !hasValue(form)) {
      make();
      return;
    }
    void confirm({
      title: intl.formatMessage(messages.changeTypeTitle),
      description: intl.formatMessage(messages.changeTypeDescription, {
        before: typeName(type),
        after: typeName(next),
      }),
      confirmLabel: intl.formatMessage(messages.changeTypeConfirm),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'destructive',
      onConfirm: make,
    });
  };

  /** Refuses what `name` has while the value that it makes is refused. */
  const validationOf = (name: FormField) => ({
    // Marked as required; what is missing is said by the rule below.
    required: true as const,
    custom: messageRuleValidation([
      (value, values) => {
        const problem = attributeValueProblem(
          { ...values, [name]: value },
          edited,
          definitions,
        );
        return problem?.field === name ? problem.message : undefined;
      },
    ]),
  });

  return (
    <>
      <Field<typeof TypeField>
        name="type"
        label={intl.formatMessage(messages.typeLabel)}
        hint={
          usedBy === undefined
            ? undefined
            : intl.formatMessage(messages.typeFixed, { places: usedBy })
        }
        component={TypeField}
        owner={edited.owner}
        placeholder={intl.formatMessage(messages.typePlaceholder)}
        initialValue={typeof opened.type === 'string' ? opened.type : undefined}
        readOnly={usedBy !== undefined}
        beforeChange={beforeTypeChange}
        required={typeRequiredError}
      />
      {type === 'boolean' && (
        <Field<typeof BooleanRulesField>
          name="rules"
          label={intl.formatMessage(messages.trueWhen)}
          hint={intl.formatMessage(messages.trueWhenHint)}
          component={BooleanRulesField}
          initialValue={initialOf(opened, 'rules')}
          edited={edited}
          {...validationOf('rules')}
        />
      )}
      {type === 'categorical' && (
        <>
          <OptionsField edited={edited} opened={opened} name={form.name} />
          <Field<typeof OptionCasesField>
            name="optionCases"
            label={intl.formatMessage(messages.valueLabel)}
            hint={intl.formatMessage(messages.casesHint)}
            component={OptionCasesField}
            initialValue={initialOf(opened, 'optionCases')}
            options={isOptionList(form.options) ? form.options : NO_OPTIONS}
            edited={edited}
            {...validationOf('optionCases')}
          />
        </>
      )}
      {(type === 'text' || type === 'number' || type === 'datetime') && (
        <ValueTypeFields
          key={type}
          type={type}
          form={form}
          edited={edited}
          opened={opened}
          definitions={definitions}
          validationOf={validationOf}
        />
      )}
      <Field
        name="description"
        label={intl.formatMessage(messages.descriptionLabel)}
        hint={intl.formatMessage(messages.descriptionHint)}
        component={InputField}
        initialValue={
          typeof opened.description === 'string' ? opened.description : ''
        }
      />
      <StatusLine
        type={type}
        form={form}
        edited={edited}
        definitions={definitions}
      />
    </>
  );
}

const NO_OPTIONS: readonly OptionValue[] = [];

/** The options of a Categorical, each judged by where it is exported. */
function OptionsField({
  edited: { codebook, owner, id },
  opened,
  name: typed,
}: Readonly<{
  edited: EditedAttribute;
  opened: AttributeForm;
  name: unknown;
}>) {
  const intl = useAppIntl();
  const name = typeof typed === 'string' ? normalizeCodebookName(typed) : '';
  const exportColumns = useMemo((): OptionExportColumns | undefined => {
    if (name === '') return undefined;
    const { entity, variables, layouts } = variableNameScope(codebook, owner);
    return {
      entity,
      name,
      type: 'categorical',
      siblings: variables.filter((held) => held.id !== id),
      layouts,
    };
  }, [codebook, owner, id, name]);
  return (
    <OptionsFieldSection
      name="options"
      initialValue={isOptionList(opened.options) ? opened.options : undefined}
      readOnly={false}
      description={intl.formatMessage(messages.optionsHint)}
      {...(exportColumns !== undefined && { exportColumns })}
    />
  );
}

/** A Text, a Number or a Date: one value, or cases that rules choose between. */
function ValueTypeFields({
  type,
  form,
  edited,
  opened,
  definitions,
  validationOf,
}: Pick<DefinitionProps, 'edited' | 'opened' | 'definitions'> &
  Readonly<{
    type: ValueType;
    form: AttributeForm;
    validationOf: (name: FormField) => Readonly<{
      required: true;
      custom: ReturnType<typeof messageRuleValidation>;
    }>;
  }>) {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const setFieldValue = useFormStore((state) => state.setFieldValue);
  const names = {
    byRules: `${type}ByRules`,
    value: `${type}Value`,
    cases: `${type}Cases`,
  } as const;

  const beforeChange = (byRules: boolean, change: () => void) => {
    if (byRules) {
      // The value that there was becomes the one beside Otherwise, complete or
      // not.
      const single = asValueDraft(form[names.value]);
      setFieldValue(
        names.cases,
        startingCases<ValueOutcome>(
          definitions,
          single !== undefined && isChosen(single) ? single : undefined,
        ),
      );
      change();
      return;
    }
    const cases = asValueCases(form[names.cases]);
    const { [OTHERWISE_VERSION]: otherwise, ...outcomes } =
      cases?.outcomes ?? {};
    const make = () => {
      setFieldValue(
        names.value,
        otherwise === undefined || isNoValue(otherwise) ? UNCHOSEN : otherwise,
      );
      change();
    };
    if (
      cases === undefined ||
      !hasValue({
        type,
        [names.byRules]: true,
        [names.cases]: { ...cases, outcomes },
      })
    ) {
      make();
      return;
    }
    void confirm({
      title: intl.formatMessage(messages.dropCasesTitle),
      description: intl.formatMessage(messages.dropCasesDescription),
      confirmLabel: intl.formatMessage(messages.dropCasesConfirm),
      cancelLabel: intl.formatMessage(commonMessages.cancel),
      intent: 'destructive',
      onConfirm: make,
    });
  };

  return (
    <>
      <Field<typeof ByRulesField>
        name={names.byRules}
        label={intl.formatMessage(messages.byRules)}
        hint={intl.formatMessage(messages.byRulesHint)}
        component={ByRulesField}
        inline
        initialValue={dependsOnRules(opened, type)}
        beforeChange={beforeChange}
      />
      {dependsOnRules(form, type) ? (
        <Field<typeof CasesField>
          key="cases"
          name={names.cases}
          label={intl.formatMessage(messages.valueLabel)}
          hint={intl.formatMessage(messages.casesHint)}
          component={CasesField}
          initialValue={initialOf(opened, names.cases)}
          valueType={type}
          edited={edited}
          {...validationOf(names.cases)}
        />
      ) : (
        <Field<typeof ValueField>
          key="value"
          name={names.value}
          label={intl.formatMessage(messages.valueLabel)}
          hint={intl.formatMessage(messages.valueHint, { type })}
          component={ValueField}
          initialValue={initialOf(opened, names.value)}
          valueType={type}
          edited={edited}
          {...validationOf(names.value)}
        />
      )}
    </>
  );
}

/** What the fields make, in words, and where the attribute can be used. */
function StatusLine({
  type,
  form,
  edited,
  definitions,
}: Readonly<{
  type: DynamicAttributeType | undefined;
  form: AttributeForm;
  edited: EditedAttribute;
  definitions: TextDefinitions;
}>) {
  const intl = useAppIntl();
  const { localization, locale } = useEditingLanguage();
  const { definition, context } = useMemo(() => {
    const result = attributeFromForm(form, definitions);
    return {
      definition: result?.attribute,
      context: {
        codebook:
          result === undefined
            ? edited.codebook
            : codebookWithResult(edited, result),
        owner: edited.owner,
        localization,
        locale,
      },
    };
  }, [form, edited, definitions, localization, locale]);
  return (
    <div data-value-status="" className="flex min-w-0 items-start gap-3">
      {type !== undefined && (
        <VariableKindMark kind={type} className="mt-0.5" />
      )}
      <div className="min-w-0 text-sm">
        <p dir="auto" className="text-match-parent wrap-anywhere">
          <DefinitionSentence
            type={type}
            definition={definition}
            context={context}
          />
        </p>
        {type !== undefined && (
          <p className="text-current/70">
            {intl.formatMessage(definitionMessages.usage)}
          </p>
        )}
      </div>
    </div>
  );
}
