import { useCallback, useMemo } from 'react';

import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import { confirmDiscardNestedDraft } from '@codaco/protocol-builder/stagePage/confirmDiscardNestedDraft';
import { useSingleFlight } from '@codaco/protocol-builder/stagePage/useSingleFlight';
import { clearCodebookView } from '~/components/Codebook/codebookView';
import { useAppDispatch, useAppSelector } from '~/ducks/hooks';
import {
  redoWithNavigation,
  undoWithNavigation,
} from '~/ducks/modules/activeProtocol';
import {
  hasDirtyNestedDraft,
  nestedDrafts,
} from '~/protocolBuilder/editorDrafts';
import { getCanRedo, getCanUndo } from '~/selectors/protocol';

type ProtocolUndoRedo = {
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
};

// Whole English sentences: they are announced to a screen reader only, and
// screen-reader text stays English in every language.
// `navigatedTo` is the page the operation moved the researcher to, and matches
// the targets `resolveTimelineNavTarget` can produce. Destinations are named
// exactly as ProjectNav labels them, so what a researcher hears matches the
// page they arrive on.
const undoAnnouncement = (navigatedTo: string | null): string => {
  switch (navigatedTo) {
    case '/protocol':
      return 'Change undone. Moved to Stages to show the result.';
    case '/protocol/assets':
      return 'Change undone. Moved to Resources to show the result.';
    case '/protocol/codebook':
      return 'Change undone. Moved to Codebook to show the result.';
    case '/protocol/localization':
      return 'Change undone. Moved to Languages to show the result.';
    case null:
    default:
      return 'Change undone.';
  }
};

const redoAnnouncement = (navigatedTo: string | null): string => {
  switch (navigatedTo) {
    case '/protocol':
      return 'Change redone. Moved to Stages to show the result.';
    case '/protocol/assets':
      return 'Change redone. Moved to Resources to show the result.';
    case '/protocol/codebook':
      return 'Change redone. Moved to Codebook to show the result.';
    case '/protocol/localization':
      return 'Change redone. Moved to Languages to show the result.';
    case null:
    default:
      return 'Change redone.';
  }
};

/**
 * The Codebook page keeps its search and its closed sections while the
 * researcher is elsewhere, and either could hide what they are moved there to
 * see.
 */
const showWholeCodebook = (navigatedTo: string | null) => {
  if (navigatedTo === '/protocol/codebook') clearCodebookView();
};

/**
 * Undo/redo for the protocol timeline.
 *
 * The open stage editor has a history of its own, over the changes that are
 * not saved yet (`useStageUndoRedo`): saving them is one step here.
 *
 * An applied operation is announced politely: undo and redo change protocol
 * state without a reload, and can move the researcher to another page to show
 * the result, neither of which a screen reader would otherwise report. The
 * announcement is skipped when the timeline refused the operation, so it can
 * never claim a change that did not happen.
 *
 * An editor that is open on the page with unsaved changes, such as an
 * attribute's row on the Codebook page, was opened on the protocol as it is
 * now. The researcher is asked before the operation discards those changes.
 */
export const useProtocolUndoRedo = (): ProtocolUndoRedo => {
  const dispatch = useAppDispatch();
  const { announce } = useAccessibilityAnnouncements();

  const canUndo = useAppSelector(getCanUndo);
  const canRedo = useAppSelector(getCanRedo);

  const { openDialog } = useDialog();
  // One question at a time, whichever of the two is pressed meanwhile.
  const askFirst = useSingleFlight(
    useCallback(
      async (operation: () => void) => {
        if (!(await confirmDiscardNestedDraft(openDialog))) return;
        nestedDrafts.discardAll();
        operation();
      },
      [openDialog],
    ),
  );
  const perform = useCallback(
    (operation: () => void) => {
      if (hasDirtyNestedDraft()) void askFirst(operation);
      else operation();
    },
    [askFirst],
  );

  const undo = useCallback(() => {
    perform(() => {
      const outcome = dispatch(undoWithNavigation());
      if (!outcome.applied) return;
      showWholeCodebook(outcome.navigatedTo);
      announce(undoAnnouncement(outcome.navigatedTo));
    });
  }, [announce, dispatch, perform]);

  const redo = useCallback(() => {
    perform(() => {
      const outcome = dispatch(redoWithNavigation());
      if (!outcome.applied) return;
      showWholeCodebook(outcome.navigatedTo);
      announce(redoAnnouncement(outcome.navigatedTo));
    });
  }, [announce, dispatch, perform]);

  return useMemo(
    () => ({ canUndo, canRedo, undo, redo }),
    [canRedo, canUndo, redo, undo],
  );
};
