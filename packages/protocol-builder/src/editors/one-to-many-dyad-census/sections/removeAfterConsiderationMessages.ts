import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * The words for a One-to-Many Dyad Census's one behaviour: whether a person
 * the participant has been asked about stays in the list. The stage editor
 * and the printable protocol summary both name it.
 */
export const removeAfterConsiderationMessages = defineMessages({
  title: {
    id: 'protocolBuilder.removeAfterConsideration.title',
    defaultMessage: 'Node availability',
    description:
      'Names this section of the stage editor, in the editor’s outline and to assistive technology. A node is one member of the network the participant is building; this section decides whether one they have already been asked about stays available to be asked about again.',
  },
  description: {
    id: 'protocolBuilder.removeAfterConsideration.description',
    defaultMessage:
      'Choose whether a focal node remains available after it has been considered.',
    description: 'Description of the section named above.',
  },
  fieldLabel: {
    id: 'protocolBuilder.removeAfterConsideration.fieldLabel',
    defaultMessage: 'Removal behavior',
    description:
      'Label of the two-answer control that decides what becomes of a person the participant has already been asked about.',
  },
  directedHint: {
    id: 'protocolBuilder.removeAfterConsideration.directedHint',
    defaultMessage:
      'This choice applies only to prompts whose edge type is undirected. A prompt whose edge type is directed lists every node that the edge type allows on every turn.',
    description:
      'Guidance under the control that decides whether a node that the participant has already been asked about stays in the list, in the One-to-Many Dyad Census stage editor. Read by the researcher designing the stage. A directed edge type has a source and a target, so a node that was already asked about can still be connected in the other direction.',
  },
  removeLabel: {
    id: 'protocolBuilder.removeAfterConsideration.removeLabel',
    defaultMessage: 'Remove them from the list',
    description:
      'The answer that takes a person out of the list the participant chooses from once they have been asked about.',
  },
  keepLabel: {
    id: 'protocolBuilder.removeAfterConsideration.keepLabel',
    defaultMessage: 'Keep them in the list',
    description:
      'The answer that leaves a person in the list the participant chooses from after they have been asked about, so an answer can be revisited.',
  },
});
