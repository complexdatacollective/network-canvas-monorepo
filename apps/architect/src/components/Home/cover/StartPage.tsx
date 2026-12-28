import { useDirection } from '@base-ui/react/direction-provider';
import { motion, useIsPresent, type Variants } from 'motion/react';
import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react';

import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

/** One width for the navigation bar and what is below it, never the window's. */
export const MEASURE = 'mx-auto w-full max-w-[min(90vw,100rem)]';

/** The pages of the start screen. */
export type Page = 'cover' | 'create' | 'templates' | 'open';

/** 1 when a page is laid on the one before it, and -1 when it is taken off. */
export type Turn = 1 | -1;

type StartPageProps = {
  /** How this page arrives. `AnimatePresence` says how the last one leaves. */
  turn: Turn;
  children: ReactNode;
};

/**
 * One page of the start screen, as large as the window. The next page slides
 * over it, and slides away again on the way back. A page that leaves is out of
 * reach at once, and the page that arrives takes the focus (`useFocusOnArrival`).
 * It scrolls only in a window that is too low for what is on it.
 *
 * A click belongs to the page on which its first press landed: the second half
 * of a double click on a button that opens or leaves a page falls on the page
 * that arrives, and does nothing there.
 */
const StartPage = ({ turn, children }: StartPageProps) => {
  const reduceMotion = usePrefersReducedMotion() ?? false;
  const isPresent = useIsPresent();
  const end = useDirection() === 'rtl' ? -1 : 1;
  const hasBeenClicked = useRef(false);
  // Also when the page is called back before it has left.
  useEffect(() => {
    if (!isPresent) hasBeenClicked.current = false;
  }, [isPresent]);
  const onClickCapture = (event: MouseEvent) => {
    if (event.detail > 1 && !hasBeenClicked.current) {
      event.preventDefault();
      event.stopPropagation();
    } else {
      hasBeenClicked.current = true;
    }
  };
  const transition = reduced(springs.glide, reduceMotion);
  const variants: Variants = {
    enter: (way: Turn) => ({
      x: way === 1 ? `${100 * end}%` : `${-12 * end}%`,
      zIndex: way === 1 ? 2 : 1,
    }),
    there: { x: 0, transition },
    leave: (way: Turn) => ({
      x: way === 1 ? `${-12 * end}%` : `${100 * end}%`,
      zIndex: way === 1 ? 1 : 2,
      transition,
    }),
  };
  return (
    <motion.div
      inert={!isPresent}
      data-leaving={isPresent ? undefined : ''}
      onClickCapture={onClickCapture}
      variants={variants}
      custom={turn}
      initial="enter"
      animate="there"
      exit="leave"
      className="@container-size absolute inset-0 scroll-pt-27 scroll-pb-24 overflow-x-hidden overflow-y-auto bg-[color-mix(in_oklab,var(--color-platinum)_50%,white)] shadow-[0_0_40px_color-mix(in_oklab,var(--paper-shade)_15%,transparent)]"
    >
      {children}
    </motion.div>
  );
};

export default StartPage;
