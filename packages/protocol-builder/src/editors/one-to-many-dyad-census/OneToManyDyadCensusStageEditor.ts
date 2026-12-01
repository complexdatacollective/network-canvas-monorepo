import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { oneToManyDyadCensusPrompts } from './sections/oneToManyDyadCensusPrompts.tsx';

/** The stage a participant is shown one node and the group around it in. */
export const oneToManyDyadCensusStageEditor = defineStageEditor(
  'OneToManyDyadCensus',
  [
    subjectPicker({ entity: 'node', filter: true }),
    oneToManyDyadCensusPrompts(),
    skipLogic(),
    interviewerGuidance(),
  ],
);
