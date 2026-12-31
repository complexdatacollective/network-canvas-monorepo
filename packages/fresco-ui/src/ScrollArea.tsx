'use client';

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMergeRefs } from 'react-best-merge-refs';

import { type CSSVariablesStyle } from './utils/cssVariables';
import { cx } from './utils/cva';
import {
  measureHorizontalOverflow,
  setHorizontalOverflowVariables,
} from './utils/horizontalOverflow';

type ScrollSnapType = 'mandatory' | 'proximity';

/** The axes along which a scroll region can be scrolled right now. */
export type ScrollAxes = { x: boolean; y: boolean };

const viewportVariableDefaults: CSSVariablesStyle = {
  '--scroll-area-overflow-y-start': '0px',
  '--scroll-area-overflow-y-end': '0px',
  '--scrollbar-width': '0px',
  '--scroll-area-overflow-x-start': '0px',
  '--scroll-area-overflow-x-end': '0px',
  '--scrollbar-height': '0px',
};

const NO_SCROLL: ScrollAxes = { x: false, y: false };

const ScrollAxesContext = createContext<ScrollAxes | null>(null);

/**
 * The axes along which the `ScrollArea`s enclosing this point can currently be
 * scrolled: a region counts on an axis when its content overflows it there and
 * it scrolls (rather than clips) that axis. Nested regions combine — a fitting
 * region inside a scrolling one still scrolls with it. Kept current from each
 * region's own overflow measurement, so content arriving or a region resizing
 * is reflected without anything inside measuring for itself.
 *
 * `null` outside any `ScrollArea`, where what scrolls is not known.
 */
export function useScrollAxes(): ScrollAxes | null {
  return useContext(ScrollAxesContext);
}

type ScrollSnapAxis = 'x' | 'y' | 'both';

type ScrollAreaProps = {
  'viewportClassName'?: string;
  /** Whether to show gradient fade at scroll edges. Defaults to true. */
  'fade'?: boolean;
  /** Scroll orientation. Defaults to 'vertical'. */
  'orientation'?: 'vertical' | 'horizontal';
  /** Enable scroll-snap behavior. Children should use 'snap-start', 'snap-center', or 'snap-end' classes. */
  'snap'?: ScrollSnapType;
  /** Axis for scroll-snap. Defaults to 'both'. Only applies when snap is set. */
  'snapAxis'?: ScrollSnapAxis;
  /**
   * Change this value to force a re-measurement of scroll dimensions.
   * Useful when children run layout animations (e.g. Framer Motion `layout`)
   * that temporarily distort scrollWidth/clientWidth. Pass a value that
   * changes when the animation completes to trigger a fresh measurement.
   */
  'remeasureKey'?: unknown;
  /** Optional accessible label for the scroll region. */
  'aria-label'?: string;
  /**
   * Drop the accessible name while the viewport is not a tab stop.
   *
   * For a caller that names the region only so that the STOP announces
   * something. A named `<section>` is a `region` landmark, so a name that is
   * always applied adds a landmark whether or not there is anything to reach —
   * which inside a dialog means a landmark repeating the dialog's own name. A
   * caller that wants the landmark regardless should just pass a name and leave
   * this alone.
   * @default false
   */
  'nameWhenScrollableOnly'?: boolean;
} & Omit<
  React.HTMLAttributes<HTMLElement>,
  | 'onDrag'
  | 'onDragEnd'
  | 'onDragStart'
  | 'onAnimationStart'
  | 'onAnimationEnd'
  | 'onAnimationIteration'
>;

const ScrollArea = forwardRef<HTMLElement, ScrollAreaProps>(
  (
    {
      className,
      viewportClassName,
      children,
      fade = true,
      orientation = 'vertical',
      snap,
      snapAxis = 'both',
      remeasureKey,
      tabIndex,
      nameWhenScrollableOnly = false,
      'aria-label': ariaLabel,
      'aria-labelledby': ariaLabelledBy,
      ...rest
    },
    ref,
  ) => {
    const viewportRef = useRef<HTMLElement>(null);
    const rafIdRef = useRef<number | null>(null);
    const [scrollAxes, setScrollAxes] = useState<ScrollAxes>(NO_SCROLL);

    const enclosingAxes = useScrollAxes();
    const publishedAxes = useMemo(
      () =>
        enclosingAxes
          ? {
              x: scrollAxes.x || enclosingAxes.x,
              y: scrollAxes.y || enclosingAxes.y,
            }
          : scrollAxes,
      [enclosingAxes, scrollAxes],
    );

    // Which axes scroll right now, read straight from the viewport. This is
    // the measurement the tab stop is derived from, so it is taken
    // SYNCHRONOUSLY (on mount, after layout and whenever the content or the
    // viewport changes) rather than in the animation frame the fade variables
    // wait for. A region that waited for the frame was a scrollable region with
    // no keyboard access until it ran — for a frame in the browser, and for
    // however long a frame took to arrive in anything that checked sooner (a
    // background tab, an accessibility audit straight after render).
    const measureScrollAxes = useCallback(() => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      // A horizontal region clips its vertical overflow (`overflow-y: hidden`)
      // rather than scrolling it.
      const x = viewport.scrollWidth > viewport.clientWidth;
      const y =
        viewport.scrollHeight > viewport.clientHeight &&
        orientation !== 'horizontal';
      setScrollAxes((previous) =>
        previous.x === x && previous.y === y ? previous : { x, y },
      );
    }, [orientation]);

    const updateScrollVariables = useCallback(() => {
      const viewport = viewportRef.current;
      if (!viewport) return;

      // Cancel any pending rAF to avoid stale updates during animations
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }

      rafIdRef.current = requestAnimationFrame(() => {
        rafIdRef.current = null;

        // Verify viewport still exists after async callbacks
        if (!viewportRef.current) return;

        const { scrollTop, scrollHeight, clientHeight } = viewportRef.current;

        const styles = getComputedStyle(viewportRef.current);
        const padTop = Number.parseFloat(styles.paddingBlockStart);
        const padBottom = Number.parseFloat(styles.paddingBlockEnd);

        // Vertical overflow — subtract padding so the fade only appears
        // once content (not just padding) has scrolled past the edge.
        const hasVerticalOverflow = scrollHeight > clientHeight;
        const overflowYStart = hasVerticalOverflow
          ? Math.max(0, scrollTop - padTop)
          : 0;
        const overflowYEnd = hasVerticalOverflow
          ? Math.max(0, scrollHeight - clientHeight - scrollTop - padBottom)
          : 0;

        viewportRef.current.style.setProperty(
          '--scroll-area-overflow-y-start',
          `${overflowYStart}px`,
        );
        viewportRef.current.style.setProperty(
          '--scroll-area-overflow-y-end',
          `${overflowYEnd}px`,
        );

        // Inset fade pseudo-elements to avoid covering the scrollbar
        const scrollbarWidth =
          viewportRef.current.offsetWidth - viewportRef.current.clientWidth;
        viewportRef.current.style.setProperty(
          '--scrollbar-width',
          `${scrollbarWidth}px`,
        );

        // The tab stop and the touch gestures left to the browser are driven by
        // `measureScrollAxes`, not by this frame: it also runs outside the
        // `fade` gate, because a region with `fade={false}` still scrolls and
        // must be reachable by keyboard.
        setHorizontalOverflowVariables(
          viewportRef.current,
          measureHorizontalOverflow(viewportRef.current, {
            excludePadding: true,
          }),
        );

        const scrollbarHeight =
          viewportRef.current.offsetHeight - viewportRef.current.clientHeight;
        viewportRef.current.style.setProperty(
          '--scrollbar-height',
          `${scrollbarHeight}px`,
        );
      });
    }, []);

    // Re-measure everything but a scroll position: the axes (so the tab stop
    // follows the content) and the fade variables. A scroll changes only the
    // fade, so it skips the axes.
    const refresh = useCallback(() => {
      measureScrollAxes();
      updateScrollVariables();
    }, [measureScrollAxes, updateScrollVariables]);

    // Take the first axes measurement before the browser paints, so a region
    // that overflows on arrival is never rendered as an unreachable one.
    useLayoutEffect(() => {
      measureScrollAxes();
    }, [measureScrollAxes]);

    // Runs whether or not `fade` is on: it is the only source of the overflow
    // measurement that decides the tab stop, and `fade={false}` regions
    // (validation error lists, faceted filters) scroll like any other.
    useEffect(() => {
      const viewport = viewportRef.current;
      if (!viewport) return undefined;

      // Initial update
      refresh();

      // Update on scroll
      viewport.addEventListener('scroll', updateScrollVariables, {
        passive: true,
      });

      // Update on resize (content or viewport size changes)
      const resizeObserver = new ResizeObserver(refresh);
      resizeObserver.observe(viewport);

      // …and on the CONTENT's own boxes, not just the viewport's. Content can
      // grow with no DOM mutation at all and without the viewport resizing: an
      // image finishing loading and taking its intrinsic height, a webfont
      // arriving and reflowing a paragraph, a height transition finishing. The
      // viewport is normally pinned by its layout, so none of that resizes it,
      // and none of it is a mutation either — yet each one is the fits-to-
      // overflows transition the tab stop is derived from, and missing it
      // leaves a scrollable region with no focusable descendants at
      // `tabIndex={-1}`, unreachable by keyboard.
      //
      // The direct children are enough: a block that grows deeper inside grows
      // its ancestors' boxes with it, and anything laid out so that it does not
      // (a fixed-height or absolutely-positioned child) does not change
      // `scrollHeight` either. The measurement writes only custom properties
      // the fade pseudo-elements read and a tabIndex, so observing them cannot
      // feed back into layout.
      const observedChildren = new Set<Element>();
      const syncChildObservers = () => {
        for (const child of observedChildren) {
          if (child.parentNode === viewport) continue;
          resizeObserver.unobserve(child);
          observedChildren.delete(child);
        }
        for (const child of viewport.children) {
          if (observedChildren.has(child)) continue;
          resizeObserver.observe(child);
          observedChildren.add(child);
        }
      };
      syncChildObservers();

      // The viewport's own box is usually pinned by its layout, so content
      // growing inside it — a tab panel swapped, validation errors appearing,
      // an async asset arriving — changes `scrollHeight` and resizes nothing.
      // That is exactly the fits-to-overflows transition the tab stop is
      // derived from, so it has to be watched directly.
      const mutationObserver = new MutationObserver(() => {
        syncChildObservers();
        refresh();
      });
      mutationObserver.observe(viewport, {
        childList: true,
        subtree: true,
        characterData: true,
      });

      return () => {
        viewport.removeEventListener('scroll', updateScrollVariables);
        resizeObserver.disconnect();
        mutationObserver.disconnect();
        observedChildren.clear();
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
        }
      };
    }, [refresh, updateScrollVariables]);

    useEffect(() => {
      // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `remeasureKey` is the re-run trigger; the effect above already refreshes when `refresh` changes
      refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- `remeasureKey` is the re-run trigger, as above
    }, [remeasureKey]);

    const getSnapClasses = () => {
      if (!snap) return null;
      const snapType =
        snap === 'mandatory' ? 'snap-mandatory' : 'snap-proximity';
      if (snapAxis === 'x') return `snap-x ${snapType}`;
      if (snapAxis === 'y') return `snap-y ${snapType}`;
      return `snap-both ${snapType}`;
    };

    const isHorizontal = orientation === 'horizontal';
    // ARIA ignores `role="presentation"` on anything that can take focus, even
    // from a script, so a presentational region has no `tabIndex` at all. Its
    // caller brings what is out of view into view from the keyboard.
    const isPresentational =
      rest.role === 'presentation' || rest.role === 'none';
    const resolvedTabIndex =
      tabIndex ??
      (isPresentational ? undefined : scrollAxes.x || scrollAxes.y ? 0 : -1);
    const isNamed =
      !nameWhenScrollableOnly ||
      (resolvedTabIndex !== undefined && resolvedTabIndex >= 0);
    /**
     * The viewport is a `<section>` — a `region` landmark once it is named —
     * unless the caller has said what it is.
     *
     * `<section>` accepts almost no explicit role: a caller that scrolls a
     * listbox, a grid or a tab list (`Collection` does exactly that) was
     * putting a role on an element ARIA does not allow it on, which is an axe
     * `aria-allowed-role` failure and, worse, a role a browser may decline to
     * apply. A `<div>` has no implicit role to conflict with, and the two
     * elements are styled identically here, so nothing moves.
     */
    const Viewport =
      'role' in rest && rest.role !== undefined ? 'div' : 'section';

    return (
      <div
        className={cx('relative isolate flex h-full min-h-0 flex-1', className)}
      >
        <Viewport
          ref={useMergeRefs({ viewportRef, ref })}
          tabIndex={resolvedTabIndex}
          aria-label={isNamed ? ariaLabel : undefined}
          aria-labelledby={isNamed ? ariaLabelledBy : undefined}
          className={cx(
            'focusable',
            'py-2',
            // Layout
            isHorizontal
              ? 'min-w-0 flex-auto overflow-x-auto overflow-y-hidden'
              : 'min-h-0 flex-1 overflow-auto',
            // Gradient fade effect
            fade &&
              (isHorizontal
                ? 'scroll-area-viewport-x'
                : 'scroll-area-viewport'),
            // Scroll snap
            getSnapClasses(),
            viewportClassName,
          )}
          style={viewportVariableDefaults}
          {...rest}
        >
          <ScrollAxesContext value={publishedAxes}>
            {children}
          </ScrollAxesContext>
        </Viewport>
      </div>
    );
  },
);

ScrollArea.displayName = 'ScrollArea';

export { ScrollArea, type ScrollAreaProps };
