'use client';

import { type RefObject, useLayoutEffect, useState } from 'react';

export type JoinedFrame = {
  /**
   * The stage has been measured. Until it has, the rest is a guess: nobody
   * should be shown or start to arrive, since which edge they join, and so
   * which way they arrive from, is not yet known.
   */
  measured: boolean;
  /** The stage is wider than it is tall. */
  landscape: boolean;
  /** The stage's content is taller than the stage, so it scrolls. */
  overflows: boolean;
  rtl: boolean;
  /** The header's width and height, in px. */
  width: number;
  height: number;
};

/**
 * Measures the stage that a header and its card are laid out in, so the
 * layout and the direction people move in follow the same reading of it. A
 * header that can sit beside its card (the per-alter forms) sits beside it
 * while the stage is wider than it is tall, and above it otherwise; a header
 * that is always above its card (the census) does not read `landscape`.
 * `bodyRef` is the content of a stage that scrolls; a stage that never
 * scrolls leaves it out.
 */
export function useJoinedFrame(
  stageRef: RefObject<HTMLElement | null>,
  pinRef: RefObject<HTMLElement | null>,
  bodyRef?: RefObject<HTMLElement | null>,
) {
  const [frame, setFrame] = useState<JoinedFrame>({
    measured: false,
    landscape: true,
    overflows: false,
    rtl: false,
    width: 0,
    height: 0,
  });
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const body = bodyRef?.current;
    const pin = pinRef.current;
    if (!stage || !pin || (bodyRef && !body)) return undefined;
    const measure = () => {
      const next = {
        measured: true,
        landscape: stage.clientWidth > stage.clientHeight,
        overflows: stage.scrollHeight > stage.clientHeight + 1,
        rtl: getComputedStyle(stage).direction === 'rtl',
        width: pin.offsetWidth,
        height: pin.offsetHeight,
      };
      setFrame((known) =>
        known.measured &&
        known.landscape === next.landscape &&
        known.overflows === next.overflows &&
        known.rtl === next.rtl &&
        known.width === next.width &&
        known.height === next.height
          ? known
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    if (body) observer.observe(body);
    observer.observe(pin);
    return () => observer.disconnect();
  }, [stageRef, bodyRef, pinRef]);
  return frame;
}
