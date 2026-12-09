'use client';

import { useDirection } from '@base-ui/react/direction-provider';
import { Drawer } from '@base-ui/react/drawer';
import { type ReactNode, type Ref, useRef, useState } from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { usePortalContainer } from '@codaco/fresco-ui/PortalContainer';

type EdgeSheetProps = {
  'open': boolean;
  /** Called whenever the sheet asks to close (Escape, the close button). */
  'onClose': () => void;
  /** Called once the closing animation has finished. */
  'onClosed'?: () => void;
  'title': ReactNode;
  'children': ReactNode;
  /**
   * True traps focus in the sheet and closes it on a press outside, for a
   * sheet whose changes are saved or cancelled. Either way the screen behind
   * it is not dimmed.
   */
  'modal'?: boolean;
  /** Lets the participant drag (or arrow-key) the inner edge to resize it. */
  'resizable'?: boolean;
  /** What takes focus as the sheet opens; by default, nothing. */
  'initialFocus'?: () => HTMLElement | boolean;
  /** Where focus goes when the sheet closes. */
  'finalFocus'?: () => HTMLElement | null;
  /** The sheet itself, to measure how much of the screen it covers. */
  'popupRef'?: Ref<HTMLDivElement>;
  'data-testid'?: string;
};

const MIN_WIDTH = 320;
const MAX_WIDTH = 448;
const DEFAULT_WIDTH = 384;
const RESIZE_STEP = 24;

const clampWidth = (width: number) =>
  Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width));

/**
 * A sheet that edits one person or connection, on the end edge of the screen:
 * the right, or the left in a right-to-left interview. It sits between the
 * rows of interview controls, is only as tall as its contents, and slides in
 * and out by that edge. It never dims the screen.
 */
export default function EdgeSheet({
  open,
  onClose,
  onClosed,
  title,
  children,
  modal = false,
  resizable = false,
  initialFocus,
  finalFocus,
  popupRef,
  'data-testid': testId,
}: EdgeSheetProps) {
  const intl = useAppIntl();
  const portalContainer = usePortalContainer();
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  // Which way is "into the screen": left, or right in a right-to-left
  // interview, where the sheet is on the left.
  const isRtl = useDirection() === 'rtl';
  const resizeStart = useRef<{ x: number; width: number } | null>(null);

  const handleResizePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    // Stop the drawer's swipe-dismiss handler from also claiming this gesture.
    // Don't preventDefault — that would suppress the click focusing the handle,
    // which the arrow-key resize relies on. `select-none` handles drag-select.
    event.stopPropagation();
    resizeStart.current = { x: event.clientX, width };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleResizePointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const start = resizeStart.current;
    if (!start) return;
    const intoScreen = isRtl
      ? event.clientX - start.x
      : start.x - event.clientX;
    setWidth(clampWidth(start.width + intoScreen));
  };

  const handleResizePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeStart.current) return;
    resizeStart.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const handleResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // The arrow pointing into the screen widens, as a drag that way does.
    const widenKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
    const narrowKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
    if (event.key === widenKey) {
      event.preventDefault();
      setWidth((current) => clampWidth(current + RESIZE_STEP));
    } else if (event.key === narrowKey) {
      event.preventDefault();
      setWidth((current) => clampWidth(current - RESIZE_STEP));
    }
  };

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) onClosed?.();
      }}
      modal={modal}
      disablePointerDismissal={!modal}
      swipeDirection={isRtl ? 'left' : 'right'}
    >
      <Drawer.Portal container={portalContainer ?? undefined}>
        <Drawer.Viewport
          // Between the rows of interview controls, 16px in from the edge;
          // outside an interview, 16px in from every edge.
          className="pointer-events-none fixed inset-e-4 top-[var(--interview-top-row,--spacing(4))] bottom-[var(--interview-bottom-row,--spacing(4))] max-w-[calc(100%-2rem)]"
          style={{ width: `${resizable ? width : MAX_WIDTH}px` }}
        >
          <Drawer.Popup
            ref={popupRef}
            initialFocus={initialFocus ?? false}
            finalFocus={finalFocus}
            className={[
              // `publish-colors` sets the background context so descendants
              // (e.g. the scroll area's fade gradient) resolve against surface-1.
              'bg-surface-1 publish-colors text-text elevation-high pointer-events-auto relative flex max-h-full flex-col overflow-hidden rounded',
              'transition-transform duration-300 ease-out',
              '[transform:translateX(var(--drawer-swipe-movement-x,0px))]',
              // A transform has no logical form: the sheet leaves past the
              // right edge, or the left in a right-to-left interview.
              'data-[starting-style]:[transform:translateX(calc(100%+--spacing(4)))]',
              'data-[ending-style]:[transform:translateX(calc(100%+--spacing(4)))]',
              'rtl:data-[starting-style]:[transform:translateX(calc(-100%-(--spacing(4))))]',
              'rtl:data-[ending-style]:[transform:translateX(calc(-100%-(--spacing(4))))]',
            ].join(' ')}
            data-testid={testId}
          >
            {resizable && (
              <div
                // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a focusable window splitter (separator widget with a value); <hr> is a static, unfocusable break.
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize panel"
                lang="en"
                aria-valuemin={MIN_WIDTH}
                aria-valuemax={MAX_WIDTH}
                aria-valuenow={Math.round(width)}
                tabIndex={0}
                onPointerDown={handleResizePointerDown}
                onPointerMove={handleResizePointerMove}
                onPointerUp={handleResizePointerUp}
                onKeyDown={handleResizeKeyDown}
                className="focusable hover:bg-primary/40 absolute inset-y-0 inset-s-0 z-10 w-1.5 cursor-ew-resize touch-none select-none"
              />
            )}
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-current/10 p-4 ps-6">
              <Drawer.Title className="text-lg font-semibold">
                {title}
              </Drawer.Title>
              <Drawer.Close
                render={
                  <CloseButton
                    aria-label={intl.formatMessage(commonMessages.close)}
                  />
                }
              />
            </div>
            <div className="flex min-h-0 flex-col">{children}</div>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
