'use client';

import { useCallback } from 'react';

import type { InterviewNoticeContent } from './InterviewNotice';
import {
  type InterviewToastData,
  useInterviewToastContext,
} from './InterviewToast';
import { interviewToastManager } from './interviewToastManager';

export type InterviewToastOptions = InterviewNoticeContent & {
  /** Showing a toast with the id of one on screen updates it in place. */
  id?: string;
  /**
   * How long the toast stays, in milliseconds, not counting the time that the
   * participant's pointer or focus is on it. 0 keeps it until it is closed.
   * Default 4000.
   */
  timeout?: number;
  /**
   * Called when the participant closes the toast (its close button, a swipe
   * or Escape), or when its timeout ends; never when it is closed with
   * `closeToast`.
   */
  onClose?: () => void;
  /** Called once the toast has gone, however it went. */
  onRemove?: () => void;
};

/**
 * Shows toasts in the Shell's stack at the top centre of the screen. A notice
 * about moving on belongs on the Back or Next button instead: see
 * `useNavigationHints`.
 */
export function useInterviewToast() {
  const toastManager =
    useInterviewToastContext()?.toastManager ?? interviewToastManager;

  const showToast = useCallback(
    ({
      id,
      description,
      variant,
      icon,
      onClick,
      testId,
      timeout,
      onClose,
      onRemove,
    }: InterviewToastOptions): string =>
      toastManager.add<InterviewToastData>({
        id,
        type: variant,
        description,
        timeout: timeout ?? 4000,
        onClose,
        onRemove,
        data: { icon, onClick, testId },
      }),
    [toastManager],
  );

  const closeToast = useCallback(
    (id: string) => {
      // Base UI calls `onClose` on every close; this one is not the
      // participant's.
      toastManager.update(id, { onClose: undefined });
      toastManager.close(id);
    },
    [toastManager],
  );

  return { showToast, closeToast };
}
