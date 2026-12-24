import { useAppIntl } from '@codaco/app-i18n/react';

import { reviewProgressFraction, type RunningReview } from './reviewRun.ts';

const RADIUS = 9;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * How far a running review has got, as a ring the size of an icon. Exposed
 * as a progress bar with its value; the ring is drawn in the current text
 * colour over a faint track, so it reads in every theme.
 *
 * Not fresco-ui's `ProgressRing`: that one is the presentational face of a
 * control which names the progress itself, in the primary colour, with a
 * thinner stroke and something in its middle. This one is the progress bar,
 * in whatever colour its button's text is, and fills the other way round in a
 * right-to-left language.
 */
const ReviewProgressRing = ({
  received,
  thinking,
}: Pick<RunningReview, 'received' | 'thinking'>) => {
  const intl = useAppIntl();
  const fraction = reviewProgressFraction(received, thinking);
  const percent = Math.round(fraction * 100);
  return (
    <svg
      role="progressbar"
      aria-label="Review progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={intl.formatNumber(fraction, {
        style: 'percent',
        maximumFractionDigits: 0,
      })}
      viewBox="0 0 24 24"
      className="size-5 shrink-0 -rotate-90 rtl:scale-x-[-1]"
    >
      <circle
        cx="12"
        cy="12"
        r={RADIUS}
        fill="none"
        strokeWidth="3"
        className="stroke-current opacity-20"
      />
      <circle
        cx="12"
        cy="12"
        r={RADIUS}
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={CIRCUMFERENCE}
        strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
        className="stroke-current motion-safe:transition-[stroke-dashoffset] motion-safe:duration-500"
      />
    </svg>
  );
};

export default ReviewProgressRing;
