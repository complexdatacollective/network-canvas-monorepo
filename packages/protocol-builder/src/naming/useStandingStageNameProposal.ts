import { useCallback } from 'react';

import { useStageEditorForm } from '../form/stageEditorContext.ts';
import type { StageFormDraft } from '../stageDocument.ts';
import {
  generatedProposal,
  LABEL,
  stageNameOwnership,
  useStageNameLocale,
} from './stageNameInternals.ts';

export type StandingStageNameProposal = Readonly<{
  /**
   * Whether the name the control shows right now is the one this editor
   * proposed, untouched. A question asked at the moment of calling, from an
   * event handler: who wrote the name is not something the form re-renders
   * for.
   */
  isStanding: () => boolean;
  /**
   * `draft` with a standing proposal taken back out of its name, so it can be
   * compared with what the protocol contains. A name nobody chose is not work
   * anybody would lose: cancelling a new stage that has nothing else asks
   * nothing.
   */
  withoutProposal: (
    draft: StageFormDraft,
    committed: StageFormDraft,
  ) => StageFormDraft;
}>;

/**
 * Whether the name `useAutoStageName` proposed still stands.
 *
 * Read-only, and callable anywhere in the editor: unlike `useAutoStageName`,
 * which is the one writer of the proposal, this only asks after it. A host
 * that never opted into proposals gets a proposal that never stands.
 *
 * Only a stage being CREATED. An existing stage's name is the protocol's, even
 * when the researcher accepted a proposal for it: that is a rename, and
 * unsaved.
 */
export function useStandingStageNameProposal(): StandingStageNameProposal {
  const { storeApi, creation } = useStageEditorForm();
  const namingLocale = useStageNameLocale();
  const isNewStage = creation !== undefined;

  const standsIn = useCallback(
    (label: unknown) => {
      if (!isNewStage) return false;
      const ownership = stageNameOwnership(storeApi);
      const lastGenerated = generatedProposal(ownership, namingLocale);
      return (
        !ownership.isCustom &&
        lastGenerated !== undefined &&
        label === lastGenerated
      );
    },
    [isNewStage, namingLocale, storeApi],
  );

  const isStanding = useCallback(
    () => standsIn(storeApi.getState().getValue(LABEL)),
    [standsIn, storeApi],
  );

  const withoutProposal = useCallback(
    (draft: StageFormDraft, committed: StageFormDraft): StageFormDraft => {
      if (!standsIn(draft[LABEL])) return draft;
      const { [LABEL]: _proposed, ...rest } = draft;
      return committed[LABEL] === undefined
        ? rest
        : { ...rest, [LABEL]: committed[LABEL] };
    },
    [standsIn],
  );

  return { isStanding, withoutProposal };
}
