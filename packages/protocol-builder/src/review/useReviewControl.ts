import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';

import type { ReviewSession, StartReviewResult } from './reviewSession.ts';
import { useStartReviewWizard } from './StartReviewWizard.tsx';
import { useReviewSessionState } from './useReviewSessionState.ts';

type ReviewControlOptions = Readonly<{
  studyDetailsRefusal?: () => string | null;
  /**
   * Whether a review can be sent once the dialog is completed, for an app that
   * can be offline. Read then, because the dialog chooses who writes the review.
   */
  mayStart?: () => boolean;
  /** A review ended without a result, wherever it was started. */
  onFailed: () => void;
  /** A review ended with a new result, wherever it was started. */
  onFinished: (problemCount: number) => void;
  /** What became of a review that this control asked for. */
  onStartResult: (result: StartReviewResult) => void;
}>;

/**
 * The behaviour of a Review protocol button: the dialog that every review is
 * asked for through, the panel that shows a review running and then its
 * results, and the end of a run, which each app says aloud in its own words.
 */
export const useReviewControl = (
  session: ReviewSession,
  {
    studyDetailsRefusal,
    mayStart = () => true,
    onFailed,
    onFinished,
    onStartResult,
  }: ReviewControlOptions,
) => {
  const { run, counts, summary } = useReviewSessionState(session);
  const openWizard = useStartReviewWizard(session, { studyDetailsRefusal });
  const [open, setOpenState] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Set while the panel closes to hand the researcher to the dialog: focus
  // then belongs to the dialog, not back on the button.
  const handingOff = useRef(false);

  const setOpen = (next: boolean) => {
    if (next) handingOff.current = false;
    setOpenState(next);
  };

  const onRunEnd = useEffectEvent((isNewReview: boolean) => {
    if (run.status === 'failed') onFailed();
    else if (isNewReview) onFinished(counts.total);
  });

  // The new review is saved a moment before the run is marked finished, so
  // the end of a run is compared with the review that it began from.
  const reviewId = summary?.reviewId ?? null;
  const previous = useRef({ status: run.status, startedFrom: reviewId });
  useEffect(() => {
    const before = previous.current;
    const startedFrom =
      run.status === 'running' && before.status !== 'running'
        ? reviewId
        : before.startedFrom;
    previous.current = { status: run.status, startedFrom };
    if (before.status !== 'running' || run.status === 'running') return;
    onRunEnd(reviewId !== null && reviewId !== startedFrom);
  }, [reviewId, run.status]);

  const start = async () => onStartResult(await session.start());

  const returnToTrigger = useCallback(() => triggerRef.current, []);
  const request = async (options?: { preferOwnModel?: boolean }) => {
    handingOff.current = true;
    setOpenState(false);
    const completed = await openWizard(returnToTrigger, options);
    handingOff.current = false;
    if (!completed) return;
    setOpen(true);
    if (mayStart()) await start();
  };

  return {
    open,
    setOpen,
    triggerRef,
    start,
    request,
    /** Whether focus returns to the button when the panel closes. */
    finalFocus: () => !handingOff.current,
  };
};
