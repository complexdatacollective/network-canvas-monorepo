import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * What the popovers that a dynamic attribute's or a node type's Label pill
 * opens say about what they edit: the stage editor's (`DynamicAttributePopover`,
 * `LabelPopover`) and the translation table's (`WordingPopover`).
 */
export const definitionPopoverMessages = defineMessages({
  dynamicAttributeOf: {
    id: 'protocolBuilder.dynamicAttributePopover.of',
    defaultMessage:
      '{entity, select, node {Dynamic attribute of {type} nodes} edge {Dynamic attribute of {type} edges} other {Dynamic attribute of the participant}}',
    description:
      'Second line of the heading of the settings of a dynamic attribute that its pill in text opens, saying what it belongs to. entity is node, edge or ego (the participant); type is the name of the node or edge type, such as “Person” or “Knows”.',
  },
  appliesEverywhere: {
    id: 'protocolBuilder.dynamicAttributePopover.appliesEverywhere',
    defaultMessage:
      'Changes apply everywhere that this dynamic attribute is used.',
    description:
      'Note in the settings of a dynamic attribute that its pill in text opens: the dynamic attribute belongs to the codebook, so a change shows in every text that shows it.',
  },
  labelTitle: {
    id: 'protocolBuilder.labelPopover.title',
    defaultMessage: 'Label of {type} nodes',
    description:
      'Heading of the settings of a node type’s label, opened from a Label pill in the text of a stage. type is the name of the node type, such as “Person”.',
  },
  everyNode: {
    id: 'protocolBuilder.labelPopover.everyNode',
    defaultMessage:
      'This is the label of every {type} node. Changes apply everywhere that a {type} node is labeled: on the node, in lists of nodes, and in every stage.',
    description:
      'Note in the settings of a node type’s label, opened from a Label pill in the text of a stage. type is the name of the node type, such as “Person”.',
  },
});
