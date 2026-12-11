import { alterFormStage } from '@codaco/protocol-validation';

import { markdownTextShapeAt } from '../../localization/textShape.ts';
import { formDocument } from '../../sections/form-document/FormDocumentSection.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';

/**
 * A form the participant fills in once for each person in their network.
 *
 * The same form as an ego form, asked repeatedly and about somebody else — so
 * the stage starts by saying which people it asks about: the node type it
 * collects into, and optionally a filter narrowing which of those nodes the
 * participant is asked about at all.
 */
export const alterFormStageEditor = defineStageEditor('AlterForm', [
  subjectPicker({ entity: 'node', filter: true }),
  formDocument({
    subject: 'node',
    contentShape: markdownTextShapeAt(alterFormStage, ['form', 'content']),
  }),
  skipLogic(),
  interviewerGuidance(),
]);
