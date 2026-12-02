import { alterEdgeFormStage } from '@codaco/protocol-validation';

import { markdownTextShapeAt } from '../../localization/textShape.ts';
import { formDocument } from '../../sections/form-document/FormDocumentSection.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';

/**
 * A form the participant fills in once for each relationship in their network.
 *
 * Identical in shape to the per-alter form, and different in what it is about:
 * its subject is an edge type, so its fields collect against the codebook of a
 * relationship rather than of a person, and its filter narrows which edges the
 * participant is asked about.
 */
export const alterEdgeFormStageEditor = defineStageEditor('AlterEdgeForm', [
  subjectPicker({ entity: 'edge', filter: true }),
  formDocument({
    subject: 'edge',
    contentShape: markdownTextShapeAt(alterEdgeFormStage, ['form', 'content']),
  }),
  skipLogic(),
  interviewerGuidance(),
]);
