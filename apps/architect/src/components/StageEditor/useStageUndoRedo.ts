import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import { textEntryOf } from '@codaco/protocol-builder/form/textEntry';
import type { StageHistoryStore } from '@codaco/protocol-builder/stage-editor-contract';

type StageUndoRedo = Readonly<{
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
}>;

// A dialog, a confirmation or a popover over the editor: the stage behind it
// is not what the keys are pressed in. An attribute list that has been used
// stays in the page once it is closed, hidden.
const isDialogOpen = (): boolean =>
  [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(
    (dialog) => dialog.closest('[hidden]') === null,
  );

/**
 * Whether something else on the page has answered the key. A button that is
 * unavailable but keeps focus, as Undo does once there is nothing left to
 * undo, cancels every key pressed on it, and answers none.
 */
const isAnswered = (event: KeyboardEvent): boolean =>
  event.defaultPrevented &&
  !(
    event.target instanceof Element &&
    event.target.closest('button[aria-disabled="true"]') !== null
  );

/**
 * Undo and Redo for the open stage editor: `useProtocolUndoRedo` for the
 * changes that are not saved yet. Each applied step is announced as a step of
 * the protocol is, in English, as all text only for screen readers is.
 *
 * The keys for them (Cmd or Ctrl with Z, with Shift and Z, or with Y) act on
 * the stage wherever the keyboard is on the page, except in a control that
 * text is typed into, which has an undo history of its own, and while a
 * dialog is open.
 */
export const useStageUndoRedo = (history: StageHistoryStore): StageUndoRedo => {
  const { announce } = useAccessibilityAnnouncements();
  const { canUndo, canRedo } = useSyncExternalStore(
    history.subscribe,
    history.getSnapshot,
    history.getServerSnapshot,
  );

  const undo = useCallback(() => {
    if (history.undo()) announce('Change undone.');
  }, [announce, history]);
  const redo = useCallback(() => {
    if (history.redo()) announce('Change redone.');
  }, [announce, history]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        isAnswered(event) ||
        event.isComposing ||
        event.altKey ||
        !(event.metaKey || event.ctrlKey)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      const step =
        key === 'z'
          ? event.shiftKey
            ? redo
            : undo
          : key === 'y' && !event.shiftKey
            ? redo
            : undefined;
      if (step === undefined) return;
      if (textEntryOf(event.target) !== undefined || isDialogOpen()) return;
      event.preventDefault();
      step();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [redo, undo]);

  return { canUndo, canRedo, undo, redo };
};
