import { background } from '../../sections/background/background.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { sociogramPrompts } from './sections/prompts/sociogramPrompts.tsx';
import { sociogramLayout } from './sections/SociogramLayoutSection.tsx';

/**
 * The canvas a participant arranges their network on.
 *
 * A sociogram sets a series of tasks — place these people, connect the ones
 * who know each other, mark the ones you are closest to — all in the one
 * layout the stage names, so the prompts are the substance of the stage. The layout section, which also
 * decides how the nodes are arranged when the stage opens, comes first, and
 * the background drawn behind the nodes comes after the prompts.
 *
 * `behaviours.automaticLayout` is the only behaviour a sociogram has. Each
 * prompt sets one task: positioning, highlighting or connecting nodes. A
 * positioning task always lets the participant place and move nodes; a
 * highlight or connect task lets them too unless its `allowPositioning` is
 * false.
 */
export const sociogramStageEditor = defineStageEditor('Sociogram', [
  subjectPicker({ entity: 'node', filter: true }),
  sociogramLayout(),
  sociogramPrompts(),
  background(),
  skipLogic(),
  interviewerGuidance(),
]);
