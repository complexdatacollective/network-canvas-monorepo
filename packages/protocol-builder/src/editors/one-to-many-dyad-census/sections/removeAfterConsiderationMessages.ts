import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * The words for a One-to-Many Dyad Census prompt's removal setting: whether a
 * node that has taken its turn as the focal node stays in the lists of later
 * turns. The prompt dialog and the printable protocol summary both name it.
 */
export const removeAfterConsiderationMessages = defineMessages({
  fieldLabel: {
    id: 'protocolBuilder.removeAfterConsideration.fieldLabel',
    defaultMessage: 'Nodes that have already been the focal node',
    description:
      'Label of the two-answer control in the One-to-Many Dyad Census prompt dialog that decides whether a node stays in the list after it has taken its turn as the focal node, and the name of the same setting in the printable protocol summary. The focal node is the node that the participant is asked about at that moment.',
  },
  hint: {
    id: 'protocolBuilder.removeAfterConsideration.hint',
    defaultMessage:
      'When a node takes its turn as the focal node, the participant is asked about the edge between it and each node in the list. If the node stays in the list after its turn, the participant can be asked about the same edge again when another node is the focal node.',
    description:
      'Guidance under the control that decides whether a node stays in the list after it has taken its turn as the focal node, in the One-to-Many Dyad Census prompt dialog. Read by the researcher designing the stage. The control is shown only when a later turn could ask about an edge that an earlier turn asked about.',
  },
  removeLabel: {
    id: 'protocolBuilder.removeAfterConsideration.removeLabel',
    defaultMessage: 'Remove them from the list',
    description:
      'The answer that takes a node out of the list that the participant chooses from once it has taken its turn as the focal node.',
  },
  keepLabel: {
    id: 'protocolBuilder.removeAfterConsideration.keepLabel',
    defaultMessage: 'Keep them in the list',
    description:
      'The answer that leaves a node in the list that the participant chooses from after it has taken its turn as the focal node, so that an answer can be revisited.',
  },
});
