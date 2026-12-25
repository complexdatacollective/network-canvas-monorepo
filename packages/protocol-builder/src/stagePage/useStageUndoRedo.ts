import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';

import { textEntryOf } from '../form/textEntry.ts';
import type { StageHistoryStore } from '../stage-editor-contract.ts';

type StageUndoRedo = Readonly<{
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
}>;

/**
 * The step that a key press asks for: Cmd or Ctrl with Z, with Shift and Z,
 * or with Y.
 */
export const historyStepOf = ({
  key,
  metaKey,
  ctrlKey,
  altKey,
  shiftKey,
  isComposing,
}: KeyboardEvent): 'undo' | 'redo' | null => {
  if (isComposing || altKey || !(metaKey || ctrlKey)) return null;
  switch (key.toLowerCase()) {
    case 'z':
      return shiftKey ? 'redo' : 'undo';
    case 'y':
      return shiftKey ? null : 'redo';
    default:
      return null;
  }
};

/**
 * Whether a key belongs to something other than the stage: a control that text
 * is typed into, which has an undo history of its own, an open dialog, or
 * whatever has answered the key already. A dialog that matches
 * `besideTheStage` does not count.
 *
 * A button that is unavailable but keeps focus, as Undo does once there is
 * nothing left to undo, cancels every key pressed on it, and answers none. An
 * attribute list that has been used stays in the page once it is closed,
 * hidden.
 */
export const isKeyTakenElsewhere = (
  { defaultPrevented, target }: KeyboardEvent,
  besideTheStage?: string,
): boolean =>
  (defaultPrevented &&
    !(
      target instanceof Element &&
      target.closest('button[aria-disabled="true"]') !== null
    )) ||
  textEntryOf(target) !== undefined ||
  [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(
    (dialog) =>
      dialog.closest('[hidden]') === null &&
      !(besideTheStage !== undefined && dialog.matches(besideTheStage)),
  );

/**
 * Undo and Redo for the open stage editor's changes that are not saved yet.
 * Each applied step is announced in English, as all text only for screen
 * readers is.
 *
 * The keys for them act on the stage wherever the keyboard is on the page,
 * unless they are taken elsewhere.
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
      const step = historyStepOf(event);
      if (step === null || isKeyTakenElsewhere(event)) return;
      event.preventDefault();
      if (step === 'undo') undo();
      else redo();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [redo, undo]);

  return { canUndo, canRedo, undo, redo };
};
