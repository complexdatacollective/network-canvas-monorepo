import { useContext, useMemo } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import type { Stage } from '@codaco/protocol-validation';

import { StageEditorFormContext } from '../form/stageEditorContext.ts';
import { stageDocument } from '../stageDocument.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { stagesWithDraft, withStage } from './edgeTypeStages.ts';

type StageUnderEdit = Readonly<{
  /** The stage as the researcher has it now; undefined outside a stage edit. */
  draft: () => SectionDoc | undefined;
  /** The protocol's stages, with the draft in place where it is valid. */
  judgedStages: () => readonly Readonly<Stage>[];
  /**
   * What the protocol's stages contain, with the draft in place whatever its
   * shape: for a search of what the stages name, which reads any shape.
   */
  searchedStages: () => readonly Readonly<{ id: string; label: string }>[];
}>;

/**
 * The stage that is being edited around an editor of the codebook, which is
 * judged as the researcher has it now rather than as the protocol last stored
 * it. Each is read when it is called, not subscribed to.
 */
export function useStageUnderEdit(): StageUnderEdit {
  const { orderedStages } = useProtocolContext();
  const stageEdit = useContext(StageEditorFormContext);
  return useMemo(() => {
    if (stageEdit === null) {
      return {
        draft: () => undefined,
        judgedStages: () => orderedStages,
        searchedStages: () => orderedStages,
      };
    }
    const { id } = stageEdit.identity;
    const draft = () =>
      stageDocument(stageEdit.identity, stageEdit.liveDraft());
    return {
      draft,
      judgedStages: () => stagesWithDraft(orderedStages, id, draft()),
      searchedStages: () => {
        const edited = draft();
        const { label } = edited;
        return withStage<Readonly<{ id: string; label: string }>>(
          orderedStages,
          id,
          { ...edited, id, label: typeof label === 'string' ? label : '' },
        );
      },
    };
  }, [orderedStages, stageEdit]);
}
