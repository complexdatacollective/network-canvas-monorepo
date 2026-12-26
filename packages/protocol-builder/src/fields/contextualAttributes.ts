import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import {
  type ContextualAttribute,
  contextualAttributeDefinition,
  type ContextualAttributeRefusal,
} from '@codaco/protocol-validation';

import { contextualAttributeName } from './contextualAttributeNames.ts';
import type { VariablePickerOption } from './VariablePickerField.tsx';

const descriptionMessages = defineMessages({
  nodeType: {
    id: 'protocolBuilder.contextualAttributes.nodeTypeDescription',
    defaultMessage: 'The node type of the node.',
    description:
      'Says what the contextual attribute Node type is, under its name in lists of attributes and functions.',
  },
  nodeNumber: {
    id: 'protocolBuilder.contextualAttributes.nodeNumberDescription',
    defaultMessage:
      'The node’s position in the order in which the nodes of its type were added.',
    description:
      'Says what the contextual attribute Node number is, under its name in lists of attributes and functions. The first node that was added is 1, the second is 2, and so on.',
  },
  existingOrder: {
    id: 'protocolBuilder.contextualAttributes.existingOrderDescription',
    defaultMessage: 'The order in which the nodes were added to the interview.',
    description:
      'Says what the contextual attribute Existing order is, under its name in the list of what a sort rule can sort by. The nodes of every type are counted together.',
  },
  protocolName: {
    id: 'protocolBuilder.contextualAttributes.protocolNameDescription',
    defaultMessage: 'The name of the protocol.',
    description:
      'Says what the contextual attribute Protocol name is, under its name in lists of attributes and functions.',
  },
  interviewLanguage: {
    id: 'protocolBuilder.contextualAttributes.interviewLanguageDescription',
    defaultMessage:
      'The language that the interview is shown in. It can change during the interview.',
    description:
      'Says what the contextual attribute Interview language is, under its name in lists of attributes and functions. The participant can choose another language during the interview.',
  },
  interviewId: {
    id: 'protocolBuilder.contextualAttributes.interviewIdDescription',
    defaultMessage: 'The ID that identifies the interview.',
    description:
      'Says what the contextual attribute Interview ID is, under its name in lists of attributes and functions.',
  },
  today: {
    id: 'protocolBuilder.contextualAttributes.todayDescription',
    defaultMessage: 'The date on which the interview takes place.',
    description:
      'Says what the contextual attribute Today’s date is, under its name in lists of attributes and functions.',
  },
}) satisfies Record<ContextualAttribute, unknown>;

const refusalMessages = defineMessages({
  typeIsKnownInRules: {
    id: 'protocolBuilder.contextualAttributes.typeIsKnownInRules',
    defaultMessage:
      'Each rule about a node already chooses the node type that it is about.',
    description:
      'Shown under the contextual attribute Node type, which cannot be chosen, in the list of attributes of a rule in a filter. A rule about a node starts with the choice of a node type, such as Person, so a rule never has to compare it.',
  },
  typeIsKnownInDefinitions: {
    id: 'protocolBuilder.contextualAttributes.typeIsKnownInDefinitions',
    defaultMessage: 'It is the same for every node of this node type.',
    description:
      'Shown under the contextual attribute Node type, which cannot be chosen, in a list of attributes for the Label or for a dynamic attribute of a node type. The Label and the dynamic attributes belong to one node type, so the value would never change.',
  },
  oneTypeInSort: {
    id: 'protocolBuilder.contextualAttributes.oneTypeInSort',
    defaultMessage:
      'All of the nodes that this rule sorts have the same node type.',
    description:
      'Shown under the contextual attribute Node type in the “Sort by” list of a sort rule, when it can no longer be used because the stage now shows only one node type.',
  },
  notRecorded: {
    id: 'protocolBuilder.contextualAttributes.notRecorded',
    defaultMessage:
      'It can change during the interview and is not saved with it, so an export could not work out the value.',
    description:
      'Shown under the contextual attribute Interview language, which cannot be chosen, in a list of attributes for the Label of a node type or for a dynamic attribute. An export is the file that contains the data of finished interviews. It works out the values of Labels and dynamic attributes again.',
  },
  notInDataFile: {
    id: 'protocolBuilder.contextualAttributes.notInDataFile',
    defaultMessage: 'A data file does not contain this value.',
    description:
      'Shown under a contextual attribute of a node that cannot be chosen, such as Node number, in the list of what the rows of a data file can be filtered or sorted by.',
  },
});

/** Why the node type cannot be used, by what cannot use it. */
const TYPE_IS_KNOWN = {
  rules: refusalMessages.typeIsKnownInRules,
  definitions: refusalMessages.typeIsKnownInDefinitions,
  sort: refusalMessages.oneTypeInSort,
} as const;

/** What a contextual attribute is: the line under its pill in a list. */
export const contextualAttributeDescription = (
  intl: IntlShape,
  attribute: ContextualAttribute,
): string => intl.formatMessage(descriptionMessages[attribute]);

/**
 * Why a contextual attribute that is listed in a place cannot be chosen there.
 * Undefined where it is not listed at all: it is about something that the
 * place is not about, or only a sort rule can use it.
 */
export const contextualRefusalReason = (
  intl: IntlShape,
  refusal: ContextualAttributeRefusal,
  place: keyof typeof TYPE_IS_KNOWN,
): string | undefined => {
  switch (refusal) {
    case 'typeIsKnown':
      return intl.formatMessage(TYPE_IS_KNOWN[place]);
    case 'notRecorded':
      return intl.formatMessage(refusalMessages.notRecorded);
    case 'notInDataFile':
      return intl.formatMessage(refusalMessages.notInDataFile);
    case 'sortOnly':
    case 'aboutNode':
    case 'sameForAll':
    default:
      return undefined;
  }
};

/**
 * A contextual attribute as an option of a list of attributes, whose value
 * there is `value`. `unavailableReason` says why it cannot be chosen, if it
 * cannot.
 */
export const contextualAttributeOption = (
  intl: IntlShape,
  attribute: ContextualAttribute,
  value: string,
  unavailableReason?: string,
): VariablePickerOption => ({
  value,
  label: contextualAttributeName(intl, attribute),
  type: contextualAttributeDefinition(attribute).type,
  contextual: true,
  description: contextualAttributeDescription(intl, attribute),
  ...(unavailableReason !== undefined && { unavailableReason }),
});
