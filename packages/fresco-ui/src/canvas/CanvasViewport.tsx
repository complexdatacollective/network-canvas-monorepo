'use client';

import { motion } from 'motion/react';
import type {
  FocusEventHandler,
  KeyboardEvent,
  MouseEventHandler,
  ReactNode,
  RefObject,
} from 'react';

import { cx } from '../utils/cva';
import {
  ARROW_DIRECTIONS,
  nearestInDirection,
  type Point,
} from './spatialNavigation';
import type { PanZoom, ZoomFocus } from './usePanZoom';

/** How far one press of + or − zooms, as a power of two. The zoom buttons
 * step by the same. */
export const ZOOM_STEP = 0.5;

/**
 * Zooms the canvas for + or −, wherever the key is pressed: about `focus`,
 * kept in view, or else about the middle. Other keys, keys already handled
 * and keys typed into a text field are left alone. Whether it zoomed.
 */
export function zoomForKey(
  event: KeyboardEvent<HTMLElement>,
  panZoom: PanZoom,
  focus?: ZoomFocus,
): boolean {
  const { target } = event;
  const typing =
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable);
  if (
    typing ||
    event.defaultPrevented ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  ) {
    return false;
  }
  const exponent =
    event.key === '+' || event.key === '='
      ? ZOOM_STEP
      : event.key === '-' || event.key === '_'
        ? -ZOOM_STEP
        : 0;
  if (exponent === 0) return false;
  event.preventDefault();
  panZoom.zoomBy(exponent, focus);
  return true;
}

/**
 * Where an element's centre sits in the page's layout: from layout offsets,
 * which the canvas's zoom and any animation under way do not change, so
 * positions compare alike at every zoom.
 */
const layoutCentreOf = (element: HTMLElement): Point => {
  let x = element.offsetWidth / 2;
  let y = element.offsetHeight / 2;
  let current: Element | null = element;
  while (current instanceof HTMLElement) {
    x += current.offsetLeft;
    y += current.offsetTop;
    current = current.offsetParent;
  }
  return { x, y };
};

/**
 * Moves keyboard focus from one item to the nearest in the arrow key's
 * direction, by where they sit on the canvas. Items that are disabled are
 * passed over. Other keys are left alone. Whether it was an arrow key, and so
 * is handled, even when nothing lies that way.
 */
export function focusNeighbourInDirection(
  items: ReadonlyMap<string, HTMLElement>,
  fromId: string,
  event: KeyboardEvent<HTMLElement>,
): boolean {
  const direction = ARROW_DIRECTIONS[event.key];
  if (!direction) return false;
  event.preventDefault();
  const current = items.get(fromId);
  if (!current) return true;
  const candidates = new Map<string, Point>();
  for (const [id, element] of items) {
    if (id !== fromId && !element.matches(':disabled')) {
      candidates.set(id, layoutCentreOf(element));
    }
  }
  const next = nearestInDirection(
    layoutCentreOf(current),
    candidates,
    direction,
  );
  if (next) items.get(next)?.focus();
  return true;
}

export type CanvasViewportProps = {
  viewportRef: RefObject<HTMLElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  panZoom: PanZoom;
  /** The accessible name of the region. */
  label: string;
  /** Classes of the layer that is panned and zoomed, such as the padding
   * around what is drawn. */
  contentClassName?: string;
  /** Drawn over the canvas, outside the panned and zoomed content. */
  overlay?: ReactNode;
  /** Drawn after the content, outside the panned and zoomed layer: what is
   * placed here comes after the content in focus order, and can be lifted
   * over everything else. */
  foreground?: ReactNode;
  /** Keys the canvas does not handle itself (it handles + and −). */
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  /** Whether a press on the canvas gives the region the focus, so that the
   * canvas has its keys although no item in it has the focus. The region is
   * not a stop for the Tab key. */
  isFocusable?: boolean;
  onBlur?: FocusEventHandler<HTMLElement>;
  onClick?: MouseEventHandler<HTMLElement>;
  /** What + and − keep in view when focus is on `target`, inside the
   * canvas. Without it, the focused element itself. */
  zoomFocus?: (target: HTMLElement) => ZoomFocus | undefined;
  /** The region's test id; the content layer's is the same with `-content`
   * after it. */
  testId?: string;
  /** What is drawn, as a single element: its children are what is kept on
   * screen. */
  children: ReactNode;
};

/**
 * A canvas that is dragged to pan, and zoomed with the wheel, a pinch
 * (`usePanZoom`), or + and − from the keyboard, about the middle, or about
 * the item focused, which stays in view. It is clipped rather than
 * scrollable, so whatever focuses an item off screen pans to it
 * (`bringIntoView`) instead of scrolling. Announced as a region with the
 * given label.
 */
export function CanvasViewport({
  viewportRef,
  contentRef,
  panZoom,
  label,
  contentClassName,
  overlay,
  foreground,
  onKeyDown,
  isFocusable = false,
  onBlur,
  onClick,
  zoomFocus,
  testId,
  children,
}: CanvasViewportProps) {
  // Focus inside the content, or in what is drawn over it, is kept in view
  // as it zooms.
  const focusOf = (target: EventTarget): ZoomFocus | undefined => {
    if (
      !(target instanceof HTMLElement) ||
      target === viewportRef.current ||
      !viewportRef.current?.contains(target)
    ) {
      return undefined;
    }
    return zoomFocus ? zoomFocus(target) : { elements: [target] };
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (zoomForKey(event, panZoom, focusOf(event.target))) return;
    onKeyDown?.(event);
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- delegated: keys and clicks reach the region from the focusable items drawn inside it; the region itself is not a control.
    <section
      ref={viewportRef}
      aria-label={label}
      tabIndex={isFocusable ? -1 : undefined}
      className="relative min-h-0 w-full flex-1 cursor-grab touch-none overflow-clip select-none"
      onKeyDown={handleKeyDown}
      onBlur={onBlur}
      onClick={onClick}
      data-testid={testId}
    >
      {overlay}
      <motion.div
        ref={contentRef}
        data-testid={testId && `${testId}-content`}
        // oxlint-disable-next-line tailwindcss/enforce-logical -- panned and zoomed by a transform from the top left
        className={cx('absolute top-0 left-0 w-max', contentClassName)}
        style={{
          x: panZoom.x,
          y: panZoom.y,
          scale: panZoom.scale,
          transformOrigin: '0 0',
        }}
      >
        {children}
      </motion.div>
      {foreground}
    </section>
  );
}
