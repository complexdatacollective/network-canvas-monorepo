import { useState } from 'react';

import { useFormValue } from '@codaco/fresco-ui/form/hooks/useFormValue';

import { WordingRow, type WordingSetting } from '../../../form/WordingRow.tsx';
import StageWordingSection from '../../../sections/supplied-wording/StageWordingSection.tsx';
import { finishSessionMessages } from './finishSessionMessages.ts';
import { useFinishMode } from './useFinishMode.ts';

const FINISH_LABEL_FIELD = 'finishLabel';
const FINISH_CONFIRMATION_FIELD = 'finishConfirmation';
const FINISH_FAILED_FIELD = 'finishFailed';

const FINISH_LABEL: WordingSetting = {
  path: FINISH_LABEL_FIELD,
  label: finishSessionMessages.finishLabelLabel,
  hint: finishSessionMessages.finishLabelHint,
};
const FINISH_CONFIRMATION: WordingSetting = {
  path: FINISH_CONFIRMATION_FIELD,
  label: finishSessionMessages.finishConfirmationLabel,
  hint: finishSessionMessages.finishConfirmationHint,
};
const FINISH_FAILED: WordingSetting = {
  path: FINISH_FAILED_FIELD,
  label: finishSessionMessages.finishFailedLabel,
  hint: finishSessionMessages.finishFailedHint,
};

/**
 * Whether a localized setting is missing or blank in any language it has: the
 * stage cannot be saved like that, whichever mode it is in.
 */
const isUnfinished = (value: unknown): boolean => {
  if (typeof value !== 'object' || value === null) return true;
  const texts = Object.values(value);
  return (
    texts.length === 0 ||
    texts.some((text) => typeof text !== 'string' || text.trim() === '')
  );
};

/**
 * The words a participant sees while finishing the interview: the button, the
 * question it asks, and what it says when ending fails, in the stage's
 * "Customize built-in wording" section. Each is required, and starts with
 * wording Network Canvas supplies in each of the protocol's languages that it
 * has.
 *
 * Only a stage that asks participants to confirm asks the question, so that
 * field is absent in automatic mode, unless it was left blank: the stage still
 * keeps the question, and could not be saved without a way to fill it in. The
 * button stays: an automatic stage whose finishing fails offers it to try
 * again.
 */
export default function FinishingSection() {
  const finishMode = useFinishMode();
  const { [FINISH_CONFIRMATION_FIELD]: confirmation } = useFormValue([
    FINISH_CONFIRMATION_FIELD,
  ] as const);
  // Once shown for repair it stays until the mode changes back, rather than
  // vanishing at the first character typed into it.
  const [keptToRepair, setKeptToRepair] = useState(false);
  const needsRepair = finishMode === 'automatic' && isUnfinished(confirmation);
  if (needsRepair && !keptToRepair) setKeptToRepair(true);
  if (finishMode === 'confirmation' && keptToRepair) setKeptToRepair(false);
  const asksToConfirm =
    finishMode === 'confirmation' || needsRepair || keptToRepair;

  return (
    <StageWordingSection
      stageType="FinishSession"
      paths={
        asksToConfirm
          ? [FINISH_LABEL_FIELD, FINISH_CONFIRMATION_FIELD, FINISH_FAILED_FIELD]
          : [FINISH_LABEL_FIELD, FINISH_FAILED_FIELD]
      }
    >
      <WordingRow setting={FINISH_LABEL} />
      {asksToConfirm && <WordingRow setting={FINISH_CONFIRMATION} />}
      <WordingRow setting={FINISH_FAILED} />
    </StageWordingSection>
  );
}
