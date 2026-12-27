import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';

import { FormStoreContext } from '@codaco/fresco-ui/form/store/formStoreProvider';

import { useLatest } from '../state/useLatest.ts';
import type { StageChoice } from './stageChoices.ts';
import type { StageFormStoreApi } from './stageEditorContext.ts';
import { StageHistory } from './stageHistory.ts';

const StageHistoryContext = createContext<StageHistory | undefined>(undefined);

/**
 * The undo history of the stage whose form store this is mounted in. Above
 * everything the editor draws, its codebook dialogs included, because each
 * dialog holds the history while it is open. It begins when the shell attaches
 * it (`StageHistory.attach`). A new form store is a new history.
 */
export function StageHistoryProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const storeApi = useContext(FormStoreContext);
  if (storeApi === undefined) {
    throw new Error('StageHistoryProvider must be inside a form store');
  }
  return <Provided storeApi={storeApi}>{children}</Provided>;
}

function Provided({
  storeApi,
  children,
}: Readonly<{ storeApi: StageFormStoreApi; children: ReactNode }>) {
  const [history] = useState(() => new StageHistory(storeApi));
  return <StageHistoryContext value={history}>{children}</StageHistoryContext>;
}

/** The open stage editor's undo history, or nothing outside a stage editor. */
export function useStageHistory(): StageHistory | undefined {
  return useContext(StageHistoryContext);
}

/**
 * Makes a change of the editor's own, which nobody asked for: it joins the
 * last undo step rather than being one (`StageHistory.join`). Outside a stage
 * editor there is no history to join, and the change is just made.
 */
export function useJoinStageStep(): (change: () => void) => void {
  const history = useStageHistory();
  return useCallback(
    (change) => {
      if (history === undefined) change();
      else history.join(change);
    },
    [history],
  );
}

/**
 * Makes what is done while `unfinished` part of the step before it, for
 * something that has been put in and is taken out again unless it is finished:
 * a form field with no attribute yet, or logic with no rules. Undo then takes
 * back the whole of it, rather than stopping where it was unfinished.
 */
export function useFinishStageStep(unfinished: boolean): void {
  const history = useStageHistory();
  useEffect(
    () => (unfinished ? history?.hold({ joinsLast: true }) : undefined),
    [history, unfinished],
  );
}

/**
 * State that the stage editor's Undo and Redo put back, for a choice that
 * decides which controls are on screen (see `StageChoice`). `key` names it
 * among the open editor's choices. `initial` is read once, as `useState` reads
 * it.
 */
export function useStageChoice(
  key: string,
  initial: StageChoice,
): readonly [StageChoice, (next: StageChoice) => void] {
  const choices = useStageHistory()?.choices;
  const [choice, setChoice] = useState<StageChoice>(
    () => choices?.awaited(key) ?? initial,
  );
  const latest = useLatest(choice);
  useEffect(
    () => choices?.own(key, latest(), setChoice),
    [choices, key, latest],
  );
  const choose = useCallback(
    (next: StageChoice) => {
      setChoice(next);
      choices?.record(key, next);
    },
    [choices, key],
  );
  return [choice, choose];
}

const noSubscription = () => () => undefined;

/**
 * How many times Undo or Redo has put the stage back. An effect that answers
 * the researcher changing a value depends on this too, so that it can tell the
 * change from the value being put back, along with what it had led to.
 */
export function useStageRestoreCount(
  storeApi: StageFormStoreApi | undefined,
): number {
  return useSyncExternalStore(
    storeApi?.subscribe ?? noSubscription,
    () => storeApi?.getState().formRestoreVersion ?? 0,
    () => 0,
  );
}
