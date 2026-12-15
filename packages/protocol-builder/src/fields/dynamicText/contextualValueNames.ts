import {
  defineMessages,
  type IntlShape,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';
import { familyPedigreeWordingIn } from '@codaco/interview/supplied-wording';
import {
  type ContextualValueId,
  type MessageNode,
  messageStructure,
} from '@codaco/protocol-validation';

/**
 * What a researcher calls each contextual attribute (see
 * `contextual-values.ts` in protocol-validation): a value that Network Canvas
 * supplies where a piece of built-in wording is shown, such as the stage's
 * node type or whether a person is the participant. Its name is what the
 * Attribute menu lists and what its pill says; the names of a Boolean or
 * categorical value's cases head the versions of the logic that chooses by
 * it. `contextualValueNames.test.ts` walks every binding and fails for a
 * value or a case that has no name here.
 */
const nameMessages = defineMessages({
  nodeType: {
    id: 'protocolBuilder.contextualValues.nodeType',
    defaultMessage: 'Node type',
    description:
      'Name of a contextual attribute: the name of the node type that a stage adds or places, such as “Person”. A contextual attribute is a value that Network Canvas supplies where built-in wording is shown.',
  },
  minimumNodes: {
    id: 'protocolBuilder.contextualValues.minimumNodes',
    defaultMessage: 'Minimum number of nodes',
    description:
      'Name of a contextual attribute: the smallest number of nodes that a stage asks the participant to add.',
  },
  maximumNodes: {
    id: 'protocolBuilder.contextualValues.maximumNodes',
    defaultMessage: 'Maximum number of nodes',
    description:
      'Name of a contextual attribute: the largest number of nodes that a stage lets the participant add.',
  },
  stageName: {
    id: 'protocolBuilder.contextualValues.stageName',
    defaultMessage: 'Stage name',
    description:
      'Name of a contextual attribute: the name of the stage, as the participant sees it in the title of a saved family tree snapshot.',
  },
  conditionName: {
    id: 'protocolBuilder.contextualValues.conditionName',
    defaultMessage: 'Condition name',
    description:
      'Name of a contextual attribute: the name of the health condition that a family tree shows, such as “Diabetes”.',
  },
  focusedPersonName: {
    id: 'protocolBuilder.contextualValues.focusedPersonName',
    defaultMessage: 'Name of the person in focus',
    description:
      'Name of a contextual attribute: the name of the family member that a family tree is centred on when a snapshot of it is saved.',
  },
  minimumCharacters: {
    id: 'protocolBuilder.contextualValues.minimumCharacters',
    defaultMessage: 'Minimum number of characters',
    description:
      'Name of a contextual attribute: the smallest number of characters that a question accepts as an answer.',
  },
  maximumCharacters: {
    id: 'protocolBuilder.contextualValues.maximumCharacters',
    defaultMessage: 'Maximum number of characters',
    description:
      'Name of a contextual attribute: the largest number of characters that a question accepts as an answer.',
  },
  minimumValue: {
    id: 'protocolBuilder.contextualValues.minimumValue',
    defaultMessage: 'Minimum value',
    description:
      'Name of a contextual attribute: the smallest number that a question accepts as an answer.',
  },
  maximumValue: {
    id: 'protocolBuilder.contextualValues.maximumValue',
    defaultMessage: 'Maximum value',
    description:
      'Name of a contextual attribute: the largest number that a question accepts as an answer.',
  },
  earliestDate: {
    id: 'protocolBuilder.contextualValues.earliestDate',
    defaultMessage: 'Earliest date',
    description:
      'Name of a contextual attribute: the earliest date that a question accepts as an answer.',
  },
  latestDate: {
    id: 'protocolBuilder.contextualValues.latestDate',
    defaultMessage: 'Latest date',
    description:
      'Name of a contextual attribute: the latest date that a question accepts as an answer.',
  },
  minimumSelected: {
    id: 'protocolBuilder.contextualValues.minimumSelected',
    defaultMessage: 'Minimum number of selected options',
    description:
      'Name of a contextual attribute: the smallest number of options that the participant must select in answer to a question.',
  },
  maximumSelected: {
    id: 'protocolBuilder.contextualValues.maximumSelected',
    defaultMessage: 'Maximum number of selected options',
    description:
      'Name of a contextual attribute: the largest number of options that the participant may select in answer to a question.',
  },
  otherQuestionHasLabel: {
    id: 'protocolBuilder.contextualValues.otherQuestionHasLabel',
    defaultMessage: 'The other question has a label',
    description:
      'Name of a Boolean contextual attribute: whether the question that an answer is compared with has a label. Wording can be different in each case.',
  },
  otherQuestionLabel: {
    id: 'protocolBuilder.contextualValues.otherQuestionLabel',
    defaultMessage: 'Label of the other question',
    description:
      'Name of a contextual attribute: the label of the question that an answer is compared with, such as “Age”.',
  },
  nodeHasName: {
    id: 'protocolBuilder.contextualValues.nodeHasName',
    defaultMessage: 'The node has a name',
    description:
      'Name of a Boolean contextual attribute: whether a node has an answer for an attribute called “name”. Wording can be different in each case.',
  },
  nodeName: {
    id: 'protocolBuilder.contextualValues.nodeName',
    defaultMessage: 'Name of the node',
    description:
      'Name of a contextual attribute: the answer that a node has for an attribute called “name”.',
  },
  nodeHasLabel: {
    id: 'protocolBuilder.contextualValues.nodeHasLabel',
    defaultMessage: 'The node has a label',
    description:
      'Name of a Boolean contextual attribute: whether a node has an answer for an attribute called “label”. Wording can be different in each case.',
  },
  nodeLabel: {
    id: 'protocolBuilder.contextualValues.nodeLabel',
    defaultMessage: 'Label of the node',
    description:
      'Name of a contextual attribute: the answer that a node has for an attribute called “label”.',
  },
  nodeNumber: {
    id: 'protocolBuilder.contextualValues.nodeNumber',
    defaultMessage: 'Node number',
    description:
      'Name of a contextual attribute: the number of a node among the nodes of its type, in the order in which they were added.',
  },
  sourceNodeLabel: {
    id: 'protocolBuilder.contextualValues.sourceNodeLabel',
    defaultMessage: 'Label of the source node',
    description:
      'Name of a contextual attribute: the label of the node that a directed edge starts at. One line of a Network Composer shows two nodes and the edges between them.',
  },
  targetNodeLabel: {
    id: 'protocolBuilder.contextualValues.targetNodeLabel',
    defaultMessage: 'Label of the target node',
    description:
      'Name of a contextual attribute: the label of the node that a directed edge points to. One line of a Network Composer shows two nodes and the edges between them.',
  },
  firstNodeLabel: {
    id: 'protocolBuilder.contextualValues.firstNodeLabel',
    defaultMessage: 'Label of the first node',
    description:
      'Name of a contextual attribute: the label of the first of the two nodes that one line of a Network Composer shows.',
  },
  secondNodeLabel: {
    id: 'protocolBuilder.contextualValues.secondNodeLabel',
    defaultMessage: 'Label of the second node',
    description:
      'Name of a contextual attribute: the label of the second of the two nodes that one line of a Network Composer shows.',
  },
  personIsParticipant: {
    id: 'protocolBuilder.contextualValues.personIsParticipant',
    defaultMessage: 'The person is the participant',
    description:
      'Name of a Boolean contextual attribute: whether the family member that a piece of wording is about is the participant. Wording can be different in each case.',
  },
  firstIsParticipant: {
    id: 'protocolBuilder.contextualValues.firstIsParticipant',
    defaultMessage: 'The first person is the participant',
    description:
      'Name of a Boolean contextual attribute: whether the first of two family members that a piece of wording is about is the participant.',
  },
  parentIsParticipant: {
    id: 'protocolBuilder.contextualValues.parentIsParticipant',
    defaultMessage: 'The parent is the participant',
    description:
      'Name of a Boolean contextual attribute: whether the parent that a piece of wording is about is the participant.',
  },
  childIsParticipant: {
    id: 'protocolBuilder.contextualValues.childIsParticipant',
    defaultMessage: 'The child is the participant',
    description:
      'Name of a Boolean contextual attribute: whether the child that a piece of wording is about is the participant.',
  },
  partnerIsParticipant: {
    id: 'protocolBuilder.contextualValues.partnerIsParticipant',
    defaultMessage: 'The partner is the participant',
    description:
      'Name of a Boolean contextual attribute: whether the partner that a piece of wording is about is the participant.',
  },
  anchorIsParticipant: {
    id: 'protocolBuilder.contextualValues.anchorIsParticipant',
    defaultMessage:
      'The person to whom the new relative is added is the participant',
    description:
      'Name of a Boolean contextual attribute: whether the family member to whom a new relative is added is the participant.',
  },
  otherParentIsParticipant: {
    id: 'protocolBuilder.contextualValues.otherParentIsParticipant',
    defaultMessage: 'The other parent is the participant',
    description:
      'Name of a Boolean contextual attribute: whether the other parent of a child is the participant.',
  },
  aboutOnePerson: {
    id: 'protocolBuilder.contextualValues.aboutOnePerson',
    defaultMessage: 'Asking about one person',
    description:
      'Name of a Boolean contextual attribute: whether a question is about one family member or about several.',
  },
  partnershipIsCurrent: {
    id: 'protocolBuilder.contextualValues.partnershipIsCurrent',
    defaultMessage: 'The partnership is current',
    description:
      'Name of a Boolean contextual attribute: whether a partnership between two family members is current or has ended.',
  },
  personHasName: {
    id: 'protocolBuilder.contextualValues.personHasName',
    defaultMessage: 'The person has a name',
    description:
      'Name of a Boolean contextual attribute: whether the family member that a piece of wording is about has a name yet.',
  },
  othersWouldBeRemoved: {
    id: 'protocolBuilder.contextualValues.othersWouldBeRemoved',
    defaultMessage: 'Other people would be removed too',
    description:
      'Name of a Boolean contextual attribute: whether removing a family member would also remove other family members.',
  },
  surrogateRecorded: {
    id: 'protocolBuilder.contextualValues.surrogateRecorded',
    defaultMessage: 'A surrogate is recorded',
    description:
      'Name of a Boolean contextual attribute: whether the family tree records a surrogate who carried the pregnancy.',
  },
  whoIsParticipant: {
    id: 'protocolBuilder.contextualValues.whoIsParticipant',
    defaultMessage: 'Who is the participant',
    description:
      'Name of a contextual attribute with several cases: which of the family members in a piece of wording is the participant. Wording can be different in each case.',
  },
  relation: {
    id: 'protocolBuilder.contextualValues.relation',
    defaultMessage: 'Relation to another family member',
    description:
      'Name of a contextual attribute with several cases: how the family member that a piece of wording is about is related to another family member. For example, a family member who is being added can be a parent or a sibling of the person to whom they are added, and a generated label can describe the partner of the relative whose name the label shows. Two cases are not relations: one is used when the participant is editing the details of a family member who is already in the family tree, and one is used when a generated label names the person whose relative it describes.',
  },
  sharedParents: {
    id: 'protocolBuilder.contextualValues.sharedParents',
    defaultMessage: 'Parents that the siblings share',
    description:
      'Name of a contextual attribute with several cases: which parents two siblings have in common.',
  },
  parentWording: {
    id: 'protocolBuilder.contextualValues.parentWording',
    defaultMessage: 'Words used for parents',
    description:
      'Name of a contextual attribute with two cases: whether the family tree calls parents “mother” and “father” or “egg parent” and “sperm parent”.',
  },
  eggOrSpermParent: {
    id: 'protocolBuilder.contextualValues.eggOrSpermParent',
    defaultMessage: 'Egg or sperm parent',
    description:
      'Name of a contextual attribute with two cases: whether a parent is the egg parent or the sperm parent.',
  },
  relativeKind: {
    id: 'protocolBuilder.contextualValues.relativeKind',
    defaultMessage: 'Kind of relative',
    description:
      'Name of a contextual attribute with a case for each kind of relative, such as mother, half-sister or adoptive father.',
  },
  numberOfPeople: {
    id: 'protocolBuilder.contextualValues.numberOfPeople',
    defaultMessage: 'Number of people',
    description:
      'Name of a contextual attribute: a number of family members, such as the number of people who would be removed with someone.',
  },
  numberOfAnswers: {
    id: 'protocolBuilder.contextualValues.numberOfAnswers',
    defaultMessage: 'Number of unavailable answers',
    description:
      'Name of a contextual attribute: how many answers to a question cannot be chosen, given what the family tree already records.',
  },
  personName: {
    id: 'protocolBuilder.contextualValues.personName',
    defaultMessage: 'Person’s name',
    description:
      'Name of a contextual attribute: the name of the family member that a piece of wording is about.',
  },
  firstPersonName: {
    id: 'protocolBuilder.contextualValues.firstPersonName',
    defaultMessage: 'First person’s name',
    description:
      'Name of a contextual attribute: the name of the first of two family members that a piece of wording is about.',
  },
  secondPersonName: {
    id: 'protocolBuilder.contextualValues.secondPersonName',
    defaultMessage: 'Second person’s name',
    description:
      'Name of a contextual attribute: the name of the second of two family members that a piece of wording is about.',
  },
  peopleNames: {
    id: 'protocolBuilder.contextualValues.peopleNames',
    defaultMessage: 'Names of the people',
    description:
      'Name of a contextual attribute: the names of several family members, shown as a list such as “Ana, Ben and Chloe”.',
  },
  parentName: {
    id: 'protocolBuilder.contextualValues.parentName',
    defaultMessage: 'Parent’s name',
    description:
      'Name of a contextual attribute: the name of the parent that a piece of wording is about.',
  },
  childName: {
    id: 'protocolBuilder.contextualValues.childName',
    defaultMessage: 'Child’s name',
    description:
      'Name of a contextual attribute: the name of the child that a piece of wording is about.',
  },
  childrenNames: {
    id: 'protocolBuilder.contextualValues.childrenNames',
    defaultMessage: 'Children’s names',
    description:
      'Name of a contextual attribute: the names of the children that a piece of wording is about, shown as a list.',
  },
  partnerName: {
    id: 'protocolBuilder.contextualValues.partnerName',
    defaultMessage: 'Partner’s name',
    description:
      'Name of a contextual attribute: the name of the partner that a piece of wording is about.',
  },
  twinName: {
    id: 'protocolBuilder.contextualValues.twinName',
    defaultMessage: 'Twin’s name',
    description:
      'Name of a contextual attribute: the name of the twin that a piece of wording is about.',
  },
  carrierName: {
    id: 'protocolBuilder.contextualValues.carrierName',
    defaultMessage: 'Name of the person who carried the pregnancy',
    description:
      'Name of a contextual attribute: the name of the family member who carried a pregnancy.',
  },
  coParentName: {
    id: 'protocolBuilder.contextualValues.coParentName',
    defaultMessage: 'Other parent’s name',
    description:
      'Name of a contextual attribute: the name of the other parent of a child.',
  },
  anchorName: {
    id: 'protocolBuilder.contextualValues.anchorName',
    defaultMessage: 'Name of the person to whom the new relative is added',
    description:
      'Name of a contextual attribute: the name of the family member to whom a new relative is added.',
  },
  ownerName: {
    id: 'protocolBuilder.contextualValues.ownerName',
    defaultMessage: 'Name of the person whose relative the label describes',
    description:
      'Name of a contextual attribute: the name of the family member whose relative is described by a generated label, as in “Ana’s mother”.',
  },
  standInLabel: {
    id: 'protocolBuilder.contextualValues.standInLabel',
    defaultMessage: 'Stand-in parent’s label',
    description:
      'Name of a contextual attribute: the label of a parent whom the family tree adds in place of one who is not known yet.',
  },
  parentsChosen: {
    id: 'protocolBuilder.contextualValues.parentsChosen',
    defaultMessage: 'Parents that the participant chose',
    description:
      'Name of a contextual attribute: the names of the parents that the participant has chosen, shown as a list.',
  },
  relationshipWord: {
    id: 'protocolBuilder.contextualValues.relationshipWord',
    defaultMessage: 'Relationship word',
    description:
      'Name of a contextual attribute: the word for a family relationship, such as “mother” or “half-brother”.',
  },
  parentKind: {
    id: 'protocolBuilder.contextualValues.parentKind',
    defaultMessage: 'Kind of parent',
    description:
      'Name of a contextual attribute: the kind of parent that a piece of wording is about, such as an egg parent or an adoptive parent.',
  },
  sexAtBirth: {
    id: 'protocolBuilder.contextualValues.sexAtBirth',
    defaultMessage: 'Sex assigned at birth',
    description:
      'Name of a contextual attribute: the sex assigned at birth that the family tree records for a family member.',
  },
  unavailableAnswers: {
    id: 'protocolBuilder.contextualValues.unavailableAnswers',
    defaultMessage: 'Unavailable answers',
    description:
      'Name of a contextual attribute: the answers to a question that cannot be chosen, given what the family tree already records, shown as a list.',
  },
  unavailableAnswer: {
    id: 'protocolBuilder.contextualValues.unavailableAnswer',
    defaultMessage: 'Unavailable answer',
    description:
      'Name of a contextual attribute: one answer to a question that cannot be chosen, given what the family tree already records.',
  },
});

const NAMES: Readonly<Record<ContextualValueId, MessageDescriptor>> =
  nameMessages;

/**
 * What the versions of the logic that chooses by a Boolean or categorical
 * contextual attribute are headed by: one for each of its cases, and
 * `other`, a value that is none of the cases that the wording gives.
 */
const caseMessages = defineMessages({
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
      'Heading over the version of a message used when the person who carried the pregnancy is the participant themself.',
  },
  caseCoParentIsParticipant: {
    id: 'protocolBuilder.localizedMessage.caseCoParentIsParticipant',
    defaultMessage: 'When the other parent is the participant',
    description:
      'Heading over the version of a message used when the other parent it is about is the participant themself.',
  },
  caseOtherParentIsSomeoneElse: {
    id: 'protocolBuilder.localizedMessage.caseOtherParentIsSomeoneElse',
    defaultMessage: 'When the other parent is someone else',
    description:
      'Heading over the version of a message used when the other parent it is about is not the participant.',
  },
  caseParticipantIsOneOfTwoParents: {
    id: 'protocolBuilder.localizedMessage.caseParticipantIsOneOfTwoParents',
    defaultMessage: 'When the participant is one of the two parents',
    description:
      'Heading over the version of a message used when the participant is one of the two parents it names.',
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
      'Heading over the version of a message used when it is about the family member being edited.',
  },
  caseOtherwise: {
    id: 'protocolBuilder.localizedMessage.caseOtherwise',
    defaultMessage: 'In any other case',
    description:
      'Heading over the version of a message used when none of the other versions applies.',
  },
  caseOnePerson: {
    id: 'protocolBuilder.localizedMessage.caseOnePerson',
    defaultMessage: 'When asking about one person',
    description:
      'Heading over the version of a message used when it asks about one person.',
  },
  caseSeveralPeople: {
    id: 'protocolBuilder.localizedMessage.caseSeveralPeople',
    defaultMessage: 'When asking about several people',
    description:
      'Heading over the version of a message used when it asks about more than one person.',
  },
  casePartnershipCurrent: {
    id: 'protocolBuilder.localizedMessage.casePartnershipCurrent',
    defaultMessage: 'When the partnership is current',
    description:
      'Heading over the version of a message used when the partnership it is about is current.',
  },
  casePartnershipEnded: {
    id: 'protocolBuilder.localizedMessage.casePartnershipEnded',
    defaultMessage: 'When the partnership has ended',
    description:
      'Heading over the version of a message used when the partnership it is about has ended.',
  },
  casePersonNamed: {
    id: 'protocolBuilder.localizedMessage.casePersonNamed',
    defaultMessage: 'When the person has a name',
    description:
      'Heading over the version of a message used when the person it is about has a name.',
  },
  casePersonUnnamed: {
    id: 'protocolBuilder.localizedMessage.casePersonUnnamed',
    defaultMessage: 'When the person has no name',
    description:
      'Heading over the version of a message used when the person it is about has no name yet.',
  },
  caseOthersRemoved: {
    id: 'protocolBuilder.localizedMessage.caseOthersRemoved',
    defaultMessage: 'When other people would be removed too',
    description:
      'Heading over the version of a message used when removing the person would also remove other people.',
  },
  caseNobodyElseRemoved: {
    id: 'protocolBuilder.localizedMessage.caseNobodyElseRemoved',
    defaultMessage: 'When nobody else would be removed',
    description:
      'Heading over the version of a message used when removing the person would remove nobody else.',
  },
  caseNamesOtherQuestion: {
    id: 'protocolBuilder.localizedMessage.caseNamesOtherQuestion',
    defaultMessage: 'When it names the other question',
    description:
      'Heading over the version of a validation message used when the other question that an answer is compared with has a label, which the message names.',
  },
  caseRefersToPreviousAnswer: {
    id: 'protocolBuilder.localizedMessage.caseRefersToPreviousAnswer',
    defaultMessage: 'When it refers to the previous answer',
    description:
      'Heading over the version of a validation message used when the other question that an answer is compared with has no label, so the message refers to the previous answer instead.',
  },
  caseGameteWording: {
    id: 'protocolBuilder.localizedMessage.caseGameteWording',
    defaultMessage: 'When using egg and sperm parent wording',
    description:
      'Heading over the version of a message used when the family tree calls parents “egg parent” and “sperm parent”.',
  },
  caseMotherFatherWording: {
    id: 'protocolBuilder.localizedMessage.caseMotherFatherWording',
    defaultMessage: 'When using mother and father wording',
    description:
      'Heading over the version of a message used when the family tree calls parents “mother” and “father”.',
  },
  caseEggParent: {
    id: 'protocolBuilder.localizedMessage.caseEggParent',
    defaultMessage: 'When the parent is the egg parent',
    description:
      'Heading over the version of a message used when the parent it is about is the egg parent.',
  },
  caseSpermParent: {
    id: 'protocolBuilder.localizedMessage.caseSpermParent',
    defaultMessage: 'When the parent is the sperm parent',
    description:
      'Heading over the version of a message used when the parent it is about is the sperm parent.',
  },
  caseSharesEggParent: {
    id: 'protocolBuilder.localizedMessage.caseSharesEggParent',
    defaultMessage: 'When the sibling shares only the egg parent',
    description:
      'Heading over the version of a message used when two siblings have only their egg parent in common.',
  },
  caseSharesSpermParent: {
    id: 'protocolBuilder.localizedMessage.caseSharesSpermParent',
    defaultMessage: 'When the sibling shares only the sperm parent',
    description:
      'Heading over the version of a message used when two siblings have only their sperm parent in common.',
  },
  caseSharesBothParents: {
    id: 'protocolBuilder.localizedMessage.caseSharesBothParents',
    defaultMessage: 'When the siblings share both parents',
    description:
      'Heading over the version of a message used when two siblings have both parents in common.',
  },
  caseSurrogateRecorded: {
    id: 'protocolBuilder.localizedMessage.caseSurrogateRecorded',
    defaultMessage: 'When a surrogate is recorded as having carried them',
    description:
      'Heading over the version of a message used when the family tree records a surrogate who carried the pregnancy.',
  },
  caseNoSurrogateRecorded: {
    id: 'protocolBuilder.localizedMessage.caseNoSurrogateRecorded',
    defaultMessage: 'When no surrogate is recorded',
    description:
      'Heading over the version of a message used when the family tree records no surrogate.',
  },
  caseRelationEdit: {
    id: 'protocolBuilder.localizedMessage.caseRelationEdit',
    defaultMessage: 'When the participant is editing a family member’s details',
    description:
      'Heading over the version of a message used when the participant is editing the details of a family member who is already in the family tree, rather than adding a new family member.',
  },
  caseRelationParent: {
    id: 'protocolBuilder.localizedMessage.caseRelationParent',
    defaultMessage: 'When the relation is a parent',
    description:
      'Heading over the version of a message used when the family member being added is a parent.',
  },
  caseRelationSibling: {
    id: 'protocolBuilder.localizedMessage.caseRelationSibling',
    defaultMessage: 'When the relation is a sibling',
    description:
      'Heading over the version of a message used when the family member being added is a sibling.',
  },
  caseRelationPartner: {
    id: 'protocolBuilder.localizedMessage.caseRelationPartner',
    defaultMessage: 'When the relation is a partner',
    description:
      'Heading over the version of a message used when the family member being added is a partner.',
  },
  caseRelationFormerPartner: {
    id: 'protocolBuilder.localizedMessage.caseRelationFormerPartner',
    defaultMessage: 'When the relation is a former partner',
    description:
      'Heading over the version of a message used when the family member being added is a former partner.',
  },
  caseRelationOwner: {
    id: 'protocolBuilder.localizedMessage.caseRelationOwner',
    defaultMessage:
      'When the label names the person whose relative it describes',
    description:
      'Heading over the version of a generated label used when it names the family member whose relative it describes, as in “Ana’s mother”. “It” is the label.',
  },
  caseRelationChild: {
    id: 'protocolBuilder.localizedMessage.caseRelationChild',
    defaultMessage: 'When the relation is a child',
    description:
      'Heading over the version of a message used when the family member being added is a child.',
  },
  caseRelativeCase: {
    id: 'protocolBuilder.localizedMessage.caseRelativeCase',
    defaultMessage: 'Relative: {term}',
    description:
      'Heading over the version of the word for one kind of relative. term is the word that Network Canvas supplies for that kind of relative, such as “Mother” or “Half-sister”.',
  },
  caseRelativeOther: {
    id: 'protocolBuilder.localizedMessage.caseRelativeOther',
    defaultMessage: 'Any other relative',
    description:
      'Heading over the version of the word for a relative used for any kind of relative that has no version of its own.',
  },
  caseNodeNamed: {
    id: 'protocolBuilder.contextualValues.caseNodeNamed',
    defaultMessage: 'When the node has a name',
    description:
      'Heading over the version of the default label of a node used when the node has an answer for an attribute called “name”.',
  },
  caseNodeUnnamed: {
    id: 'protocolBuilder.contextualValues.caseNodeUnnamed',
    defaultMessage: 'When the node has no name',
    description:
      'Heading over the version of the default label of a node used when the node has no answer for an attribute called “name”.',
  },
  caseNodeLabelled: {
    id: 'protocolBuilder.contextualValues.caseNodeLabelled',
    defaultMessage: 'When the node has a label',
    description:
      'Heading over the version of the default label of a node used when the node has an answer for an attribute called “label”.',
  },
  caseNodeUnlabelled: {
    id: 'protocolBuilder.contextualValues.caseNodeUnlabelled',
    defaultMessage: 'When the node has no label',
    description:
      'Heading over the version of the default label of a node used when the node has no answer for an attribute called “label”.',
  },
});

const yesNo = (
  isTrue: MessageDescriptor,
  isFalse: MessageDescriptor,
): Readonly<Record<string, MessageDescriptor>> => ({
  true: isTrue,
  false: isFalse,
});

/**
 * The heading of each case of each Boolean and categorical contextual
 * attribute, by its case key (`true` and `false`; a case, or `other`). The
 * kind of relative is headed by the words that Network Canvas supplies for
 * each kind (`relativeKindCases`).
 */
const CASES: Readonly<
  Partial<
    Record<ContextualValueId, Readonly<Record<string, MessageDescriptor>>>
  >
> = {
  otherQuestionHasLabel: yesNo(
    caseMessages.caseNamesOtherQuestion,
    caseMessages.caseRefersToPreviousAnswer,
  ),
  nodeHasName: yesNo(caseMessages.caseNodeNamed, caseMessages.caseNodeUnnamed),
  nodeHasLabel: yesNo(
    caseMessages.caseNodeLabelled,
    caseMessages.caseNodeUnlabelled,
  ),
  personIsParticipant: yesNo(
    caseMessages.casePersonIsParticipant,
    caseMessages.casePersonIsSomeoneElse,
  ),
  firstIsParticipant: yesNo(
    caseMessages.caseFirstIsParticipant,
    caseMessages.caseFirstIsSomeoneElse,
  ),
  parentIsParticipant: yesNo(
    caseMessages.caseParentIsParticipant,
    caseMessages.caseParentIsSomeoneElse,
  ),
  childIsParticipant: yesNo(
    caseMessages.caseChildIsParticipant,
    caseMessages.caseChildIsSomeoneElse,
  ),
  partnerIsParticipant: yesNo(
    caseMessages.casePartnerIsParticipant,
    caseMessages.casePartnerIsSomeoneElse,
  ),
  anchorIsParticipant: yesNo(
    caseMessages.caseAnchorIsParticipant,
    caseMessages.caseAnchorIsSomeoneElse,
  ),
  otherParentIsParticipant: yesNo(
    caseMessages.caseCoParentIsParticipant,
    caseMessages.caseOtherParentIsSomeoneElse,
  ),
  aboutOnePerson: yesNo(
    caseMessages.caseOnePerson,
    caseMessages.caseSeveralPeople,
  ),
  partnershipIsCurrent: yesNo(
    caseMessages.casePartnershipCurrent,
    caseMessages.casePartnershipEnded,
  ),
  personHasName: yesNo(
    caseMessages.casePersonNamed,
    caseMessages.casePersonUnnamed,
  ),
  othersWouldBeRemoved: yesNo(
    caseMessages.caseOthersRemoved,
    caseMessages.caseNobodyElseRemoved,
  ),
  surrogateRecorded: yesNo(
    caseMessages.caseSurrogateRecorded,
    caseMessages.caseNoSurrogateRecorded,
  ),
  whoIsParticipant: {
    personIsYou: caseMessages.casePersonIsParticipant,
    twinIsYou: caseMessages.caseTwinIsParticipant,
    parentIsYou: caseMessages.caseParentIsParticipant,
    childIsYou: caseMessages.caseChildIsParticipant,
    carrierIsYou: caseMessages.caseCarrierIsParticipant,
    coParentIsYou: caseMessages.caseCoParentIsParticipant,
    includesYou: caseMessages.caseParticipantIsOneOfTwoParents,
    you: caseMessages.caseAboutParticipant,
    this: caseMessages.caseAboutThisPerson,
    other: caseMessages.caseOtherwise,
  },
  relation: {
    edit: caseMessages.caseRelationEdit,
    parent: caseMessages.caseRelationParent,
    sibling: caseMessages.caseRelationSibling,
    partner: caseMessages.caseRelationPartner,
    formerPartner: caseMessages.caseRelationFormerPartner,
    owner: caseMessages.caseRelationOwner,
    other: caseMessages.caseRelationChild,
  },
  sharedParents: {
    eggParent: caseMessages.caseSharesEggParent,
    spermParent: caseMessages.caseSharesSpermParent,
    other: caseMessages.caseSharesBothParents,
  },
  parentWording: {
    gamete: caseMessages.caseGameteWording,
    other: caseMessages.caseMotherFatherWording,
  },
  eggOrSpermParent: {
    egg: caseMessages.caseEggParent,
    other: caseMessages.caseSpermParent,
  },
};

/** What the contextual attribute `id` is called, in the language of `intl`. */
export const contextualValueName = (
  intl: IntlShape,
  id: ContextualValueId,
): string => intl.formatMessage(NAMES[id]);

/** The words of one version's nodes, without the soft hyphens of a column. */
const wordsOf = (nodes: readonly MessageNode[]): string =>
  nodes
    .map((node) => (node.kind === 'text' ? node.text : ''))
    .join('')
    .replaceAll('­', '');

/**
 * The words that Network Canvas supplies for each kind of relative, in the
 * language of the interface (or English where none is supplied), by the case
 * of the kind of relative that chooses them: what heads each version of the
 * word for a relative.
 */
const relativeKindWords = (locale: string): ReadonlyMap<string, string> => {
  const supplied = familyPedigreeWordingIn([locale, 'en']).relativeTerm;
  const language = [locale, locale.split('-')[0] ?? locale, 'en'].find(
    (candidate) => supplied?.[candidate] !== undefined,
  );
  const message = language === undefined ? undefined : supplied?.[language];
  if (message === undefined) return new Map();
  const structure = messageStructure(message);
  if (!('nodes' in structure)) return new Map();
  return new Map(
    structure.nodes.flatMap((node) =>
      node.kind === 'switch'
        ? node.versions.map(({ key, nodes }) => [key, wordsOf(nodes)] as const)
        : [],
    ),
  );
};

/**
 * What heads the version for the case `key` of the Boolean or categorical
 * contextual attribute `id`, in the language of `intl`, or undefined for a
 * case that it does not have.
 */
export const contextualCaseLabel = (
  intl: IntlShape,
  id: ContextualValueId,
  key: string,
): string | undefined => {
  if (id === 'relativeKind') {
    if (key === 'other') {
      return intl.formatMessage(caseMessages.caseRelativeOther);
    }
    const term = relativeKindWords(intl.locale).get(key);
    return term === undefined
      ? undefined
      : intl.formatMessage(caseMessages.caseRelativeCase, { term });
  }
  const cases = CASES[id];
  const message =
    cases !== undefined && Object.hasOwn(cases, key) ? cases[key] : undefined;
  return message === undefined ? undefined : intl.formatMessage(message);
};
