import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { cx } from '~/utils/cva';

import { useCardParallax } from '../templates/useCardParallax';
import { useStartScreenMotion } from '../useStartScreenMotion';
import { useFocusOnArrival } from './useFocusOnArrival';

type ChoiceProps = {
  icon: ReactNode;
  title: string;
  description: string;
  onChoose: () => void;
  /** Whether the researcher has just come back from the page that it opens. */
  takesFocus?: boolean;
  /** Whether the drawing has room beside the text on a wide card. */
  hasDrawingBeside?: boolean;
  className: string;
  /** The drawing on the card. */
  children: ReactNode;
};

/**
 * A large card that is one button, with a drawing that moves with the cursor.
 * Its text is measured in the size of the text around the card, so that cards
 * of different sizes on one page look alike.
 */
const Choice = ({
  icon,
  title,
  description,
  onChoose,
  takesFocus = false,
  hasDrawingBeside = false,
  className,
  children,
}: ChoiceProps) => {
  const card = useFocusOnArrival<HTMLButtonElement>(takesFocus);
  const { style, onPointerMove, onPointerLeave, onFocusVisible } =
    useCardParallax(card, card, 26);
  const { slide } = useStartScreenMotion();
  return (
    <motion.button
      ref={card}
      type="button"
      style={style}
      variants={slide(1.5)}
      onClick={onChoose}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onFocus={({ target }) => onFocusVisible(target.matches(':focus-visible'))}
      onBlur={() => onFocusVisible(false)}
      className={cx(
        'paper-scene focusable text-text @container-size relative min-h-0 cursor-pointer overflow-hidden rounded-[28px] text-start',
        'shadow-[0_2px_0_color-mix(in_oklab,var(--paper-shade)_16%,transparent),0_10px_24px_-10px_color-mix(in_oklab,var(--paper-shade)_40%,transparent)]',
        className,
      )}
    >
      <span
        aria-hidden
        data-direction-exempt
        data-mirrors
        // The drawing gives way to the text on a card that is too low for both,
        // which depends on the size of the text.
        className={cx(
          'paper-art pointer-events-none absolute inset-0 block [@container_(width<24em)_and_(height<22em)]:hidden',
          hasDrawingBeside
            ? '[@container_(width<42em)_and_(height<19em)]:hidden'
            : '[@container_(height<19em)]:hidden',
        )}
      >
        {children}
      </span>
      <span className="absolute inset-0 flex items-start gap-[0.9em] p-[1.5em]">
        <span
          aria-hidden
          className="text-surface-contrast bg-surface flex size-[2.75em] shrink-0 items-center justify-center rounded-full [&>svg]:size-1/2 [&>svg]:stroke-[2.4]"
        >
          {icon}
        </span>
        <span className="flex min-w-0 flex-col gap-[0.5em] pt-[0.4em]">
          <span className="font-heading text-[1.9em] leading-[1.05] font-extrabold tracking-tight wrap-anywhere hyphens-auto [hyphenate-limit-chars:10] rtl:leading-[1.4]">
            {title}
          </span>
          <span className="max-w-[28em] leading-snug text-pretty wrap-anywhere">
            {description}
          </span>
        </span>
      </span>
    </motion.button>
  );
};

export default Choice;
