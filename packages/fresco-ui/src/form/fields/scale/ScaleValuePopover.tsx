'use client';

import { AnimatePresence, motion } from 'motion/react';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { useAnimationsDisabled } from '../../../hooks/useSafeAnimate';
import { surfaceVariants } from '../../../layout/Surface';
import { reduced, springs } from '../../../motion';
import { usePortalContainer } from '../../../PortalContainer';
import { usePrefersReducedMotion } from '../../../reducedMotion';
import { cx } from '../../../utils/cva';

// A transient value bubble that rides the slider thumb while the control is
// being adjusted. It reuses the shared popover surface variant so it matches
// Tooltip/Popover, and portals into the shared PortalContainer to escape the
// (overflow-clipped) field container. Unlike base-ui's Popover it tracks the
// thumb's live position every frame — base-ui doesn't reposition to a moving
// anchor once open.
export default function ScaleValuePopover({
  visible,
  anchor,
  children,
}: {
  visible: boolean;
  /** The thumb element the bubble is anchored to. */
  anchor: Element | null;
  children: ReactNode;
}) {
  const container = usePortalContainer();
  const reduceMotion = usePrefersReducedMotion();
  const animationsDisabled = useAnimationsDisabled();
  const positionerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!visible || !anchor) return undefined;
    let frame = 0;
    const track = () => {
      const positioner = positionerRef.current;
      if (positioner) {
        // `fixed` resolves against the viewport only when no ancestor has a
        // transform or filter; inside a dialog (whose open animation leaves
        // `filter: blur(0px)` behind) it resolves against the dialog instead.
        // Measure where the positioner's origin actually sits and offset from
        // that, so the bubble lands on the thumb either way.
        const rect = anchor.getBoundingClientRect();
        const current = positioner.getBoundingClientRect();
        const originX =
          current.left - (Number.parseFloat(positioner.style.left) || 0);
        const originY =
          current.top - (Number.parseFloat(positioner.style.top) || 0);
        positioner.style.left = `${rect.left + rect.width / 2 - originX}px`;
        positioner.style.top = `${rect.top - originY}px`;
      }
      frame = requestAnimationFrame(track);
    };
    track();
    return () => cancelAnimationFrame(frame);
  }, [visible, anchor]);

  const target =
    container ?? (typeof document === 'undefined' ? null : document.body);
  if (!target) return null;

  return createPortal(
    <AnimatePresence>
      {visible && (
        <div
          ref={positionerRef}
          aria-hidden="true"
          // oxlint-disable-next-line tailwindcss/enforce-logical -- the effect above moves this to the thumb's measured viewport position, which is a distance from the left
          className="pointer-events-none! fixed top-0 left-0 z-3000"
        >
          {/* Centred on the thumb, floated above it; the outer wrapper owns the
              positioning transform so motion is free to animate the bubble. */}
          {/* oxlint-disable-next-line tailwindcss/enforce-logical -- centred on the positioner's origin, a point placed by measurement */}
          <div className="absolute bottom-2 left-0 -translate-x-1/2">
            <motion.div
              data-testid="scale-value-popover"
              className="relative"
              initial={
                animationsDisabled
                  ? false
                  : reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 4, scale: 0.92 }
              }
              animate={
                reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }
              }
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 4, scale: 0.92 }
              }
              transition={reduced(springs.pop, reduceMotion)}
            >
              <div
                className={cx(
                  surfaceVariants({
                    floating: true,
                    shadow: 'sm',
                    spacing: 'none',
                  }),
                  'px-3 py-1.5 text-sm font-medium whitespace-nowrap',
                )}
              >
                {children}
              </div>
              {/* Caret: a rotated square painted over the bubble's bottom border,
                  so the outline flows into the point. Rendered after the bubble
                  so it sits in front. */}
              <span
                aria-hidden="true"
                // oxlint-disable-next-line tailwindcss/enforce-logical -- the right and bottom borders of a square turned 45° are what draw a point facing down
                className="border-outline bg-surface-popover absolute top-full left-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-r-2 border-b-2"
              />
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>,
    target,
  );
}
