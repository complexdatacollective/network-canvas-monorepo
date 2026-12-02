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
 * Insert attribute menu in text, the field picker of a form and the rule
 * pickers name each group in the same words.
 *
 * A list of the attributes of an entity heads them with the entity
 * (`entityHeading`: Participant, Node, Edge, First node…) and then
 * "Attributes" (`entityGroupMessages`), as the Insert attribute menu does
 * for each entity in context. Rule pickers inside a form put the answers on
 * the form first. The Placeholder menu of wording that Network Canvas
 * supplies has groups of its own: its placeholders, then its choices and
 * numbers.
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
 * entity (the Insert attribute menu, the field picker of a form), so that
 * each list names the entity in the same words: Participant, Node, Edge,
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
