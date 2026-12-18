'use client';

import { Popover } from '@base-ui/react/popover';
import { AnimatePresence, motion } from 'motion/react';
import { type RefObject, useState } from 'react';

import { popupPresence } from '@codaco/fresco-ui/motion';
import { ArrowSvg } from '@codaco/fresco-ui/Popover';
import {
  POPOVER_ARROW_CLASS_NAME,
  POPOVER_ARROW_PADDING,
} from '@codaco/fresco-ui/popoverArrow';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { InterviewNotice } from './InterviewNotice';
import type { NavigationHintTarget } from './navigationHints';
import { useCurrentNavigationHint } from './useNavigationHints';

const HINT_GAP = 14;

// A navigation button sits inside the toolbar's pill, so the hint is offset
// past the pill's edge rather than the button's, which would put it under the
// pill.
function offsetPast(
  side: string,
  anchor: Element | null,
  clearOf: Element | null,
): number {
  if (side !== 'top' || !anchor || !clearOf) return HINT_GAP;
  return (
    HINT_GAP +
    anchor.getBoundingClientRect().top -
    clearOf.getBoundingClientRect().top
  );
}

/**
 * The navigation's hint, such as why the participant cannot move on yet,
 * pointing at the button that it is about. It looks like the interview's
 * toasts, but cannot be swiped away, and it opens and closes with the same
 * animation as a popover or a tooltip, not the toasts' own. Its message names
 * it. It does not take focus: it is drawn inside a live region, which
 * announces it when it appears.
 */
export function NavigationHint({
  anchors,
  clearOf,
}: {
  anchors: Record<NavigationHintTarget, RefObject<HTMLElement | null>>;
  /** What contains the buttons, which the hint keeps clear of. */
  clearOf: RefObject<HTMLElement | null>;
}) {
  const { hint, store } = useCurrentNavigationHint();
  const [liveRegion, setLiveRegion] = useState<HTMLDivElement | null>(null);

  return (
    <>
      <div ref={setLiveRegion} aria-live="polite" className="absolute" />
      {liveRegion && (
        <Popover.Root
          open={hint !== null}
          // The hint closes with its close button, or with Escape while
          // focus is in it. Pressing elsewhere, such as on the button that it
          // points at, or Escape elsewhere, such as in a dialog, leaves it in
          // place.
          onOpenChange={(open, details) => {
            if (open || !hint) return;
            const closePressed = details.reason === 'close-press';
            const escapedFromHint =
              details.reason === 'escape-key' &&
              liveRegion.contains(document.activeElement);
            if (!closePressed && !escapedFromHint) return;
            store.dismiss(hint.id);
            // The hint has gone, so focus goes to the button that it pointed
            // at.
            anchors[hint.target].current?.focus();
          }}
        >
          {/* The hint opens and closes as a popover does: the portal stays
              mounted, and Motion keeps a closing hint drawn until its exit
              animation has finished. */}
          <Popover.Portal container={liveRegion} keepMounted>
            <AnimatePresence>
              {hint && (
                <Popover.Positioner
                  anchor={anchors[hint.target]}
                  side="top"
                  sideOffset={({ side }) =>
                    offsetPast(
                      side,
                      anchors[hint.target].current,
                      clearOf.current,
                    )
                  }
                  collisionPadding={16}
                  arrowPadding={POPOVER_ARROW_PADDING}
                  className="z-50"
                >
                  <Popover.Popup
                    // A new hint plays its icon's animation again.
                    key={hint.id}
                    initialFocus={false}
                    finalFocus={false}
                    // Marks the hint as one of the interview's notices.
                    data-interview-notice=""
                    // The timeout waits while the pointer or focus is on the
                    // hint, and starts again only when both have left it.
                    // Focus that moves between the hint's own buttons stays
                    // on it.
                    onPointerEnter={() => store.pause('pointer')}
                    onPointerLeave={() => store.resume('pointer')}
                    onFocus={() => store.pause('focus')}
                    onBlur={(event) => {
                      if (event.currentTarget.contains(event.relatedTarget)) {
                        return;
                      }
                      store.resume('focus');
                    }}
                    className="w-max max-w-[min(--spacing(96),var(--available-width))] origin-(--transform-origin)"
                    render={<motion.div {...popupPresence} />}
                  >
                    <InterviewNotice
                      variant={hint.variant}
                      icon={hint.icon}
                      onClick={hint.onClick}
                      testId={hint.testId}
                      Message={Popover.Title}
                      description={hint.description}
                      Close={Popover.Close}
                      arrow={
                        <Popover.Arrow
                          // Base UI places the arrow by its distance from the
                          // left, under the button, in either direction.
                          data-direction-exempt
                          className={cx(
                            POPOVER_ARROW_CLASS_NAME,
                            // Inside the notice, the arrow is placed from the
                            // inner edge of its border, so it sits a border's
                            // width further out than a popover's arrow: the
                            // 8px down to the arrow's outline and half the
                            // border. It is drawn in the notice's colours:
                            // filled with its tint and outlined in its
                            // border's colour.
                            // oxlint-disable-next-line tailwindcss/enforce-logical -- sides and offsets follow Base UI's physical placement, as in POPOVER_ARROW_CLASS_NAME
                            'data-[side=bottom]:top-[calc(-8px-var(--floating-border-width)/2)] data-[side=left]:right-[calc(-8px-var(--floating-border-width)/2)] data-[side=right]:left-[calc(-8px-var(--floating-border-width)/2)] data-[side=top]:bottom-[calc(-8px-var(--floating-border-width)/2)] [&_path:first-of-type]:fill-(--notice-tint) [&_path:last-of-type]:stroke-(--notice-color)',
                          )}
                        >
                          <ArrowSvg />
                        </Popover.Arrow>
                      }
                    />
                  </Popover.Popup>
                </Popover.Positioner>
              )}
            </AnimatePresence>
          </Popover.Portal>
        </Popover.Root>
      )}
    </>
  );
}
