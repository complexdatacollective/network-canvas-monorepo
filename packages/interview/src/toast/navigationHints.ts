'use client';

import type { InterviewNoticeContent } from './InterviewNotice';

/** The navigation button that a hint points at: Next or Back. */
export type NavigationHintTarget = 'forward' | 'backward';

export type NavigationHintOptions = InterviewNoticeContent & {
  target: NavigationHintTarget;
  /** Showing a hint with the id of the one on screen replaces it in place. */
  id?: string;
  /**
   * How long the hint stays, in milliseconds, not counting the time that the
   * participant's pointer or focus is on it. 0 keeps it until it is closed.
   */
  timeout?: number;
  /**
   * Called when the participant closes the hint with its close button, or
   * when its timeout ends; never when it is closed with `closeHint`.
   */
  onClose?: () => void;
  /** Called once the hint has gone, however it went. */
  onRemove?: () => void;
};

export type NavigationHint = NavigationHintOptions & { id: string };

export type NavigationHintStore = {
  /** Shows a hint in place of the one on screen. Returns its id. */
  show: (options: NavigationHintOptions) => string;
  /** Closes the hint with this id, if it is on screen. */
  close: (id: string) => void;
  /** Closes the hint with this id as the participant closing it. */
  dismiss: (id: string) => void;
  /** Stops and restarts the hint's timeout. */
  pause: () => void;
  resume: () => void;
  subscribe: (listener: () => void) => () => void;
  getCurrent: () => NavigationHint | null;
};

const DEFAULT_TIMEOUT = 4000;

let hintCount = 0;

/**
 * Keeps the one hint that the navigation shows on its Back or Next button.
 * A newer hint replaces an older one, because they point at the same few
 * buttons.
 */
export function createNavigationHintStore(): NavigationHintStore {
  let current: NavigationHint | null = null;
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let remaining = 0;
  let startedAt = 0;
  let paused = false;

  const notify = () => {
    for (const listener of listeners) listener();
  };

  const stopTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const remove = (id: string, byParticipant: boolean) => {
    if (current?.id !== id) return;
    const hint = current;
    stopTimer();
    current = null;
    // The pointer or focus that paused it went with it.
    paused = false;
    notify();
    if (byParticipant) hint.onClose?.();
    hint.onRemove?.();
  };

  const startTimer = () => {
    const hint = current;
    if (!hint || paused || remaining <= 0) return;
    startedAt = Date.now();
    timer = setTimeout(() => remove(hint.id, true), remaining);
  };

  return {
    show(options) {
      const id = options.id ?? `navigation-hint-${++hintCount}`;
      const previous = current;
      stopTimer();
      // A new hint is drawn afresh, so nothing is on it yet.
      paused = false;
      current = { ...options, id };
      remaining = options.timeout ?? DEFAULT_TIMEOUT;
      startTimer();
      notify();
      if (previous && previous.id !== id) previous.onRemove?.();
      return id;
    },
    close: (id) => remove(id, false),
    dismiss: (id) => remove(id, true),
    pause() {
      if (paused) return;
      paused = true;
      if (timer !== undefined) {
        stopTimer();
        // At least a moment, so that 0 does not come to mean "until closed".
        remaining = Math.max(remaining - (Date.now() - startedAt), 1);
      }
    },
    resume() {
      if (!paused) return;
      paused = false;
      startTimer();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getCurrent: () => current,
  };
}

/**
 * Fallback hint store for standalone interview controls and tests, as
 * `interviewToastManager` is for toasts. Each Shell has its own.
 */
export const navigationHintStore = createNavigationHintStore();
