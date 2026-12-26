import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import type {
  ContextualAttribute,
  DynamicValueRole,
  ParsedDynamicValuePath,
} from '@codaco/protocol-validation';

// What values of a node and contextual attributes are called. A host reads rules
// without an interface (`rules/ruleDescription.ts`), so nothing here may import a
// component.

/** What a researcher calls each contextual attribute. */
const nameMessages = defineMessages({
  nodeType: {
    id: 'protocolBuilder.dynamicText.nodeType',
    defaultMessage: 'Node type',
    description:
      'Name of a contextual attribute, which is a value that Network Canvas supplies: the node type of a node, such as Person. Shown in lists of attributes, in text that a participant reads, in rules and in sort rules. In text and rules it is shown on its own for one node, and as “First node: Node type” or “Second node: Node type” for one of two nodes. A node is one entity in the network, which may not be a person.',
  },
  nodeNumber: {
    id: 'protocolBuilder.dynamicText.nodeNumber',
    defaultMessage: 'Node number',
    description:
      'Name of a contextual attribute, which is a value that Network Canvas supplies: the position of a node among the nodes of its node type, in the order in which they were added (1, 2, 3). Shown in lists of attributes, in text that a participant reads, in rules and in sort rules. In text and rules it is shown on its own for one node, and as “First node: Node number” or “Second node: Node number” for one of two nodes. A node is one entity in the network, which may not be a person.',
  },
  existingOrder: {
    id: 'protocolBuilder.dynamicText.existingOrder',
    defaultMessage: 'Existing order',
    description:
      'Name of a contextual attribute, which is a value that Network Canvas supplies: the position of a node in the order in which all of the nodes were added to the interview, or of a row in its data file. Only a sort rule can use it. Shown in the “Sort by” list of a sort rule.',
  },
  protocolName: {
    id: 'protocolBuilder.dynamicText.protocolName',
    defaultMessage: 'Protocol name',
    description:
      'Name of a contextual attribute of the interview, which is a value that Network Canvas supplies: the name of the protocol (the study’s interview) that the participant is taking. Shown in lists of attributes, in text that a participant reads and in rules.',
  },
  interviewLanguage: {
    id: 'protocolBuilder.dynamicText.interviewLanguage',
    defaultMessage: 'Interview language',
    description:
      'Name of a contextual attribute of the interview, which is a value that Network Canvas supplies: the language that the interview is shown in. Shown in lists of attributes, in text that a participant reads and in rules.',
  },
  interviewId: {
    id: 'protocolBuilder.dynamicText.interviewId',
    defaultMessage: 'Interview ID',
    description:
      'Name of a contextual attribute of the interview, which is a value that Network Canvas supplies: the ID that identifies the interview. Shown in lists of attributes, in text that a participant reads and in rules.',
  },
  today: {
    id: 'protocolBuilder.dynamicText.today',
    defaultMessage: 'Today’s date',
    description:
      'Name of a contextual attribute, which is a value that Network Canvas supplies: the date on which the interview takes place. Shown in lists of attributes, in text that a participant reads and in rules.',
  },
}) satisfies Record<ContextualAttribute, unknown>;

const pairMessages = defineMessages({
  firstNodeValue: {
    id: 'protocolBuilder.dynamicText.dyadSourceValue',
    defaultMessage: 'First node: {attribute}',
    description:
      'Name of an inserted value, as it appears in the text and in the Attribute list (the list that Attribute in a text editor’s Insert menu opens): an attribute, the label or a dynamic attribute of the first of two nodes that the text refers to, either the first node of a pair that a question asks about together or the first of the two nodes that an edge connects. attribute is its name, such as “nickname” as the researcher wrote it, or “label”. A node is one entity in the network, which may not be a person; an edge is a connection between two nodes.',
  },
  secondNodeValue: {
    id: 'protocolBuilder.dynamicText.dyadTargetValue',
    defaultMessage: 'Second node: {attribute}',
    description:
      'Name of an inserted value, as it appears in the text and in the Attribute list (the list that Attribute in a text editor’s Insert menu opens): an attribute, the label or a dynamic attribute of the second of two nodes that the text refers to, either the second node of a pair that a question asks about together or the second of the two nodes that an edge connects. attribute is its name, such as “nickname” as the researcher wrote it, or “label”. A node is one entity in the network, which may not be a person; an edge is a connection between two nodes.',
  },
});

export const contextualAttributeName = (
  intl: IntlShape,
  attribute: ContextualAttribute,
): string => intl.formatMessage(nameMessages[attribute]);

/**
 * The name of a value of one of two nodes, which says which of them it belongs
 * to: the two nodes of a pair, and the two nodes that an edge connects, have the
 * same kinds of value. Undefined for a value of any other role, which is named by
 * its own name.
 */
export const pairedNodeValueName = (
  intl: IntlShape,
  role: DynamicValueRole,
  attribute: string,
): string | undefined => {
  if (role === 'dyadSource' || role === 'edgeFrom') {
    return intl.formatMessage(pairMessages.firstNodeValue, { attribute });
  }
  if (role === 'dyadTarget' || role === 'edgeTo') {
    return intl.formatMessage(pairMessages.secondNodeValue, { attribute });
  }
  return undefined;
};

/** What the contextual attribute that a name stands for is called. */
export const contextualAttributeLabel = (
  intl: IntlShape,
  parsed: Extract<ParsedDynamicValuePath, { kind: 'contextualAttribute' }>,
): string => {
  const name = contextualAttributeName(intl, parsed.attribute);
  return 'role' in parsed
    ? (pairedNodeValueName(intl, parsed.role, name) ?? name)
    : name;
};
