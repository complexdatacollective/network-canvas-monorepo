import { useCallback, useMemo } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';

import {
  attributeAvailabilityMessages,
  attributeChoices,
  markCrossClassUses,
  markListed,
  onlyTypeReason,
} from '../../../codebook/attributeAvailability.ts';
import {
  useCreateCodebookVariable,
  useWhereTheAnswerLands,
} from '../../../codebook/useCodebookVariableEdits.ts';
import CodebookVariableValidationSection from '../../../codebook/validation/CodebookVariableValidationSection.tsx';
import { buildVariableRoleMap } from '../../../codebook/variableRoles.ts';
import { draftAdditionalAttributePromptNumbers } from '../../../codebook/variableValidation.ts';
import VariablePickerField, {
  type CreateOptionOutcome,
  type VariablePickerOption,
} from '../../../fields/VariablePickerField.tsx';
import { useStageEditorForm } from '../../../form/stageEditorContext.ts';
import { useStageValue } from '../../../form/stageFormHooks.ts';
import {
  type CodebookSubject,
  variablesForSubject,
} from '../../../protocol-context.ts';
import BuilderSection from '../../../sections/BuilderSection.tsx';
import { useSubjectVariableScope } from '../../../sections/canvas/codebookChoices.ts';
import { useStageSubject } from '../../../sections/useStageSubject.ts';
import { useProtocolContext } from '../../../state/protocolContext.ts';

/** Where a quick-add name generator records what it fills in. */
const QUICK_ADD = 'quickAdd';

/** Where the same stage keeps the questions whose stamps this must avoid. */
const PROMPTS = 'prompts';

/**
 * Quick add writes the participant's typing straight into one attribute as the
 * node is created, and the attribute's own rules are honoured while they type —
 * a VALIDATED writer. Only text can be typed into a single box, so only text
 * attributes can be offered.
 */
const QUICK_ADD_TYPE = 'text';

/**
 * A quick-add attribute must hold a value from the moment the node exists:
 * that value is the only thing the participant gave, and a node created
 * without it has no name at all.
 */
const QUICK_ADD_VALIDATION = { required: true };

const NO_OPTIONS: readonly VariablePickerOption[] = Object.freeze([]);

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.quickAdd.title',
    defaultMessage: 'Quick add configuration',
    description:
      'Heading of the section choosing which attribute a participant fills in when they add a network member with a single box. An attribute is one field the protocol records about that member, which may be a person, an organisation, a place, or anything else the study is about.',
  },
  description: {
    id: 'protocolBuilder.quickAdd.description',
    defaultMessage:
      'Choose the attribute populated when a participant creates a node with Quick Add.',
    description:
      'Description of the quick-add section. "Quick Add" is the name of the button a participant uses.',
  },
  waitingDescription: {
    id: 'protocolBuilder.quickAdd.waitingDescription',
    defaultMessage: 'Select a node type above to configure this section.',
    description:
      'Shown in place of the quick-add section’s description while the researcher has not yet chosen which node type the stage is about, so there are no attributes to choose from. The node type is chosen in the section above this one.',
  },
  fieldLabel: {
    id: 'protocolBuilder.quickAdd.fieldLabel',
    defaultMessage: 'Select an attribute',
    description:
      'Label of the control choosing which attribute receives what the participant types into the quick-add box.',
  },
  fieldHint: {
    id: 'protocolBuilder.quickAdd.fieldHint',
    defaultMessage:
      "Select the attribute that is assigned a value when creating a new node using the Quick Add button. Use an attribute called 'name' here, unless you have a good reason not to. Interviewer will then automatically use this attribute as the label for the node in the interview.",
    description:
      'Guidance under the quick-add attribute control. "Quick Add" is the name of the button a participant uses, "Interviewer" is the name of the app that runs an interview, and the quoted attribute name is a protocol identifier: none of the three is translated.',
  },
  fieldRequired: {
    id: 'protocolBuilder.quickAdd.fieldRequired',
    defaultMessage: 'Choose the attribute quick add fills in.',
    description:
      'Refusal shown when a researcher saves a quick-add stage without saying which attribute receives what the participant types, which would create network members with no name at all.',
  },
  validationDescription: {
    id: 'protocolBuilder.quickAdd.validationDescription',
    defaultMessage: 'Choose which validation rules apply to this attribute.',
    description:
      'Description under the heading of the Validation section of a quick-add stage. A validation rule is a requirement that the answer typed by the participant has to meet. The attribute is the one chosen in the control above.',
  },
  noTextAttribute: {
    id: 'protocolBuilder.quickAdd.noTextAttribute',
    defaultMessage:
      'This type has no text attribute quick add could fill in. Create one below.',
    description:
      'Shown in place of the quick-add attribute list when the chosen node type has no attribute holding typed text. Points at the control beneath, which invents one.',
  },
});

const CHOOSE_AN_ATTRIBUTE = createMessageError(messages.fieldRequired);

/**
 * What this stage adds, in the researcher's own words.
 *
 * Every sentence here that names what quick add creates says it with this
 * rather than with "someone": the interface adds whatever node type the stage
 * is about, and the repository's own development protocol uses it for a venue.
 * The codebook's name for the type is the only accurate word for it, and it is
 * the researcher's own — so it falls back to the type id rather than to a noun
 * this section chose.
 */
const useTypeName = (subject: CodebookSubject | undefined): string => {
  const protocolContext = useProtocolContext();
  if (subject === undefined || subject.entity === 'ego') return '';
  return (
    protocolContext.codebook[subject.entity]?.[subject.type]?.name ??
    subject.type
  );
};

/**
 * What a quick-add name generator records.
 *
 * The participant types one thing and a person exists, so exactly one
 * attribute receives it — which is why this is required rather than an
 * optional capability, and why the attribute must be text: there is one box,
 * and no room to ask for anything more.
 *
 * The attribute is a validated writer, so the list marks as unavailable
 * anything written unvalidated elsewhere in the protocol: an export must not mix a checked
 * answer with a value some other stage stamped. THIS stage's own prompts are
 * such a writer too — each of them stamps fixed values on everyone named under
 * it — and the role map is built with the edited stage taken out, so the live
 * prompts are read here and marked beside it. Left out, the picker offered an
 * attribute this stage already stamps, and the protocol the researcher saved
 * was one the schema's role-conflict rule refuses.
 */
export default function QuickAddSection() {
  const intl = useAppIntl();
  const { identity, storeApi } = useStageEditorForm();
  const protocolContext = useProtocolContext();
  const subject = useStageSubject('node');
  const typeName = useTypeName(subject);
  const committed = useStageValue(QUICK_ADD);
  const fillsIn = typeof committed === 'string' ? committed : undefined;
  const draftPrompts = useStageValue(PROMPTS);
  // What the create row checks a typed name against: every attribute this type
  // holds, not just the text ones the picker offers.
  const nameScope = useSubjectVariableScope(subject);

  const roleMap = useMemo(
    () => buildVariableRoleMap(protocolContext, identity.id),
    [identity.id, protocolContext],
  );
  const stamped = useMemo(
    () => draftAdditionalAttributePromptNumbers(draftPrompts),
    [draftPrompts],
  );

  const options = useMemo(() => {
    if (subject === undefined) return NO_OPTIONS;
    const pool = attributeChoices(
      variablesForSubject(protocolContext, subject),
      (type) => type === QUICK_ADD_TYPE,
      onlyTypeReason(intl, QUICK_ADD_TYPE),
    );
    // The committed pick is never marked by these rules: the researcher has
    // to be able to keep the reference while they resolve it.
    return markCrossClassUses(
      roleMap,
      subject,
      markListed(
        pool,
        stamped.keys(),
        (variableId) => {
          const promptNumber = stamped.get(variableId);
          return intl.formatMessage(
            promptNumber === undefined
              ? attributeAvailabilityMessages.draftUnvalidatedHere
              : attributeAvailabilityMessages.promptAssigns,
            { promptNumber },
          );
        },
        fillsIn,
      ),
      'validated',
      intl,
      fillsIn,
    );
  }, [fillsIn, intl, protocolContext, roleMap, stamped, subject]);

  // Answered as an outcome rather than by writing the picker itself: the
  // control owns the name box and what becomes of the name in it, and the
  // caller owns where the attribute goes. The refusal travels back WITH the
  // outcome rather than being shown here: the name was typed in the picker's
  // window, the window stays open on it, and this section is inert behind it
  // while it does — so a sentence left here is one the researcher cannot read
  // until they have given up on the name it was written about.
  const createVariable = useCreateCodebookVariable(subject);
  const answerLands = useWhereTheAnswerLands(subject, () => fillsIn);

  const createQuickAddAttribute = useCallback(
    async (variableName: string): Promise<CreateOptionOutcome> => {
      if (subject === undefined) return { status: 'refused' };
      const asked = { subject, fillsIn };
      // Born required, as Architect creates it. What the participant types
      // into the quick-add box is the only thing they gave, so an attribute
      // invented for that box has to hold a value from the moment the node
      // exists — and the validation section below mounts open with the rule
      // switched on, where the researcher can take it off deliberately.
      const outcome = await createVariable({
        name: variableName,
        type: QUICK_ADD_TYPE,
        validation: QUICK_ADD_VALIDATION,
      });
      if (outcome.status === 'refused') {
        return { status: 'refused', message: outcome.message };
      }
      // The codebook holds it either way. Selecting it is only right while
      // this section is still pointed where the create was asked from: a stage
      // repointed at another type would be left naming an attribute the new
      // type does not have, and a researcher who has chosen a different
      // attribute meanwhile has answered the very question this create was
      // going to answer.
      if (answerLands(asked) !== 'here') return { status: 'unassigned' };
      // Written into the form rather than dispatched, because the picker above
      // is a registered field and a command that went round it would be
      // overwritten by whatever the control still held when the stage saved.
      storeApi.getState().setFieldValue(QUICK_ADD, outcome.variableId);
      return { status: 'created' };
    },
    [answerLands, createVariable, fillsIn, storeApi, subject],
  );

  return (
    <BuilderSection
      sectionKey="quick-add"
      title={intl.formatMessage(messages.title)}
      description={intl.formatMessage(
        subject === undefined
          ? messages.waitingDescription
          : messages.description,
        { typeName },
      )}
      disabled={subject === undefined}
    >
      <Field<typeof VariablePickerField>
        name={QUICK_ADD}
        component={VariablePickerField}
        label={intl.formatMessage(messages.fieldLabel)}
        hint={intl.formatMessage(messages.fieldHint)}
        options={options}
        emptyMessage={intl.formatMessage(messages.noTextAttribute)}
        onCreateOption={createQuickAddAttribute}
        nameScope={nameScope}
        newVariableType="text"
        required={CHOOSE_AN_ATTRIBUTE}
      />
      <CodebookVariableValidationSection
        subject={subject}
        variableId={fillsIn}
        description={messages.validationDescription}
        toggleable
      />
    </BuilderSection>
  );
}
