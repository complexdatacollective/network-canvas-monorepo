import { defineMessages } from '@codaco/app-i18n/messages';
import { alterFormStage } from '@codaco/protocol-validation';

import { markdownTextShapeAt } from '../../localization/textShape.ts';
import { formDocument } from '../../sections/form-document/FormDocumentSection.tsx';
import { interviewerGuidance } from '../../sections/interviewer-guidance/interviewerGuidance.tsx';
import { skipLogic } from '../../sections/skip-logic/skipLogic.tsx';
import { subjectPicker } from '../../sections/subject-picker/subjectPicker.tsx';
import { defineStageEditor } from '../defineStageEditor.tsx';

const subjectMessages = defineMessages({
  description: {
    id: 'protocolBuilder.alterForm.subjectDescription',
    defaultMessage: 'Choose the node type that this stage asks about.',
    description:
      'Description of the node-type section of the Per Alter Form stage editor, read by the researcher who designs the protocol. The Per Alter Form stage is one step of an interview, where the participant answers the same questions about each person or place in their network.',
  },
  hint: {
    id: 'protocolBuilder.alterForm.subjectHint',
    defaultMessage:
      'Select the type of node that the participant will answer questions about.',
    description:
      'Guidance under the node-type control of the Per Alter Form stage editor, read by the researcher who designs the protocol. The Per Alter Form stage is one step of an interview, where the participant answers the same questions about each person or place in their network.',
  },
});

/**
 * A form the participant fills in once for each person in their network.
 *
 * The same form as an ego form, asked repeatedly and about somebody else — so
 * the stage starts by saying which people it asks about: the node type it
 * collects into, and optionally a filter narrowing which of those nodes the
 * participant is asked about at all.
 */
export const alterFormStageEditor = defineStageEditor('AlterForm', [
  subjectPicker({
    entity: 'node',
    filter: true,
    description: subjectMessages.description,
    hint: subjectMessages.hint,
  }),
  formDocument({
    subject: 'node',
    contentShape: markdownTextShapeAt(alterFormStage, ['form', 'content']),
  }),
  skipLogic(),
  interviewerGuidance(),
]);
