'use client';

import {
  animate,
  type AnimationPlaybackControls,
  type MotionStyle,
  useMotionValue,
  useTransform,
} from 'motion/react';
import { useEffect, useRef } from 'react';

type AlertIconMotionVariant =
  | 'default'
  | 'info'
  | 'destructive'
  | 'success'
  | 'warning'
  | 'accent';

/**
 * The illustrated icons are drawn on a grid 180 units wide. Distances below
 * are given in those units so that each movement keeps its proportions at
 * every icon size.
 */
const ICON_GRID = 180;

/** The pause after the alert scrolls into view, in seconds. */
const START_DELAY = 0.15;

const fadeIn = { duration: 0.08, delay: START_DELAY } as const;

/**
 * A spring with some mass. The mass makes the movement feel heavy, and the
 * damping ratio (below 1) decides how much it bounces before it settles.
 *
 * It starts at rest unless a velocity is given: Motion would otherwise carry
 * over the velocity of the jump to the starting position.
 */
function weightedSpring(
  stiffness: number,
  mass: number,
  dampingRatio: number,
  delay = START_DELAY,
) {
  return {
    type: 'spring' as const,
    stiffness,
    mass,
    damping: 2 * dampingRatio * Math.sqrt(stiffness * mass),
    delay,
    velocity: 0,
  };
}

/**
 * Today's shake, which the interview theme keeps for every variant.
 */
const SHAKE = {
  delay: 0.3,
  duration: 0.82,
  ease: [0.36, 0.07, 0.19, 0.97],
} as const;

/**
 * Animates an alert's icon once, when the alert first scrolls into view.
 *
 * Inside the interview theme every icon shakes, as it always has. Elsewhere
 * each variant has its own movement, and the illustrated icons move their
 * parts (`data-icon-part`) as well as the whole icon. A custom icon has no
 * parts, so only the whole icon moves.
 */
export function useAlertIconMotion(variant: AlertIconMotionVariant) {
  const unit = useRef(1);
  const squashes = useRef(false);
  const tiltPerUnit = useRef(0);
  const running = useRef<AnimationPlaybackControls[]>([]);

  const opacity = useMotionValue(1);
  const lift = useMotionValue(0);
  const shift = useMotionValue(0);
  const turn = useMotionValue(0);
  const scale = useMotionValue(1);
  const originY = useMotionValue(0.5);

  // A sign that would sink below where it rests squashes instead.
  const y = useTransform(lift, (value) =>
    squashes.current ? Math.min(value, 0) : value,
  );
  const scaleX = useTransform(lift, (value) =>
    squashes.current && value > 0 ? 1 + (value / unit.current) * 0.008 : 1,
  );
  const scaleY = useTransform(lift, (value) =>
    squashes.current && value > 0 ? 1 - (value / unit.current) * 0.009 : 1,
  );
  // A sign pushed sideways tips on its base as it moves.
  const rotate = useTransform(
    () => turn.get() + (shift.get() / unit.current) * tiltPerUnit.current,
  );

  useEffect(
    () => () => {
      for (const controls of running.current) controls.stop();
    },
    [],
  );

  const style: MotionStyle = {
    opacity,
    x: shift,
    y,
    rotate,
    scale,
    scaleX,
    scaleY,
    originY,
  };

  function play(icon: HTMLElement) {
    const run = running.current;
    const part = (name: string) =>
      icon.querySelector<SVGGElement>(`[data-icon-part="${name}"]`);

    if (icon.closest('[data-theme-interview]')) {
      originY.jump(0.5);
      run.push(
        animate(turn, [-12, 8, -6, 3, 0], SHAKE),
        animate(scale, [1, 1.14, 1], SHAKE),
      );
      return;
    }

    unit.current = icon.offsetWidth / ICON_GRID;
    const u = unit.current;
    squashes.current = false;
    tiltPerUnit.current = 0;
    originY.jump(1);
    opacity.jump(0);
    run.push(animate(opacity, 1, fadeIn));

    switch (variant) {
      case 'info': {
        // Drops into place, then the rays spring out as if switched on.
        const drop = weightedSpring(600, 2, 0.4);
        lift.jump(-26 * u);
        scale.jump(0.82);
        run.push(animate(lift, 0, drop), animate(scale, 1, drop));
        const rays = part('rays');
        if (rays) {
          const after = START_DELAY + 0.18;
          run.push(
            animate(
              rays,
              { scale: [0.4, 1], opacity: [0, 1] },
              {
                scale: weightedSpring(500, 1, 0.35, after),
                opacity: { duration: 0.1, delay: after },
              },
            ),
          );
        }
        break;
      }
      case 'accent': {
        // Rocks on its base like a lamp that has been touched, and settles.
        turn.jump(-20);
        run.push(animate(turn, 0, weightedSpring(400, 2.5, 0.28)));
        const rays = part('rays');
        if (rays) {
          const after = START_DELAY + 0.25;
          run.push(
            animate(
              rays,
              { scale: [0.85, 1], opacity: [0.15, 1] },
              {
                scale: weightedSpring(400, 1, 0.4, after),
                opacity: { duration: 0.2, delay: after },
              },
            ),
          );
        }
        break;
      }
      case 'success': {
        // The badge turns and grows into place, the ribbons drop in behind
        // it, and the tick pops in last.
        const stamp = weightedSpring(520, 1.6, 0.38);
        const badge = part('badge');
        if (badge) {
          run.push(
            animate(badge, { rotate: [-20, 0], scale: [0.55, 1] }, stamp),
          );
        } else {
          originY.jump(0.5);
          turn.jump(-20);
          scale.jump(0.55);
          run.push(animate(turn, 0, stamp), animate(scale, 1, stamp));
        }
        const ribbons = part('ribbons');
        if (ribbons) {
          const after = START_DELAY + 0.1;
          run.push(
            animate(
              ribbons,
              { y: [-34, 0], opacity: [0, 1] },
              {
                y: weightedSpring(520, 1.6, 0.45, after),
                opacity: { duration: 0.1, delay: after },
              },
            ),
          );
        }
        const tick = part('tick');
        if (tick) {
          run.push(
            animate(
              tick,
              { scale: [0, 1] },
              weightedSpring(600, 1, 0.35, START_DELAY + 0.16),
            ),
          );
        }
        break;
      }
      case 'warning': {
        // Dropped a short way, it lands with a squash and a small hop, and
        // the exclamation mark settles a moment later.
        squashes.current = true;
        lift.jump(-60 * u);
        run.push(animate(lift, 0, weightedSpring(500, 2.5, 0.35)));
        const mark = part('mark');
        if (mark) {
          const stopWatching = lift.on('change', (value) => {
            if (value <= 0) return;
            stopWatching();
            run.push(
              animate(
                mark,
                { y: 0 },
                { ...weightedSpring(700, 1, 0.3, 0), velocity: 260 },
              ),
            );
          });
        }
        break;
      }
      case 'destructive': {
        // Knocked sideways, it shudders on its base and comes to rest.
        tiltPerUnit.current = 0.25;
        run.push(
          animate(shift, 0, {
            ...weightedSpring(900, 2, 0.22),
            velocity: 420 * u,
          }),
        );
        break;
      }
      case 'default':
        break;
    }
  }

  return { style, play };
}
