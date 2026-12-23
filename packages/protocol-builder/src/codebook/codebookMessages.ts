import { defineMessage, defineMessages } from '@codaco/app-i18n/messages';

/**
 * The codebook copy that more than one module renders.
 *
 * A message id may be declared in exactly one file — `extractMessages` throws
 * on a second declaration — so a sentence two of these modules both say lives
 * here rather than in either of them:
 *
 * - "Saving…" is the same submit button mid-flight in the entity editor and
 *   the validation editor;
 * - the missing-comparison refusal is written once by the validation editor
 *   and again by the surface that mounts it, and the two must not disagree
 *   about what is wrong.
 *
 * What every codebook surface says about a refused save is
 * `codebook/compoundFailureCopy.ts` rather than one sentence per editor.
 */
export const codebookEditingMessages = defineMessages({
  saving: {
    id: 'protocolBuilder.codebookEditing.saving',
    defaultMessage: 'Saving…',
    description:
      'The submit button of a codebook editor while the change is in flight, replacing its usual wording.',
  },
});

/**
 * The refusal a comparison rule earns when the attribute it points at is gone.
 *
 * Written by the validation editor for its own error region and again by the
 * surface that mounts it, which uses the same verdict to refuse the save.
 */
export const missingComparisonTargetMessage = defineMessage({
  id: 'protocolBuilder.variableValidation.missingComparisonTarget',
  defaultMessage: 'The selected comparison attribute no longer exists.',
  description:
    'Why a validation rule cannot be saved: it compares this attribute against another one that has since been deleted from the codebook. "Attribute" is a codebook variable.',
});

/**
 * The nested Validation section's own words.
 *
 * Two sections say them: the one beside an attribute the codebook already
 * holds, and the one beside an attribute a row is still inventing. They are
 * the same section to a researcher — only where the rules are written differs
 * — so the wording is declared once.
 */
export const validationSectionMessages = defineMessages({
  sectionTitle: {
    id: 'protocolBuilder.variableValidation.sectionTitle',
    defaultMessage: 'Validation',
    description:
      'Heading of the nested section holding the rules an answer to one attribute has to satisfy. An attribute is one field the protocol records about a network member or about the participant.',
  },
  sectionDescription: {
    id: 'protocolBuilder.variableValidation.sectionDescription',
    defaultMessage: 'Choose which validation rules apply to this attribute.',
    description:
      'Description under the heading of the Validation section of one attribute. A validation rule is a requirement that the participant’s answer has to meet.',
  },
  clearTitle: {
    id: 'protocolBuilder.variableValidation.clearTitle',
    defaultMessage: 'Remove the validation rules?',
    description:
      'Title of the confirmation shown before a researcher switches off the Validation section of an attribute that has validation rules. Switching it off removes the rules, which is why it is confirmed.',
  },
  clearDescription: {
    id: 'protocolBuilder.variableValidation.clearDescription',
    defaultMessage:
      'All of the validation rules will be removed from this attribute, everywhere that it is used in the protocol.',
    description:
      'Body of the confirmation shown before a researcher switches off the Validation section of an attribute, saying what is lost. The rules belong to the attribute, so removing them affects every stage that collects it.',
  },
  clearFieldDescription: {
    id: 'protocolBuilder.variableValidation.clearFieldDescription',
    defaultMessage:
      'All of the validation rules in this section will be removed.',
    description:
      'Body of the confirmation shown before a researcher switches off the Validation section of a form field, when the rules belong to that field alone: the attribute is still being created, or the only rules are the earliest and latest dates of the field.',
  },
  clearConfirm: {
    id: 'protocolBuilder.variableValidation.clearConfirm',
    defaultMessage: 'Remove the rules',
    description:
      'Button that confirms switching off the Validation section of an attribute and removing its rules.',
  },
  rulesLabel: {
    id: 'protocolBuilder.variableValidation.rulesLabel',
    defaultMessage: 'Validation rules',
    description:
      'Label of the control holding every rule an answer to one attribute has to satisfy.',
  },
  rulesHint: {
    id: 'protocolBuilder.variableValidation.rulesHint',
    defaultMessage:
      'Enable one or more validation rules to apply to this attribute.',
    description:
      'Hint under the label of the control that contains the validation rules, saying what the checkboxes beneath it do.',
  },
  targetWouldContradict: {
    id: 'protocolBuilder.variableValidation.targetWouldContradict',
    defaultMessage:
      'Comparing with this attribute would make the rules impossible to satisfy.',
    description:
      'Shown beside an attribute in the list of a comparison rule (such as "Greater than another attribute"), when choosing it would make the attribute’s rules contradict each other. "Attribute" is a codebook variable.',
  },
  earliestDateUnset: {
    id: 'protocolBuilder.variableValidation.earliestDateUnset',
    defaultMessage:
      'Without an earliest date, the list of years that the participant chooses from starts in 1920.',
    description:
      'Guidance under the "Earliest date" rule of a date attribute collected by month or by year, saying where the participant’s list of years starts when no earliest date is set. 1920 is a year and is not translated.',
  },
  latestDateUnset: {
    id: 'protocolBuilder.variableValidation.latestDateUnset',
    defaultMessage:
      'Without a latest date, the participant cannot choose a date after the date of the interview.',
    description:
      'Guidance under the "Latest date" rule of a date attribute collected by month or by year, saying that the participant cannot choose a date after the date of the interview when no latest date is set.',
  },
  patternRegexLabel: {
    id: 'protocolBuilder.variableValidation.patternRegexLabel',
    defaultMessage: 'Regular expression',
    description:
      'Label of the box in which the researcher writes the regular expression that a text answer must match, under the "Must match a regular expression" validation rule.',
  },
  patternRegexHint: {
    id: 'protocolBuilder.variableValidation.patternRegexHint',
    defaultMessage:
      'The answer must contain a match for this expression. To match the whole answer, start the expression with ^ and end it with $.',
    description:
      'Guidance under the regular expression of the "Must match a regular expression" validation rule. ^ and $ are regular expression characters and are not translated.',
  },
  patternHintLabel: {
    id: 'protocolBuilder.variableValidation.patternHintLabel',
    defaultMessage: 'Hint',
    description:
      'Label of the field in which the researcher describes, for the participant, the answer that a text pattern rule expects.',
  },
  patternHintHint: {
    id: 'protocolBuilder.variableValidation.patternHintHint',
    defaultMessage:
      'Tells the participant what kind of answer is expected. It is shown with the other validation hints.',
    description:
      'Guidance under the hint of the "Must match a regular expression" validation rule. Validation hints are shown under a question before the participant answers.',
  },
  patternErrorLabel: {
    id: 'protocolBuilder.variableValidation.patternErrorLabel',
    defaultMessage: 'Error message',
    description:
      'Label of the field in which the researcher writes the message that the participant sees when their answer does not match a text pattern rule.',
  },
  patternErrorHint: {
    id: 'protocolBuilder.variableValidation.patternErrorHint',
    defaultMessage:
      'Shown to the participant when the answer does not match the expression.',
    description:
      'Guidance under the error message of the "Must match a regular expression" validation rule.',
  },
});

/**
 * The answers an attribute offers, named once.
 *
 * The options of a categorical or ordinal attribute are listed in one section
 * (`sections/OptionsSection.tsx`) wherever they are edited. The two answers of
 * a Boolean attribute are named in the codebook's own attribute editor and in
 * the section a stage row edits them in (`sections/AttributeValueFields.tsx`).
 */
export const variableValuesMessages = defineMessages({
  optionsLabel: {
    id: 'protocolBuilder.formDocument.optionsLabel',
    defaultMessage: 'Options',
    description:
      'Heading of the section in which the options of a categorical or ordinal attribute, which the participant can choose from, are listed and edited: in the settings of a field, in a prompt, and in the attribute editor of the codebook.',
  },
  optionsHint: {
    id: 'protocolBuilder.codebookVariable.optionsHint',
    defaultMessage:
      'Define the values participants can choose for this categorical or ordinal attribute.',
    description:
      'Guidance under the “Options” heading. Categorical and ordinal are two kinds of attribute.',
  },
  answersLegend: {
    id: 'protocolBuilder.codebookVariable.answersLegend',
    defaultMessage: 'Boolean values',
    description:
      'Heading over the words on the two answers a yes/no attribute puts in front of a participant.',
  },
  answersHint: {
    id: 'protocolBuilder.codebookVariable.answersHint',
    defaultMessage: 'Define the values stored for the on and off states.',
    description:
      'Guidance under the heading over a yes/no attribute’s two answers.',
  },
  addOption: {
    id: 'protocolBuilder.codebookVariable.addOption',
    defaultMessage: 'Create new option',
    description:
      'Button that adds an empty row to the list of answers a participant may choose from.',
  },
  optionLabelField: {
    id: 'protocolBuilder.codebookVariable.optionLabelField',
    defaultMessage: 'Option {index} label',
    description:
      'Label of the field holding what a participant reads for one allowed answer. index is that answer’s position in the list, counting from one, and is passed as text because the researcher reads it as this row’s name.',
  },
});

export const variableParametersMessages = defineMessages({
  parametersLegend: {
    id: 'protocolBuilder.codebookVariable.parametersLegend',
    defaultMessage: 'Control settings',
    description:
      'Heading over the settings of the input control that collects an attribute, such as the precision of a date or the words at each end of a sliding scale.',
  },
  parametersHint: {
    id: 'protocolBuilder.codebookVariable.parametersHint',
    defaultMessage: 'Configure the settings available for this input control.',
    description: 'Guidance under the heading over an input control’s settings.',
  },
});
