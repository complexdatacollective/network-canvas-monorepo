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
  configurePromptTitle: {
    id: 'protocolBuilder.networkCanvas.configurePromptTitle',
    defaultMessage: 'Configure prompt',
    description:
      "Heading of the first group in the prompt dialog of a Sociogram stage in Architect's stage editor. It contains the prompt text, the task and the switch that lets participants reposition nodes. Configure is a verb. A prompt is one task that the participant is set during the stage. Read by the researcher who designs the protocol.",
  },
  configurePromptDescription: {
    id: 'protocolBuilder.networkCanvas.configurePromptDescription',
    defaultMessage:
      'Set up what this prompt asks the participant to do, and how it behaves.',
    description:
      "Description of the Configure prompt group in the prompt dialog of a Sociogram stage in Architect's stage editor. Read by the researcher who designs the protocol.",
  },
  promptTextHint: {
    id: 'protocolBuilder.networkCanvas.promptTextHint',
    defaultMessage:
      'Provide instructions to the participant about how to complete this task.',
    description:
      "Guidance under the prompt text box in the prompt dialog of a Sociogram stage in Architect's stage editor. The participant reads the prompt text during the interview. Read by the researcher who designs the protocol.",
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
  promptSortTitle: {
    id: 'protocolBuilder.networkCanvas.promptSortTitle',
    defaultMessage: 'Sort unplaced nodes',
    description:
      "Heading, with a switch that opens and closes it, of the optional group in the prompt dialog of a Sociogram stage in Architect's stage editor that contains the rules deciding the order of the nodes that the participant has not placed yet. Sort is a verb. Read by the researcher who designs the protocol.",
  },
  promptSortDescription: {
    id: 'protocolBuilder.networkCanvas.promptSortDescription',
    defaultMessage: 'Configure the initial order of unplaced nodes.',
    description:
      'Description of the group inside the sociogram prompt dialog that decides the order of the nodes the participant has not placed yet.',
  },
  promptSortLabel: {
    id: 'protocolBuilder.networkCanvas.promptSortLabel',
    defaultMessage: 'Sort rules',
    description:
      'Label of the ordered list of rules deciding which unplaced node the participant is handed next. Each rule sorts by an attribute, a dynamic attribute, a contextual attribute such as Existing order or Node type, or a function.',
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
  taskLabel: {
    id: 'protocolBuilder.networkCanvas.taskLabel',
    defaultMessage: 'Task type',
    description:
      "Label of the control that chooses one of the three tasks a sociogram prompt can set: positioning nodes, nominating nodes, or connecting nodes. It appears in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskHint: {
    id: 'protocolBuilder.networkCanvas.taskHint',
    defaultMessage:
      'Choose the primary task for this prompt. This will determine how the participant can interact with the nodes that are shown.',
    description:
      "Guidance under the Task type control in the prompt dialog of a Sociogram stage in Architect's stage editor. Read by the researcher who designs the protocol.",
  },
  taskRequired: {
    id: 'protocolBuilder.networkCanvas.taskRequired',
    defaultMessage: 'Choose the task that this prompt sets.',
    description:
      "Refusal shown under the task control when the researcher saves a sociogram prompt without choosing a task. It appears in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskLayoutLabel: {
    id: 'protocolBuilder.networkCanvas.taskLayoutLabel',
    defaultMessage: 'Position nodes',
    description:
      "Name of the sociogram task in which the participant places nodes on the canvas and moves them. The sentence under it is taskLayoutDescription. It is an option of the task control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskLayoutDescription: {
    id: 'protocolBuilder.networkCanvas.taskLayoutDescription',
    defaultMessage:
      'Participants drag nodes onto the canvas and move them. Positions are stored in the layout of this stage.',
    description:
      "Says what the participant does in the positioning task. A layout is a named set of node positions in the codebook; the stage chooses one. It is the sentence under the Position nodes option of the task control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskNominateLabel: {
    id: 'protocolBuilder.networkCanvas.taskNominateLabel',
    defaultMessage: 'Nominate nodes',
    description:
      "Name of the sociogram task in which the participant taps a node to nominate it, which switches a Boolean attribute of the node between true and false. The sentence under it is taskNominateDescription. It is an option of the task control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskNominateDescription: {
    id: 'protocolBuilder.networkCanvas.taskNominateDescription',
    defaultMessage:
      'Participants tap a node to nominate it. Each tap switches a Boolean attribute between true and false.',
    description:
      "Says what the participant does in the nomination task. Boolean is the name of the kind of attribute that records a true or false answer, as the codebook editor names it. It is the sentence under the Nominate nodes option of the task control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskConnectLabel: {
    id: 'protocolBuilder.networkCanvas.taskConnectLabel',
    defaultMessage: 'Connect nodes',
    description:
      "Name of the sociogram task in which the participant taps two nodes to create an edge between them. The sentence under it is taskConnectDescription. It is an option of the task control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskConnectDescription: {
    id: 'protocolBuilder.networkCanvas.taskConnectDescription',
    defaultMessage:
      'Participants tap two nodes to create or remove an edge between them.',
    description:
      "Says what the participant does in the connecting task. An edge is a connection between two nodes. It is the sentence under the Connect nodes option of the task control in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskAllowPositioningLabel: {
    id: 'protocolBuilder.networkCanvas.taskAllowPositioningLabel',
    defaultMessage: 'Allow nodes to be repositioned',
    description:
      "Label of the switch shown under the Nominate nodes and Connect nodes tasks of a sociogram prompt. When it is on, the participant can also drag nodes to new positions during that task; when it is off, they can only tap nodes. It is on by default. It appears in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  taskAllowPositioningHint: {
    id: 'protocolBuilder.networkCanvas.taskAllowPositioningHint',
    defaultMessage:
      'With this enabled, participants can drag nodes to reposition them on this prompt.',
    description:
      "Guidance under the switch that lets the participant reposition nodes during a nomination or connection task of a sociogram prompt. It appears in the prompt dialog of a Sociogram stage in Architect's stage editor, and the researcher reads it.",
  },
  firstUseTitle: {
    id: 'protocolBuilder.networkCanvas.firstUseTitle',
    defaultMessage: 'Nodes are not placed before this task',
    description:
      "Title of the warning in the prompts section of a sociogram stage. It is shown when some of the node types of this stage are not placed in its layout by any earlier stage in the interview, the stage does not place nodes automatically, and its first prompt does not let participants position nodes. It appears in Architect's stage editor, and the researcher reads it.",
  },
  firstUseDescription: {
    id: 'protocolBuilder.networkCanvas.firstUseDescription',
    defaultMessage:
      'Some of the nodes that this stage shows are not placed in this layout by any earlier stage, and the first prompt of this stage does not let participants position nodes. Nodes that are not placed cannot be nominated or connected. Let participants position nodes during the first prompt, or choose Automatic mode under Layout.',
    description:
      'Text of the warning in the prompts section of a sociogram stage. A layout is a named set of node positions. To position nodes is to drag them onto the canvas and move them; a prompt allows it in the Position nodes task, or in another task when the switch "Allow nodes to be repositioned" is on. Automatic mode is a choice in the Layout section of the same stage, which places nodes without the participant. It appears in the prompts section of a Sociogram stage in Architect\'s stage editor, and the researcher reads it.',
  },
  promptCreateEdgeLabel: {
    id: 'protocolBuilder.networkCanvas.promptCreateEdgeLabel',
    defaultMessage: 'Edge type to create',
    description:
      "Label of the picker in the Edges group of a Sociogram prompt dialog in Architect's stage editor. It chooses the type of edge that is created when the participant taps two nodes during a Connect nodes task. Read by the researcher who designs the protocol.",
  },
  promptCreateEdgeHint: {
    id: 'protocolBuilder.networkCanvas.promptCreateEdgeHint',
    defaultMessage:
      'Select the type of edge that will be created on this prompt.',
    description:
      "Guidance under the Edge type to create picker in the prompt dialog of a Sociogram stage in Architect's stage editor. Read by the researcher who designs the protocol.",
  },
  promptCreateEdgeRequired: {
    id: 'protocolBuilder.networkCanvas.promptCreateEdgeRequired',
    defaultMessage: 'Choose the kind of connection this prompt creates.',
    description:
      'Refusal shown under the connection-type-created picker when the researcher saves a prompt that draws connections without saying which kind.',
  },
  promptEdgesTitle: {
    id: 'protocolBuilder.networkCanvas.promptEdgesTitle',
    defaultMessage: 'Edges',
    description:
      "Heading of the group in the prompt dialog of a Sociogram stage in Architect's stage editor that chooses which edges are shown during this prompt and which type of edge it creates. An edge is a connection between two nodes. Read by the researcher who designs the protocol.",
  },
  promptEdgesDescription: {
    id: 'protocolBuilder.networkCanvas.promptEdgesDescription',
    defaultMessage:
      'Configure how edges are displayed or created on this prompt.',
    description:
      "Description of the Edges group in the prompt dialog of a Sociogram stage in Architect's stage editor. Read by the researcher who designs the protocol.",
  },
  promptDisplayEdgesLabel: {
    id: 'protocolBuilder.networkCanvas.promptDisplayEdgesLabel',
    defaultMessage: 'Edges to display',
    description:
      "Label of the tick list in the Edges group of a Sociogram prompt dialog in Architect's stage editor. It chooses which edge types are drawn while this prompt is shown. Read by the researcher who designs the protocol.",
  },
  promptDisplayEdgesHint: {
    id: 'protocolBuilder.networkCanvas.promptDisplayEdgesHint',
    defaultMessage:
      'Select all edges that should be displayed on this prompt. Edge types that can be created here are always shown.',
    description:
      "Guidance under the Edges to display tick list in the prompt dialog of a Sociogram stage in Architect's stage editor. The type of edge that a Connect nodes task creates is always ticked and cannot be unticked. Read by the researcher who designs the protocol.",
  },
  promptCreatesLabel: {
    id: 'protocolBuilder.networkCanvas.promptCreatesLabel',
    defaultMessage: 'Creates',
    description:
      "Shown in the collapsed row of a prompt in the prompt list of a Sociogram stage in Architect's stage editor, before the pill of the edge type that the prompt creates when the participant taps two nodes. Creates is a verb, and its subject is the prompt. Read by the researcher who designs the protocol.",
  },
  promptDisplaysLabel: {
    id: 'protocolBuilder.networkCanvas.promptDisplaysLabel',
    defaultMessage: 'Displays',
    description:
      "Shown in the collapsed row of a prompt in the prompt list of a Sociogram stage in Architect's stage editor, before the pills of the edge types whose edges are drawn while the prompt is shown. Displays is a verb, and its subject is the prompt. Read by the researcher who designs the protocol.",
  },
  promptAlsoDisplaysLabel: {
    id: 'protocolBuilder.networkCanvas.promptAlsoDisplaysLabel',
    defaultMessage: 'Also displays',
    description:
      "Shown in the collapsed row of a prompt in the prompt list of a Sociogram stage in Architect's stage editor, after the edge type that the prompt creates and before the pills of the other edge types whose edges are drawn while the prompt is shown. Displays is a verb, and its subject is the prompt. Read by the researcher who designs the protocol.",
  },
  promptCreatesDescription: {
    id: 'protocolBuilder.networkCanvas.promptCreatesDescription',
    defaultMessage: 'Creates edges of type {edgeType}.',
    description:
      "Read by screen readers in the collapsed row of a prompt in the prompt list of a Sociogram stage in Architect's stage editor. edgeType is the name of the edge type that the prompt creates when the participant taps two nodes. The subject of the sentence is the prompt.",
  },
  promptDisplaysDescription: {
    id: 'protocolBuilder.networkCanvas.promptDisplaysDescription',
    defaultMessage:
      '{count, plural, one {Displays edges of type {edgeTypes}.} other {Displays edges of these types: {edgeTypes}.}}',
    description:
      "Read by screen readers in the collapsed row of a prompt in the prompt list of a Sociogram stage in Architect's stage editor. edgeTypes is the list of the names of the edge types whose edges are drawn while the prompt is shown, and count is the number of those edge types. The subject of the sentence is the prompt.",
  },
  promptAlsoDisplaysDescription: {
    id: 'protocolBuilder.networkCanvas.promptAlsoDisplaysDescription',
    defaultMessage:
      '{count, plural, one {Also displays edges of type {edgeTypes}.} other {Also displays edges of these types: {edgeTypes}.}}',
    description:
      "Read by screen readers in the collapsed row of a prompt in the prompt list of a Sociogram stage in Architect's stage editor, after the sentence that names the edge type that the prompt creates. edgeTypes is the list of the names of the other edge types whose edges are drawn while the prompt is shown, and count is the number of those edge types. The subject of the sentence is the prompt.",
  },
  promptEmptyPreview: {
    id: 'protocolBuilder.networkCanvas.promptEmptyPreview',
    defaultMessage: 'Empty prompt',
    description:
      'Stands in for a prompt’s text in the collapsed row of the sociogram prompt list while the researcher has not written any yet.',
  },
  promptNominationRequired: {
    id: 'protocolBuilder.networkCanvas.promptNominationRequired',
    defaultMessage: 'Turn on nomination for at least one node type.',
    description:
      "Error shown under the nomination settings of a Sociogram prompt in Architect's stage editor when the researcher saves a Nominate nodes prompt with nomination turned off for every node type. Read by the researcher who designs the protocol.",
  },
  nominationTitle: {
    id: 'protocolBuilder.networkCanvas.nominationTitle',
    defaultMessage: 'Nomination configuration',
    description:
      "Heading of the group in the prompt dialog of a Sociogram stage in Architect's stage editor that is shown for the Nominate nodes task. It chooses which node types participants can nominate, and the Boolean attribute that records the nomination for each type. Read by the researcher who designs the protocol.",
  },
  nominationDescription: {
    id: 'protocolBuilder.networkCanvas.nominationDescription',
    defaultMessage:
      'Participants nominate a node by tapping it, and tapping it again removes the nomination. If this stage shows several node types, you can turn on nomination for some types and leave it off for others.',
    description:
      "Description of the Nomination configuration group in the prompt dialog of a Sociogram stage in Architect's stage editor. Read by the researcher who designs the protocol.",
  },
  nominationLabel: {
    id: 'protocolBuilder.networkCanvas.nominationLabel',
    defaultMessage: 'Node types',
    description:
      "Label of the list of node types in the Nomination configuration group of a Sociogram prompt dialog in Architect's stage editor. Each node type has a switch that turns nomination on for it. Read by the researcher who designs the protocol.",
  },
  nominationHint: {
    id: 'protocolBuilder.networkCanvas.nominationHint',
    defaultMessage:
      'Turn on each node type that participants can nominate, and choose the Boolean attribute that records the nomination.',
    description:
      "Guidance under the list of node types in the Nomination configuration group of a Sociogram prompt dialog in Architect's stage editor. Boolean is the name of the kind of attribute that records a true or false answer. Read by the researcher who designs the protocol.",
  },
});
