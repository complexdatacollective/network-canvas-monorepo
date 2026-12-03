import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * The words for a One-to-Many Dyad Census prompt's removal setting, which
 * decides whether a pair of nodes that comes up twice is asked about once or
 * twice. The prompt dialog and the printable protocol summary both name it.
 */
export const removeAfterConsiderationMessages = defineMessages({
  fieldLabel: {
    id: 'protocolBuilder.removeAfterConsideration.repeatedPairsLabel',
    defaultMessage: 'Repeated pairs',
    description:
      'Label of the two-answer control in the One-to-Many Dyad Census prompt dialog that decides whether the participant is asked about a pair of nodes once or twice, and the name of the same setting in the printable protocol summary. A pair comes up twice when each of its two nodes can be the node that is shown and can also be listed.',
  },
  hint: {
    id: 'protocolBuilder.removeAfterConsideration.repeatedPairsHint',
    defaultMessage:
      'With these settings, each pair of nodes comes up twice: once when the first node of the pair is shown, and again when the second node is shown.',
    description:
      'Guidance under the control that decides whether a pair of nodes is asked about once or twice, in the One-to-Many Dyad Census prompt dialog. Read by the researcher designing the stage. The control is shown only when the edge type is undirected and the same node types can be shown and listed.',
  },
  removeLabel: {
    id: 'protocolBuilder.removeAfterConsideration.askOnceLabel',
    defaultMessage:
      'Ask about each pair once. A node that has been shown is no longer listed.',
    description:
      'The answer that asks about each pair of nodes once: after a node has been shown, it is removed from the list that the participant selects from.',
  },
  keepLabel: {
    id: 'protocolBuilder.removeAfterConsideration.askTwiceLabel',
    defaultMessage:
      'Ask about each pair twice. The answers that the participant gave earlier are already selected.',
    description:
      'The answer that asks about each pair of nodes twice: a node that has been shown stays in the list, and when the pair comes up again, the participant sees the answer that they gave the first time.',
  },
});
