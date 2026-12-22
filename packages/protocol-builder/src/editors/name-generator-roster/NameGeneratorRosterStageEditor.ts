import { alterLimits } from '../../sections/alter-limits/alterLimits.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { nameGeneratorPrompts } from '../../sections/name-generator-prompts/nameGeneratorPrompts.tsx';
import { nameGeneratorWording } from '../../sections/name-generator-wording/nameGeneratorWording.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';
import { cardDisplay } from './sections/cardDisplay.tsx';
import { rosterDataSource } from './sections/rosterDataSource.tsx';

/**
 * The name generator a participant chooses people from a list with.
 *
 * Nobody is typed in here: the people already exist in a data file, and the
 * participant picks them. So the data file comes second, right after the type
 * it creates, together with the attributes that its columns are stored in
 * and how the list is sorted and searched, which are chosen from those
 * attributes. What each card shows comes after the questions.
 *
 * No side panels: the roster IS the panel, and the schema gives `panels` to
 * the other two name generators only. So its one title is the stage's own
 * `panelTitle`, set beside the data file, rather than a title inside a
 * `panels` entry.
 */
export const nameGeneratorRosterStageEditor = defineStageEditor(
  'NameGeneratorRoster',
  [
    subjectPicker({ entity: 'node' }),
    rosterDataSource(),
    nameGeneratorPrompts(),
    cardDisplay(),
    alterLimits(),
    nameGeneratorWording('NameGeneratorRoster'),
    skipLogic(),
    interviewerGuidance(),
  ],
);
