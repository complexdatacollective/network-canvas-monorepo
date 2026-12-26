import { clamp } from 'es-toolkit';
import { useMotionValue } from 'motion/react';
import { type RefObject, useLayoutEffect, useRef } from 'react';

import { prefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { scrollParent } from '@codaco/fresco-ui/utils/scrollParent';

import { coveredAt } from '../fields/hostBars.ts';
import type { MapDrawing } from './layout.ts';
import type { MapViewport } from './view.ts';

/** What is brought into view stays this far from the edges of the page. */
const CLEAR = 24;

/** How far a range is outside another one, or its start when it is longer. */
const outside = (from: number, to: number, low: number, high: number) => {
  if (from < low || to - from > high - low) return from - low;
  return Math.max(to - high, 0);
};

/**
 * A map that is part of a page: the page scrolls up and down, and a drawing
 * that is wider than the page scrolls sideways in `frameRef`.
 */
export const usePageView = ({
  frameRef,
  drawingRef,
  probeRef,
  drawing,
  width,
  hasFonts,
}: Readonly<{
  frameRef: RefObject<HTMLElement | null>;
  /** The element at the top left corner of the drawing. */
  drawingRef: RefObject<HTMLElement | null>;
  /** Says how much of the page the bars of the host cover. */
  probeRef: RefObject<HTMLElement | null>;
  drawing: MapDrawing;
  /** The width that there is for the drawing, or null before it is known. */
  width: number | null;
  hasFonts: boolean;
}>): Readonly<{ view: MapViewport; left: number }> => {
  const scale = useMotionValue(1);
  /** The width at which the default path was last put in the middle. */
  const centredAt = useRef<number | null>(null);
  const { path } = drawing;
  const isWide = width !== null && drawing.width > width;

  useLayoutEffect(() => {
    if (width === null || !hasFonts || centredAt.current === width) return;
    centredAt.current = width;
    const frame = frameRef.current;
    const corner = drawingRef.current?.getBoundingClientRect();
    if (
      !isWide ||
      frame === null ||
      corner === undefined ||
      frame.contains(document.activeElement)
    ) {
      return;
    }
    const box = frame.getBoundingClientRect();
    frame.scrollBy({
      left: corner.left + path - (box.left + box.right) / 2,
      behavior: 'instant',
    });
  }, [width, hasFonts, isWide, path, frameRef, drawingRef]);

  const scroller = () => scrollParent(frameRef.current);

  const bounds = () => {
    const frame = frameRef.current;
    const page = scroller();
    if (frame === null || page === null) return null;
    const { left, right } = frame.getBoundingClientRect();
    const covered = coveredAt(probeRef.current);
    const box =
      page === document.scrollingElement
        ? { top: 0, bottom: window.innerHeight }
        : page.getBoundingClientRect();
    return {
      left,
      right,
      top: box.top + covered.top,
      bottom: box.bottom - covered.bottom,
    };
  };

  const view: MapViewport = {
    scale,
    bounds,
    isFar: () => false,
    toDrawing: (clientX, clientY) => {
      const corner = drawingRef.current?.getBoundingClientRect();
      return {
        x: clientX - (corner?.left ?? 0),
        y: clientY - (corner?.top ?? 0),
      };
    },
    panBy: (dx, dy) => {
      frameRef.current?.scrollBy({ left: -dx, behavior: 'instant' });
      scroller()?.scrollBy({ top: -dy, behavior: 'instant' });
    },
    show: (box, room = 0) => {
      const frame = frameRef.current;
      const corner = drawingRef.current?.getBoundingClientRect();
      const seen = bounds();
      if (frame === null || corner === undefined || seen === null) return;
      const behavior = prefersReducedMotion(frame) ? 'instant' : 'smooth';
      const x = corner.left + box.x;
      const y = corner.top + box.y;
      const across = outside(x, x + box.width, seen.left, seen.right);
      const down = outside(
        y,
        y + box.height,
        seen.top + CLEAR + room,
        seen.bottom - CLEAR - room,
      );
      if (across !== 0) frame.scrollBy({ left: across, behavior });
      if (down !== 0) scroller()?.scrollBy({ top: down, behavior });
    },
  };

  // The default path is in the middle unless that would hide a branch.
  const left =
    width === null || isWide
      ? 0
      : clamp(width / 2 - path, 0, width - drawing.width);
  return { view, left };
};
