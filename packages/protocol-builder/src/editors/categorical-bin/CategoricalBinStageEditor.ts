import { defineMessages } from '@codaco/app-i18n/messages';

import {
  binBehaviours,
  binWording,
} from '../../sections/bin-behaviours/binBehaviours.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { categoricalBinPrompts } from './sections/categoricalBinPrompts.tsx';

const subjectMessages = defineMessages({
  description: {
    id: 'protocolBuilder.categoricalBin.subjectDescription',
    defaultMessage:
      'Choose the node type that this stage sorts into categories.',
    description:
      'Description of the node-type section of the Categorical Bin stage editor, read by the researcher who designs the protocol. The Categorical Bin stage is one step of an interview, where the participant sorts people or places from their network into categories.',
  },
  hint: {
    id: 'protocolBuilder.categoricalBin.subjectHint',
    defaultMessage:
      'Select the type of node that the participant will sort into categories.',
    description:
      'Guidance under the node-type control of the Categorical Bin stage editor, read by the researcher who designs the protocol. The Categorical Bin stage is one step of an interview, where the participant sorts people or places from their network into categories.',
  },
});

/**
 * The stage a participant sorts every person into named bins in.
 */
export const categoricalBinStageEditor = defineStageEditor('CategoricalBin', [
  subjectPicker({
    entity: 'node',
    filter: true,
    description: subjectMessages.description,
    hint: subjectMessages.hint,
  }),
  categoricalBinPrompts(),
  binBehaviours(),
  binWording('CategoricalBin'),
  skipLogic(),
  interviewerGuidance(),
]);
