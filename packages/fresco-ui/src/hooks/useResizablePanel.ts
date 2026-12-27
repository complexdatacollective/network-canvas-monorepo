'use client';

import {
  useCallback,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { z } from 'zod/mini';

import { isRightToLeft } from '../utils/horizontalOverflow';
import useSafeLocalStorage from './useSafeLocalStorage';

type Breakpoint = {
  value: number;
};

/**
 * Sizes that the panel moves between which are lengths rather than shares of
 * the container, such as room for a whole number of items.
 */
export type PanelSteps = {
  /**
   * The panel's size at a step, as a CSS length. It grows with every step, and
   * may use custom properties, which are read where the panel is.
   */
  size: (step: number) => string;
  /** The smallest step. Default: 1. */
  min?: number;
  /** The step the panel has until it is resized. */
  default: number;
};

type UseResizablePanelOptions = {
  storageKey: string;
  defaultBasis: number;
  min: number;
  max: number;
  /**
   * Hard minimum size of the first panel in pixels along the main axis. When
   * set, the effective minimum is the larger of `min` (%) and this value
   * converted to a percentage of the live container size, so the panel can
   * never be dragged narrower than its content requires regardless of the
   * container's width.
   */
  minSizePx?: number;
  /**
   * Room that is always left for the second panel along the main axis, as a
   * CSS length.
   */
  minRemainingSize?: string;
  breakpoints?: Breakpoint[];
  /** Used in place of `breakpoints`. The last stop is always `max`. */
  steps?: PanelSteps;
  orientation?: 'horizontal' | 'vertical';
  keyboardStep?: number;
  /**
   * When true, the resized (first) panel sits at the END of the main axis (the
   * end edge for horizontal, bottom for vertical) instead of the start. The
   * pointer position is measured from that end so dragging the handle still
   * grows/shrinks the panel in the natural direction. Pair with
   * `flex-row-reverse` / `flex-col-reverse` on the container.
   *
   * Horizontally, start and end follow the writing direction: the start edge
   * is the right in a right-to-left language, as it is for the flex row the
   * panels are laid out in.
   */
  reverse?: boolean;
};

/** The size of the handle between the panels, along the main axis. */
const HANDLE_SIZE = 'var(--spacing-base, 0.25rem) * 4';

/** What the second panel and the handle take from the container. */
const roomKept = (minRemainingSize: string) =>
  `${minRemainingSize} + ${HANDLE_SIZE}`;

/** A step of `PanelSteps`, or the largest size that the panel can have. */
const stepSchema = z.union([
  z.number().check(z.int()).check(z.minimum(1)),
  z.literal('max'),
]);
type Step = z.infer<typeof stepSchema>;

/** Somewhere the panel stops; a stop made by steps says which. */
type Stop = Breakpoint & { step?: Step };

const basisSchema = z.number().check(z.minimum(0)).check(z.maximum(100));

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Resolve the effective minimum panel size as a percentage: the larger of the
 * `min` percentage and `minSizePx` expressed as a percentage of `containerSize`
 * (clamped to `max`). Falls back to `min` when there is no pixel floor or the
 * container has not been measured yet.
 */
export function getEffectiveMinPercent(
  min: number,
  max: number,
  minSizePx: number | undefined,
  containerSize: number,
): number {
  if (!minSizePx || containerSize <= 0) {
    return min;
  }
  return clamp(Math.max(min, (minSizePx / containerSize) * 100), 0, max);
}

/**
 * What CSS lengths come to in pixels inside `container`, where custom
 * properties have the values that they have for the panel.
 */
function measureLengths(
  container: HTMLElement,
  orientation: 'horizontal' | 'vertical',
) {
  const ruler = document.createElement('div');
  ruler.style.cssText = 'position:absolute;visibility:hidden;';
  container.appendChild(ruler);
  const dimension = orientation === 'horizontal' ? 'width' : 'height';
  return {
    measure: (length: string) => {
      ruler.style[dimension] = length;
      return ruler.getBoundingClientRect()[dimension];
    },
    done: () => ruler.remove(),
  };
}

/**
 * The stops that steps make in a container of `containerSize` pixels, as
 * percentages of it: every step that is smaller than `max`, and `max` itself.
 */
export function stopsOf(
  steps: PanelSteps,
  max: number,
  containerSize: number,
  measure: (length: string) => number,
): Stop[] {
  const stops: Stop[] = [];
  // Nothing is measured where there is no layout, so no step would be last.
  let previous = 0;
  for (let step = steps.min ?? 1; ; step += 1) {
    const size = measure(steps.size(step));
    const value = (size / containerSize) * 100;
    if (value >= max || size <= previous) break;
    stops.push({ value, step });
    previous = size;
  }
  return [...stops, { value: max, step: 'max' }];
}

function nearestBreakpoint<T extends Breakpoint>(
  value: number,
  breakpoints: readonly T[],
): T | undefined {
  let closest: T | undefined;
  let closestDistance = Number.POSITIVE_INFINITY;

  for (const bp of breakpoints) {
    const distance = Math.abs(value - bp.value);
    if (distance < closestDistance) {
      closestDistance = distance;
      closest = bp;
    }
  }

  return closest;
}

export default function useResizablePanel({
  storageKey,
  defaultBasis,
  min,
  max,
  minSizePx,
  minRemainingSize,
  breakpoints = [],
  steps,
  orientation = 'horizontal',
  keyboardStep = 2,
  reverse = false,
}: UseResizablePanelOptions) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [persistedBasis, setPersistedBasis] = useSafeLocalStorage(
    `resizable-panel-${storageKey}`,
    basisSchema,
    defaultBasis,
  );
  // Which step was chosen, and not the size it had: the same number of items
  // fits after the window or the text changes size.
  const [persistedStep, setPersistedStep] = useSafeLocalStorage<Step>(
    `resizable-panel-${storageKey}-step`,
    stepSchema,
    steps?.default ?? 'max',
  );

  /**
   * The sizes that the panel can have now, as percentages of the container.
   * Measured each time it is asked, because the container, and what a length
   * comes to, change with the window and the text size.
   */
  const measureLimits = useCallback(() => {
    const container = containerRef.current;
    const rect = container?.getBoundingClientRect();
    const size =
      (orientation === 'horizontal' ? rect?.width : rect?.height) ?? 0;
    const sorted: Stop[] = breakpoints.toSorted((a, b) => a.value - b.value);
    if (
      !container ||
      size <= 0 ||
      (steps === undefined && minRemainingSize === undefined)
    ) {
      return {
        size,
        min: getEffectiveMinPercent(min, max, minSizePx, size),
        max,
        stops: sorted,
      };
    }
    const { measure, done } = measureLengths(container, orientation);
    try {
      const effectiveMax =
        minRemainingSize === undefined
          ? max
          : clamp(
              (1 - measure(`calc(${roomKept(minRemainingSize)})`) / size) * 100,
              0,
              max,
            );
      const stops = steps
        ? stopsOf(steps, effectiveMax, size, measure)
        : sorted;
      return {
        size,
        min: steps
          ? (stops[0]?.value ?? effectiveMax)
          : getEffectiveMinPercent(min, effectiveMax, minSizePx, size),
        max: effectiveMax,
        stops,
      };
    } finally {
      done();
    }
  }, [breakpoints, max, min, minRemainingSize, minSizePx, orientation, steps]);
  type Limits = ReturnType<typeof measureLimits>;

  /** The panel's size within `limits`, which may be smaller than it was given. */
  const currentBasis = (limits: Limits) =>
    steps
      ? (limits.stops.find((stop) => stop.step === persistedStep)?.value ??
        limits.max)
      : clamp(persistedBasis, limits.min, limits.max);

  /** Resizes the panel: to the nearest step, where it has steps. */
  const setBasis = (value: number, limits: Limits) => {
    if (steps) {
      const stop = nearestBreakpoint(value, limits.stops);
      if (stop?.step !== undefined) setPersistedStep(stop.step);
      return;
    }
    setPersistedBasis(clamp(value, limits.min, limits.max));
  };

  // What the handle says of itself. A length comes to another percentage as
  // the container or the panel changes size, so it is measured again then.
  const [measured, setMeasured] = useState<{
    now: number;
    min: number;
    max: number;
  }>();
  const isMeasured = steps !== undefined || minRemainingSize !== undefined;
  const measureHandle = useEffectEvent(() => {
    const limits = measureLimits();
    if (limits.size <= 0) return;
    const next = {
      now: Math.round(currentBasis(limits)),
      min: Math.round(limits.min),
      max: Math.round(limits.max),
    };
    setMeasured((last) =>
      last?.now === next.now && last.min === next.min && last.max === next.max
        ? last
        : next,
    );
  });
  useLayoutEffect(() => {
    const container = containerRef.current;
    const panel = container?.firstElementChild;
    if (!isMeasured || !container || !panel) return undefined;
    measureHandle();
    const observer = new ResizeObserver(() => measureHandle());
    observer.observe(container);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [isMeasured]);

  const getPercentFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const container = containerRef.current;
      if (!container) return persistedBasis;

      const rect = container.getBoundingClientRect();
      const isHorizontal = orientation === 'horizontal';
      // The panel grows from the edge it sits against, so measure the pointer
      // from that edge to keep the drag direction natural. A row starts from
      // the right in a right-to-left language, which puts an unreversed panel
      // against the right and a reversed one against the left.
      const fromRight = reverse !== isRightToLeft(container);
      const pos = isHorizontal
        ? fromRight
          ? rect.right - clientX
          : clientX - rect.left
        : reverse
          ? rect.bottom - clientY
          : clientY - rect.top;
      const size = isHorizontal ? rect.width : rect.height;

      if (size === 0) return persistedBasis;
      return (pos / size) * 100;
    },
    [orientation, reverse, persistedBasis],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsDragging(true);
    },
    [],
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!isDragging) return;
    const limits = measureLimits();
    const rawPercent = getPercentFromPointer(e.clientX, e.clientY);
    setBasis(
      nearestBreakpoint(rawPercent, limits.stops)?.value ?? rawPercent,
      limits,
    );
  };

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLElement>) => {
    e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDragging(false);
  }, []);

  const handleDoubleClick = () => {
    if (steps) setPersistedStep(steps.default);
    else setBasis(defaultBasis, measureLimits());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    const isHorizontal = orientation === 'horizontal';
    // The key that points towards the end of the row grows the panel, as it
    // does on any slider: the left arrow in a right-to-left language.
    const towardsEnd = isRightToLeft(e.currentTarget)
      ? 'ArrowLeft'
      : 'ArrowRight';
    const towardsStart =
      towardsEnd === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
    const increaseKey = isHorizontal ? towardsEnd : 'ArrowDown';
    const decreaseKey = isHorizontal ? towardsStart : 'ArrowUp';
    const keys = [
      increaseKey,
      decreaseKey,
      'Home',
      'End',
      'PageUp',
      'PageDown',
    ];
    if (!keys.includes(e.key)) return;
    e.preventDefault();

    const limits = measureLimits();
    const { stops } = limits;
    const current = currentBasis(limits);
    const smallest = stops[0]?.value ?? limits.min;
    const largest = stops.at(-1)?.value ?? limits.max;
    const hasStops = stops.length > 0;
    switch (e.key) {
      case 'Home':
        setBasis(smallest, limits);
        break;
      case 'End':
        setBasis(largest, limits);
        break;
      case increaseKey:
      case 'PageDown':
        setBasis(
          hasStops || e.key === 'PageDown'
            ? (stops.find((stop) => stop.value > current)?.value ?? largest)
            : current + keyboardStep,
          limits,
        );
        break;
      case decreaseKey:
      case 'PageUp':
        setBasis(
          hasStops || e.key === 'PageUp'
            ? (stops.findLast((stop) => stop.value < current)?.value ??
                smallest)
            : current - keyboardStep,
          limits,
        );
        break;
    }
  };

  // Written as lengths, so that the panel follows the window and the text size
  // with no measurement.
  const basis = !steps
    ? `${persistedBasis}%`
    : persistedStep === 'max'
      ? `${max}%`
      : steps.size(Math.max(persistedStep, steps.min ?? 1));
  const limitOf = {
    steps: steps ? `${max}%` : undefined,
    remaining:
      minRemainingSize === undefined
        ? undefined
        : `calc(100% - (${roomKept(minRemainingSize)}))`,
  };
  const maxSize =
    limitOf.steps && limitOf.remaining
      ? `min(${limitOf.steps}, ${limitOf.remaining})`
      : (limitOf.steps ?? limitOf.remaining);

  return {
    /** The first panel's size, as a CSS length. */
    basis,
    /** The largest size it can have, as a CSS length, where it has one. */
    maxSize,
    /** What the handle says of itself, in percentages of the container. */
    range: (isMeasured ? measured : undefined) ?? {
      now: Math.round(persistedBasis),
      min,
      max,
    },
    isDragging,
    containerRef,
    handleProps: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onDoubleClick: handleDoubleClick,
      onKeyDown: handleKeyDown,
    },
  };
}
