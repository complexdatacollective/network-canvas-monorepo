'use client';

import { spring } from 'motion/react';
import { type RefObject, useLayoutEffect } from 'react';

import { springs } from '../motion';
import { useShouldSkipAnimations } from './useSafeAnimate';

/**
 * Smooth changes of height, by real height: nothing is scaled, so text is
 * never stretched, and whatever follows the box or contains it moves with it.
 *
 * A change of content still changes the height of its box in one step. The
 * step is made up for by a margin of the opposite size under the box, which
 * then goes to nothing on a spring, so the box and its margin together go from
 * the old height to the new one. The margins of several steps add up, so a
 * change that interrupts another carries on from where that one is. They are
 * animations rather than styles, so nothing is left on the element after them.
 *
 * Boxes can be nested (a row in a list in a popover). The innermost box takes
 * up a step, so that the boxes around it never see it, and they follow its
 * margin frame by frame instead of starting springs of their own. In the same
 * way they follow a CSS transition of the height of something inside them.
 */
type Box = {
  element: HTMLElement;
  /** What the margin goes on: the element itself, or its last item. */
  getCarrier: () => HTMLElement | null;
  height: number;
  /** The time of the document's timeline that the height was read at. */
  measuredAt: CSSNumberish | null;
  /** Whether steps are smoothed yet. Until then the height is only read. */
  isSettled: boolean;
  revealsFocus: boolean;
  offsets: Set<Animation>;
};

const boxes = new Map<HTMLElement, Box>();
const offsetAnimations = new WeakSet<Animation>();

// Less than this is rounding.
const SMALLEST_STEP = 0.5;

const snapTiming = (() => {
  let timing: { duration: number; easing: string } | undefined;
  return () => {
    if (timing) return timing;
    const generator = spring({ keyframes: [0, 1], ...springs.snap });
    const points: number[] = [];
    const interval = 10;
    for (let time = 0; time < 2000; time += interval) {
      const { value, done } = generator.next(time);
      if (done) break;
      points.push(Math.round(value * 10_000) / 10_000);
    }
    const easing = `linear(${[...points, 1].join(', ')})`;
    timing = {
      duration: points.length * interval,
      easing: CSS.supports('transition-timing-function', easing)
        ? easing
        : 'ease-out',
    };
    return timing;
  };
})();

// The used height, which no transform changes. NaN where the element has no
// box of its own, as while it is not displayed.
const readHeight = (element: HTMLElement) =>
  Number.parseFloat(getComputedStyle(element).height);

const now = (element: HTMLElement) =>
  element.ownerDocument.timeline.currentTime;

const RESIZING = /height|block-size|grid-template-rows|margin|padding/;

/** Whether something inside the box is changing its height by itself. */
const isResizedFromWithin = ({ element }: Box) =>
  element
    .getAnimations({ subtree: true })
    .some(
      (animation) =>
        animation.effect instanceof KeyframeEffect &&
        animation.effect.target !== element &&
        (offsetAnimations.has(animation) ||
          (animation instanceof CSSTransition &&
            RESIZING.test(animation.transitionProperty))),
    );

/**
 * Keeps the field that has focus in a growing box in sight, frame by frame: where
 * the box is at the end of what scrolls, there is nothing to scroll to until
 * it has grown.
 */
const revealFocusWhileGrowing = (box: Box) => {
  requestAnimationFrame(() => {
    if (box.offsets.size === 0) return;
    const active = box.element.ownerDocument.activeElement;
    if (active !== null && box.element.contains(active)) {
      const field = active.closest('[data-field-name]') ?? active;
      field.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    revealFocusWhileGrowing(box);
  });
};

const makeUpFor = (box: Box, step: number) => {
  const carrier = box.getCarrier();
  if (carrier === null) return;
  const offset = carrier.animate(
    { marginBottom: [`${-step}px`, '0px'] },
    { ...snapTiming(), composite: 'add' },
  );
  offsetAnimations.add(offset);
  if (box.revealsFocus && step > 0 && box.offsets.size === 0) {
    revealFocusWhileGrowing(box);
  }
  box.offsets.add(offset);
  const forget = () => box.offsets.delete(offset);
  offset.addEventListener('finish', forget);
  offset.addEventListener('cancel', forget);
};

const record = (box: Box) => {
  const height = readHeight(box.element);
  if (Number.isNaN(height)) return;
  box.height = height;
  box.measuredAt = now(box.element);
};

const smoothSteps = () => {
  // From the end of the document to its start, which puts what is inside a
  // box before the box.
  const innermostFirst = [...boxes.values()].toSorted((one, other) =>
    one.element.compareDocumentPosition(other.element) &
    Node.DOCUMENT_POSITION_FOLLOWING
      ? 1
      : -1,
  );
  for (const box of innermostFirst) {
    const { height: previous, measuredAt } = box;
    const height = readHeight(box.element);
    if (Number.isNaN(height)) continue;
    const step = height - previous;
    // What is animated moves only as time does, so a difference at the time
    // of the last reading is all a step. Later it may be the animation's.
    const isFollowing =
      measuredAt !== now(box.element) && isResizedFromWithin(box);
    if (box.isSettled && !isFollowing && Math.abs(step) >= SMALLEST_STEP) {
      makeUpFor(box, step);
    }
    record(box);
  }
};

// A mutation is reported before anything is drawn, and before Motion measures
// the layout, so that a step is made up for before either sees it.
let mutations: MutationObserver | null = null;
// A box also changes with no mutation, as when the window does or a transition
// inside it runs. That is followed as it is.
let resizes: ResizeObserver | null = null;

// Not `style`, which is what an animation driven by script writes on every
// frame: that is followed as it is too. A list's row that is on its way out is
// `inert`, and no longer takes up room.
const observeMutations = (element: HTMLElement) =>
  mutations?.observe(element, {
    attributeFilter: ['class', 'hidden', 'inert'],
    characterData: true,
    childList: true,
    subtree: true,
  });

const addBox = (box: Box) => {
  mutations ??= new MutationObserver(smoothSteps);
  resizes ??= new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const resized =
        target instanceof HTMLElement ? boxes.get(target) : undefined;
      if (resized) record(resized);
    }
  });
  boxes.set(box.element, box);
  observeMutations(box.element);
  resizes.observe(box.element);
};

const removeBox = (box: Box) => {
  boxes.delete(box.element);
  for (const offset of box.offsets) offset.cancel();
  resizes?.unobserve(box.element);
  // There is no way to stop observing one element for mutations. Those that
  // are waiting to be reported are of the change that is taking the box away,
  // and may have resized the boxes that stay.
  const waiting = mutations?.takeRecords() ?? [];
  mutations?.disconnect();
  for (const element of boxes.keys()) observeMutations(element);
  if (waiting.length > 0) queueMicrotask(smoothSteps);
};

type SmoothHeightOptions = {
  /**
   * Whether steps are smoothed; otherwise the box is as high as its content
   * at every moment.
   */
  enabled?: boolean;
  /** The box opens from nothing, rather than at its own height. */
  opens?: boolean;
  /**
   * The box takes the first frames to settle at its height, as a popup does
   * that is measured before it is placed.
   */
  settles?: boolean;
  /** Keep the control that has focus in sight as the box grows. */
  revealsFocus?: boolean;
  /**
   * Where the margin goes, for a box whose own margin would not do: a list
   * that is drawn round its rows puts it under the last of them.
   */
  getCarrier?: (element: HTMLElement) => HTMLElement | null;
};

/**
 * Smooths the changes in height of an element whose height is that of its
 * content. The element must have no bottom margin that its parent collapses,
 * and what the element is in must clip it, because for a moment it is taller
 * than the space it takes up. Without animations, or with reduced motion, the
 * element is left alone.
 */
export default function useSmoothHeight(
  ref: RefObject<HTMLElement | null>,
  {
    enabled = true,
    opens = false,
    settles = false,
    revealsFocus = false,
    getCarrier,
  }: SmoothHeightOptions = {},
) {
  const skip = useShouldSkipAnimations() || !enabled;

  // How the box starts matters only as it mounts.
  useLayoutEffect(() => {
    const element = ref.current;
    if (skip || element === null || typeof element.animate !== 'function') {
      return undefined;
    }
    const box: Box = {
      element,
      getCarrier: () => (getCarrier ? getCarrier(element) : element),
      height: 0,
      measuredAt: null,
      isSettled: !settles,
      revealsFocus,
      offsets: new Set(),
    };
    if (!opens) record(box);
    addBox(box);
    let frame: number | undefined;
    if (settles) {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          record(box);
          box.isSettled = true;
        });
      });
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      removeBox(box);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies -- `opens` is read once
  }, [ref, skip, settles, revealsFocus, getCarrier]);
}
