import {
  type MotionValue,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import { type PointerEvent, type RefObject, useEffect } from 'react';

import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

import type { CardMode } from './wallLayout';

/** The most that a card tilts, in degrees. */
const TILT = 7.5;
/** The most that the nearest level of the artwork slides, in pixels. */
const SLIDE = 14;

/**
 * How much of the movement a card shows. An open card does not tilt, because
 * the researcher is reading and scrolling in it. A slim card tilts little
 * along its long side, whose ends would otherwise move far.
 */
const STRENGTH: Record<
  CardMode | 'closed',
  { tiltX: number; tiltY: number; slide: number; raise: number }
> = {
  closed: { tiltX: 0.85, tiltY: 1, slide: 1, raise: 1 },
  open: { tiltX: 0, tiltY: 0, slide: 0.85, raise: 0.6 },
  band: { tiltX: 0.5, tiltY: 0.18, slide: 0.55, raise: 0.6 },
  tall: { tiltX: 0.2, tiltY: 0.6, slide: 0.55, raise: 0.6 },
  corner: { tiltX: 0.5, tiltY: 0.6, slide: 0.55, raise: 0.6 },
};

/** The pose of a card that has keyboard focus: tilted towards its text. */
const FOCUS_POSE = { x: -0.5, y: -0.6, up: 0.8 };
const REST_POSE = { x: 0, y: 0, up: 0 };

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** The text comes to rest on whole device pixels, so that it stays sharp. */
const toDevicePixels = (value: number) => {
  const ratio = window.devicePixelRatio || 1;
  return `${Math.round(value * 0.16 * ratio) / ratio}px`;
};

type Pose = typeof REST_POSE;

type CardParallax = {
  style: Record<
    '--px' | '--py' | '--rx' | '--ry' | '--nx' | '--ny' | '--up',
    MotionValue<number> | MotionValue<string>
  >;
  onPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave: () => void;
  /** Call when the card gains keyboard focus, and with false when it loses it. */
  onFocusVisible: (focused: boolean) => void;
};

/**
 * Tilts a card towards the cursor and slides the levels of its artwork past
 * each other. The movement is a set of springs, so nothing runs while the card
 * is at rest. There is none for touch, nor for a researcher who prefers
 * reduced motion.
 */
export const useCardParallax = (
  card: RefObject<HTMLElement | null>,
  mode: CardMode | undefined,
): CardParallax => {
  const reduceMotion = usePrefersReducedMotion();
  const strength = STRENGTH[mode ?? 'closed'];

  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const targetUp = useMotionValue(0);
  const x = useSpring(targetX, springs.snap);
  const y = useSpring(targetY, springs.snap);
  const up = useSpring(targetUp, springs.snap);

  const px = useTransform(() => x.get() * SLIDE * strength.slide);
  const py = useTransform(() => y.get() * SLIDE * strength.slide * 0.85);
  const rx = useTransform(() => `${-y.get() * TILT * strength.tiltX}deg`);
  const ry = useTransform(() => `${x.get() * TILT * strength.tiltY}deg`);
  const raise = useTransform(() => up.get() * strength.raise);
  const isOpen = mode === 'open';
  const nx = useTransform(() => toDevicePixels(isOpen ? 0 : px.get()));
  const ny = useTransform(() => toDevicePixels(isOpen ? 0 : py.get()));

  const moveTo = (pose: Pose) => {
    // `data-live` puts the levels on layers of their own while they move.
    // They leave them when the spring comes to rest, or here if a cursor that
    // crossed the card within one frame never moved it.
    if (pose.up > 0) card.current?.setAttribute('data-live', '');
    else if (up.get() === 0) card.current?.removeAttribute('data-live');
    targetX.set(pose.x);
    targetY.set(pose.y);
    targetUp.set(pose.up);
  };

  useEffect(
    () =>
      up.on('change', (height) => {
        if (height === 0 && targetUp.get() === 0) {
          card.current?.removeAttribute('data-live');
        }
      }),
    [card, targetUp, up],
  );

  // The preference can change while a card is raised.
  useEffect(() => {
    if (!reduceMotion) return;
    for (const value of [targetX, targetY, targetUp]) value.set(0);
    for (const value of [x, y, up]) value.jump(0);
    card.current?.removeAttribute('data-live');
  }, [card, reduceMotion, targetUp, targetX, targetY, up, x, y]);

  return {
    style: {
      '--px': px,
      '--py': py,
      '--rx': rx,
      '--ry': ry,
      '--nx': nx,
      '--ny': ny,
      '--up': raise,
    },
    onPointerMove: (event) => {
      if (reduceMotion || event.pointerType === 'touch') return;
      const box = event.currentTarget.getBoundingClientRect();
      moveTo({
        x: clamp(((event.clientX - box.left) / box.width) * 2 - 1),
        y: clamp(((event.clientY - box.top) / box.height) * 2 - 1),
        up: 1,
      });
    },
    onPointerLeave: () => moveTo(REST_POSE),
    onFocusVisible: (focused) => {
      if (reduceMotion) return;
      moveTo(focused ? FOCUS_POSE : REST_POSE);
    },
  };
};
