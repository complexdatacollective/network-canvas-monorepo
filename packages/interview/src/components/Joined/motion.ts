'use client';

import { MotionGlobalConfig, type Variants } from 'motion/react';

import { useShouldSkipAnimations } from '@codaco/fresco-ui/hooks/useSafeAnimate';

import type { Direction } from '../../types';

/**
 * Moving from one person to the next, in seconds from the moment the change
 * starts. The person and what is asked about them move separately but stay
 * joined: what is asked clears and the join lets go before the person
 * leaves, and the next appears once the next person has arrived and the join
 * has taken hold of them. The card is never joined to two people at once.
 */
export const MOTION = {
  /** How far a person arriving travels along the edge they join, in px. */
  shift: 56,
  /**
   * How far answers travel as they come and go, in px: moving on, they rise
   * into place and sink back out; going back, the other way round.
   */
  lift: 12,
  answersOut: { duration: 0.18, ease: [0.4, 0, 1, 1] },
  release: { delay: 0.06, duration: 0.22, ease: [0.65, 0, 0.35, 1] },
  /**
   * A person who moves to a place of their own elsewhere on screen leaves the
   * join at once, with nothing to go behind: the join lets go as they start
   * to move, and the disc shrinks to nothing before they have left it.
   */
  releaseAway: { duration: 0.16, ease: [0, 0, 0.2, 1] },
  scrollToTop: { duration: 0.52, ease: [0.65, 0, 0.35, 1] },
  /**
   * The card takes the next person's height while it is empty: from when
   * their answers are laid out, hidden, until just before they appear.
   */
  resize: { duration: 0.4, ease: [0.65, 0, 0.35, 1] },
  /** A person arriving starts at this size. */
  personScale: 0.7,
  /**
   * A person leaving shrinks to `scale` where they are as they fade, as a
   * node leaving a node list does.
   */
  personOut: { scale: 0.6, delay: 0.2, duration: 0.2 },
  personIn: {
    delay: 0.34,
    stiffness: 320,
    damping: 24,
    fade: { duration: 0.16, ease: [0, 0, 0.2, 1] },
  },
  grab: { delay: 0.56, duration: 0.26, ease: [0.34, 1.56, 0.64, 1] },
  /** Each question 40 ms after the one before, for at most five steps. */
  answersIn: {
    delay: 0.64,
    duration: 0.26,
    stagger: 0.04,
    maxSteps: 5,
    ease: [0, 0, 0.2, 1],
  },
  /**
   * Two people and the connection between them change part by part. The
   * connection is taken back first, then the people it joined shrink away
   * where they are, unless the next pair has them in the same place: they
   * stay. Those arriving drop in from above, `step` apart, and once they are
   * in place the connection is drawn from the first to the second. The join
   * rises to meet the pair as the second lands, slower and heavier than for
   * one person, and starting late enough not to show before they are there.
   */
  pair: {
    connectionOut: { duration: 0.16, ease: [0.4, 0, 1, 1] },
    step: 0.1,
    connect: { delay: 0.5, duration: 0.22, ease: [0.65, 0, 0.35, 1] },
    grab: { delay: 0.54, stiffness: 170, damping: 19, mass: 1.6 },
  },
  /**
   * The first person arrives on the same timeline, with nothing to clear
   * first: everything from the person arriving on is brought forward by this
   * much, so the person starts to move 100 ms after the card appears.
   */
  intro: { lead: 0.24 },
} as const;

/**
 * With reduced motion nothing moves: the person and the answers fade out
 * and the next ones fade in, in place, and the join stays where it is.
 */
export const REDUCED = { out: 0.15, in: 0.15 } as const;

export type ChangeStyle = {
  /** The first person, arriving with the card. */
  first: boolean;
  /** 1 moving on, -1 going back. */
  forward: number;
  /** Along the edge the person is joined to, towards the Next side. */
  along: number;
  axis: 'x' | 'y';
  reduced: boolean;
  /**
   * The person leaving has a place of their own elsewhere on screen, such as
   * in a list, and moves there by a layout animation that the two share
   * (`layoutId`). They do not also leave where they are.
   */
  movesOut?: boolean;
};

/** Who the header shows: one person, or two and the connection between them. */
export type HeaderKind = 'person' | 'pair';

/** When part of a person's arrival starts, in seconds. */
export const arrival = (delay: number, first: boolean) =>
  first ? delay - MOTION.intro.lead : delay;

/**
 * Whether motion is skipped outright (by automated hosts) or reduced to
 * fades (for people who ask for less motion).
 */
export function useJoinedMotionMode() {
  const skip = Boolean(MotionGlobalConfig.skipAnimations);
  const reduced = useShouldSkipAnimations() && !skip;
  return { skip, reduced };
}

/**
 * How a change from one person to the next moves, from the direction of the
 * last change (null until there has been one) and where the person is joined
 * to the card.
 */
export function changeStyle({
  direction,
  beside,
  rtl,
  reduced,
}: {
  direction: Direction | null;
  beside: boolean;
  rtl: boolean;
  reduced: boolean;
}): ChangeStyle {
  const forward = direction === 'backwards' ? -1 : 1;
  return {
    first: direction === null,
    forward,
    // Above the card, the Next side is the reading-end side.
    along: forward * (!beside && rtl ? -1 : 1),
    axis: beside ? 'y' : 'x',
    reduced,
  };
}

const offset = (axis: ChangeStyle['axis'], by: number) =>
  axis === 'x' ? { x: by } : { y: by };

/**
 * One person, arriving along the edge they join from the direction of the
 * Next button, and shrinking away where they are as they leave.
 */
export const personVariants: Variants = {
  enter: ({ along, axis, reduced }: ChangeStyle) =>
    reduced
      ? { opacity: 0 }
      : {
          ...offset(axis, MOTION.shift * along),
          scale: MOTION.personScale,
          opacity: 0,
        },
  rest: ({ first, reduced }: ChangeStyle) =>
    reduced
      ? {
          opacity: 1,
          transition: {
            delay: first ? 0 : REDUCED.out,
            duration: REDUCED.in,
            ease: 'linear',
          },
        }
      : {
          x: 0,
          y: 0,
          scale: 1,
          opacity: 1,
          transition: {
            delay: arrival(MOTION.personIn.delay, first),
            type: 'spring',
            stiffness: MOTION.personIn.stiffness,
            damping: MOTION.personIn.damping,
            opacity: {
              delay: arrival(MOTION.personIn.delay, first),
              ...MOTION.personIn.fade,
            },
          },
        },
  leave: ({ reduced, movesOut }: ChangeStyle) => {
    // Nothing to animate here: the layout animation moves them away, and
    // they are removed at once.
    if (movesOut) return {};
    if (reduced) {
      return {
        opacity: 0,
        transition: { duration: REDUCED.out, ease: 'linear' },
      };
    }
    const { scale, ...transition } = MOTION.personOut;
    return { scale, opacity: 0, transition };
  },
};
