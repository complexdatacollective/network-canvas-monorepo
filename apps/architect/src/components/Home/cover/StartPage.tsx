import { useDirection } from '@base-ui/react/direction-provider';
import { motion, type Variants } from 'motion/react';
import type { ReactNode } from 'react';

import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

/** One width for the navigation bar and what is below it, never the window's. */
export const MEASURE = 'mx-auto w-full max-w-[min(90vw,100rem)]';

/** 1 when a page is laid on the one before it, and -1 when it is taken off. */
export type Turn = 1 | -1;

type StartPageProps = {
  /** How this page arrives. `AnimatePresence` says how the last one leaves. */
  turn: Turn;
  children: ReactNode;
};

/**
 * One page of the start screen, as large as the window. The next page slides
 * over it, and slides away again on the way back.
 */
const StartPage = ({ turn, children }: StartPageProps) => {
  const reduceMotion = usePrefersReducedMotion();
  const end = useDirection() === 'rtl' ? -1 : 1;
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
      variants={variants}
      custom={turn}
      initial="enter"
      animate="there"
      exit="leave"
      className="@container-size absolute inset-0 overflow-hidden bg-[color-mix(in_oklab,var(--color-platinum)_50%,white)] shadow-[0_0_40px_rgb(0_0_0/0.15)]"
    >
      {children}
    </motion.div>
  );
};

export default StartPage;
