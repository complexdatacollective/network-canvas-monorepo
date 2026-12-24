'use client';

import { useGesture } from '@use-gesture/react';
import {
  animate,
  type AnimationPlaybackControls,
  type MotionValue,
  useMotionValue,
} from 'motion/react';
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';

import { useShouldSkipAnimations } from '../hooks/useSafeAnimate';

const MIN_SCALE = 0.3;
const MAX_SCALE = 2.5;
// The most a fit zooms in: things are never drawn larger than their natural
// size unless the person zooms in themselves. Small content is shown at its
// natural size, and large content zoomed out as far as it must be to fit.
const FIT_MAX_SCALE = 1;
// How much of the content stays on screen, at least, however far it is
// dragged away.
const KEEP_VISIBLE = 120;
// A press that moves less than this does not pan.
const DRAG_THRESHOLD = 5;

const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * The zoom a wheel event asks for, as a power of two. Browsers and devices
 * report wheel movement very differently: a Windows mouse notch is 100 pixels,
 * Firefox counts lines, and a macOS trackpad sends many small deltas, with a
 * pinch arriving as a wheel event with the control key held. These are the
 * weights d3-zoom uses, which make each of them feel alike: a notch is about
 * an eighth, a trackpad swipe a steady glide, a pinch tracks the fingers.
 */
function wheelZoom(event: WheelEvent) {
  const perUnit =
    event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 0.05
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? 1
        : 0.002;
  // A single event never zooms by more than half or double, whatever a
  // device's momentum reports.
  return clamp(-event.deltaY * perUnit * (event.ctrlKey ? 10 : 1), -1, 1);
}

/** Where the content sits: its offset in the viewport, and its scale. */
export type View = { x: number; y: number; scale: number };

/** How far in from each edge of the viewport something covers it. */
export type Insets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

/** A rectangle, in the content's own (unscaled) units or in viewport pixels. */
export type Box = { left: number; top: number; right: number; bottom: number };

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
// How far in from the viewport's edges something is brought into view, when
// nothing covers them.
const MARGIN: Insets = { top: 24, right: 24, bottom: 24, left: 24 };

/**
 * Keeps something of the content on screen, whatever offset is asked for: the
 * offset nearest to it at which at least `keep` pixels (or all, if they are
 * smaller) of one of `boxes` (in the content, unscaled) lie inside the part of
 * the viewport the insets leave clear. Empty space between the boxes, and the
 * padding around them, do not count.
 */
export function clampPanToKeep(
  next: View,
  boxes: readonly Box[],
  viewport: { width: number; height: number },
  insets: Insets = NO_INSETS,
  keep = KEEP_VISIBLE,
): { x: number; y: number } {
  const axis = (
    offset: number,
    start: number,
    end: number,
    size: number,
    before: number,
    after: number,
  ) => {
    const keepHere = Math.min(keep, (end - start) * next.scale);
    // The far edge at least `keep` past the clear area's start, and the near
    // edge at least `keep` short of its end.
    const min = before + keepHere - end * next.scale;
    const max = size - after - keepHere - start * next.scale;
    return min > max ? (min + max) / 2 : clamp(offset, min, max);
  };
  let best: { x: number; y: number; distance: number } | undefined;
  for (const box of boxes) {
    const x = axis(
      next.x,
      box.left,
      box.right,
      viewport.width,
      insets.left,
      insets.right,
    );
    const y = axis(
      next.y,
      box.top,
      box.bottom,
      viewport.height,
      insets.top,
      insets.bottom,
    );
    const distance = Math.hypot(x - next.x, y - next.y);
    if (!best || distance < best.distance) best = { x, y, distance };
    if (distance === 0) break;
  }
  return best ? { x: best.x, y: best.y } : { x: next.x, y: next.y };
}

const unionOf = (boxes: readonly Box[]): Box =>
  boxes.reduce((union, box) => ({
    left: Math.min(union.left, box.left),
    top: Math.min(union.top, box.top),
    right: Math.max(union.right, box.right),
    bottom: Math.max(union.bottom, box.bottom),
  }));

const shiftOnAxis = (
  start: number,
  end: number,
  firstStart: number,
  firstEnd: number,
  areaStart: number,
  areaEnd: number,
  kept: readonly (readonly (readonly [number, number])[])[],
) => {
  // Everything, when it fits; otherwise the focused element.
  const [from, to] =
    end - start <= areaEnd - areaStart ? [start, end] : [firstStart, firstEnd];
  const wanted =
    from < areaStart ? areaStart - from : to > areaEnd ? areaEnd - to : 0;
  // The shifts that leave everything kept inside the area.
  for (const boxes of kept) {
    let least = Number.NEGATIVE_INFINITY;
    let most = Number.POSITIVE_INFINITY;
    for (const [keptStart, keptEnd] of boxes) {
      least = Math.max(least, areaStart - keptStart);
      most = Math.min(most, areaEnd - keptEnd);
    }
    if (least <= most) return clamp(wanted, least, most);
  }
  return wanted;
};

/**
 * How far to move the view, in viewport pixels, to bring `targets` (boxes
 * in viewport pixels) inside `area`: all of them when they fit, or else the
 * first. Never so far that what is kept (boxes in viewport pixels) leaves
 * the area: `keep` lists what to keep, most wanted first (say, someone with
 * room for their menu, then the person alone), and along each axis the
 * first the area can hold is kept. What was placed in view on purpose is not
 * undone by bringing something else into view.
 */
export function shiftIntoArea({
  targets,
  keep = [],
  area,
}: {
  targets: readonly Box[];
  keep?: readonly (readonly Box[])[];
  area: Box;
}): { x: number; y: number } {
  const [first] = targets;
  if (!first) return { x: 0, y: 0 };
  const all = unionOf(targets);
  return {
    x: shiftOnAxis(
      all.left,
      all.right,
      first.left,
      first.right,
      area.left,
      area.right,
      keep.map((boxes) => boxes.map((box) => [box.left, box.right] as const)),
    ),
    y: shiftOnAxis(
      all.top,
      all.bottom,
      first.top,
      first.bottom,
      area.top,
      area.bottom,
      keep.map((boxes) => boxes.map((box) => [box.top, box.bottom] as const)),
    ),
  };
}

/**
 * The view that puts the middle of `boxes` (in the content, unscaled) at the
 * middle of `area` (viewport pixels), at the zoom of `view`, or zoomed out,
 * no further than the zoom allows, when they do not all fit in the area.
 */
export function viewCentredOn({
  view,
  boxes,
  area,
  minScale = MIN_SCALE,
}: {
  view: View;
  boxes: readonly Box[];
  area: Box;
  minScale?: number;
}): View {
  if (boxes.length === 0) return view;
  const all = unionOf(boxes);
  const areaWidth = area.right - area.left;
  const areaHeight = area.bottom - area.top;
  const scale = clamp(
    Math.min(
      view.scale,
      areaWidth / Math.max(all.right - all.left, 1),
      areaHeight / Math.max(all.bottom - all.top, 1),
    ),
    Math.min(minScale, view.scale),
    view.scale,
  );
  return {
    x: (area.left + area.right) / 2 - ((all.left + all.right) / 2) * scale,
    y: (area.top + area.bottom) / 2 - ((all.top + all.bottom) / 2) * scale,
    scale,
  };
}

export type PanZoom = {
  x: MotionValue<number>;
  y: MotionValue<number>;
  scale: MotionValue<number>;
  /** Moves the middle of elements to the middle of the viewport, or of the
   * part of it between `visible.left` and `visible.right` (client x's, each
   * the viewport's own edge when left out), inside the given insets; zoomed
   * out, if it has to be, so they all fit. */
  centreOn: (
    elements: HTMLElement | HTMLElement[],
    options?: {
      visible?: { left?: number; right?: number };
      animated?: boolean;
      insets?: Insets;
    },
  ) => void;
  /** Pans just enough to bring elements fully into view, inside the given
   * insets (24 pixels from each edge, without them): all of them when they
   * fit, or else the first. Measured where the view is headed, so it follows
   * on from a move already under way. */
  bringIntoView: (
    elements: HTMLElement | HTMLElement[],
    insets?: Insets,
  ) => void;
  /** Zooms by a power of two about the viewport's centre; or, given elements
   * in focus, about the first of them, bringing them all into view. */
  zoomBy: (exponent: number, focus?: ZoomFocus) => void;
  /** Puts the middle of an element of the content in the middle of the
   * viewport, inside the given insets, at the zoom that fits it there: as
   * large as fits, up to its natural size, and no less than the least zoom.
   * An element too large to fit even then is still centred, and runs past
   * the edges. The view it heads for. */
  fitToView: (
    element: HTMLElement,
    insets: Insets,
    options?: { animated?: boolean },
  ) => View | undefined;
  /** Keeps an element where it is on screen across a change of layout,
   * given where it was in the content before the change. */
  holdInPlace: (
    element: HTMLElement,
    previous: { x: number; y: number },
  ) => void;
  /** Where an element's centre sits in the content, unscaled. */
  contentPositionOf: (element: HTMLElement) => { x: number; y: number };
  /** Where the view is headed: where a move under way will leave it, or
   * else where it is. */
  headed: () => View;
  /** Moves the view by a distance in viewport pixels, at once, keeping some
   * of the content on screen: one step of the scrolling at the edges while
   * something is dragged. */
  panBy: (dx: number, dy: number) => void;
  /** Goes to a view, its zoom within the limits and some of the content on
   * screen. The view it heads for. */
  setView: (view: View, options: { animated: boolean }) => View;
};

/** How far the canvas zooms: out to `min`, in to `max`, and in to `fitMax`
 * when content is fitted to the viewport. */
export type ZoomLimits = { min?: number; max?: number; fitMax?: number };

/** What a zoom from the keyboard keeps in view: the focused element (zoomed
 * about) and anything shown with it, clear of the given insets. */
export type ZoomFocus = { elements: HTMLElement[]; insets?: Insets };

/** The boxes of an element's children, in the units of what contains it. */
const childBoxesOf = (parent: Element | null): Box[] =>
  parent instanceof HTMLElement
    ? [...parent.children]
        .filter((child) => child instanceof HTMLElement)
        .map((child) => {
          const left = parent.offsetLeft + child.offsetLeft;
          const top = parent.offsetTop + child.offsetTop;
          return {
            left,
            top,
            right: left + child.offsetWidth,
            bottom: top + child.offsetHeight,
          };
        })
    : [];

export type PanZoomOptions = {
  viewportRef: RefObject<HTMLElement | null>;
  contentRef: RefObject<HTMLElement | null>;
  /** How far in from each edge of the viewport overlays cover it. */
  clearInsets?: () => Insets;
  /** 0.3, 2.5 and 1, for those left out. */
  limits?: ZoomLimits;
  /** How many pixels of the content stay on screen, at least. */
  keepVisible?: number;
  /** Boxes, in the content and unscaled, one of which must stay in view. By
   * default, the children of the content's first child. */
  keepBoxes?: () => readonly Box[];
  /** False when a press must not start a pan, for example on a card that can
   * be dragged with a mouse but not with a finger. */
  startsPan?: (target: EventTarget, pointerType: string) => boolean;
  /** Called for every change of position that a person caused: a drag, the
   * wheel, a pinch, a zoom control or key, or `panBy`. Not for a move that
   * only follows something else, such as `bringIntoView`. */
  onUserMove?: () => void;
};

/**
 * Drag to pan, wheel or pinch to zoom, for a content layer inside a clipped
 * viewport. The content is moved with a transform from its top-left corner;
 * the transform lives in motion values, so panning re-renders nothing.
 *
 * What is drawn is the content layer's first child; the layer's padding
 * around it does not count when keeping some of it on screen. Some of it
 * always stays inside the part of the viewport `clearInsets` leave
 * uncovered.
 *
 * A drag that starts on something in the content still pans, unless
 * `startsPan` refuses it, and the click that ends the drag is swallowed, so
 * what was pressed is not activated.
 */
export function usePanZoom({
  viewportRef,
  contentRef,
  clearInsets,
  limits,
  keepVisible = KEEP_VISIBLE,
  keepBoxes,
  startsPan,
  onUserMove,
}: PanZoomOptions): PanZoom {
  const minScale = limits?.min ?? MIN_SCALE;
  const maxScale = limits?.max ?? MAX_SCALE;
  const fitMaxScale = limits?.fitMax ?? FIT_MAX_SCALE;
  // Read when the view moves, so that limits or callbacks that change from
  // one render to the next do not give the returned functions a new identity.
  const options = {
    minScale,
    maxScale,
    fitMaxScale,
    keepVisible,
    keepBoxes,
    onUserMove,
  };
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  // With motion reduced, or animations turned off (as they are in automated
  // test hosts), the view jumps straight to where it is going, in the same
  // call. Motion's own skipping is no substitute: it delays the jump until
  // its next frame and returns nothing that can stop it, so a drag or zoom
  // made in between would be undone when the jump lands.
  const jump = useShouldSkipAnimations();
  const animations = useRef<AnimationPlaybackControls[]>([]);
  // Where an animated move is headed, while it is under way.
  const destination = useRef<View | null>(null);
  // Whether the last press moved, so that the click it ends in is not one.
  const dragged = useRef(false);

  const stopAnimating = useCallback(() => {
    for (const animation of animations.current) animation.stop();
    animations.current = [];
    destination.current = null;
  }, []);

  // Keeps some of the content on screen, clear of the overlays, so it cannot
  // be lost off an edge.
  const clampPan = useCallback(
    (nextX: number, nextY: number, nextScale: number) => {
      const viewport = viewportRef.current;
      const content = contentRef.current;
      if (!viewport || !content) return { x: nextX, y: nextY };
      const { keepBoxes: boxesToKeep, keepVisible: keep } = latest.current;
      const boxes = boxesToKeep?.() ?? childBoxesOf(content.firstElementChild);
      return clampPanToKeep(
        { x: nextX, y: nextY, scale: nextScale },
        // With nothing in it, the content as a whole is kept in view.
        boxes.length > 0
          ? boxes
          : [
              {
                left: 0,
                top: 0,
                right: content.offsetWidth,
                bottom: content.offsetHeight,
              },
            ],
        { width: viewport.clientWidth, height: viewport.clientHeight },
        clearInsets?.(),
        keep,
      );
    },
    [viewportRef, contentRef, clearInsets],
  );

  const moveTo = useCallback(
    (
      nextX: number,
      nextY: number,
      nextScale: number,
      animated: boolean,
    ): View => {
      stopAnimating();
      const target = { ...clampPan(nextX, nextY, nextScale), scale: nextScale };
      if (!animated || jump) {
        x.set(target.x);
        y.set(target.y);
        scale.set(nextScale);
        return target;
      }
      destination.current = target;
      animations.current = [
        animate(x, target.x, SPRING),
        animate(y, target.y, SPRING),
        animate(scale, nextScale, SPRING),
      ];
      return target;
    },
    [stopAnimating, clampPan, jump, x, y, scale],
  );

  // Zooms so the content point under (clientX, clientY) stays under it.
  const zoomAt = useCallback(
    (nextScale: number, clientX: number, clientY: number, animated = false) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const bounded = clamp(
        nextScale,
        latest.current.minScale,
        latest.current.maxScale,
      );
      const box = viewport.getBoundingClientRect();
      const pointX = clientX - box.left;
      const pointY = clientY - box.top;
      const ratio = bounded / scale.get();
      moveTo(
        pointX - (pointX - x.get()) * ratio,
        pointY - (pointY - y.get()) * ratio,
        bounded,
        animated,
      );
    },
    [viewportRef, moveTo, x, y, scale],
  );

  useGesture(
    {
      // The drag's whole movement, from where it started, is kept in view,
      // rather than each step of it from where the last left off: a step
      // clamped on its own falls back into the gap between two generations
      // (when a row is further from the next than the canvas is tall), so a
      // slow drag could never cross it, while a quick one jumped it.
      onDrag: ({
        movement: [mx, my],
        pinching,
        tap,
        first,
        last,
        intentional,
        event,
        target,
        memo,
      }) => {
        const pointerType = 'pointerType' in event ? event.pointerType : '';
        if (startsPan?.(target, pointerType) === false) return undefined;
        // A press that moved a little and is let go does not pan, and is not
        // a click either.
        if (event.type === 'pointerup' && !tap) dragged.current = true;
        if (!intentional) return undefined;
        if (first) stopAnimating();
        if (pinching) return undefined;
        const origin: { x: number; y: number } = memo ?? {
          x: x.get() - mx,
          y: y.get() - my,
        };
        dragged.current = true;
        const viewport = viewportRef.current;
        if (viewport) viewport.style.cursor = last ? '' : 'grabbing';
        const next = clampPan(origin.x + mx, origin.y + my, scale.get());
        x.set(next.x);
        y.set(next.y);
        onUserMove?.();
        return origin;
      },
      onPinchStart: () => stopAnimating(),
      onPinch: ({ offset: [nextScale], origin: [originX, originY], event }) => {
        event.preventDefault();
        zoomAt(nextScale, originX, originY);
        onUserMove?.();
      },
      // The gesture's closing call, a moment after the wheel stops, repeats
      // its last event; it is not more wheel.
      onWheel: ({ event, last }) => {
        if (last) return;
        event.preventDefault();
        stopAnimating();
        zoomAt(
          scale.get() * 2 ** wheelZoom(event),
          event.clientX,
          event.clientY,
        );
        onUserMove?.();
      },
      // A new press forgets the last drag. Capture runs before any
      // handler of the content's own sees the press.
      onPointerDownCapture: () => {
        dragged.current = false;
      },
      onClickCapture: ({ event }) => {
        if (!dragged.current) return;
        dragged.current = false;
        event.stopPropagation();
        event.preventDefault();
      },
    },
    {
      target: viewportRef,
      eventOptions: { passive: false },
      drag: {
        threshold: DRAG_THRESHOLD,
        // `onDrag` hears of every press, and swallows the click of one that
        // moved. The library's own filter would swallow it on something that
        // `startsPan` refused too.
        triggerAllEvents: true,
        // Only the primary button pans; touch and pen always count. The
        // arrow keys move between the things drawn (and focus pans to them),
        // so they must not also drag the canvas: a keyboard drag would mark
        // the next click, from Enter or Space, as the end of a drag and
        // swallow it.
        pointer: { buttons: 1, keys: false },
      },
      pinch: {
        // Wheel pinches are handled with the wheel, so trackpads and mice
        // share one sensitivity.
        pinchOnWheel: false,
        scaleBounds: { min: minScale, max: maxScale },
        from: () => [scale.get(), 0],
      },
    },
  );

  // From layout offsets, which a transform part-way through an animation
  // does not affect.
  const contentPositionOf = useCallback(
    (element: HTMLElement) => {
      const content = contentRef.current;
      let left = element.offsetWidth / 2;
      let top = element.offsetHeight / 2;
      let current: Element | null = element;
      while (current instanceof HTMLElement && current !== content) {
        left += current.offsetLeft;
        top += current.offsetTop;
        current = current.offsetParent;
      }
      return { x: left, y: top };
    },
    [contentRef],
  );

  // A content element's box, unscaled.
  const contentBoxOf = useCallback(
    (element: HTMLElement): Box => {
      const centre = contentPositionOf(element);
      const halfWidth = element.offsetWidth / 2;
      const halfHeight = element.offsetHeight / 2;
      return {
        left: centre.x - halfWidth,
        top: centre.y - halfHeight,
        right: centre.x + halfWidth,
        bottom: centre.y + halfHeight,
      };
    },
    [contentPositionOf],
  );

  const centreOn = useCallback<PanZoom['centreOn']>(
    (elements, { visible, animated = true, insets = NO_INSETS } = {}) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const box = viewport.getBoundingClientRect();
      const left =
        visible?.left === undefined
          ? box.left
          : clamp(visible.left, box.left, box.right);
      const right =
        visible?.right === undefined
          ? box.right
          : clamp(visible.right, box.left, box.right);
      const targets = Array.isArray(elements) ? elements : [elements];
      const next = viewCentredOn({
        view: { x: x.get(), y: y.get(), scale: scale.get() },
        boxes: targets.map(contentBoxOf),
        area: {
          left: left - box.left + insets.left,
          top: insets.top,
          right: right - box.left - insets.right,
          bottom: box.height - insets.bottom,
        },
        minScale: latest.current.minScale,
      });
      moveTo(next.x, next.y, next.scale, animated);
    },
    [viewportRef, contentBoxOf, moveTo, x, y, scale],
  );

  const bringIntoView = useCallback<PanZoom['bringIntoView']>(
    (elements, insets = MARGIN) => {
      const viewport = viewportRef.current;
      const targets = Array.isArray(elements) ? elements : [elements];
      if (!viewport || targets.length === 0) return;
      const box = viewport.getBoundingClientRect();
      const now = { x: x.get(), y: y.get(), scale: scale.get() };
      const headed = destination.current ?? now;
      // Each element where it will be once the view gets where it is headed.
      const ratio = headed.scale / now.scale;
      const atX = (client: number) =>
        headed.x + (client - box.left - now.x) * ratio;
      const atY = (client: number) =>
        headed.y + (client - box.top - now.y) * ratio;
      const placedAt = (element: HTMLElement): Box => {
        const shown = element.getBoundingClientRect();
        return {
          left: atX(shown.left),
          right: atX(shown.right),
          top: atY(shown.top),
          bottom: atY(shown.bottom),
        };
      };
      const shift = shiftIntoArea({
        targets: targets.map(placedAt),
        area: {
          left: insets.left,
          top: insets.top,
          right: box.width - insets.right,
          bottom: box.height - insets.bottom,
        },
      });
      if (Math.abs(shift.x) < 0.5 && Math.abs(shift.y) < 0.5) return;
      moveTo(headed.x + shift.x, headed.y + shift.y, headed.scale, true);
    },
    [viewportRef, moveTo, x, y, scale],
  );

  const zoomBy = useCallback<PanZoom['zoomBy']>(
    (exponent, focus) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const about = (focus?.elements[0] ?? viewport).getBoundingClientRect();
      zoomAt(
        scale.get() * 2 ** exponent,
        about.left + about.width / 2,
        about.top + about.height / 2,
        true,
      );
      if (focus) bringIntoView(focus.elements, focus.insets);
      latest.current.onUserMove?.();
    },
    [viewportRef, zoomAt, scale, bringIntoView],
  );

  const fitToView = useCallback<PanZoom['fitToView']>(
    (element, insets, { animated = true } = {}) => {
      const viewport = viewportRef.current;
      if (!viewport) return undefined;
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      if (width === 0 || height === 0) return undefined;
      const centre = contentPositionOf(element);
      const availableWidth = viewport.clientWidth - insets.left - insets.right;
      const availableHeight =
        viewport.clientHeight - insets.top - insets.bottom;
      const nextScale = clamp(
        Math.min(availableWidth / width, availableHeight / height),
        latest.current.minScale,
        latest.current.fitMaxScale,
      );
      return moveTo(
        insets.left + availableWidth / 2 - centre.x * nextScale,
        insets.top + availableHeight / 2 - centre.y * nextScale,
        nextScale,
        animated,
      );
    },
    [viewportRef, contentPositionOf, moveTo],
  );

  const holdInPlace = useCallback<PanZoom['holdInPlace']>(
    (element, previous) => {
      const now = contentPositionOf(element);
      const current = scale.get();
      const shiftX = (previous.x - now.x) * current;
      const shiftY = (previous.y - now.y) * current;
      if (Math.abs(shiftX) < 0.5 && Math.abs(shiftY) < 0.5) return;
      stopAnimating();
      x.set(x.get() + shiftX);
      y.set(y.get() + shiftY);
    },
    [contentPositionOf, stopAnimating, x, y, scale],
  );

  const panBy = useCallback<PanZoom['panBy']>(
    (dx, dy) => {
      moveTo(x.get() + dx, y.get() + dy, scale.get(), false);
      latest.current.onUserMove?.();
    },
    [moveTo, x, y, scale],
  );

  const setView = useCallback<PanZoom['setView']>(
    (view, { animated }) =>
      moveTo(
        view.x,
        view.y,
        clamp(view.scale, latest.current.minScale, latest.current.maxScale),
        animated,
      ),
    [moveTo],
  );

  const headed = useCallback(
    () => destination.current ?? { x: x.get(), y: y.get(), scale: scale.get() },
    [x, y, scale],
  );

  // Stable, so effects that use it run for their own reasons only.
  return useMemo(
    () => ({
      x,
      y,
      scale,
      centreOn,
      bringIntoView,
      zoomBy,
      fitToView,
      holdInPlace,
      contentPositionOf,
      headed,
      panBy,
      setView,
    }),
    [
      panBy,
      setView,
      headed,
      fitToView,
      x,
      y,
      scale,
      centreOn,
      bringIntoView,
      zoomBy,
      holdInPlace,
      contentPositionOf,
    ],
  );
}

/** Whether the zoom is at either end of its range, for the zoom buttons. */
export function useZoomLimits(
  scale: MotionValue<number>,
  { min = MIN_SCALE, max = MAX_SCALE }: ZoomLimits = {},
) {
  const subscribe = useCallback(
    (onChange: () => void) => scale.on('change', onChange),
    [scale],
  );
  const atMin = () => scale.get() <= min + 0.001;
  const atMax = () => scale.get() >= max - 0.001;
  return {
    atMin: useSyncExternalStore(subscribe, atMin, atMin),
    atMax: useSyncExternalStore(subscribe, atMax, atMax),
  };
}
