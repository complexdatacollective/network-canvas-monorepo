import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * What one census family says where another one says the same thing.
 *
 * The three censuses ask the participant different questions and record
 * different things, but they share the controls those questions are written
 * in: the box the question itself goes in, and the connection an answer
 * creates. `extractMessages` throws on a second declaration of an id, so a
 * sentence more than one of them renders has to have exactly one home, and
 * this is it.
 *
 * A sentence only ONE family says is declared beside that family's own markup,
 * under this same `censusPrompts` area — an area names the copy's subject, and
 * a file is only obliged to be the single home of each id.
 *
 * It sits under the Dyad Census because that is the first of the three to
 * land, and the family rule is that the first editor owns what its siblings
 * also need. The bins join them in the next step; when the last census or bin
 * editor lands, this file and the two controls beside it move up to
 * `sections/` and every import follows.
 */
export const censusMessages = defineMessages({
  promptTextTitle: {
    id: 'protocolBuilder.censusPrompts.promptTextTitle',
    defaultMessage: 'Participant prompt',
    description:
      'Heading of the group holding the question one prompt shows the participant. A prompt is one question the participant is asked during a stage, which is one step of an interview.',
  },
  promptConfigurationTitle: {
    id: 'protocolBuilder.censusPrompts.promptConfigurationTitle',
    defaultMessage: 'Prompt configuration',
    description:
      'Heading of the group holding the question one prompt shows the participant AND the kind of connection an answer records. Used by the two censuses whose prompt group holds both; the three that hold only the question use promptTextTitle.',
  },
  promptTextDescription: {
    id: 'protocolBuilder.censusPrompts.promptTextDescription',
    defaultMessage:
      'Write the instruction or question participants see for this task.',
    description:
      'Description of the group holding the question one prompt shows the participant.',
  },
  promptTextLabel: {
    id: 'protocolBuilder.censusPrompts.promptTextLabel',
    defaultMessage: 'Prompt text',
    description:
      'Label of the box a researcher writes the question one prompt shows the participant into.',
  },
  promptTextRequired: {
    id: 'protocolBuilder.censusPrompts.promptTextRequired',
    defaultMessage:
      'Write the question or instruction this prompt shows the participant.',
    description:
      'Refusal shown when a researcher saves a prompt without writing anything for the participant to read.',
  },
  promptTextEmptyPreview: {
    id: 'protocolBuilder.censusPrompts.promptTextEmptyPreview',
    defaultMessage: 'This prompt has no question yet.',
    description:
      'Shown in place of a prompt’s own words in the list of prompts, when the researcher has written none.',
  },
  affirmativeRequired: {
    id: 'protocolBuilder.censusPrompts.affirmativeRequired',
    defaultMessage:
      'Choose the type of connection an affirmative answer creates.',
    description:
      'Refusal shown when a researcher saves a census prompt without saying what a yes from the participant records.',
  },
  edgeLabel: {
    id: 'protocolBuilder.censusPrompts.edgeLabel',
    defaultMessage: 'Created edge type',
    description:
      'Label of the control that picks which kind of connection between two people this prompt records.',
  },
  edgeGoneRefusal: {
    id: 'protocolBuilder.censusPrompts.edgeGoneRefusal',
    defaultMessage:
      'The connection type this prompt records is no longer in the codebook. Choose another one.',
    description:
      'Refusal shown on the connection-type control when a researcher saves a census prompt whose connection type has been deleted from the protocol’s codebook. The codebook is the protocol’s definition of the node types, edge types and attributes a study records.',
  },
  edgeTypeUnusable: {
    id: 'protocolBuilder.censusPrompts.dyadEdgeTypeUnusable',
    defaultMessage:
      '{count, plural, =1 {The edge type {edgeType} cannot connect two nodes of type {nodeType}, so the participant would not be asked about any pair of nodes.} other {The edge type {edgeType} cannot connect any two of the node types of this prompt, so the participant would not be asked about any pair of nodes.}} Choose another edge type, change the node types of this prompt, or change the allowed connections of {edgeType}.',
    description:
      'Error under the edge type picker in the prompt dialog of a Dyad Census or a Tie-Strength Census, when the prompt is saved with an edge type whose allowed connections include no pair of the node types ticked for the prompt. count is how many node types are ticked; nodeType is the name of the only ticked node type when count is 1. edgeType is the name of the edge type. Allowed connections is the name of a section in the edge type editor, and must match its translation.',
  },
  sortRulesAddedHint: {
    id: 'protocolBuilder.censusPrompts.sortRulesAddedHint',
    defaultMessage:
      'Add one or more rules to determine the order in which nodes are displayed in the bucket before they are placed. Use the asterisk property to sort by the order that nodes were created.',
    description:
      'Guidance under a list of sort rules whose fallback is the order the people were added to the network. The asterisk is the wildcard option offered in the rule’s own property picker.',
  },
});
