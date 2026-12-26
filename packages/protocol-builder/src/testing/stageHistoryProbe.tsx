import { act } from '@testing-library/react';
import { useLayoutEffect } from 'react';

import { saveStageAction } from '../editors/saveStageAction.tsx';
import { useStageDraftStore } from '../form/stageDraftStore.ts';
import {
  type StageEditorFormContextValue,
  useStageEditorForm,
} from '../form/stageEditorContext.ts';
import type {
  StageEditorActions,
  StageHistoryStore,
} from '../stage-editor-contract.ts';

type Held = {
  form: StageEditorFormContextValue;
  history: StageHistoryStore;
  unsaved: () => boolean;
};

export type StageHistoryProbe = Readonly<{
  /** The host's chrome to mount the editor with: a save control, and this. */
  actions: StageEditorActions;
  /** What Undo and Redo offer now, and whether anything is unsaved. */
  state(): Readonly<{ canUndo: boolean; canRedo: boolean; unsaved: boolean }>;
  undo(): boolean;
  redo(): boolean;
  /** Presses Undo until there is nothing left, and says how many it took. */
  undoAll(): number;
  redoAll(): number;
  form(): StageEditorFormContextValue;
}>;

/** Steps the undo history of an open editor as its host does. */
export function createStageHistoryProbe(): StageHistoryProbe {
  let held: Held | undefined;

  function Probe({ history }: Readonly<{ history: StageHistoryStore }>) {
    const form = useStageEditorForm();
    const draft = useStageDraftStore();
    useLayoutEffect(() => {
      held = {
        form,
        history,
        unsaved: () => draft?.getSnapshot().unsaved === true,
      };
    });
    return null;
  }

  const current = (): Held => {
    if (held === undefined) {
      throw new Error(
        'the history probe was never mounted, so there is no history to step',
      );
    }
    return held;
  };
  const step = (direction: 'undo' | 'redo'): boolean => {
    let stepped = false;
    act(() => {
      stepped = current().history[direction]();
    });
    return stepped;
  };
  const stepAll = (direction: 'undo' | 'redo'): number => {
    let steps = 0;
    while (step(direction)) {
      steps += 1;
      if (steps > 1000) throw new Error(`${direction} never comes to an end`);
    }
    return steps;
  };

  return {
    actions: (context) => (
      <>
        {saveStageAction(context)}
        <Probe history={context.history} />
      </>
    ),
    state: () => ({
      ...current().history.getSnapshot(),
      unsaved: current().unsaved(),
    }),
    undo: () => step('undo'),
    redo: () => step('redo'),
    undoAll: () => stepAll('undo'),
    redoAll: () => stepAll('redo'),
    form: () => current().form,
  };
}
