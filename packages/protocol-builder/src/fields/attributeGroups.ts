import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * The headings of the groups in an attribute list, in one place, so that the
 * Attribute menu in text, the field picker of a form and the rule pickers
 * name each group in the same words.
 *
 * Attribute lists use them in the order in which they are declared here: the
 * attributes of the node or edge that the text refers to, then the
 * participant's, then the values that the interview itself supplies. Rule
 * pickers inside a form put the answers on the form first.
 *
 * "Dynamic attributes" heads no attribute list. The menu of Network Canvas's
 * supplied wording puts it above the values that the wording changes with,
 * and the translation table names the dynamic attributes of a codebook entry
 * with it.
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
  firstNode: {
    id: 'protocolBuilder.attributeGroups.firstNode',
    defaultMessage: 'First node attributes',
    description:
      'Heading of a group in an attribute list, above the attributes of the first of the two nodes that an edge connects.',
  },
  secondNode: {
    id: 'protocolBuilder.attributeGroups.secondNode',
    defaultMessage: 'Second node attributes',
    description:
      'Heading of a group in an attribute list, above the attributes of the second of the two nodes that an edge connects.',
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
      'Heading used in two places. In the list of what Network Canvas’s supplied wording can show, it is above the values that the wording changes with, such as a number of people. In the translation table, it is above the dynamic attributes of a node type, an edge type or the participant. A dynamic attribute is wording that the codebook defines for a type, such as a nickname or a short description, and that can be shown wherever an attribute can be shown.',
  },
  interview: {
    id: 'protocolBuilder.attributeGroups.interview',
    defaultMessage: 'Interview attributes',
    description:
      'Heading of a group in an attribute list, above values that the interview itself supplies, such as today’s date.',
  },
});
