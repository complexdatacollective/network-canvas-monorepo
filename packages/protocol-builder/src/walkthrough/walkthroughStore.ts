import { useSyncExternalStore } from 'react';

type WalkthroughState = Readonly<{
  open: boolean;
  /** The step's place in the whole walkthrough, shown or not. */
  step: number;
  collapsed: boolean;
  /**
   * The key of the editor section the current step is about, which the
   * section list marks. Set by the panel, which knows the steps.
   */
  section: string | undefined;
  /** The stage the walkthrough is about. */
  stage: string | undefined;
  /** Counts requests to bring an open panel to the researcher's attention. */
  focusRequest: number;
}>;

/**
 * The panel's offset from its home in the corner, its width, the tallest that
 * it may become beside the section of its step, and whether
 * the researcher dragged it there, in which case it stays put until a step
 * about another section.
 */
type Position = Readonly<{
  x: number;
  y: number;
  width: number;
  tallCap: number;
  byHand: boolean;
}>;

const CLOSED: WalkthroughState = {
  open: false,
  step: 0,
  collapsed: false,
  section: undefined,
  stage: undefined,
  focusRequest: 0,
};

let state: WalkthroughState = CLOSED;
/**
 * Where the panel is until the walkthrough closes. Kept apart from the state
 * above: the panel remounts when it is restored, and reading
 * this then puts it back where it was, while writing it on every move would
 * re-render the panel for nothing.
 */
let position: Position | undefined;
let returnFocusTo: HTMLElement | null = null;
let focusPending = false;
const listeners = new Set<() => void>();

function set(next: WalkthroughState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const whole = (snapshot: WalkthroughState) => snapshot;

/**
 * The walkthrough's state, or the part of it `select` picks. A component
 * re-renders only when what it picked changes, so `select` should return a
 * primitive or a part of the state as it is, not a new object.
 */
export function useWalkthroughState(): WalkthroughState;
export function useWalkthroughState<T>(
  select: (snapshot: WalkthroughState) => T,
): T;
export function useWalkthroughState<T>(
  select: (snapshot: WalkthroughState) => T | WalkthroughState = whole,
) {
  const getSnapshot = () => select(state);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Opens the walkthrough for `stage` at `step`, or at its start. Already open,
 * it moves to `step` if one is given, is restored if minimised, and is brought
 * to the researcher's attention.
 */
export function openWalkthrough(
  launcher: HTMLElement | null,
  stage: string,
  step?: number,
) {
  returnFocusTo = launcher;
  focusPending = true;
  if (state.open && state.stage === stage) {
    // Restored at another step (a section's button while minimised), the
    // panel goes beside that step's section, not back to where it was left.
    if (state.collapsed && step !== undefined && step !== state.step) {
      position = undefined;
    }
    set({
      ...state,
      ...(step === undefined ? {} : { step }),
      collapsed: false,
      focusRequest: state.focusRequest + 1,
    });
    return;
  }
  set({
    ...CLOSED,
    open: true,
    stage,
    step: step ?? 0,
  });
}

/**
 * Whether the panel should take focus now. True once per request, so only
 * opening, minimising or restoring the walkthrough moves focus, not any other
 * remount.
 */
export function takeWalkthroughFocus(): boolean {
  const pending = focusPending;
  focusPending = false;
  return pending;
}

/**
 * Where `step` falls among `shown`, the steps on offer by their place in the
 * walkthrough: itself, or the next one on offer after it, or the last.
 */
export const placeAmong = (step: number, shown: readonly number[]) => {
  const at = shown.findIndex((candidate) => candidate >= step);
  return at === -1 ? Math.max(0, shown.length - 1) : at;
};

export function goToWalkthroughStep(step: number) {
  set({ ...state, step });
}

/** Where the panel was last put since the walkthrough opened, if anywhere. */
export const getWalkthroughPosition = (): Position | undefined => position;

export function setWalkthroughPosition(next: Position) {
  position = next;
}

export function setWalkthroughSection(section: string | undefined) {
  if (state.section === section) return;
  set({ ...state, section });
}

export function setWalkthroughCollapsed(collapsed: boolean) {
  if (state.collapsed === collapsed) return;
  focusPending = true;
  set({ ...state, collapsed });
}

/**
 * Closes the walkthrough, whether it was finished or not. Nothing about it is
 * kept: opened again, it starts from its first step with the panel in the
 * corner. (Minimising is not closing, and keeps both.)
 */
export function closeWalkthrough({ restoreFocus = true } = {}) {
  if (!state.open) return;
  position = undefined;
  set(CLOSED);
  const target = returnFocusTo;
  returnFocusTo = null;
  if (!restoreFocus) return;
  if (target?.isConnected) {
    // Without scrolling: the researcher stays with the settings that the last
    // step was about, wherever on the page the walkthrough was opened.
    target.focus({ preventScroll: true });
    return;
  }
  // The control that opened it is gone: the button beside the stage's name
  // takes focus instead.
  focusPending = true;
}
