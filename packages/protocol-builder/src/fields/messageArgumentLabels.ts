import { useMemo } from 'react';

import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { familyPedigreeWordingIn } from '@codaco/interview/supplied-wording';
import {
  DEFAULT_NODE_LABEL_INTERFACE_TEXT,
  interfaceTextArguments,
  type MessageArguments,
  messageVariants,
  PEDIGREE_WORDING_ARGUMENTS,
} from '@codaco/protocol-validation';

/**
 * What the arguments of a protocol's localized messages are called, said to
 * a researcher. Arguments are named alike wherever a setting declares them
 * (see `localizedMessage`), so one table names them for every editor of a
 * message: the stage editor's field and Architect's translation table.
 *
 * Every argument a schema 9 setting declares is named here: each select
 * argument, which a text chooses its version by, and each of its cases (and
 * `other`), and each text or plural argument as a placeholder. `messageArgumentLabels.test.tsx` walks the schema and fails
 * for an argument that is not.
 *
 * The wording of the default Label (the interface text `defaultNodeLabel`)
 * uses argument names that other messages use for something else (`name`,
 * `label`, `hasLabel`), so its arguments are named by its declaration
 * (`messageArgumentLabels`).
 */
const messages = defineMessages({
  aboutParticipant: {
    id: 'protocolBuilder.pedigree.trackerAboutParticipant',
    defaultMessage: 'About the participant',
    description:
      'Heading over the version of a list item or question used when it is about the participant themself.',
  },
  aboutSomeoneElse: {
    id: 'protocolBuilder.pedigree.trackerAboutSomeoneElse',
    defaultMessage: 'About someone else',
    description:
      'Heading over the version of a list item or question used when it is about another member of the participant’s family.',
  },
  name: {
    id: 'protocolBuilder.pedigree.trackerPlaceholderName',
    defaultMessage: 'Name',
    description:
      'Name of the placeholder, inserted into a list item or question, that shows the family member’s name.',
  },
  missing: {
    id: 'protocolBuilder.pedigree.trackerPlaceholderMissing',
    defaultMessage: 'Parents missing',
    description:
      'Name of the placeholder, inserted into the list item asking for parents, that shows how many of the person’s parents are still to be added.',
  },
  caseFirstIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseFirstIsParticipant',
    defaultMessage: 'When the first person is the participant',
    description:
      'Heading over the version of a message used when the first of the two people it is about is the participant themself.',
  },
  caseFirstIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.caseFirstIsSomeoneElse',
    defaultMessage: 'When the first person is someone else',
    description:
      'Heading over the version of a message used when the first of the two people it is about is not the participant.',
  },
  caseParentIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseParentIsParticipant',
    defaultMessage: 'When the parent is the participant',
    description:
      'Heading over the version of a message used when the parent it is about is the participant themself.',
  },
  caseParentIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.caseParentIsSomeoneElse',
    defaultMessage: 'When the parent is someone else',
    description:
      'Heading over the version of a message used when the parent it is about is not the participant.',
  },
  caseChildIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseChildIsParticipant',
    defaultMessage: 'When the child is the participant',
    description:
      'Heading over the version of a message used when the child it is about is the participant themself.',
  },
  caseChildIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.caseChildIsSomeoneElse',
    defaultMessage: 'When the child is someone else',
    description:
      'Heading over the version of a message used when the child it is about is not the participant.',
  },
  caseAnchorIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseAnchorIsParticipant',
    defaultMessage: 'When the person they are added to is the participant',
    description:
      'Heading over the version of a message used when the person a new family member is added to is the participant themself.',
  },
  caseAnchorIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.caseAnchorIsSomeoneElse',
    defaultMessage: 'When the person they are added to is someone else',
    description:
      'Heading over the version of a message used when the person a new family member is added to is not the participant.',
  },
  casePersonIsParticipant: {
    id: 'protocolBuilder.localizedMessage.casePersonIsParticipant',
    defaultMessage: 'When the person is the participant',
    description:
      'Heading over the version of a message used when the person it is about is the participant themself.',
  },
  casePersonIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.casePersonIsSomeoneElse',
    defaultMessage: 'When the person is someone else',
    description:
      'Heading over the version of a message used when the person it is about is not the participant.',
  },
  casePartnerIsParticipant: {
    id: 'protocolBuilder.localizedMessage.casePartnerIsParticipant',
    defaultMessage: 'When the partner is the participant',
    description:
      'Heading over the version of a message used when the partner it is about is the participant themself.',
  },
  casePartnerIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.casePartnerIsSomeoneElse',
    defaultMessage: 'When the partner is someone else',
    description:
      'Heading over the version of a message used when the partner it is about is not the participant.',
  },
  caseTwinIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseTwinIsParticipant',
    defaultMessage: 'When the twin is the participant',
    description:
      'Heading over the version of a message used when the twin it is about is the participant themself.',
  },
  caseCarrierIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseCarrierIsParticipant',
    defaultMessage:
      'When the person who carried the pregnancy is the participant',
    description:
      'Heading over the version of a message used when the person recorded as having carried a child is the participant themself.',
  },
  caseCoParentIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseCoParentIsParticipant',
    defaultMessage: 'When the other parent is the participant',
    description:
      'Heading over the version of a message used when the child’s other parent (their other genetic parent, or the other parent of a step-child or adopted child) is the participant themself.',
  },
  caseOtherParentIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.caseOtherParentIsSomeoneElse',
    defaultMessage: 'When the other parent is someone else',
    description:
      'Heading over the version of a message used when the other parent of a step-child or adopted child is not the participant.',
  },
  caseParticipantIsOneOfTwoParents: {
    id: 'protocolBuilder.localizedMessage.caseParticipantIsOneOfTwoParents',
    defaultMessage: 'When the participant is one of the two parents',
    description:
      'Heading over the version of a message used when the participant is one of the two genetic parents recorded for a child.',
  },
  caseAboutParticipant: {
    id: 'protocolBuilder.localizedMessage.caseAboutParticipant',
    defaultMessage: 'When it is about the participant',
    description:
      'Heading over the version of a message used when it is about the participant themself.',
  },
  caseAboutThisPerson: {
    id: 'protocolBuilder.localizedMessage.caseAboutThisPerson',
    defaultMessage: 'When it is about this person',
    description:
      'Heading over the version of a message used when it is about the person whose details are open, shown without their name.',
  },
  caseOtherwise: {
    id: 'protocolBuilder.localizedMessage.caseOtherwise',
    defaultMessage: 'In any other case',
    description:
      'Heading over the version of a message used when none of the other versions apply.',
  },
  caseOnePerson: {
    id: 'protocolBuilder.localizedMessage.caseOnePerson',
    defaultMessage: 'When asking about one person',
    description:
      'Heading over the version of a question used when it asks about a single person.',
  },
  caseSeveralPeople: {
    id: 'protocolBuilder.localizedMessage.caseSeveralPeople',
    defaultMessage: 'When asking about several people',
    description:
      'Heading over the version of a question used when it asks about several people at once.',
  },
  casePartnershipCurrent: {
    id: 'protocolBuilder.localizedMessage.casePartnershipCurrent',
    defaultMessage: 'When the partnership is current',
    description:
      'Heading over the version of a message used when the two people are still partners.',
  },
  casePartnershipEnded: {
    id: 'protocolBuilder.localizedMessage.casePartnershipEnded',
    defaultMessage: 'When the partnership has ended',
    description:
      'Heading over the version of a message used when the two people are no longer partners.',
  },
  casePersonNamed: {
    id: 'protocolBuilder.localizedMessage.casePersonNamed',
    defaultMessage: 'When the person has a name',
    description:
      'Heading over the version of a question used when the person it is about has been given a name.',
  },
  casePersonUnnamed: {
    id: 'protocolBuilder.localizedMessage.casePersonUnnamed',
    defaultMessage: 'When the person has no name',
    description:
      'Heading over the version of a question used when the person it is about has not been given a name.',
  },
  caseOthersRemoved: {
    id: 'protocolBuilder.localizedMessage.caseOthersRemoved',
    defaultMessage: 'When other people would be removed too',
    description:
      'Heading over the version of a message used when removing a person would also remove others who are connected only through them.',
  },
  caseNobodyElseRemoved: {
    id: 'protocolBuilder.localizedMessage.caseNobodyElseRemoved',
    defaultMessage: 'When nobody else would be removed',
    description:
      'Heading over the version of a message used when removing a person would remove nobody else.',
  },
  caseNamesOtherQuestion: {
    id: 'protocolBuilder.localizedMessage.caseNamesOtherQuestion',
    defaultMessage: 'When it names the other question',
    description:
      'Heading over the version of a validation message used when it names the question whose answer it is compared with.',
  },
  caseRefersToPreviousAnswer: {
    id: 'protocolBuilder.localizedMessage.caseRefersToPreviousAnswer',
    defaultMessage: 'When it refers to the previous answer',
    description:
      'Heading over the version of a validation message used when it is compared with the previous answer.',
  },
  caseGameteWording: {
    id: 'protocolBuilder.localizedMessage.caseGameteWording',
    defaultMessage: 'When using egg and sperm parent wording',
    description:
      'Heading over the version of a message used when the family tree names parents by the egg or sperm they gave.',
  },
  caseMotherFatherWording: {
    id: 'protocolBuilder.localizedMessage.caseMotherFatherWording',
    defaultMessage: 'When using mother and father wording',
    description:
      'Heading over the version of a message used when the family tree names biological parents as mother and father.',
  },
  caseEggParent: {
    id: 'protocolBuilder.localizedMessage.caseEggParent',
    defaultMessage: 'When the parent is the egg parent',
    description:
      'Heading over the version of a message used when it is about the parent who gave the egg.',
  },
  caseSpermParent: {
    id: 'protocolBuilder.localizedMessage.caseSpermParent',
    defaultMessage: 'When the parent is the sperm parent',
    description:
      'Heading over the version of a message used when it is about the parent who gave the sperm.',
  },
  caseSharesEggParent: {
    id: 'protocolBuilder.localizedMessage.caseSharesEggParent',
    defaultMessage: 'When the sibling shares only the egg parent',
    description:
      'Heading over the version of a message used when a new sibling shares only the parent who gave the egg (the biological mother, in mother and father wording).',
  },
  caseSharesSpermParent: {
    id: 'protocolBuilder.localizedMessage.caseSharesSpermParent',
    defaultMessage: 'When the sibling shares only the sperm parent',
    description:
      'Heading over the version of a message used when a new sibling shares only the parent who gave the sperm (the biological father, in mother and father wording).',
  },
  caseSharesBothParents: {
    id: 'protocolBuilder.localizedMessage.caseSharesBothParents',
    defaultMessage: 'When the siblings share both parents',
    description:
      'Heading over the version of a message used when a new sibling shares both of their biological parents.',
  },
  caseSurrogateRecorded: {
    id: 'protocolBuilder.localizedMessage.caseSurrogateRecorded',
    defaultMessage: 'When a surrogate is recorded as having carried them',
    description:
      'Heading over the version of a question used when the person it is about is recorded as having been carried by a surrogate.',
  },
  caseNoSurrogateRecorded: {
    id: 'protocolBuilder.localizedMessage.caseNoSurrogateRecorded',
    defaultMessage: 'When no surrogate is recorded',
    description:
      'Heading over the version of a question used when no surrogate is recorded as having carried the person it is about.',
  },
  caseOnlyForFemaleAtBirth: {
    id: 'protocolBuilder.localizedMessage.caseOnlyForFemaleAtBirth',
    defaultMessage:
      'When the question is only for people assigned female at birth',
    description:
      'Heading over the version of a note used while a question about the family applies only to people assigned female at birth.',
  },
  caseOnlyForMaleAtBirth: {
    id: 'protocolBuilder.localizedMessage.caseOnlyForMaleAtBirth',
    defaultMessage:
      'When the question is only for people assigned male at birth',
    description:
      'Heading over the version of a note used while a question about the family applies only to people assigned male at birth.',
  },
  caseRelationEdit: {
    id: 'protocolBuilder.localizedMessage.caseRelationEdit',
    defaultMessage: 'When editing the person',
    description:
      'Heading over the version of a message used when the person’s own details are open for editing.',
  },
  caseRelationParent: {
    id: 'protocolBuilder.localizedMessage.caseRelationParent',
    defaultMessage: 'When the relation is a parent',
    description:
      'Heading over the version of a message used when the person is, or is being added as, a parent of someone.',
  },
  caseRelationSibling: {
    id: 'protocolBuilder.localizedMessage.caseRelationSibling',
    defaultMessage: 'When the relation is a sibling',
    description:
      'Heading over the version of a message used when the person is, or is being added as, a sibling of someone.',
  },
  caseRelationPartner: {
    id: 'protocolBuilder.localizedMessage.caseRelationPartner',
    defaultMessage: 'When the relation is a partner',
    description:
      'Heading over the version of a message used when the person is, or is being added as, a partner of someone.',
  },
  caseRelationFormerPartner: {
    id: 'protocolBuilder.localizedMessage.caseRelationFormerPartner',
    defaultMessage: 'When the relation is a former partner',
    description:
      'Heading over the version of a message used when the person is a former partner of someone.',
  },
  caseRelationOwner: {
    id: 'protocolBuilder.localizedMessage.caseRelationOwner',
    defaultMessage: 'When the person belongs to a named person',
    description:
      'Heading over the version of a message used when the person is described by whose relative they are.',
  },
  caseRelationChild: {
    id: 'protocolBuilder.localizedMessage.caseRelationChild',
    defaultMessage: 'When the relation is a child',
    description:
      'Heading over the version of a message used when the person is, or is being added as, a child of someone.',
  },
  caseRelativeCase: {
    id: 'protocolBuilder.localizedMessage.caseRelativeCase',
    defaultMessage: 'Relative: {term}',
    description:
      'Heading over the version of a message used for one kind of relative. term is the word Network Canvas supplies for that relative, such as “Mother” or “Maternal grandmother”.',
  },
  caseRelativeOther: {
    id: 'protocolBuilder.localizedMessage.caseRelativeOther',
    defaultMessage: 'Any other relative',
    description:
      'Heading over the version of a message used for a relative none of the other versions name.',
  },
  switchIsYou: {
    id: 'protocolBuilder.localizedMessage.switchIsYou',
    defaultMessage: 'Whether it is about the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the family member the text is about is the participant themself or someone else in their family. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchFirstIsYou: {
    id: 'protocolBuilder.localizedMessage.switchFirstIsYou',
    defaultMessage: 'Whether the first of the two people is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the first of the two people the text is about is the participant themself or someone else. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchParentIsYou: {
    id: 'protocolBuilder.localizedMessage.switchParentIsYou',
    defaultMessage: 'Whether the parent is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the parent the text is about is the participant themself or someone else. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchChildIsYou: {
    id: 'protocolBuilder.localizedMessage.switchChildIsYou',
    defaultMessage: 'Whether the child is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the child the text is about is the participant themself or someone else. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchPersonIsYou: {
    id: 'protocolBuilder.localizedMessage.switchPersonIsYou',
    defaultMessage: 'Whether the person is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the person the text is about is the participant themself or someone else. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchPartnerIsYou: {
    id: 'protocolBuilder.localizedMessage.switchPartnerIsYou',
    defaultMessage: 'Whether the partner is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the partner the text is about is the participant themself or someone else. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchAnchorIsYou: {
    id: 'protocolBuilder.localizedMessage.switchAnchorIsYou',
    defaultMessage: 'Whether the person they are added to is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the person a new family member is being added to is the participant themself or someone else. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchOtherIsYou: {
    id: 'protocolBuilder.localizedMessage.switchOtherIsYou',
    defaultMessage: 'Whether the other parent is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the child’s other parent is the participant themself or someone else. It reads as the rule “is the participant”, which chooses the version. The participant never sees this name.',
  },
  switchSingle: {
    id: 'protocolBuilder.localizedMessage.switchSingle',
    defaultMessage: 'One person or several',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the text is asking about one person or about several people. The participant never sees this name.',
  },
  switchCurrent: {
    id: 'protocolBuilder.localizedMessage.switchCurrent',
    defaultMessage: 'Current or ended partnership',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the partnership the text is about is current or has ended. The participant never sees this name.',
  },
  switchNamed: {
    id: 'protocolBuilder.localizedMessage.switchNamed',
    defaultMessage: 'Named or unnamed',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the person the text is about has a name or not. The participant never sees this name.',
  },
  switchHasOthers: {
    id: 'protocolBuilder.localizedMessage.switchHasOthers',
    defaultMessage: 'Whether others would be removed',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether removing someone would also remove other people. The participant never sees this name.',
  },
  switchHasLabel: {
    id: 'protocolBuilder.localizedMessage.switchHasLabel',
    defaultMessage: 'How the message refers to the other question',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether a validation message about an answer names the other question it is compared with, by that question’s label, or refers to the previous answer instead. The participant never sees this name.',
  },
  switchFraming: {
    id: 'protocolBuilder.localizedMessage.switchFraming',
    defaultMessage: 'Words used for parents',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the stage describes parents as egg and sperm parents or as mothers and fathers. The participant never sees this name.',
  },
  switchParent: {
    id: 'protocolBuilder.localizedMessage.switchParent',
    defaultMessage: 'Egg or sperm parent',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the parent the text is about is the egg parent or the sperm parent. The participant never sees this name.',
  },
  switchShared: {
    id: 'protocolBuilder.localizedMessage.switchShared',
    defaultMessage: 'Parents the siblings share',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: which parents two siblings share: only the egg parent, only the sperm parent, or both. The participant never sees this name.',
  },
  switchHasSurrogate: {
    id: 'protocolBuilder.localizedMessage.switchHasSurrogate',
    defaultMessage: 'Surrogate recorded or not',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether a surrogate is recorded as having carried the people the text is about. The participant never sees this name.',
  },
  switchWho: {
    id: 'protocolBuilder.localizedMessage.switchWho',
    defaultMessage: 'Who is the participant',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: which of the people the text is about, if any, is the participant themself. The participant never sees this name.',
  },
  switchRelation: {
    id: 'protocolBuilder.localizedMessage.switchRelation',
    defaultMessage: 'Relation of the person being added or edited',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: the relation of the family member the text is about, such as a parent, a sibling or a partner, or whether the person is being edited. The participant never sees this name.',
  },
  switchTerm: {
    id: 'protocolBuilder.localizedMessage.switchTerm',
    defaultMessage: 'Kind of relative',
    description:
      'Name of something a text the interview shows can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: the kind of relative a word names, such as mother or brother-in-law. The participant never sees this name.',
  },
  placeholderCount: {
    id: 'protocolBuilder.localizedMessage.placeholderCount',
    defaultMessage: 'Number',
    description:
      'Name of the placeholder, inserted into a message, that shows a number, such as how many people or answers it is about.',
  },
  placeholderNodeNumber: {
    id: 'protocolBuilder.localizedMessage.placeholderNodeNumber',
    defaultMessage: 'Node number',
    description:
      'Name of the placeholder, inserted into the default label of a node, that shows the number of the node among the nodes of its type, in the order in which they were added, such as the 3 in “Node 3”. “Node number” is the name of a function in Network Canvas.',
  },
  placeholderFindName: {
    id: 'protocolBuilder.localizedMessage.placeholderFindName',
    defaultMessage: 'Find attribute (name)',
    description:
      'Name of the placeholder, inserted into the default label of a node, that shows the answer of the first of the node’s text attributes whose name contains “name”. “Find attribute” is the name of a function in Network Canvas, and “name” is the text that it looks for. Keep “name” in English: it is the text that the function looks for in attribute names.',
  },
  placeholderFindLabel: {
    id: 'protocolBuilder.localizedMessage.placeholderFindLabel',
    defaultMessage: 'Find attribute (label)',
    description:
      'Name of the placeholder, inserted into the default label of a node, that shows the answer of the first of the node’s text attributes whose name contains “label”. “Find attribute” is the name of a function in Network Canvas, and “label” is the text that it looks for. Keep “label” in English: it is the text that the function looks for in attribute names.',
  },
  switchFindNameHasAnswer: {
    id: 'protocolBuilder.localizedMessage.switchFindNameHasAnswer',
    defaultMessage: 'Find attribute (name) has an answer',
    description:
      'Name of something that the default label of a node can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the node has an answer to a text attribute whose name contains “name”. “Find attribute” is the name of a function in Network Canvas. Keep “name” in English: it is the text that the function looks for in attribute names. The participant never sees this name.',
  },
  switchFindLabelHasAnswer: {
    id: 'protocolBuilder.localizedMessage.switchFindLabelHasAnswer',
    defaultMessage: 'Find attribute (label) has an answer',
    description:
      'Name of something that the default label of a node can choose its version by, shown on the folded piece of text that has a version for each case, and in the menu that inserts one: whether the node has an answer to a text attribute whose name contains “label”. “Find attribute” is the name of a function in Network Canvas. Keep “label” in English: it is the text that the function looks for in attribute names. The participant never sees this name.',
  },
  caseFindNameHasAnswer: {
    id: 'protocolBuilder.localizedMessage.caseFindNameHasAnswer',
    defaultMessage: 'If Find attribute (name) has an answer',
    description:
      'Heading over the version of the default label of a node that is used when the node has an answer to a text attribute whose name contains “name”. It reads as the rule that chooses the version. “Find attribute” is the name of a function in Network Canvas. Keep “name” in English: it is the text that the function looks for in attribute names.',
  },
  caseFindNameHasNoAnswer: {
    id: 'protocolBuilder.localizedMessage.caseFindNameHasNoAnswer',
    defaultMessage: 'If Find attribute (name) has no answer',
    description:
      'Heading over the version of the default label of a node that is used when the node has no answer to a text attribute whose name contains “name”. It reads as the rule that chooses the version. “Find attribute” is the name of a function in Network Canvas. Keep “name” in English: it is the text that the function looks for in attribute names.',
  },
  caseFindLabelHasAnswer: {
    id: 'protocolBuilder.localizedMessage.caseFindLabelHasAnswer',
    defaultMessage: 'If Find attribute (label) has an answer',
    description:
      'Heading over the version of the default label of a node that is used when the node has an answer to a text attribute whose name contains “label”. It reads as the rule that chooses the version. “Find attribute” is the name of a function in Network Canvas. Keep “label” in English: it is the text that the function looks for in attribute names.',
  },
  caseFindLabelHasNoAnswer: {
    id: 'protocolBuilder.localizedMessage.caseFindLabelHasNoAnswer',
    defaultMessage: 'If Find attribute (label) has no answer',
    description:
      'Heading over the version of the default label of a node that is used when the node has no answer to a text attribute whose name contains “label”. It reads as the rule that chooses the version. “Find attribute” is the name of a function in Network Canvas. Keep “label” in English: it is the text that the function looks for in attribute names.',
  },
  placeholderMin: {
    id: 'protocolBuilder.localizedMessage.placeholderMin',
    defaultMessage: 'Minimum',
    description:
      'Name of the placeholder, inserted into a validation message, that shows the smallest length, number, date or count allowed.',
  },
  placeholderMax: {
    id: 'protocolBuilder.localizedMessage.placeholderMax',
    defaultMessage: 'Maximum',
    description:
      'Name of the placeholder, inserted into a validation message, that shows the largest length, number, date or count allowed.',
  },
  placeholderFirst: {
    id: 'protocolBuilder.localizedMessage.placeholderFirst',
    defaultMessage: 'First person’s name',
    description:
      'Name of the placeholder, inserted into a message about two people, that shows the first person’s name.',
  },
  placeholderSecond: {
    id: 'protocolBuilder.localizedMessage.placeholderSecond',
    defaultMessage: 'Second person’s name',
    description:
      'Name of the placeholder, inserted into a message about two people, that shows the second person’s name.',
  },
  placeholderNames: {
    id: 'protocolBuilder.localizedMessage.placeholderNames',
    defaultMessage: 'Names of the people',
    description:
      'Name of the placeholder, inserted into a message, that shows the names of several people.',
  },
  placeholderParent: {
    id: 'protocolBuilder.localizedMessage.placeholderParent',
    defaultMessage: 'Parent’s name',
    description:
      'Name of the placeholder, inserted into a message, that shows a parent’s name.',
  },
  placeholderChild: {
    id: 'protocolBuilder.localizedMessage.placeholderChild',
    defaultMessage: 'Child’s name',
    description:
      'Name of the placeholder, inserted into a message, that shows a child’s name.',
  },
  placeholderChildren: {
    id: 'protocolBuilder.localizedMessage.placeholderChildren',
    defaultMessage: 'Children’s names',
    description:
      'Name of the placeholder, inserted into a message, that shows the names of several children, already joined into one phrase.',
  },
  placeholderAnchor: {
    id: 'protocolBuilder.localizedMessage.placeholderAnchor',
    defaultMessage: 'Name of the person they are added to',
    description:
      'Name of the placeholder, inserted into a message, that shows the name of the person a new family member is added to.',
  },
  placeholderStandIn: {
    id: 'protocolBuilder.localizedMessage.placeholderStandIn',
    defaultMessage: 'Stand-in parent’s label',
    description:
      'Name of the placeholder, inserted into a message, that shows the label of an unnamed parent who stands in for a parent not yet added, such as “Parent of Sam”.',
  },
  placeholderChosen: {
    id: 'protocolBuilder.localizedMessage.placeholderChosen',
    defaultMessage: 'Parents chosen',
    description:
      'Name of the placeholder, inserted into a message, that names the parents chosen for a new sibling, already joined into one phrase.',
  },
  placeholderPartner: {
    id: 'protocolBuilder.localizedMessage.placeholderPartner',
    defaultMessage: 'Partner’s name',
    description:
      'Name of the placeholder, inserted into a message, that shows a partner’s name.',
  },
  placeholderTwin: {
    id: 'protocolBuilder.localizedMessage.placeholderTwin',
    defaultMessage: 'Twin’s name',
    description:
      'Name of the placeholder, inserted into a message, that shows a twin’s name.',
  },
  placeholderCarrier: {
    id: 'protocolBuilder.localizedMessage.placeholderCarrier',
    defaultMessage: 'Name of the person who carried the pregnancy',
    description:
      'Name of the placeholder, inserted into a message, that shows the name of the person recorded as having carried the pregnancy.',
  },
  placeholderCoParent: {
    id: 'protocolBuilder.localizedMessage.placeholderCoParent',
    defaultMessage: 'Other parent’s name',
    description:
      'Name of the placeholder, inserted into a message, that shows the name of the child’s other parent: their other genetic parent, or the other parent of a step-child or adopted child.',
  },
  placeholderOwner: {
    id: 'protocolBuilder.localizedMessage.placeholderOwner',
    defaultMessage: 'Name of the person they belong to',
    description:
      'Name of the placeholder, inserted into a message, that shows the name of the person a relative belongs to, as in “Sam’s aunt”.',
  },
  placeholderTerm: {
    id: 'protocolBuilder.localizedMessage.placeholderTerm',
    defaultMessage: 'Relationship word',
    description:
      'Name of the placeholder, inserted into a message, that shows the word for a relative, such as “Aunt”.',
  },
  placeholderDetails: {
    id: 'protocolBuilder.localizedMessage.placeholderDetails',
    defaultMessage: 'Missing details',
    description:
      'Name of the placeholder, inserted into a message, that lists the details still to be filled in.',
  },
  placeholderParentKind: {
    id: 'protocolBuilder.localizedMessage.placeholderParentKind',
    defaultMessage: 'Kind of parent',
    description:
      'Name of the placeholder, inserted into a message, that shows the kind of parent, such as “Biological mother”.',
  },
  placeholderSex: {
    id: 'protocolBuilder.localizedMessage.placeholderSex',
    defaultMessage: 'Sex assigned at birth',
    description:
      'Name of the placeholder, inserted into a message, that shows the sex a person is recorded as having at birth.',
  },
  placeholderAnswers: {
    id: 'protocolBuilder.localizedMessage.placeholderAnswers',
    defaultMessage: 'Unavailable answers',
    description:
      'Name of the placeholder, inserted into a message, that lists the answers it makes unavailable, already joined into one phrase.',
  },
  placeholderAnswer: {
    id: 'protocolBuilder.localizedMessage.placeholderAnswer',
    defaultMessage: 'Unavailable answer',
    description:
      'Name of the placeholder, inserted into a message, that shows the answer it makes unavailable.',
  },
  placeholderTitle: {
    id: 'protocolBuilder.localizedMessage.placeholderTitle',
    defaultMessage: 'Stage title',
    description:
      'Name of the placeholder, inserted into a heading, that shows the title of the stage.',
  },
  placeholderCondition: {
    id: 'protocolBuilder.localizedMessage.placeholderCondition',
    defaultMessage: 'Condition name',
    description:
      'Name of the placeholder, inserted into a heading or a key entry, that shows the name of the condition being shown.',
  },
  placeholderSubject: {
    id: 'protocolBuilder.localizedMessage.placeholderSubject',
    defaultMessage: 'Node type',
    description:
      'Name of the placeholder, inserted into a message, that shows the name of the kind of node the stage is about, as the codebook names it (such as Person).',
  },
  placeholderLabel: {
    id: 'protocolBuilder.localizedMessage.placeholderLabel',
    defaultMessage: 'Question label',
    description:
      'Name of the placeholder, inserted into a validation message, that shows the label of the question whose answer it is compared with.',
  },
});

export type MessageArgumentLabels = Readonly<{
  /** Each select argument, which a text chooses its version by. */
  switchLabels: Readonly<Record<string, string>>;
  /** Each case of each select argument, and `other`. */
  caseLabels: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** Each placeholder: a text argument, and a plural argument's number. */
  placeholderLabels: Readonly<Record<string, string>>;
}>;

/**
 * The words Network Canvas supplies for each kind of relative, in the
 * language of the interface (or English where none is supplied), by the case
 * of `relativeTerm`'s `term` argument that chooses them. These head the
 * versions of the relative-term message, which has a case for every kind of
 * relative.
 */
const relativeTermWords = (
  locale: string,
): Readonly<Record<string, string>> => {
  const supplied = familyPedigreeWordingIn([locale, 'en']).relativeTerm;
  const language = [locale, locale.split('-')[0] ?? locale, 'en'].find(
    (candidate) => supplied?.[candidate] !== undefined,
  );
  const message = language === undefined ? undefined : supplied?.[language];
  if (language === undefined || message === undefined) return {};
  return Object.fromEntries(
    messageVariants(
      message,
      PEDIGREE_WORDING_ARGUMENTS.relativeTerm,
      language,
    ).flatMap(({ when, parts }) => {
      const term = when.term;
      // The supplied words carry soft hyphens for the interview's narrow
      // columns, which a heading does not need.
      const word = parts
        .filter((part) => typeof part === 'string')
        .join('')
        .replaceAll('\u00AD', '');
      return term === undefined ? [] : [[term, word] as const];
    }),
  );
};

/** The arguments of the wording of the default Label. */
const DEFAULT_NODE_LABEL_ARGUMENTS = interfaceTextArguments(
  DEFAULT_NODE_LABEL_INTERFACE_TEXT.group,
  DEFAULT_NODE_LABEL_INTERFACE_TEXT.key,
);

/**
 * `labels` with the names of the arguments of the default Label's wording
 * (see `DEFAULT_NODE_LABEL` in protocol-validation) laid over the names that
 * other messages give the same arguments.
 */
const withDefaultNodeLabelArguments = (
  labels: MessageArgumentLabels,
  text: (message: MessageDescriptor) => string,
): MessageArgumentLabels => {
  return {
    switchLabels: {
      ...labels.switchLabels,
      hasName: text(messages.switchFindNameHasAnswer),
      hasLabel: text(messages.switchFindLabelHasAnswer),
    },
    caseLabels: {
      ...labels.caseLabels,
      // Each version is headed by the rule that chooses it, as inline
      // logic's cases are.
      hasName: {
        true: text(messages.caseFindNameHasAnswer),
        other: text(messages.caseFindNameHasNoAnswer),
      },
      hasLabel: {
        true: text(messages.caseFindLabelHasAnswer),
        other: text(messages.caseFindLabelHasNoAnswer),
      },
    },
    placeholderLabels: {
      ...labels.placeholderLabels,
      name: text(messages.placeholderFindName),
      label: text(messages.placeholderFindLabel),
      number: text(messages.placeholderNodeNumber),
    },
  };
};

/**
 * The names of message arguments in the language of `intl` (see
 * `useMessageArgumentLabels`), for code outside a component, such as a
 * field's validation. Given the arguments that a message declares, the
 * names of that message's own arguments where it has its own (the default
 * Label's wording).
 */
export function messageArgumentLabels(
  intl: IntlShape,
  declaration?: MessageArguments,
): MessageArgumentLabels {
  const text = (message: MessageDescriptor) => intl.formatMessage(message);
  const labels = sharedArgumentLabels(intl, text);
  return declaration !== undefined &&
    declaration === DEFAULT_NODE_LABEL_ARGUMENTS
    ? withDefaultNodeLabelArguments(labels, text)
    : labels;
}

/** The names that every message gives its arguments. */
function sharedArgumentLabels(
  intl: IntlShape,
  text: (message: MessageDescriptor) => string,
): MessageArgumentLabels {
  const words = relativeTermWords(intl.locale);
  return {
    switchLabels: {
      isYou: text(messages.switchIsYou),
      firstIsYou: text(messages.switchFirstIsYou),
      parentIsYou: text(messages.switchParentIsYou),
      childIsYou: text(messages.switchChildIsYou),
      personIsYou: text(messages.switchPersonIsYou),
      partnerIsYou: text(messages.switchPartnerIsYou),
      anchorIsYou: text(messages.switchAnchorIsYou),
      otherIsYou: text(messages.switchOtherIsYou),
      single: text(messages.switchSingle),
      current: text(messages.switchCurrent),
      named: text(messages.switchNamed),
      hasOthers: text(messages.switchHasOthers),
      hasLabel: text(messages.switchHasLabel),
      framing: text(messages.switchFraming),
      parent: text(messages.switchParent),
      shared: text(messages.switchShared),
      hasSurrogate: text(messages.switchHasSurrogate),
      who: text(messages.switchWho),
      relation: text(messages.switchRelation),
      term: text(messages.switchTerm),
      sex: text(messages.placeholderSex),
    },
    caseLabels: {
      isYou: {
        true: text(messages.aboutParticipant),
        other: text(messages.aboutSomeoneElse),
      },
      firstIsYou: {
        true: text(messages.caseFirstIsParticipant),
        other: text(messages.caseFirstIsSomeoneElse),
      },
      parentIsYou: {
        true: text(messages.caseParentIsParticipant),
        other: text(messages.caseParentIsSomeoneElse),
      },
      childIsYou: {
        true: text(messages.caseChildIsParticipant),
        other: text(messages.caseChildIsSomeoneElse),
      },
      personIsYou: {
        true: text(messages.casePersonIsParticipant),
        other: text(messages.casePersonIsSomeoneElse),
      },
      partnerIsYou: {
        true: text(messages.casePartnerIsParticipant),
        other: text(messages.casePartnerIsSomeoneElse),
      },
      single: {
        true: text(messages.caseOnePerson),
        other: text(messages.caseSeveralPeople),
      },
      current: {
        true: text(messages.casePartnershipCurrent),
        other: text(messages.casePartnershipEnded),
      },
      named: {
        true: text(messages.casePersonNamed),
        other: text(messages.casePersonUnnamed),
      },
      hasOthers: {
        true: text(messages.caseOthersRemoved),
        other: text(messages.caseNobodyElseRemoved),
      },
      hasLabel: {
        true: text(messages.caseNamesOtherQuestion),
        other: text(messages.caseRefersToPreviousAnswer),
      },
      framing: {
        gamete: text(messages.caseGameteWording),
        other: text(messages.caseMotherFatherWording),
      },
      parent: {
        egg: text(messages.caseEggParent),
        other: text(messages.caseSpermParent),
      },
      shared: {
        eggParent: text(messages.caseSharesEggParent),
        spermParent: text(messages.caseSharesSpermParent),
        other: text(messages.caseSharesBothParents),
      },
      anchorIsYou: {
        true: text(messages.caseAnchorIsParticipant),
        other: text(messages.caseAnchorIsSomeoneElse),
      },
      otherIsYou: {
        true: text(messages.caseCoParentIsParticipant),
        other: text(messages.caseOtherParentIsSomeoneElse),
      },
      hasSurrogate: {
        true: text(messages.caseSurrogateRecorded),
        other: text(messages.caseNoSurrogateRecorded),
      },
      sex: {
        female: text(messages.caseOnlyForFemaleAtBirth),
        other: text(messages.caseOnlyForMaleAtBirth),
      },
      relation: {
        edit: text(messages.caseRelationEdit),
        parent: text(messages.caseRelationParent),
        sibling: text(messages.caseRelationSibling),
        partner: text(messages.caseRelationPartner),
        formerPartner: text(messages.caseRelationFormerPartner),
        owner: text(messages.caseRelationOwner),
        other: text(messages.caseRelationChild),
      },
      who: {
        personIsYou: text(messages.casePersonIsParticipant),
        twinIsYou: text(messages.caseTwinIsParticipant),
        parentIsYou: text(messages.caseParentIsParticipant),
        childIsYou: text(messages.caseChildIsParticipant),
        carrierIsYou: text(messages.caseCarrierIsParticipant),
        coParentIsYou: text(messages.caseCoParentIsParticipant),
        includesYou: text(messages.caseParticipantIsOneOfTwoParents),
        you: text(messages.caseAboutParticipant),
        this: text(messages.caseAboutThisPerson),
        other: text(messages.caseOtherwise),
      },
      term: {
        ...Object.fromEntries(
          Object.entries(words).map(([term, word]) => [
            term,
            intl.formatMessage(messages.caseRelativeCase, { term: word }),
          ]),
        ),
        other: text(messages.caseRelativeOther),
      },
    },
    placeholderLabels: {
      name: text(messages.name),
      missing: text(messages.missing),
      count: text(messages.placeholderCount),
      min: text(messages.placeholderMin),
      max: text(messages.placeholderMax),
      first: text(messages.placeholderFirst),
      second: text(messages.placeholderSecond),
      names: text(messages.placeholderNames),
      parent: text(messages.placeholderParent),
      child: text(messages.placeholderChild),
      children: text(messages.placeholderChildren),
      anchor: text(messages.placeholderAnchor),
      standIn: text(messages.placeholderStandIn),
      chosen: text(messages.placeholderChosen),
      partner: text(messages.placeholderPartner),
      twin: text(messages.placeholderTwin),
      carrier: text(messages.placeholderCarrier),
      coParent: text(messages.placeholderCoParent),
      other: text(messages.placeholderCoParent),
      owner: text(messages.placeholderOwner),
      term: text(messages.placeholderTerm),
      details: text(messages.placeholderDetails),
      parentKind: text(messages.placeholderParentKind),
      sex: text(messages.placeholderSex),
      answers: text(messages.placeholderAnswers),
      answer: text(messages.placeholderAnswer),
      title: text(messages.placeholderTitle),
      condition: text(messages.placeholderCondition),
      label: text(messages.placeholderLabel),
      subject: text(messages.placeholderSubject),
    },
  };
}

/**
 * The names of message arguments in the interface's language: of the
 * arguments of the message that declares `declaration`, where given.
 */
export function useMessageArgumentLabels(
  declaration?: MessageArguments,
): MessageArgumentLabels {
  const intl = useAppIntl();
  return useMemo(
    () => messageArgumentLabels(intl, declaration),
    [intl, declaration],
  );
}
