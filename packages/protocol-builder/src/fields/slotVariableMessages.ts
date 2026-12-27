import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * The words a slot attribute picker says about the attribute it binds, in any
 * interface that binds codebook attributes to slots of its own.
 */
export const slotVariableMessages = defineMessages({
  emptyState: {
    id: 'protocolBuilder.slotVariable.emptyState',
    defaultMessage: 'This type has no attributes yet. Create one to continue.',
    description:
      'Shown under an attribute control when the node or edge type that it chooses from has no attributes at all in the codebook. "This type" is that node or edge type.',
  },
  unvalidatedElsewhereRefusal: {
    id: 'protocolBuilder.slotVariable.unvalidatedElsewhereRefusal',
    defaultMessage:
      '"{attributeName}" is written without validation by another stage, so it cannot also be collected here (the values that stage writes bypass this attribute’s validation)',
    description:
      'Refusal shown under an attribute control that collects an answer from the participant when the attribute picked is already written directly, without validation, by another stage of the protocol. attributeName is the codebook name of the attribute, which is not translated.',
  },
  draftFormCollectsRefusal: {
    id: 'protocolBuilder.slotVariable.draftFormCollectsRefusal',
    defaultMessage:
      '"{attributeName}" is collected by another field of this stage, so it cannot also be written by this control (values written here would bypass its validation)',
    description:
      'Refusal shown under an attribute control the interface writes directly, when the attribute picked is already collected, with validation, by another field of the stage the researcher has open. attributeName is the codebook name of the attribute, which is not translated.',
  },
  draftSlotWritesRefusal: {
    id: 'protocolBuilder.slotVariable.draftSlotWritesRefusal',
    defaultMessage:
      '"{attributeName}" is written without validation by another control of this stage, so it cannot also be collected here (the values that control writes bypass this attribute’s validation)',
    description:
      'Refusal shown under an attribute control that collects an answer from the participant, when the attribute picked is already written directly by another control of the stage the researcher has open. attributeName is the codebook name of the attribute, which is not translated.',
  },
  draftBoundElsewhereRefusal: {
    id: 'protocolBuilder.slotVariable.draftBoundElsewhereRefusal',
    defaultMessage:
      '"{attributeName}" already records another of this stage’s answers, so it cannot record this one as well. Choose another attribute.',
    description:
      'Refusal shown under an attribute control when the attribute picked is already chosen for a different answer the same stage records, such as gender identity and sex assigned at birth, so one answer would overwrite the other. attributeName is the codebook name of the attribute, which is not translated.',
  },
  variableGoneRefusal: {
    id: 'protocolBuilder.slotVariable.variableGoneRefusal',
    defaultMessage:
      'This attribute is no longer in the codebook, so nothing can be recorded under it. Choose another attribute.',
    description:
      'Refusal shown under an attribute control when the attribute it holds has been deleted from the codebook while this editor was open. The attribute is not named, because once it is deleted only its internal identifier is left.',
  },
  variableTypeChangedRefusal: {
    id: 'protocolBuilder.slotVariable.variableTypeChangedRefusal',
    defaultMessage:
      '"{attributeName}" is no longer the kind of attribute this control can use, because its type was changed somewhere else. Choose another attribute.',
    description:
      'Refusal shown under an attribute control when the attribute it holds still exists but has been given a different type, so the interface can no longer write or read it. attributeName is the codebook name of the attribute, which is not translated.',
  },
  variableOptionsChangedRefusal: {
    id: 'protocolBuilder.slotVariable.variableOptionsChangedRefusal',
    defaultMessage:
      '"{attributeName}" no longer offers the exact values this control needs, because they were changed somewhere else. Choose another attribute.',
    description:
      'Refusal shown under an attribute control that needs a fixed set of values the interface owns, when the attribute it holds is still a list of answers but its values have been edited elsewhere and no longer match that set. attributeName is the codebook name of the attribute, which is not translated.',
  },
  managedElsewhereRefusal: {
    id: 'protocolBuilder.slotVariable.managedElsewhereRefusal',
    defaultMessage:
      '"{attributeName}" cannot be used here, because only one stage may manage an attribute’s options. Choose another attribute.',
    description:
      'Refusal shown under an attribute control whose stage manages the attribute’s list of answers (a Family Pedigree’s gender identity, whose answers each take kinship words), when the attribute picked already has its answers managed by another stage. attributeName is the codebook name of the attribute, which is not translated.',
  },
  managedElsewhereNote: {
    id: 'protocolBuilder.slotVariable.managedElsewhereNote',
    defaultMessage:
      '{count, plural, one {Its options are managed by the {stageLabels} stage, which decides the kinship words each one takes, and only one stage may manage them. Choose another attribute, or stop asking about gender identity here.} other {Its options are managed by the stages {stageLabels}, which decide the kinship words each one takes, and only one stage may manage them. Choose another attribute, or stop asking about gender identity here.}}',
    description:
      'Shown under the gender identity attribute control of a Family Pedigree stage when the attribute that it is set to already has its list of answers managed by another stage, and under that attribute in the control’s list, where it cannot be chosen. A stage is one step of an interview. stageLabels is a list of the names that the researcher gave those steps, each in quotation marks and joined by the words that your language uses in a list. The names are not translated. count is how many steps manage the answers. The kinship words are the family words (mother, brother, parent) a Family Pedigree step uses for each answer.',
  },
  ownedOptionsDifferNote: {
    id: 'protocolBuilder.slotVariable.ownedOptionsDifferNote',
    defaultMessage:
      'This field needs the options supplied by Network Canvas, and this attribute has different options.',
    description:
      'Shown under an attribute in the list of an attribute control that needs a fixed set of answers supplied by Network Canvas (such as the sexes assigned at birth that a Family Pedigree draws), when this attribute’s list of answers is not exactly that set. Also shown under the control when the attribute it holds has a different list. Options are the answers that an attribute offers.',
  },
});
