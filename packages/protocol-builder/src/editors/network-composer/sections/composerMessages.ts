import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * What a network composer says about the canvas it hands the participant.
 *
 * One file for the interface rather than one beside each section, because the
 * two sections describe halves of a single decision — what the participant may
 * put on the canvas, and what they may draw between the things they put there
 * — and a translator needs both accounts in front of them at once.
 */
export const composerMessages = defineMessages({
  nodesTitle: {
    id: 'protocolBuilder.networkCanvas.composerNodeTitle',
    defaultMessage: 'Node configuration',
    description:
      'Heading of the section deciding which kinds of member a participant can add to the network on a composer canvas, and what is asked about each. Also names the section in the editor outline and to assistive technology.',
  },
  nodesDescription: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntriesDescription',
    defaultMessage:
      'Choose the types of node that participants can add, the words on the button that adds each one, and the attributes that are collected for each.',
    description:
      'Description of the node section of a network composer. A node is one member of the network the participant is building. Each type of node has its own add button on the canvas.',
  },
  nodeEntriesSectionTitle: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntriesTitle',
    defaultMessage: 'Node types',
    description:
      'Heading of the list of node types that a participant can add on a network composer canvas. Also names the group to assistive technology.',
  },
  nodeEntriesSectionDescription: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntriesListDescription',
    defaultMessage:
      'Each node type gets its own add button on the canvas, in the order of this list.',
    description:
      'Description under the list of node types that a participant can add on a network composer canvas.',
  },
  nodeEntriesLabel: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntriesLabel',
    defaultMessage: 'Node types that participants can add',
    description:
      'Label of the list of node types that a participant can add on a network composer canvas.',
  },
  nodeEntriesAddLabel: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntriesAddLabel',
    defaultMessage: 'Add a node type',
    description:
      'Button that adds a node type to the list of node types that a participant can add on a network composer canvas.',
  },
  nodeEntriesEmptyState: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntriesEmptyState',
    defaultMessage:
      'No node types yet. Add the first type of node that participants can add.',
    description:
      'Shown in place of the list of node types on a network composer while it contains none.',
  },
  nodeEntryNoun: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryNoun',
    defaultMessage: 'node type',
    description:
      'What one row of the list of node types on a network composer is called, in lowercase, inside messages such as "Delete this node type?".',
  },
  nodeEntryAddTitle: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryAddTitle',
    defaultMessage: 'Add a node type',
    description:
      'Title of the dialog that adds a node type that a participant can add on a network composer canvas.',
  },
  nodeEntryEditTitle: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryEditTitle',
    defaultMessage: 'Edit node type',
    description:
      'Title of the dialog that edits one node type that a participant can add on a network composer canvas.',
  },
  nodeEntryButtonTitle: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryButtonTitle',
    defaultMessage: 'Add button',
    description:
      'Heading of the group in the dialog for one node type of a Network Composer stage. The group says which type of node the button on the canvas adds, and the words on that button.',
  },
  nodeEntryButtonDescription: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryButtonDescription',
    defaultMessage:
      'Choose the type of node that the button adds, and the words on the button.',
    description:
      'Description of the group in the dialog for one node type of a Network Composer stage. The button is on the canvas, and the participant uses it to add a node.',
  },
  nodeEntryTypeLabel: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryTypeLabel',
    defaultMessage: 'Node type',
    description:
      'Label of the control choosing which codebook node type one add button on a network composer creates.',
  },
  nodeEntryTypeHint: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryTypeHint',
    defaultMessage:
      'A node type that already has an add button on this stage cannot be chosen.',
    description:
      'Guidance under the control choosing the node type of one add button on a network composer.',
  },
  nodeEntryTypeInUse: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryTypeInUse',
    defaultMessage: 'This stage already has an add button for this node type.',
    description:
      'Shown in the popup over a faded node type in the dialog that edits one node type that a participant can add on a network composer, because another row of the list already adds that node type.',
  },
  nodeEntryTypeRequired: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryTypeRequired',
    defaultMessage: 'Choose a node type.',
    description:
      'Error shown when a node type row of a network composer is saved without a node type.',
  },
  nodeEntryLabelLabel: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryLabelLabel',
    defaultMessage: 'Button label',
    description:
      'Label of the field for the words that participants read on the add button of one node type on a network composer.',
  },
  nodeEntryLabelHint: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryLabelHint',
    defaultMessage:
      'Participants read these words on the add button. If you leave this empty, the name of the node type is used.',
    description:
      'Guidance under the field for the words on the add button of one node type on a network composer.',
  },
  duplicateNodeEntryRefusal: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryDuplicate',
    defaultMessage: 'This stage already has an add button for this node type.',
    description:
      'Error shown when a node type row of a network composer names a node type that another row already names.',
  },
  nodeEntryRetypeRefusal: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryRetypeRefused',
    defaultMessage:
      'This node type cannot be changed, because no pair of the node types on this stage could then be joined by these connection types: {connections}. Remove those connection types first.',
    description:
      'Error shown when changing the node type of one row of a network composer would leave connection types that no pair of the stage’s node types may be joined by. connections is a list of connection type names.',
  },
  nodeEntryUnnamedPreview: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryUnnamedPreview',
    defaultMessage: 'No node type chosen',
    description:
      'How a row of the list of node types on a network composer reads before a node type has been chosen for it.',
  },
  nodeEntryMissingType: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryMissingType',
    defaultMessage:
      '{nodeTypeId} — this node type is no longer in the codebook',
    description:
      'How a row of the list of node types on a network composer reads when the node type it names has been deleted from the codebook. nodeTypeId is the stored identifier of that node type.',
  },
  nodeEntryRemovalRefusedTitle: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryRemovalRefusedTitle',
    defaultMessage: 'This node type cannot be removed',
    description:
      'Title of the dialog shown in the network composer stage editor when a researcher deletes a node type that a connection type on the stage still needs.',
  },
  nodeEntryRemovalRefusedDescription: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryRemovalRefusedDescription',
    defaultMessage:
      'No pair of the node types left on this stage could be joined by these connection types: {connections}. Remove those connection types first.',
    description:
      'Body of the dialog shown in the network composer stage editor when a researcher deletes a node type that a connection type on the stage still needs. connections is a list of connection type names.',
  },
  quickAddValidationTitle: {
    id: 'protocolBuilder.networkCanvas.composerQuickAddValidationTitle',
    defaultMessage: 'Validation for {typeName}',
    description:
      'Title of the section, under the quick-add attribute of one node type on a network composer stage editor, that sets the rules its answers must follow. Shown to researchers when the stage has more than one node type. typeName is the name of the node type.',
  },
  connectionsWithoutPairWarning: {
    id: 'protocolBuilder.networkCanvas.composerConnectionsWithoutPair',
    defaultMessage:
      'No pair of the node types on this stage can be joined by these connection types: {connections}. Add a node type that they can join, or remove them.',
    description:
      'Warning shown on a network composer when some of its connection types cannot join any pair of the stage’s node types. connections is a list of connection type names.',
  },
  nodeEntryDetailsTitle: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntryDetailsTitle',
    defaultMessage: 'Adding nodes of type {typeName}',
    description:
      'Heading of the group of settings for adding nodes of one node type on a network composer: the attribute filled in when a node is added, and the attributes collected about it. typeName is the researcher-facing name of that node type.',
  },
  nodeEntriesQuickAddProblem: {
    id: 'protocolBuilder.networkCanvas.composerNodeEntriesQuickAddProblem',
    defaultMessage:
      'Fix the quick-add attribute of each node type before saving this stage.',
    description:
      'Error on the list of node types of a network composer while the quick-add attribute of one of them is missing or cannot be used. The problem itself is shown under that node type’s quick-add attribute picker.',
  },
  quickAddRequired: {
    id: 'protocolBuilder.networkCanvas.composerQuickAddRequired',
    defaultMessage: 'Choose the attribute that the quick-add field fills in.',
    description:
      'Error shown under the quick-add attribute picker of one node type on a network composer while no attribute is chosen.',
  },
  nodeFormLabel: {
    id: 'protocolBuilder.networkCanvas.composerNodeFormLabel',
    defaultMessage: 'Editable attributes of {typeName} nodes',
    description:
      'Label of the list of questions asked about a selected node of one node type on a network composer. typeName is the researcher-facing name of that node type.',
  },
  quickAddSectionDescription: {
    id: 'protocolBuilder.networkCanvas.quickAddSectionDescription',
    defaultMessage:
      'The attribute populated by the inline quick-add field when a node is added from the toolbar — typically a name or label.',
    description:
      'Description of the quick-add sub-section of a network composer. The quick-add field is the box the participant types into on the canvas toolbar to add a member to the network.',
  },
  quickAddLabel: {
    id: 'protocolBuilder.networkCanvas.quickAddLabel',
    defaultMessage: 'Create or select an attribute for the quick-add form',
    description:
      'Label of the control choosing which codebook attribute the participant fills in as they add a member to the network — usually a name.',
  },
  quickAddEmpty: {
    id: 'protocolBuilder.networkCanvas.quickAddEmpty',
    defaultMessage:
      'This type has no Text attributes yet. Create one to store what is typed in the quick-add box.',
    description:
      'Shown under the quick-add attribute control when the node type that this stage builds has no attributes at all in the codebook. Text is the name of the kind of attribute that records typed text, as the codebook editor names it.',
  },
  quickAddCreateLabel: {
    id: 'protocolBuilder.networkCanvas.createQuickAddLabel',
    defaultMessage: 'Create a new attribute to fill in',
    description:
      'Button that creates a text attribute in the codebook and uses it as the one filled in when a node is added.',
  },
  layoutTitle: {
    id: 'protocolBuilder.networkCanvas.composerLayoutTitle',
    defaultMessage: 'Canvas layout',
    description:
      'Heading of the section of a network composer deciding where node positions are stored, whether the automatic layout runs when the stage opens, and how nodes are grouped. Also names the section in the editor outline and to assistive technology.',
  },
  layoutDescription: {
    id: 'protocolBuilder.networkCanvas.composerLayoutDescription',
    defaultMessage:
      'Choose where node positions are stored, whether the automatic layout is on when the stage opens, and how nodes are grouped.',
    description:
      'Description of the canvas layout section of a network composer.',
  },
  hullNeedsOneNodeType: {
    id: 'protocolBuilder.networkCanvas.composerHullNeedsOneNodeType',
    defaultMessage:
      'Groups are available only when participants add one type of node on this stage.',
    description:
      'Shown in place of the grouping attribute picker of a network composer while the stage has no node type or more than one.',
  },
  nodePositionsSectionTitle: {
    id: 'protocolBuilder.networkCanvas.nodePositionsSectionTitle',
    defaultMessage: 'Node positions',
    description:
      'Heading of the sub-section of a network composer holding the attribute that stores where each member of the network sits on the canvas. Also names the group to assistive technology.',
  },
  nodePositionsSectionDescription: {
    id: 'protocolBuilder.networkCanvas.nodePositionsSectionDescription',
    defaultMessage:
      "Stores each node's position on the canvas in a layout. Choosing the same layout in other stages keeps positions as the participant moves between tasks.",
    description:
      'Description of the node-positions sub-section of a network composer. A layout is a named set of positions in the codebook. A stage is one step of an interview, so choosing one layout in several stages carries the participant’s placements from one step to the next.',
  },
  layoutLabel: {
    id: 'protocolBuilder.networkCanvas.composerLayoutLabel',
    defaultMessage: 'Layout',
    description:
      'Label of the control choosing the layout of the codebook that stores where each node sits on a composer canvas. A layout is a named set of positions.',
  },
  automaticLayoutSectionTitle: {
    id: 'protocolBuilder.networkCanvas.automaticLayoutSectionTitle',
    defaultMessage: 'Automatic layout',
    description:
      'Heading of the sub-section of a network composer deciding whether the canvas arranges members of the network by itself when the stage opens. Also names the group to assistive technology.',
  },
  automaticLayoutSectionDescription: {
    id: 'protocolBuilder.networkCanvas.automaticLayoutSectionDescription',
    defaultMessage:
      'When on, nodes are arranged by a force-directed layout. Participants can toggle this during the interview; this sets the starting state.',
    description:
      'Description of the automatic-layout sub-section of a network composer. A force-directed layout is a simulation that spreads members of the network out on the canvas.',
  },
  automaticLayoutToggleLabel: {
    id: 'protocolBuilder.networkCanvas.automaticLayoutToggleLabel',
    defaultMessage: 'Start with automatic layout switched on',
    description:
      'Label of the switch deciding whether a network composer opens with its automatic layout running. The participant can switch it the other way during the interview.',
  },
  groupHullsSectionTitle: {
    id: 'protocolBuilder.networkCanvas.groupHullsSectionTitle',
    defaultMessage: 'Group hulls',
    description:
      'Heading of the sub-section of a network composer holding the attribute the participant groups members of the network by. Also names the group to assistive technology.',
  },
  groupHullsSectionDescription: {
    id: 'protocolBuilder.networkCanvas.groupHullsSectionDescription',
    defaultMessage:
      'Draw shaded outlines around groups of nodes that share a value of a categorical attribute. Choose (or create) the attribute whose values participants can group nodes into — by tapping nodes with the Groups tool, or by lasso-selecting several at once.',
    description:
      'Description of the group-hulls sub-section of a network composer. The Groups tool and the lasso are the two ways the participant puts members of the network into a group on the canvas.',
  },
  groupHullsUnavailableDescription: {
    id: 'protocolBuilder.networkCanvas.groupHullsUnavailableDescription',
    defaultMessage:
      'Draw shaded outlines around groups of nodes that share a value of a categorical attribute.',
    description:
      'Researcher-facing description of the group-hulls sub-section of a network composer stage editor in Architect, shown in place of the full description when participants can add more than one type of node on the stage. Groups are then not available, so the sentence that asks the researcher to choose the grouping attribute is left out.',
  },
  hullLabel: {
    id: 'protocolBuilder.networkCanvas.hullLabel',
    defaultMessage: 'Create or select a categorical attribute for grouping',
    description:
      'Label of the control choosing which codebook attribute the participant groups nodes by on a composer canvas.',
  },
  hullEmpty: {
    id: 'protocolBuilder.networkCanvas.hullEmpty',
    defaultMessage:
      'This type has no attributes with a fixed set of values, so there is nothing to group nodes by.',
    description:
      'Shown under the grouping-attribute control when the node type that this stage builds has no attributes at all in the codebook.',
  },
  hullCreateLabel: {
    id: 'protocolBuilder.networkCanvas.createHullLabel',
    defaultMessage: 'Create a new grouping attribute',
    description:
      'Button that creates an attribute with a fixed set of values in the codebook and groups nodes by it.',
  },
  nodeFormHint: {
    id: 'protocolBuilder.networkCanvas.nodeFormFieldsHint',
    defaultMessage:
      'The participant answers these in the panel that opens when they select a node. Drag to reorder them.',
    description:
      'Guidance under the list of questions asked about each node of a network composer.',
  },
  nodeFormAddLabel: {
    id: 'protocolBuilder.networkCanvas.nodeFormAddLabel',
    defaultMessage: 'Create new node attribute',
    description:
      'Button that adds a question to the form a network composer shows for a selected node.',
  },
  nodeFormEmptyState: {
    id: 'protocolBuilder.networkCanvas.nodeFormEmptyState',
    defaultMessage:
      'No node attributes yet. Create one to ask the participant something about each node.',
    description:
      'Shown in place of the list of questions about each node while it holds none.',
  },
  connectionsTitle: {
    id: 'protocolBuilder.networkCanvas.composerEdgeTitle',
    defaultMessage: 'Edge configuration',
    description:
      'Heading of the section deciding which kinds of connection a participant may draw between nodes on a composer canvas. Also names the section in the editor outline and to assistive technology.',
  },
  connectionsDescription: {
    id: 'protocolBuilder.networkCanvas.composerEdgeDescription',
    defaultMessage:
      'Define the connection types participants can draw and the attributes collected for each type.',
    description:
      'Description of the connections section of a network composer. A connection is a relationship between two members of the network.',
  },
  connectionTypesSectionTitle: {
    id: 'protocolBuilder.networkCanvas.connectionTypesSectionTitle',
    defaultMessage: 'Connection types',
    description:
      'Heading of the sub-section of a network composer holding the kinds of connection the participant may draw. Also names the group to assistive technology.',
  },
  connectionTypesSectionDescription: {
    id: 'protocolBuilder.networkCanvas.connectionTypesSectionDescription',
    defaultMessage:
      'Select the edge types participants can create on the canvas. Each selected type gets its own set of editable attributes below.',
    description:
      'Description of the connection-types sub-section of a network composer. The editable attributes for each chosen kind are asked for in the sections below this one.',
  },
  connectionsLabel: {
    id: 'protocolBuilder.networkCanvas.composerEdgeFieldLabel',
    defaultMessage: 'Edge types',
    description:
      'Label of the list holding the kinds of connection a network composer lets the participant draw.',
  },
  connectionsAddLabel: {
    id: 'protocolBuilder.networkCanvas.composerEdgeAddLabel',
    defaultMessage: 'Add a connection type',
    description:
      'Button that adds a kind of connection to those a network composer lets the participant draw.',
  },
  connectionsEmptyState: {
    id: 'protocolBuilder.networkCanvas.composerEdgeEmpty',
    defaultMessage:
      'The participant cannot draw connections on this canvas yet. Add a connection type to let them.',
    description:
      'Shown in place of the list of connection types while a network composer allows none.',
  },
  connectionNoun: {
    id: 'protocolBuilder.networkCanvas.composerEdgeNoun',
    defaultMessage: 'connection type',
    description:
      'What one row of a network composer’s connection list is called, used in the accessible names of its edit, delete and reorder controls and in the confirmation that deletes it.',
  },
  connectionAddTitle: {
    id: 'protocolBuilder.networkCanvas.composerEdgeAddTitle',
    defaultMessage: 'Add a connection type',
    description:
      'Title of the dialog a researcher fills in to let a network composer draw a NEW kind of connection.',
  },
  connectionEditTitle: {
    id: 'protocolBuilder.networkCanvas.composerEdgeEditTitle',
    defaultMessage: 'Edit connection type',
    description:
      'Title of the dialog a researcher fills in when changing a kind of connection a network composer already draws.',
  },
  connectionTypeLabel: {
    id: 'protocolBuilder.networkCanvas.composerEdgeTypeLabel',
    defaultMessage: 'Connection type',
    description:
      'Label of the control choosing which kind of connection one row of a network composer’s connection list stands for.',
  },
  connectionTypeHint: {
    id: 'protocolBuilder.networkCanvas.composerEdgeTypeHint',
    defaultMessage:
      'The kind of connection the participant draws. Its name and color come from the codebook.',
    description:
      'Guidance under the connection-type control of a network composer. The codebook is where a protocol defines the kinds of connection its network holds.',
  },
  connectionLabelLabel: {
    id: 'protocolBuilder.networkCanvas.composerEdgeLabelLabel',
    defaultMessage: 'Label',
    description:
      'Label of the text box holding the words participants see for one kind of connection on a network composer.',
  },
  connectionLabelHint: {
    id: 'protocolBuilder.networkCanvas.composerEdgeLabelHint',
    defaultMessage:
      'What participants see for this kind of connection, in the toolbar and above its questions. Left empty, the edge type name is used.',
    description:
      'Guidance under the connection label box of a network composer. The edge type name is the researcher’s own name for the kind of connection, from the codebook.',
  },
  connectionTypeRequired: {
    id: 'protocolBuilder.networkCanvas.composerEdgeTypeRequired',
    defaultMessage: 'Choose the kind of connection this draws.',
    description:
      'Refusal shown when a row of a network composer’s connection list is saved without naming a connection type.',
  },
  duplicateConnectionRefusal: {
    id: 'protocolBuilder.networkCanvas.composerEdgeDuplicateRefusal',
    defaultMessage:
      'This canvas already draws this kind of connection. Edit the existing one instead.',
    description:
      'Refusal shown when two rows of a network composer’s connection list would name the same kind of connection.',
  },
  connectionQuestionsDropped: {
    id: 'protocolBuilder.networkCanvas.composerEdgeQuestionsDropped',
    defaultMessage:
      '{questionCount, plural, one {Pointing this connection at another kind removed the question it asked: it recorded an attribute the new kind does not have.} other {Pointing this connection at another kind removed the # questions it asked: they recorded attributes the new kind does not have.}}',
    description:
      'Shown after the researcher points a row of a network composer’s connection list at a different kind of connection, when questions had already been written for the kind it used to stand for. Those questions record attributes that belong to the old kind alone, so they cannot be carried over. questionCount is how many were removed.',
  },
  connectionUnnamedPreview: {
    id: 'protocolBuilder.networkCanvas.composerEdgeUnnamedPreview',
    defaultMessage: 'No connection type chosen',
    description:
      'How a row of a network composer’s connection list reads before a kind of connection has been chosen for it.',
  },
  connectionFormsTitle: {
    id: 'protocolBuilder.networkCanvas.edgeFormsTitle',
    defaultMessage: 'Editable attributes',
    description:
      'Heading of the section holding the questions a network composer asks about each connection the participant draws. Also names the section in the editor outline and to assistive technology.',
  },
  connectionFormsDescription: {
    id: 'protocolBuilder.networkCanvas.edgeFormsDescription',
    defaultMessage:
      'Configure the attributes collected for this connection type.',
    description:
      'Description of the connection-attributes section of a network composer.',
  },
  connectionFormLabel: {
    id: 'protocolBuilder.networkCanvas.edgeFormHeading',
    defaultMessage: 'Edge Attributes — {typeName}',
    description:
      'Label of the list of questions asked about one kind of connection. typeName is the researcher-facing name of that connection type.',
  },
  connectionFormHint: {
    id: 'protocolBuilder.networkCanvas.edgeFormFieldsHint',
    defaultMessage:
      'The attributes shown in the side panel when an edge is selected, so they can be edited during the interview. Each attribute is paired with the input control used to collect it.',
    description:
      'Guidance under the list of questions asked about one kind of connection.',
  },
  connectionFormAddLabel: {
    id: 'protocolBuilder.networkCanvas.edgeFormAddLabel',
    defaultMessage: 'Create new attribute for {typeName}',
    description:
      'Button that adds a question to the form shown for one kind of connection. typeName is the researcher-facing name of that connection type.',
  },
  connectionFormEmptyState: {
    id: 'protocolBuilder.networkCanvas.edgeFormEmptyState',
    defaultMessage:
      'No attributes yet for this connection type. Create one to ask the participant something about each connection they draw.',
    description:
      'Shown in place of the list of questions about one kind of connection while it holds none.',
  },
});
