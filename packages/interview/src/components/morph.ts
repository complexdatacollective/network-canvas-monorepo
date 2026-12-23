import type { MotionProps, Transition } from 'motion/react';

import { exitTween, reduced, springs } from '@codaco/fresco-ui/motion';

/**
 * How a surface that floats over a stage changes between a small, fully
 * rounded button and the open card that the button restores: the prompt on a
 * canvas, and the drawer of people still to place. One surface springs between
 * the two sizes while its corners change, and its contents give way to each
 * other. The size and corners are animated themselves, not scaled, so the
 * corners stay true throughout.
 */

/**
 * The interview theme's `rounded` radius, as a number, so that the corners of
 * the open surface can be animated to the button's.
 */
export const OPEN_RADIUS = 32;

export const morphTransition = (reduceMotion: boolean | null): Transition =>
  reduced(springs.heavy, reduceMotion);

/**
 * How a surface that is leaving with its stage closes and then drops off the
 * screen. The two together take less time than the stage takes to fade out,
 * so the surface is never left behind on its own.
 */
export const leaveTransitions = (reduceMotion: boolean | null) => ({
  close: reduced(springs.snap, reduceMotion),
  drop: reduced(
    { ...exitTween, delay: springs.snap.visualDuration },
    reduceMotion,
  ),
});

// The open contents appear while the surface grows, which uncovers them. The
// minimised contents wait until it has nearly shrunk to their size.
const APPEAR_DELAY = { open: 0.05, minimised: 0.2 };

/**
 * The motion props for the contents of one of the two states, inside
 * `AnimatePresence`. The old contents fade as the surface starts to change
 * shape. The states are named, not targets, because containers inside the
 * contents may follow their parent's named states.
 */
export const morphContents = (
  state: 'open' | 'minimised',
  reduceMotion: boolean | null,
): MotionProps => ({
  variants: {
    initial: { opacity: 0 },
    animate: {
      opacity: 1,
      transition: reduced(
        { duration: 0.15, delay: APPEAR_DELAY[state] },
        reduceMotion,
      ),
    },
    exit: {
      opacity: 0,
      transition: reduced({ duration: 0.12 }, reduceMotion),
    },
  },
  initial: 'initial',
  animate: 'animate',
  exit: 'exit',
});
