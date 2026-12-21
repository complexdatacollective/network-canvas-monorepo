import { useCallback, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { nameGeneratorStage } from '@codaco/protocol-validation';

import { attributeAvailabilityMessages } from '../../../../codebook/attributeAvailability.ts';
import { draftAdditionalAttributePromptNumbers } from '../../../../codebook/variableValidation.ts';
import { useStageValue } from '../../../../form/stageFormHooks.ts';
import { markdownTextShapeAt } from '../../../../localization/textShape.ts';
import FormDocumentSection from '../../../../sections/form-document/FormDocumentSection.tsx';
import type { StageSection } from '../../../defineStageEditor.tsx';

// Shown in a dialog under the form's title, so its headings are limited by
// the schema.
const FORM_SHAPE = markdownTextShapeAt(nameGeneratorStage, ['form', 'content']);

function NameGeneratorFormFields() {
  const intl = useAppIntl();
  const prompts = useStageValue('prompts');
  const promptNumbers = useMemo(
    () => draftAdditionalAttributePromptNumbers(prompts),
    [prompts],
  );
  // Stable across renders that did not change the prompts: a fresh array
  // re-registers the form's validator.
  const draftUnvalidatedVariables = useMemo(
    () => [...promptNumbers.keys()],
    [promptNumbers],
  );
  const draftUnvalidatedReason = useCallback(
    (variableId: string) =>
      intl.formatMessage(attributeAvailabilityMessages.promptAssigns, {
        promptNumber: promptNumbers.get(variableId) ?? 0,
      }),
    [intl, promptNumbers],
  );

  return (
    <FormDocumentSection
      subject="node"
      hasTitle
      contentShape={FORM_SHAPE}
      draftUnvalidatedVariables={draftUnvalidatedVariables}
      draftUnvalidatedReason={draftUnvalidatedReason}
    />
  );
}

/**
 * The form that records each person named, told what this stage's own prompts
 * already stamp.
 *
 * The shared form section, because a name generator's form asks for an
 * attribute and a question exactly as every other form does. It has a title
 * the researcher authors, as an ego form's does: the interview shows this
 * form's own heading above it, while an alter or alter edge form's own stage
 * name does that job.
 *
 * The two sections write the same subject: a field asks the participant, a
 * prompt's additional attribute sets a value without asking. An attribute
 * that one of them uses is not available to the other on the same stage, and
 * the prompts section already excludes what the live form collects — this is
 * that rule read in the other direction, so binding a stamp withdraws the
 * attribute from the form's picker at once. A field that the stage already
 * has keeps its attribute (the picker holds it), so a stage saved before the
 * rule, which does both, stays editable and saveable: during the interview
 * the form's answer replaces the prompt's value, which stays where the field
 * is hidden or left blank.
 *
 * Subscribed to here, in the section that reads it, rather than handed down by
 * the editor: the stage form exists only inside the shell, and reading it here
 * re-renders this section alone.
 */
export const nameGeneratorFormFields = (): StageSection =>
  NameGeneratorFormFields;
