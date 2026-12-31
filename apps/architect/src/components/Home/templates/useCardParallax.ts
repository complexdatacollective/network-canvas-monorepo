import {
  type MotionStyle,
  type MotionValue,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  useTransform,
} from 'motion/react';
import { type RefObject, useEffect } from 'react';

import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';

/** The most that the nearest level of a card's artwork slides, in pixels. */
const CARD_SLIDE = 14;

/** The pose of a card that has keyboard focus. */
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
  style: MotionStyle &
    Record<
      '--px' | '--py' | '--nx' | '--ny' | '--up',
      MotionValue<number> | MotionValue<string>
    >;
  /** For an event of React, or one of the window. */
  onPointerMove: (event: {
    clientX: number;
    clientY: number;
    pointerType: string;
  }) => void;
  onPointerLeave: () => void;
  /** Call when the card gains keyboard focus, and with false when it loses it. */
  onFocusVisible: (focused: boolean) => void;
};

/**
 * Slides what is on a card with the cursor: the levels of its artwork, past
 * each other, and its text. The card itself stays still. The movement is a set
 * of springs, so nothing runs while the card is at rest. There is none for
 * touch, nor for a researcher who prefers reduced motion.
 */
export const useCardParallax = (
  card: RefObject<HTMLElement | null>,
  /** The sheet of paper, over which the cursor moves. */
  paper: RefObject<HTMLElement | null>,
  /** The most that the nearest level slides, in pixels. */
  slide = CARD_SLIDE,
): CardParallax => {
  const reduceMotion = usePrefersReducedMotion();

  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const targetUp = useMotionValue(0);
  const x = useSpring(targetX, springs.snap);
  const y = useSpring(targetY, springs.snap);
  const up = useSpring(targetUp, springs.snap);

  const px = useTransform(() => x.get() * slide);
  const py = useTransform(() => y.get() * slide * 0.85);
  const nx = useTransform(() => toDevicePixels(px.get()));
  const ny = useTransform(() => toDevicePixels(py.get()));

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

  useMotionValueEvent(up, 'change', (height) => {
    if (height === 0 && targetUp.get() === 0) {
      card.current?.removeAttribute('data-live');
    }
  });

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- puts the springs of Motion and the DOM at rest when the preference of the device changes while the levels are raised
  useEffect(() => {
    if (!reduceMotion) return;
    for (const value of [targetX, targetY, targetUp]) value.set(0);
    for (const value of [x, y, up]) value.jump(0);
    card.current?.removeAttribute('data-live');
  }, [card, reduceMotion, targetUp, targetX, targetY, up, x, y]);

  return {
    style: { '--px': px, '--py': py, '--nx': nx, '--ny': ny, '--up': up },
    onPointerMove: (event) => {
      if (reduceMotion || event.pointerType === 'touch') return;
      const box = paper.current?.getBoundingClientRect();
      if (!box) return;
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
