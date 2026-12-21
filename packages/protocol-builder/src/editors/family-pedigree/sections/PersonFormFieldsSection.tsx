import { familyPedigreeStage } from '@codaco/protocol-validation';

import { markdownTextShapeAt } from '../../../localization/textShape.ts';
import FormDocumentSection from '../../../sections/form-document/FormDocumentSection.tsx';
import { familyPedigreeMessages as messages } from './pedigreeMessages.ts';
import { usePedigreeDraftBindings } from './pedigreeSlots.ts';

/**
 * Switching the additional fields off removes the whole `form`: the schema
 * accepts a pedigree with no form, but not one holding an empty list.
 */
const PERSON_FORM_CAPABILITY = Object.freeze({
  fields: ['form'],
  confirmClear: {
    title: messages.personFormClearTitle,
    description: messages.personFormClearDescription,
    confirmLabel: messages.personFormClearConfirm,
  },
});

// Shown in the side panel under the person's name, so its headings are
// limited by the schema.
const PERSON_FORM_SHAPE = markdownTextShapeAt(familyPedigreeStage, [
  'form',
  'content',
]);

/**
 * The researcher's own questions about each family member, asked in the side
 * panel after the interface's built-in fields.
 *
 * The shared form section against the stage subject. It may not collect
 * an attribute bound to one of the person attribute slots — the interface
 * already records those — and it is told what the slots write without
 * validation, so the cross-class rule reads this stage's draft rather than its
 * last save.
 */
export default function PersonFormFieldsSection() {
  const { personAttributeVariables, unvalidatedPersonVariables } =
    usePedigreeDraftBindings();

  return (
    <FormDocumentSection
      subject="node"
      contentShape={PERSON_FORM_SHAPE}
      capability={PERSON_FORM_CAPABILITY}
      draftUnvalidatedVariables={unvalidatedPersonVariables}
      reservedVariables={personAttributeVariables}
      reservedVariableRefusal={messages.personFormReservedRefusal}
      reservedVariableReason={messages.personFormReservedReason}
      title={messages.personFormTitle}
      sectionKey="person-form-fields"
      description={messages.personFormDescription}
    />
  );
}
