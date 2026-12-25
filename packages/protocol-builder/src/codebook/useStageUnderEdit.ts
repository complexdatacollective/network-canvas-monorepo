import { useContext, useMemo } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { resolveSubjectValue, type Stage } from '@codaco/protocol-validation';

import { EditedRowContext, type EditedRowScope } from '../form/editedRow.ts';
import { withRowInStage } from '../form/rowInStage.ts';
import { StageEditorFormContext } from '../form/stageEditorContext.ts';
import {
  type FormOfItsOwn,
  FormOfItsOwnContext,
} from '../localization/useDynamicValueSite.ts';
import { stageDocument } from '../stageDocument.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { stagesWithDraft, withStage } from './edgeTypeStages.ts';

type StageUnderEdit = Readonly<{
  /**
   * The stage as the researcher has it now; undefined outside a stage edit. A
   * row that a dialog has open is in it twice where the stage has a copy of
   * it: as the dialog's save would leave it, and as its cancel would.
   */
  draft: () => SectionDoc | undefined;
  /**
   * The protocol's stages, with the draft in place where it is valid, and in
   * it the row that a dialog has open, where the draft is valid with it.
   */
  judgedStages: () => readonly Readonly<Stage>[];
  /**
   * What the protocol's stages contain, with the draft (`draft`) in place
   * whatever its shape: for a search of what the stages name, which reads any
   * shape.
   */
  searchedStages: () => readonly Readonly<{ id: string; label: string }>[];
}>;

/** The type that an entry of a Network Composer's nodes or edges is about. */
const typeOfEntry = (entry: unknown): string | undefined => {
  if (typeof entry !== 'object' || entry === null || !('subject' in entry)) {
    return undefined;
  }
  const subject = resolveSubjectValue(entry.subject);
  return subject === undefined || subject.entity === 'ego'
    ? undefined
    : subject.type;
};

/**
 * The list that the open row belongs to, in `stage`: the one that its dialog
 * names, or that of the form of a Network Composer's node or edge type, which
 * is found by the type.
 */
const rowListPath = (
  stage: Readonly<SectionDoc>,
  row: EditedRowScope,
  ownForm: FormOfItsOwn | null,
): [string, ...(string | number)[]] | undefined => {
  if (ownForm === null) {
    const [root, ...rest] = row.listPath;
    return root === undefined ? undefined : [root, ...rest];
  }
  const root = ownForm.entity === 'node' ? 'nodes' : 'edges';
  const entries: unknown = stage[root];
  const index = Array.isArray(entries)
    ? entries.findIndex((entry: unknown) => typeOfEntry(entry) === ownForm.type)
    : -1;
  return index === -1 ? undefined : [root, index, 'form', 'fields'];
};

/**
 * The stage that is being edited around an editor of the codebook, which is
 * judged as the researcher has it now rather than as the protocol last stored
 * it. In a row dialog, that includes the row, which is not in the stage until
 * the dialog saves it. Each is read when it is called, not subscribed to.
 */
export function useStageUnderEdit(): StageUnderEdit {
  const { orderedStages } = useProtocolContext();
  const stageEdit = useContext(StageEditorFormContext);
  const row = useContext(EditedRowContext);
  const ownForm = useContext(FormOfItsOwnContext);
  return useMemo(() => {
    if (stageEdit === null) {
      return {
        draft: () => undefined,
        judgedStages: () => orderedStages,
        searchedStages: () => orderedStages,
      };
    }
    const { id } = stageEdit.identity;
    const withoutRow = () =>
      stageDocument(stageEdit.identity, stageEdit.liveDraft());
    const withRow = (stage: SectionDoc, keepsSaved: boolean): SectionDoc => {
      const listPath =
        row === null ? undefined : rowListPath(stage, row, ownForm);
      return row === null || listPath === undefined
        ? stage
        : withRowInStage(stage, listPath, row.committed(), { keepsSaved })
            .stage;
    };
    const draft = () => withRow(withoutRow(), true);
    return {
      draft,
      judgedStages: () => {
        const stage = withoutRow();
        return stagesWithDraft(orderedStages, id, withRow(stage, false), stage);
      },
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
  }, [orderedStages, stageEdit, row, ownForm]);
}
