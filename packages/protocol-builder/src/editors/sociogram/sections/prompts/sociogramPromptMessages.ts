import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * Everything one sociogram prompt says.
 *
 * One file rather than descriptors beside the markup, which is the rule
 * elsewhere in this package, because of the seam: four of these are handed to
 * the shared `PromptsSection` — a sociogram's prompts set TASKS performed on a
 * canvas, which does not read as the generic "question the participant
 * answers" with one word changed — and a sentence declared where it is
 * rendered would leave a translator reading half of one decision in two files.
 */
export const sociogramPromptMessages = defineMessages({
  sociogramPromptsDescription: {
    id: 'protocolBuilder.networkCanvas.sociogramPromptsDescription',
    defaultMessage: 'Create and reorder the prompts shown in this stage.',
    description:
      'Description of the prompts section on a sociogram stage. A stage is one step of an interview; a prompt is one task the participant is set inside it.',
  },
  sociogramPromptsWaitingDescription: {
    id: 'protocolBuilder.networkCanvas.sociogramPromptsWaitingDescription',
    defaultMessage:
      'Choose what this stage works with before writing its prompts.',
    description:
      'Shown in place of the sociogram prompts description while the researcher has not yet chosen which node or edge type the stage is about, so there is nothing for a prompt to be written against.',
  },
  sociogramPromptsFieldHint: {
    id: 'protocolBuilder.networkCanvas.sociogramPromptsFieldHint',
    defaultMessage: 'Add at least one prompt and drag prompts to reorder them.',
    description:
      'Guidance under the sociogram prompt list, addressed to the researcher building the stage.',
  },
  promptTextTitle: {
    id: 'protocolBuilder.networkCanvas.promptTextTitle',
    defaultMessage: 'Participant prompt',
    description:
      'Heading of the group inside the sociogram prompt dialog holding the words the participant reads. A prompt is one task the participant is set.',
  },
  promptTextSectionDescription: {
    id: 'protocolBuilder.networkCanvas.promptTextSectionDescription',
    defaultMessage:
      'Write the instruction or question participants see for this task.',
    description: 'Description of the participant-prompt group.',
  },
  promptTextLabel: {
    id: 'protocolBuilder.networkCanvas.promptTextLabel',
    defaultMessage: 'Prompt text',
    description:
      'Label of the box holding the words the participant reads for this task.',
  },
  promptTextPlaceholder: {
    id: 'protocolBuilder.networkCanvas.promptTextPlaceholder',
    defaultMessage: 'Enter your prompt...',
    description:
      'Placeholder shown in the empty prompt-text box. The trailing dots are an ellipsis written as three full stops.',
  },
  promptTextRequired: {
    id: 'protocolBuilder.networkCanvas.promptTextRequired',
    defaultMessage: 'Write the question this prompt asks.',
    description:
      'Refusal shown under the prompt-text box when the researcher saves a prompt with nothing written in it.',
  },
  promptPositionsTitle: {
    id: 'protocolBuilder.networkCanvas.promptPositionsTitle',
    defaultMessage: 'Unplaced nodes',
    description:
      'Heading of the group inside the sociogram prompt dialog deciding the order of the nodes the participant has not placed yet.',
  },
  promptPositionsDescription: {
    id: 'protocolBuilder.networkCanvas.promptPositionsDescription',
    defaultMessage: 'Configure the initial order of unplaced nodes.',
    description:
      'Description of the group inside the sociogram prompt dialog deciding the order of the nodes the participant has not placed yet.',
  },
  promptSortTitle: {
    id: 'protocolBuilder.networkCanvas.promptSortTitle',
    defaultMessage: 'Sort unplaced nodes',
    description:
      'Heading of the optional group inside the sociogram prompt dialog holding the rules that order the nodes the participant has not placed yet.',
  },
  promptSortDescription: {
    id: 'protocolBuilder.networkCanvas.promptSortDescription',
    defaultMessage:
      'Control the order of the stack participants use to position nodes.',
    description: 'Description of the sort-unplaced-nodes group.',
  },
  promptSortLabel: {
    id: 'protocolBuilder.networkCanvas.promptSortLabel',
    defaultMessage: 'Sort rules',
    description:
      'Label of the ordered list of rules deciding which unplaced node the participant is handed next. Each rule is one attribute and a direction.',
  },
  promptSortAddLabel: {
    id: 'protocolBuilder.networkCanvas.promptSortAddLabel',
    defaultMessage: 'Add new sort rule',
    description:
      'Button that adds one more sort rule. Whole rather than a generic "Add", because a stage editor shows several lists at once and they would otherwise be indistinguishable to anyone navigating by a list of buttons.',
  },
  promptSortEmptyState: {
    id: 'protocolBuilder.networkCanvas.promptSortEmptyState',
    defaultMessage:
      'No rules yet, so nodes are handed over in the order they were added.',
    description:
      'Shown in place of the sort-rules list while the prompt sorts by nothing in particular, saying what happens instead.',
  },
  tapActionTitle: {
    id: 'protocolBuilder.networkCanvas.tapActionTitle',
    defaultMessage: 'Tapping nodes',
    description:
      "Heading of the group inside the sociogram prompt dialog that chooses what happens when the participant taps a node while this prompt is shown. Participants can always drag nodes to position them, whatever is chosen here. It appears in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionDescription: {
    id: 'protocolBuilder.networkCanvas.tapActionDescription',
    defaultMessage:
      'Participants can always drag nodes to position them. Tapping a node can also highlight it or connect it to another node.',
    description:
      "Description of the tapping-nodes group in the sociogram prompt dialog. To highlight a node is to mark it by setting a true-or-false attribute; to connect two nodes is to create an edge between them. It appears in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionLabel: {
    id: 'protocolBuilder.networkCanvas.tapActionLabel',
    defaultMessage: 'What tapping a node does',
    description:
      "Label of the control that chooses what happens when the participant taps a node during a sociogram prompt: nothing, highlighting the node, or connecting it to another node. It appears in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionNoneLabel: {
    id: 'protocolBuilder.networkCanvas.tapActionNoneLabel',
    defaultMessage: 'Nothing',
    description:
      "Name of the choice in which tapping a node does nothing, so the participant only drags nodes to position them. The sentence under it is tapActionNoneDescription. It is the first option of the tapping-nodes control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionNoneDescription: {
    id: 'protocolBuilder.networkCanvas.tapActionNoneDescription',
    defaultMessage: 'Participants only position nodes.',
    description:
      "Says what the participant does when tapping a node does nothing: they only drag nodes to position them on the canvas. It is the sentence under the Nothing option of the tapping-nodes control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionHighlightLabel: {
    id: 'protocolBuilder.networkCanvas.tapActionHighlightLabel',
    defaultMessage: 'Highlight nodes',
    description:
      "Name of the choice in which tapping a node turns a true-or-false attribute on and off. The sentence under it is tapActionHighlightDescription. It is an option of the tapping-nodes control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionHighlightDescription: {
    id: 'protocolBuilder.networkCanvas.tapActionHighlightDescription',
    defaultMessage:
      'Participants tap a node to set a Boolean attribute to true or false.',
    description:
      "Says what tapping a node does when the prompt highlights nodes. Boolean is the name of the kind of attribute that records a true or false answer, as the codebook editor names it. It is the sentence under the Highlight nodes option of the tapping-nodes control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionConnectLabel: {
    id: 'protocolBuilder.networkCanvas.tapActionConnectLabel',
    defaultMessage: 'Connect nodes',
    description:
      "Name of the choice in which the participant taps two nodes to create an edge between them. The sentence under it is tapActionConnectDescription. It is an option of the tapping-nodes control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  tapActionConnectDescription: {
    id: 'protocolBuilder.networkCanvas.tapActionConnectDescription',
    defaultMessage:
      'Participants tap two nodes to create or remove an edge between them.',
    description:
      "Says what tapping nodes does when the prompt connects nodes. An edge is a connection between two nodes. It is the sentence under the Connect nodes option of the tapping-nodes control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  promptCreateEdgeLabel: {
    id: 'protocolBuilder.networkCanvas.promptCreateEdgeLabel',
    defaultMessage: 'Created edge type',
    description:
      'Label of the picker naming which kind of relationship tapping two nodes draws.',
  },
  promptCreateEdgeRequired: {
    id: 'protocolBuilder.networkCanvas.promptCreateEdgeRequired',
    defaultMessage: 'Choose the kind of connection this prompt creates.',
    description:
      'Refusal shown under the connection-type-created picker when the researcher saves a prompt that draws connections without saying which kind.',
  },
  promptHighlightLabel: {
    id: 'protocolBuilder.networkCanvas.promptHighlightLabel',
    defaultMessage: 'Boolean attribute',
    description:
      'Label of the picker naming which true-or-false codebook attribute tapping a node turns on and off.',
  },
  promptHighlightHint: {
    id: 'protocolBuilder.networkCanvas.promptHighlightHint',
    defaultMessage:
      'Select the attribute toggled when a participant taps a node.',
    description: 'Guidance under the attribute-marked picker.',
  },
  promptHighlightEmpty: {
    id: 'protocolBuilder.networkCanvas.promptHighlightEmpty',
    defaultMessage:
      'This type has no Boolean attributes yet. Create one to record which nodes the participant marks.',
    description:
      'Shown under the attribute-marked picker when the node type that this stage is about has no attributes at all in the codebook. "This type" is that node type. Boolean is the name of the kind of attribute that records a true or false answer, as the codebook editor names it.',
  },
  promptHighlightRequired: {
    id: 'protocolBuilder.networkCanvas.promptHighlightRequired',
    defaultMessage: 'Choose the attribute tapping a node turns on and off.',
    description:
      'Refusal shown under the attribute-marked picker when the researcher saves a prompt that marks nodes without saying which attribute it marks.',
  },
  promptCreateHighlightLabel: {
    id: 'protocolBuilder.networkCanvas.promptCreateHighlightLabel',
    defaultMessage: 'Create a new Boolean attribute',
    description:
      'Button beside the attribute-marked picker that adds a boolean attribute to the codebook without leaving the stage. Also the title of the dialog it opens.',
  },
  promptEdgesTitle: {
    id: 'protocolBuilder.networkCanvas.promptEdgesTitle',
    defaultMessage: 'Displayed edges',
    description:
      'Heading of the group inside the sociogram prompt dialog deciding which kinds of relationship are drawn while this prompt is on screen.',
  },
  promptEdgesDescription: {
    id: 'protocolBuilder.networkCanvas.promptEdgesDescription',
    defaultMessage: 'Choose the edge types shown on this prompt.',
    description: 'Description of the connections-shown group.',
  },
  promptCreatedEdgeAlwaysShown: {
    id: 'protocolBuilder.networkCanvas.promptCreatedEdgeAlwaysShown',
    defaultMessage:
      'The kind of connection this prompt creates is always shown, so it cannot be unticked.',
    description:
      'Notice above the connection-types tick list explaining why one entry is ticked and cannot be changed: drawing a connection the participant cannot see is not something a researcher can have meant.',
  },
  promptDisplayEdgesLabel: {
    id: 'protocolBuilder.networkCanvas.promptDisplayEdgesLabel',
    defaultMessage: 'Edge types',
    description:
      'Label of the tick list choosing which edge types are drawn while one sociogram prompt is on screen.',
  },
  promptEmptyPreview: {
    id: 'protocolBuilder.networkCanvas.promptEmptyPreview',
    defaultMessage: 'Empty prompt',
    description:
      'Stands in for a prompt’s text in the collapsed row of the sociogram prompt list while the researcher has not written any yet.',
  },
  promptHighlightLabelForType: {
    id: 'protocolBuilder.networkCanvas.promptHighlightLabelForType',
    defaultMessage: 'Boolean attribute for {nodeType}',
    description:
      'Label of one of the pickers in the sociogram prompt dialog, read by the researcher designing a stage that shows several kinds of network member, naming which true-or-false attribute tapping a node of one kind turns on and off. {nodeType} is the name the researcher gave that kind, such as "Person" or "Place".',
  },
  promptHighlightHintSeveral: {
    id: 'protocolBuilder.networkCanvas.promptHighlightHintSeveral',
    defaultMessage:
      'Select the attribute that is turned on and off when a participant taps a node of this type. Leave it empty if nodes of this type should not be highlighted during this prompt.',
    description:
      'Guidance under each attribute picker in the sociogram prompt dialog, read by the researcher designing a stage that shows several kinds of network member. Nodes of a kind with no attribute chosen cannot be tapped during this prompt.',
  },
  promptHighlightClearForType: {
    id: 'protocolBuilder.networkCanvas.promptHighlightClearForType',
    defaultMessage: 'Do not highlight nodes of type {nodeType}',
    description:
      'Button under one of the attribute pickers in the sociogram prompt dialog, read by the researcher designing a stage that shows several kinds of network member. It empties the picker, so that participants cannot tap nodes of that kind during this prompt. {nodeType} is the name the researcher gave that kind, such as "Person" or "Place".',
  },
  promptHighlightRequiredSeveral: {
    id: 'protocolBuilder.networkCanvas.promptHighlightRequiredSeveral',
    defaultMessage:
      'For at least one node type, choose the attribute that is turned on and off when a participant taps a node.',
    description:
      'Refusal shown under the first attribute picker of a sociogram prompt on a stage that shows several kinds of network member, when the researcher saves a prompt that marks nodes without choosing an attribute for any kind.',
  },
  promptSortTitleForType: {
    id: 'protocolBuilder.networkCanvas.promptSortTitleForType',
    defaultMessage: 'Sort unplaced nodes of type {nodeType}',
    description:
      'Heading of one optional group inside the sociogram prompt dialog, read by the researcher designing a stage that shows several kinds of network member, holding the rules that order the unplaced nodes of one kind. {nodeType} is the name the researcher gave that kind, such as "Person" or "Place".',
  },
  promptNodeTypeOrderLabel: {
    id: 'protocolBuilder.networkCanvas.promptNodeTypeOrderLabel',
    defaultMessage: 'Order of node types',
    description:
      'Label of the reorderable list in the sociogram prompt dialog, read by the researcher designing a stage that shows several kinds of network member. The participant is handed the unplaced nodes of the first kind in the list first, then those of the next kind.',
  },
  promptNodeTypeOrderHint: {
    id: 'protocolBuilder.networkCanvas.promptNodeTypeOrderHint',
    defaultMessage:
      'Unplaced nodes are listed by type in this order, and each type is sorted by its own rules.',
    description:
      'Guidance under the reorderable list of kinds of network member in the sociogram prompt dialog, read by the researcher designing a stage that shows several kinds of network member.',
  },
});
