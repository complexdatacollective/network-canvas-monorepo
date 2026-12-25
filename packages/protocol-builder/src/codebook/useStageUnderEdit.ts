import { useContext, useMemo } from 'react';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  resolveSubjectValue,
  type Stage,
  withoutUnusedTextDefinitions,
} from '@codaco/protocol-validation';

import { EditedRowContext, type EditedRowScope } from '../form/editedRow.ts';
import { withRowInStage } from '../form/rowInStage.ts';
import { StageEditorFormContext } from '../form/stageEditorContext.ts';
import { useProtocolLocalization } from '../localization/ProtocolLocalization.tsx';
import {
  type FormOfItsOwn,
  FormOfItsOwnContext,
} from '../localization/useDynamicValueSite.ts';
import { stageDocument } from '../stageDocument.ts';
import { useProtocolContext } from '../state/protocolContext.ts';
import { stagesWithDraft, withStage } from './edgeTypeStages.ts';

/** What becomes of the row that a dialog has open. */
type RowOutcome = 'saved' | 'cancelled';

type StageUnderEdit = Readonly<{
  /**
   * The stage as the researcher has it now, without the form fields,
   * conditions and functions that nothing uses any more, which a save leaves
   * out; undefined outside a stage edit. A row that a dialog has open is in it twice where the stage has a copy of
   * it: as the dialog's save would leave it, and as its cancel would.
   */
  draft: () => SectionDoc | undefined;
  /**
   * The protocol's stages, with the draft in place where it is valid, and in
   * it the row that a dialog has open, where the draft is valid with it; or,
   * for a row that is `cancelled`, the row as the draft has it.
   */
  judgedStages: (row?: RowOutcome) => readonly Readonly<Stage>[];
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
  const localization = useProtocolLocalization();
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
    const isPlaced = (stage: SectionDoc) =>
      row === null || rowListPath(stage, row, ownForm) !== undefined;
    const draft = () => {
      const stage = withoutRow();
      // What a row uses is not known where the row has no place in the stage.
      return isPlaced(stage)
        ? withoutUnusedTextDefinitions(withRow(stage, true), localization)
        : stage;
    };
    return {
      draft,
      judgedStages: (outcome = 'saved') => {
        const stage = withoutRow();
        // The row's own conditions count while the stage is not valid with it.
        const { conditions, functions } = draft();
        const used = (each: SectionDoc): SectionDoc => ({
          ...each,
          conditions,
          functions,
        });
        return outcome === 'cancelled'
          ? stagesWithDraft(orderedStages, id, used(stage))
          : stagesWithDraft(
              orderedStages,
              id,
              used(withRow(stage, false)),
              used(stage),
            );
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
  }, [orderedStages, stageEdit, row, ownForm, localization]);
}
