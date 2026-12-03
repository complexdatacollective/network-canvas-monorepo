import { defineMessages } from '@codaco/app-i18n/messages';

import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { geospatialPrompts } from './sections/geospatialPrompts.tsx';
import { geospatialWording } from './sections/geospatialWording.tsx';
import { mapAppearance } from './sections/mapAppearance.tsx';
import { mapSource } from './sections/mapSource.tsx';

const subjectMessages = defineMessages({
  description: {
    id: 'protocolBuilder.geospatial.subjectDescription',
    defaultMessage: 'Choose the node type that this stage places on the map.',
    description:
      'Description of the node-type section of the Geospatial stage editor, read by the researcher who designs the protocol. The Geospatial stage is one step of an interview, where the participant chooses a location on a map for each person or place in their network.',
  },
  hint: {
    id: 'protocolBuilder.geospatial.subjectHint',
    defaultMessage:
      'Select the type of node for which the participant will choose a location on the map.',
    description:
      'Guidance under the node-type control of the Geospatial stage editor, read by the researcher who designs the protocol. The Geospatial stage is one step of an interview, where the participant chooses a location on a map for each person or place in their network.',
  },
});

/**
 * The map a participant is asked to point at.
 *
 * The prompts sit between the two halves of the map. What the map IS — the key
 * that lets one be drawn at all, and the layer that says which areas can be
 * chosen — comes first, because the property recorded from that layer is what
 * every prompt's answer is stored as. How it looks and where it opens come
 * last, once the researcher knows what they are asking about.
 *
 * The key and the layer are stored resources: these fields hold asset ids, and
 * no key value can reach this editor.
 */
export const geospatialStageEditor = defineStageEditor('Geospatial', [
  subjectPicker({
    entity: 'node',
    filter: true,
    description: subjectMessages.description,
    hint: subjectMessages.hint,
  }),
  mapSource(),
  geospatialPrompts(),
  mapAppearance(),
  geospatialWording(),
  skipLogic(),
  interviewerGuidance(),
]);
