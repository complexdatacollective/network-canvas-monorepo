import {
  cubicBezier,
  easeOut,
  type TargetAndTransition,
  type Transition,
  type Variants,
} from 'motion/react';
import { describe, expect, it } from 'vitest';

import type { Direction } from '../../../types';
import {
  arrival,
  type ChangeStyle,
  changeStyle,
  FIRST_ARRIVAL,
  MOTION,
  personVariants,
  REDUCED,
} from '../motion';

/** A variant as Motion resolves it for an element whose `custom` is given. */
const resolve = (
  variants: Variants,
  name: string,
  custom: ChangeStyle,
): TargetAndTransition => {
  const variant = variants[name];
  const resolved =
    typeof variant === 'function' ? variant(custom, {}, {}) : variant;
  if (resolved === undefined || typeof resolved === 'string') {
    throw new Error(`The variant "${name}" resolves to no target.`);
  }
  return resolved;
};

const transitionOf = (target: TargetAndTransition): Transition => {
  if (!target.transition) throw new Error('The target has no transition.');
  return target.transition;
};

type Layout = { beside: boolean; rtl: boolean };

/** Every way a stage can be laid out and read. */
const layouts: Layout[] = [
  { beside: false, rtl: false },
  { beside: false, rtl: true },
  { beside: true, rtl: false },
  { beside: true, rtl: true },
];

const first = (layout: Layout) =>
  changeStyle({ direction: null, ...layout, reduced: false });

const later = (direction: Direction, layout: Layout) =>
  changeStyle({ direction, ...layout, reduced: false });

/** The progress of a cubic Bézier ease at each tenth of its duration. */
const samples = (ease: unknown) => {
  if (!Array.isArray(ease) || ease.length !== 4) {
    throw new Error('The ease is not a cubic Bézier.');
  }
  const [x1, y1, x2, y2] = ease as [number, number, number, number];
  const curve = cubicBezier(x1, y1, x2, y2);
  return Array.from({ length: 11 }, (_, tenth) => curve(tenth / 10));
};

describe('personVariants', () => {
  describe('for the first person', () => {
    it.each(layouts)(
      'starts them where they will stay, at the size a person leaving shrinks to (beside: $beside, rtl: $rtl)',
      (layout) => {
        const enter = resolve(personVariants, 'enter', first(layout));

        expect(enter).toEqual({ scale: MOTION.personOut.scale, opacity: 0 });
        expect(enter).not.toHaveProperty('x');
        expect(enter).not.toHaveProperty('y');
      },
    );

    it('grows them into place as a person leaving shrinks away, run backwards in time', () => {
      const rest = resolve(
        personVariants,
        'rest',
        first({ beside: false, rtl: false }),
      );
      const transition = transitionOf(rest);

      expect(rest).toMatchObject({ scale: 1, opacity: 1 });
      expect(transition).not.toHaveProperty('type');
      expect(transition.duration).toBe(MOTION.personOut.duration);
      expect(transition.delay).toBe(arrival(MOTION.personIn.delay, true));

      // Leaving, a person's progress at each moment is their progress
      // arriving at the same distance from the end.
      const leaving = samples(MOTION.personOut.ease);
      const arriving = samples(transition.ease);
      arriving.forEach((progress, tenth) => {
        expect(progress).toBeCloseTo(1 - leaving[10 - tenth]!, 6);
      });
    });

    it('has finished arriving before the join takes hold of them and their answers appear', () => {
      // A tolerance of a nanosecond allows for the rounding of the sums.
      const arrived = FIRST_ARRIVAL.end - 1e-9;

      expect(arrival(MOTION.grab.delay, true)).toBeGreaterThanOrEqual(arrived);
      expect(arrival(MOTION.pair.grab.delay, true)).toBeGreaterThanOrEqual(
        arrived,
      );
      expect(arrival(MOTION.answersIn.delay, true)).toBeGreaterThanOrEqual(
        arrived,
      );
    });
  });

  describe('for each person after the first', () => {
    // Above the card a person arrives across it from the Next side, which is
    // the reading-end side. Beside the card they arrive down it, moving on.
    it.each([
      ['forwards', false, false, 'x', 1],
      ['forwards', false, true, 'x', -1],
      ['backwards', false, false, 'x', -1],
      ['backwards', false, true, 'x', 1],
      ['forwards', true, false, 'y', 1],
      ['forwards', true, true, 'y', 1],
      ['backwards', true, false, 'y', -1],
      ['backwards', true, true, 'y', -1],
    ] as const)(
      'brings them in along the edge they join, moving %s (beside: %s, rtl: %s)',
      (direction, beside, rtl, axis, sign) => {
        const change = later(direction, { beside, rtl });
        const enter = resolve(personVariants, 'enter', change);
        const rest = resolve(personVariants, 'rest', change);

        expect(enter).toEqual({
          [axis]: MOTION.shift * sign,
          scale: MOTION.personScale,
          opacity: 0,
        });
        expect(rest).toEqual({
          x: 0,
          y: 0,
          scale: 1,
          opacity: 1,
          transition: {
            delay: MOTION.personIn.delay,
            type: 'spring',
            stiffness: MOTION.personIn.stiffness,
            damping: MOTION.personIn.damping,
            opacity: { delay: MOTION.personIn.delay, ...MOTION.personIn.fade },
          },
        });
      },
    );
  });

  it('shrinks everyone away where they are as they leave, with the ease that Motion gives a transition with no ease', () => {
    const leave = resolve(
      personVariants,
      'leave',
      later('forwards', { beside: false, rtl: false }),
    );

    expect(leave).toEqual({
      scale: MOTION.personOut.scale,
      opacity: 0,
      transition: {
        delay: MOTION.personOut.delay,
        duration: MOTION.personOut.duration,
        ease: MOTION.personOut.ease,
      },
    });
    const curve = samples(MOTION.personOut.ease);
    curve.forEach((progress, tenth) => {
      expect(progress).toBeCloseTo(easeOut(tenth / 10), 6);
    });
  });

  describe('with reduced motion', () => {
    it.each([
      ['the first person', null, 0],
      ['each person after the first', 'forwards', REDUCED.out],
    ] as const)('fades %s in and out in place', (_, direction, delay) => {
      const change = changeStyle({
        direction,
        beside: false,
        rtl: false,
        reduced: true,
      });

      expect(resolve(personVariants, 'enter', change)).toEqual({ opacity: 0 });
      expect(resolve(personVariants, 'rest', change)).toEqual({
        opacity: 1,
        transition: { delay, duration: REDUCED.in, ease: 'linear' },
      });
      expect(resolve(personVariants, 'leave', change)).toEqual({
        opacity: 0,
        transition: { duration: REDUCED.out, ease: 'linear' },
      });
    });
  });
});
