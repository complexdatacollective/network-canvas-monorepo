import { useDirection } from '@base-ui/react/direction-provider';
import type { Variants } from 'motion/react';
import { useContext, useMemo } from 'react';

import { exitTween, reduced, springs, stagger } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

import { StartTurnContext, type Turn } from './startTurn';

/** Between the parts of a page that leaves: quicker than when they arrive. */
const LEAVING_STAGGER = 0.03;

/** What is on the next page waits until most of the last page has gone. */
const ARRIVAL_DELAY = 0.24;

/**
 * How the parts of the start screen appear and leave. Everything on the page
 * uses the labels `hidden`, `visible` and `exit`, so that a part moves with the
 * one that it is in unless it has an `animate` prop of its own. With reduced
 * motion everything appears, leaves and moves at once.
 */
export const useStartScreenMotion = () => {
  const reduceMotion = usePrefersReducedMotion() ?? false;
  const arrived = useContext(StartTurnContext);
  const end = useDirection() === 'rtl' ? -1 : 1;

  return useMemo(() => {
    const leave = { opacity: 0, transition: reduced(exitTween, reduceMotion) };
    const after = (delay: number) => (reduceMotion ? 0 : delay);

    /** Passes the labels on, one part after another. */
    const group = (delay = 0): Variants => ({
      hidden: {},
      visible: {
        transition: {
          delayChildren: after(delay),
          staggerChildren: after(stagger.tight),
        },
      },
      exit: { transition: { staggerChildren: after(LEAVING_STAGGER) } },
    });
    /** For what is on a page: it follows the last page out. */
    const arrival = group(ARRIVAL_DELAY);
    /** Rises into place as it fades in, and fades out where it is. */
    const rise = (delay = 0): Variants => ({
      hidden: { opacity: 0, y: reduceMotion ? 0 : 12 },
      visible: {
        opacity: 1,
        y: 0,
        transition: {
          ...reduced(springs.settle, reduceMotion),
          // Only where there is one: it would replace the delay that a part is
          // given by its group.
          ...(after(delay) > 0 && { delay }),
        },
      },
      exit: leave,
    });
    /**
     * Slides in from the side from which its page arrives, and out on the side
     * on which the page leaves. `lean` is how far a sheet of paper is turned
     * on the way, in degrees.
     */
    const slide = (lean = 0): Variants => {
      const away = (side: number, distance: number) =>
        reduceMotion
          ? { opacity: 0 }
          : {
              opacity: 0,
              x: side * end * distance,
              rotate: side * end * lean,
            };
      return {
        hidden: away(arrived, 72),
        visible: {
          opacity: 1,
          x: 0,
          rotate: 0,
          transition: reduced(springs.settle, reduceMotion),
        },
        // `AnimatePresence` says which way the page leaves.
        exit: (turn: Turn = 1) => ({
          ...away(-turn, 56),
          transition: reduced(exitTween, reduceMotion),
        }),
      };
    };

    return {
      group,
      arrival,
      rise,
      slide,
      /** For a part whose pieces fly in and out by themselves. */
      around: {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: after(0.1) } },
        exit: {
          opacity: 0,
          transition: reduced({ delay: 0.2, duration: 0.12 }, reduceMotion),
        },
      } satisfies Variants,
      /** For parts that make room for one another. */
      layout: reduceMotion ? (false as const) : ('position' as const),
      layoutTransition: { layout: reduced(springs.snap, reduceMotion) },
    };
  }, [arrived, end, reduceMotion]);
};
