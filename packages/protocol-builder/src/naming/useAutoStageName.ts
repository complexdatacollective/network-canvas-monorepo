import { useCallback, useEffect } from 'react';

import { useStageEditorForm } from '../form/stageEditorContext.ts';
import { useJoinStageStep } from '../form/StageHistoryProvider.tsx';
import { useLatest } from '../state/useLatest.ts';
import { computeAutoNameUpdate } from './computeAutoNameUpdate.ts';
import {
  forgetStageNameOwnership,
  generatedProposal,
  releaseSupersededProposal,
  stageNameOwnership,
  useLiveStageLabel,
  useProposedStageLabel,
  useStageNameLocale,
  useStageNameWriter,
} from './stageNameInternals.ts';

export type AutoStageName = Readonly<{
  /**
   * Hand to the name control's own blur. The half of the policy that cannot be
   * an effect: a name cleared and LEFT empty gets the proposal back, and one
   * still being typed into does not — which is an event about focus rather
   * than a value the form holds.
   */
  onBlur: () => void;
}>;

/**
 * Names a stage being created, unasked, from what it collects.
 *
 * OPT-IN, which is the point of the separate hook: writing a name nobody asked
 * for is an authoring product's decision, which a host makes with
 * `StageNameField`'s `proposeName`. What stays in the package either way is
 * the protocol semantics — a name a PERSON chose is never written over.
 *
 * Only a stage being CREATED. Filling in a name an existing stage never had
 * would be this editor writing into somebody's protocol unasked.
 *
 * Called beside the one caller of `useStageNameField`: two callers would be
 * two writers of one policy.
 */
export function useAutoStageName(): AutoStageName {
  const { storeApi, creation, readOnly } = useStageEditorForm();
  const isNewStage = creation !== undefined;
  const namingLocale = useStageNameLocale();
  const liveLabel = useLiveStageLabel();
  const proposal = useProposedStageLabel();
  const writeName = useStageNameWriter();
  const join = useJoinStageStep();
  // The editor's own writes, never a step of their own for Undo: a proposal
  // belongs to the change it follows from.
  const write = useCallback(
    (name: string) => join(() => writeName(name, 'proposed')),
    [join, writeName],
  );

  // The stable blur handler reads the latest values, not the ones it closed
  // over.
  const latestLiveLabel = useLatest(liveLabel);
  const latestProposal = useLatest(proposal);

  // StrictMode tears the editor down and mounts it again at once, and the form
  // empties its values in between. A record kept across that would read the
  // emptied name as one the researcher cleared, and never propose it again.
  useEffect(() => () => forgetStageNameOwnership(storeApi), [storeApi]);

  useEffect(() => {
    // Nothing proposed into a stage this session may not write, and no
    // refusal reported for it: nobody asked for this write, and a create still
    // waiting on its acquire would meet a banner about a name nobody typed.
    // The effect re-runs when the acquire settles.
    if (readOnly) return;
    // A proposal made in a language that no longer names stages, such as the
    // language Architect's interface was shown in before the researcher
    // changed it, is taken back first, whether or not there is a new one to
    // make: the name then reads as empty and is proposed afresh (or left to
    // the researcher) below.
    if (isNewStage) {
      let released = false;
      join(() => {
        released = releaseSupersededProposal(storeApi, namingLocale);
      });
      if (released) return;
    }
    // No proposal, because Network Canvas supplies no wording in a language
    // that may name the stage: nothing is written, and the name is the
    // researcher's to enter.
    if (proposal === undefined) return;
    const ownership = stageNameOwnership(storeApi);
    const update = computeAutoNameUpdate({
      isNewStage,
      isCustom: ownership.isCustom,
      liveLabel,
      lastGenerated: generatedProposal(ownership, namingLocale),
      generatedLabel: proposal,
    });
    ownership.isCustom = update.nextIsCustom;
    if (update.label !== undefined) {
      write(update.label);
    }
  }, [
    isNewStage,
    join,
    liveLabel,
    namingLocale,
    proposal,
    readOnly,
    storeApi,
    write,
  ]);

  const onBlur = useCallback(() => {
    if (!isNewStage || readOnly) return;
    const proposed = latestProposal();
    if (latestLiveLabel().trim() === '' && proposed !== undefined) {
      write(proposed);
    }
  }, [isNewStage, latestLiveLabel, latestProposal, readOnly, write]);

  return { onBlur };
}
