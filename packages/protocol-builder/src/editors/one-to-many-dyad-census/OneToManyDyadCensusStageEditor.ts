import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { networkFilter } from '../../sections/network-filter/networkFilter.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { oneToManyDyadCensusPrompts } from './sections/oneToManyDyadCensusPrompts.tsx';

/** The stage a participant is shown one node and the group around it in. */
export const oneToManyDyadCensusStageEditor = defineStageEditor(
  'OneToManyDyadCensus',
  [
    networkFilter(),
    oneToManyDyadCensusPrompts(),
    skipLogic(),
    interviewerGuidance(),
  ],
);
