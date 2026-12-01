import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * The headings of the groups in an attribute list, in one place, so that the
 * Attribute menu in text, the field picker of a form and the rule pickers
 * name each group in the same words.
 *
 * Attribute lists use them in the order in which they are declared here: the
 * attributes of the node or edge that the text refers to, then the
 * participant's. Rule pickers inside a form put the answers on the form
 * first. The Attribute menu of wording that Network Canvas supplies has
 * groups of its own: its placeholders, then its choices and numbers.
 *
 * The Insert attribute menu of researcher text groups what it lists by the
 * entity in context instead (`entityGroupMessages`): each entity's
 * attributes, dynamic attributes and functions under its name.
 */
export const attributeGroupMessages = defineMessages({
  formAnswers: {
    id: 'protocolBuilder.attributeGroups.formAnswers',
    defaultMessage: 'Answers on this form',
    description:
      'Heading of a group in an attribute list inside a form, above the attributes collected by the fields of that form. A rule that uses one of them reads the answer while the participant fills in the form.',
  },
  earlierAnswers: {
    id: 'protocolBuilder.attributeGroups.earlierAnswers',
    defaultMessage: 'Answers from earlier stages',
    description:
      'Heading of a group in an attribute list inside a form, above the attributes whose values were recorded before this form.',
  },
  node: {
    id: 'protocolBuilder.attributeGroups.node',
    defaultMessage: 'Node attributes',
    description:
      'Heading of a group in an attribute list, above the attributes of the node (the person or thing) that the text or form refers to.',
  },
  edge: {
    id: 'protocolBuilder.attributeGroups.edge',
    defaultMessage: 'Edge attributes',
    description:
      'Heading of a group in an attribute list, above the attributes of the edge (the relationship between two nodes) that the text or form refers to.',
  },
  ego: {
    id: 'protocolBuilder.attributeGroups.ego',
    defaultMessage: 'Ego attributes',
    description:
      'Heading of a group in an attribute list, above the attributes of the participant (the ego) of the interview.',
  },
  dynamic: {
    id: 'protocolBuilder.attributeGroups.dynamic',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading in the list of what can be inserted into text, above the Label and the other dynamic attributes of one node, edge or the participant. A dynamic attribute is wording that the codebook defines for a type, such as a nickname or a short description, and that can be shown wherever an attribute can be shown.',
  },
  placeholders: {
    id: 'protocolBuilder.attributeGroups.placeholders',
    defaultMessage: 'Placeholders',
    description:
      'Heading in the Attribute list of wording that Network Canvas supplies (such as the questions of a family tree), above the placeholders that the interview fills in, such as a person’s name.',
  },
  choicesAndNumbers: {
    id: 'protocolBuilder.attributeGroups.choicesAndNumbers',
    defaultMessage: 'Choices and numbers',
    description:
      'Heading in the Attribute list of wording that Network Canvas supplies (such as the questions of a family tree), above the choices and numbers that the wording can change with, such as whether it is about the participant, or a number of people. Inserting one adds a version of the wording for each case of the choice, or for each plural form of the number.',
  },
});

/**
 * The headings of the Insert attribute menu of researcher text: one for each
 * entity in context, above that entity's groups, then the groups of an
 * entity, then the groups that belong to no entity.
 */
export const entityGroupMessages = defineMessages({
  node: {
    id: 'protocolBuilder.entityGroups.node',
    defaultMessage: 'Node',
    description:
      'Heading in the list of what can be inserted into text, above the attributes, dynamic attributes and functions of the node (the person or thing) that the text refers to.',
  },
  focal: {
    id: 'protocolBuilder.entityGroups.focal',
    defaultMessage: 'Focal node',
    description:
      'Heading in the list of what can be inserted into text, above the attributes, dynamic attributes and functions of the node that a question asks about together with each of the others, one at a time.',
  },
  firstNode: {
    id: 'protocolBuilder.entityGroups.firstNode',
    defaultMessage: 'First node',
    description:
      'Heading in the list of what can be inserted into text, above the attributes, dynamic attributes and functions of the first of two nodes: the first node of a pair that a question asks about, or the first of the two nodes that an edge connects.',
  },
  secondNode: {
    id: 'protocolBuilder.entityGroups.secondNode',
    defaultMessage: 'Second node',
    description:
      'Heading in the list of what can be inserted into text, above the attributes, dynamic attributes and functions of the second of two nodes: the second node of a pair that a question asks about, or the second of the two nodes that an edge connects.',
  },
  edge: {
    id: 'protocolBuilder.entityGroups.edge',
    defaultMessage: 'Edge',
    description:
      'Heading in the list of what can be inserted into text, above the attributes, dynamic attributes and functions of the edge (the relationship between two nodes) that the text refers to.',
  },
  ego: {
    id: 'protocolBuilder.entityGroups.participant',
    defaultMessage: 'Participant',
    description:
      'Heading in the list of what can be inserted into text, above the attributes, dynamic attributes and functions of the participant (the person being interviewed).',
  },
  attributes: {
    id: 'protocolBuilder.entityGroups.attributes',
    defaultMessage: 'Attributes',
    description:
      'Heading in the list of what can be inserted into text, above the attributes of one node, edge or the participant. An attribute is a value that the codebook defines and the interview records.',
  },
  functions: {
    id: 'protocolBuilder.entityGroups.functions',
    defaultMessage: 'Functions',
    description:
      'Heading in the list of what can be inserted into text, used in two places: above the functions that are read on one node, edge or the participant, and above the functions that are about no one in particular, such as Today’s date. A function is a calculation that Network Canvas provides.',
  },
  interview: {
    id: 'protocolBuilder.entityGroups.interview',
    defaultMessage: 'Interview',
    description:
      'Heading in the list of what can be inserted into text, above the facts about the interview itself that text can show, such as the interview ID and the protocol name.',
  },
});
