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
      'Second line of the heading of the settings of a dynamic attribute, which open when the researcher selects its pill in a text editor. It says what the dynamic attribute belongs to. entity is node, edge or ego (the participant); type is the name of the node or edge type, such as “Person” or “Knows”.',
  },
  appliesEverywhere: {
    id: 'protocolBuilder.dynamicAttributePopover.appliesEverywhere',
    defaultMessage:
      'Changes apply everywhere that this dynamic attribute is used.',
    description:
      'Note in the settings of a dynamic attribute, which open when the researcher selects its pill in a text editor. The dynamic attribute belongs to the codebook, so a change appears in every string that shows it.',
  },
  labelTitle: {
    id: 'protocolBuilder.labelPopover.title',
    defaultMessage: 'Label of {type} nodes',
    description:
      'Heading of the settings of a node type’s label, which open when the researcher selects a label pill in a text editor. type is the name of the node type, such as “Person”.',
  },
  everyNode: {
    id: 'protocolBuilder.labelPopover.everyNode',
    defaultMessage:
      'This is the label of every {type} node. Changes apply everywhere that a {type} node is labeled: on the node, in lists of nodes, and in every stage.',
    description:
      'Note in the settings of a node type’s label, which open when the researcher selects a label pill in a text editor. type is the name of the node type, such as “Person”.',
  },
  labelPlaceholder: {
    id: 'protocolBuilder.labelSection.placeholder',
    defaultMessage:
      'Write the label, or insert attributes and logic from the toolbar…',
    description:
      'Placeholder in the empty editor of a node type’s label. The toolbar above the editor has an Attribute button, and an Insert button whose menu contains Logic.',
  },
});
