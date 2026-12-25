import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import type {
  Codebook,
  ColorReference,
  DynamicValueRole,
} from '@codaco/protocol-validation';

import { protocolColor } from '../protocolColor.ts';
import type { VariablePickerGroup } from './VariablePickerList.tsx';

/**
 * The headings of the groups in an attribute list, in one place, so that the
 * Insert attribute menu in text, the settings of a form's field and the rule
 * pickers name each group in the same words.
 *
 * A list of the attributes of an entity heads them with the entity
 * (`entityHeading`: Ego, Node, Edge, First node…) and then
 * "Attributes" (`entityGroupMessages`), as the Insert attribute menu does
 * for each entity in context. Rule pickers inside a form put the answers on
 * the form first.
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
  dynamic: {
    id: 'protocolBuilder.attributeGroups.dynamic',
    defaultMessage: 'Dynamic attributes',
    description:
      'Heading in the lists of what can be inserted into text and of what a rule can compare, and in the “Sort by” list of a sort rule, above the dynamic attributes of one node, of one edge, of the participant, or, under the heading “Interview”, of the interview itself. A dynamic attribute is a value that the codebook defines for one of these, such as a nickname or an age, and that is worked out during the interview from other values. It can be shown wherever an attribute can be shown.',
  },
});

/**
 * The headings of the Insert attribute menu of researcher text: one for each
 * entity in context and one for the interview, above the groups of each, then
 * the groups themselves.
 */
export const entityGroupMessages = defineMessages({
  contextual: {
    id: 'protocolBuilder.entityGroups.contextual',
    defaultMessage: 'Contextual attributes',
    description:
      'Heading in the list of what can be inserted into built-in wording, above the values that Network Canvas supplies where that wording is shown, such as the name of the stage’s node type or the minimum number of nodes.',
  },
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
    defaultMessage: 'Ego',
    description:
      'Heading in the list of what can be inserted into text, above the attributes, dynamic attributes and functions of the ego, which is the term of social network analysis for the person being interviewed.',
  },
  attributes: {
    id: 'protocolBuilder.entityGroups.attributes',
    defaultMessage: 'Attributes',
    description:
      'Heading in the lists of what can be inserted into text and of what a rule can compare, and in the “Sort by” list of a sort rule, above the attributes of one node, edge or the participant, or, under the heading “Interview”, above the facts about the interview itself, such as the interview ID. An attribute of a node, edge or the participant is a value that the codebook defines and that is recorded during the interview.',
  },
  functions: {
    id: 'protocolBuilder.entityGroups.functions',
    defaultMessage: 'Functions',
    description:
      'Heading in the list of what can be inserted into text, used in two places: above the functions that apply to one node, edge or the participant, and, under the heading “Interview”, above the functions that are about no one in particular, such as Today’s date. Also a heading in the list of what the cases of a conditional section in a form can depend on, above functions such as Number of nodes, and in the “Sort by” list of a sort rule, above functions such as Existing order. A function is a calculation that Network Canvas provides.',
  },
  interview: {
    id: 'protocolBuilder.entityGroups.interview',
    defaultMessage: 'Interview',
    description:
      'Heading in the list of what can be inserted into text, above the groups of what is about the interview itself and no one in particular: its dynamic attributes, its attributes, such as the interview ID and the protocol name, and functions such as Today’s date.',
  },
});

/** The heading of each entity in context. */
const ENTITY_HEADINGS = {
  node: entityGroupMessages.node,
  focal: entityGroupMessages.focal,
  dyadSource: entityGroupMessages.firstNode,
  dyadTarget: entityGroupMessages.secondNode,
  edge: entityGroupMessages.edge,
  edgeFrom: entityGroupMessages.firstNode,
  edgeTo: entityGroupMessages.secondNode,
  ego: entityGroupMessages.ego,
} as const satisfies Record<DynamicValueRole, unknown>;

/** The colour of the node type `type` in `codebook`, if it has one. */
export const nodeTypeColor = (
  codebook: Readonly<Codebook> | undefined,
  type: string | undefined,
): string | undefined => {
  const color = type === undefined ? undefined : codebook?.node?.[type]?.color;
  return typeof color === 'string'
    ? protocolColor(color as ColorReference)
    : undefined;
};

/**
 * The heading of the entity of `role` in every attribute list that groups by
 * entity (the Insert attribute menu, the settings of a form's field), so that
 * each list names the entity in the same words: Ego, Node, Edge,
 * First node… `color` is its node type's colour, drawn beside it.
 */
export const entityHeading = (
  intl: IntlShape,
  role: DynamicValueRole,
  color: string | undefined,
): NonNullable<VariablePickerGroup['entity']> => ({
  id: role,
  label: intl.formatMessage(ENTITY_HEADINGS[role]),
  ...(color !== undefined && { color }),
});

/**
 * The heading of what is about the interview and no entity in it, in the same
 * lists. It has the same groups as an entity.
 */
export const interviewHeading = (
  intl: IntlShape,
): NonNullable<VariablePickerGroup['entity']> => ({
  id: 'interview',
  label: intl.formatMessage(entityGroupMessages.interview),
});
