import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { languageChooserWording } from './sections/languageChooserWording.tsx';
import { stageLanguages } from './sections/stageLanguages.tsx';

/**
 * The stage where a participant chooses which of the protocol's languages the
 * rest of their interview is shown in.
 *
 * The choices are the protocol's own languages, so a change made to them here
 * changes the whole protocol. The heading over them is the stage's own wording.
 */
export const languageChooserStageEditor = defineStageEditor('LanguageChooser', [
  languageChooserWording(),
  stageLanguages(),
  skipLogic(),
  interviewerGuidance(),
]);
