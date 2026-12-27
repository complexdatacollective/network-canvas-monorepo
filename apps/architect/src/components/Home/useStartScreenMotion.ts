import type { Variants } from 'motion/react';
import { useMemo } from 'react';

import { exitTween, reduced, springs, stagger } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

/**
 * How the parts of the start screen appear and leave. Everything on the page
 * uses the labels `hidden`, `visible` and `exit`, so that a part moves with the
 * one that it is in unless it has an `animate` prop of its own. With reduced
 * motion everything appears, leaves and moves at once.
 */
export const useStartScreenMotion = () => {
  const reduceMotion = usePrefersReducedMotion() ?? false;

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
      exit: {},
    });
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

    return {
      group,
      rise,
      /** For parts that make room for one another. */
      layout: reduceMotion ? (false as const) : ('position' as const),
      layoutTransition: { layout: reduced(springs.snap, reduceMotion) },
    };
  }, [reduceMotion]);
};
