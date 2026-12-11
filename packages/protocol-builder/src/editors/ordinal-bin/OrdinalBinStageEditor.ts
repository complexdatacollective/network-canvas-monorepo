import { defineMessages } from '@codaco/app-i18n/messages';

import {
  binBehaviours,
  binWording,
} from '../../sections/bin-behaviours/binBehaviours.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { ordinalBinPrompts } from './sections/ordinalBinPrompts.tsx';

const subjectMessages = defineMessages({
  description: {
    id: 'protocolBuilder.ordinalBin.subjectDescription',
    defaultMessage:
      'Choose the node type that this stage places on an ordinal scale.',
    description:
      'Description of the node-type section of the Ordinal Bin stage editor, read by the researcher who designs the protocol. The Ordinal Bin stage is one step of an interview, where the participant places people or places from their network on an ordered scale, such as how often they see each person. An ordinal scale is an ordered set of answers.',
  },
  hint: {
    id: 'protocolBuilder.ordinalBin.subjectHint',
    defaultMessage:
      'Select the type of node that the participant will place on an ordinal scale.',
    description:
      'Guidance under the node-type control of the Ordinal Bin stage editor, read by the researcher who designs the protocol. The Ordinal Bin stage is one step of an interview, where the participant places people or places from their network on an ordered scale, such as how often they see each person. An ordinal scale is an ordered set of answers.',
  },
});

/**
 * The stage a participant sorts every person onto a scale in.
 */
export const ordinalBinStageEditor = defineStageEditor('OrdinalBin', [
  subjectPicker({
    entity: 'node',
    filter: true,
    description: subjectMessages.description,
    hint: subjectMessages.hint,
  }),
  ordinalBinPrompts(),
  binBehaviours(),
  binWording('OrdinalBin'),
  skipLogic(),
  interviewerGuidance(),
]);
