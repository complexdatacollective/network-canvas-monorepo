'use client';

import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu';
import { AnimatePresence } from 'motion/react';
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useContext,
  useRef,
  useState,
} from 'react';

import {
  MENU_HEIGHT_CLASS_NAME,
  MenuItemsContext,
  useMenuItemsContext,
} from './menuItems';
import { MenuScrollArea } from './MenuScrollArea';
import { BaseUISharedPopoverContainer } from './Popover';
import { useDrawnOnTopWhenOpened, usePortalContainer } from './PortalContainer';
import { asFinalFocusTarget, resolveFinalFocus } from './utils/finalFocus';
import { isRightToLeft } from './utils/horizontalOverflow';

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex], [contenteditable]:not([contenteditable="false"])';

/** The element that the latest press on the trigger landed on. */
const PressedContext = createContext<RefObject<HTMLElement | null> | null>(
  null,
);

type ContextMenuProps = {
  onOpenChange?: BaseContextMenu.Root.Props['onOpenChange'];
  children: ReactNode;
};

/**
 * A menu of what can be done to the thing under the pointer, opened by a right
 * click, by a long press, or by the caller through `openContextMenuAt`.
 *
 * The items, separators, labels and submenus are those of `DropdownMenu`.
 * Speech and touch users may have no way to open a context menu, so every
 * action in one has to be available somewhere else as well.
 */
export function ContextMenu({ onOpenChange, children }: ContextMenuProps) {
  const [mounted, setMounted] = useState(false);
  const pressedRef = useRef<HTMLElement | null>(null);

  return (
    <MenuItemsContext.Provider value={{ mounted }}>
      <PressedContext.Provider value={pressedRef}>
        <BaseContextMenu.Root
          onOpenChange={(next, details) => {
            setMounted(next);
            onOpenChange?.(next, details);
          }}
        >
          {children}
        </BaseContextMenu.Root>
      </PressedContext.Provider>
    </MenuItemsContext.Provider>
  );
}

/**
 * The area that the menu belongs to. To know which of several things in it was
 * pressed, read the event's target in both `onContextMenuCapture` and
 * `onTouchStartCapture`: a long press opens the menu without a `contextmenu`
 * event.
 */
export function ContextMenuTrigger({
  onContextMenuCapture,
  onTouchStartCapture,
  ...props
}: ComponentProps<typeof BaseContextMenu.Trigger>) {
  const pressedRef = useContext(PressedContext);

  const remember = (event: SyntheticEvent<HTMLElement>) => {
    const { target, currentTarget } = event;
    const focusable =
      target instanceof Element ? target.closest(FOCUSABLE) : null;
    if (pressedRef === null) return;
    pressedRef.current = currentTarget.contains(focusable)
      ? asFinalFocusTarget(focusable)
      : null;
  };

  return (
    <BaseContextMenu.Trigger
      {...props}
      onContextMenuCapture={(event) => {
        remember(event);
        onContextMenuCapture?.(event);
      }}
      onTouchStartCapture={(event) => {
        remember(event);
        onTouchStartCapture?.(event);
      }}
    />
  );
}

type ContextMenuContentProps = {
  /** Names the menu. It has no button to take a name from. */
  'aria-label': string;
  'children': ReactNode;
};

export function ContextMenuContent({
  'aria-label': ariaLabel,
  children,
}: ContextMenuContentProps) {
  const { mounted } = useMenuItemsContext();
  const pressedRef = useContext(PressedContext);
  const portalContainer = usePortalContainer();
  const [portalNode, setPortalNode] = useState<HTMLDivElement | null>(null);
  useDrawnOnTopWhenOpened(mounted, portalNode);

  /**
   * To the element that was pressed, or to what had focus before when the
   * press was on nothing that can take it.
   */
  const returnFocus = () => {
    // An item may have moved focus itself, to the thing that it added or to a
    // field that it opened. Base UI would take it back for a named element.
    const active = asFinalFocusTarget(portalNode?.ownerDocument.activeElement);
    if (active !== null && active.closest('[role="menu"]') === null) {
      return false;
    }
    return resolveFinalFocus(() => pressedRef?.current);
  };

  return (
    <BaseContextMenu.Portal
      ref={setPortalNode}
      container={portalContainer ?? undefined}
      keepMounted
    >
      <AnimatePresence>
        {mounted && (
          <BaseContextMenu.Positioner className="z-3000">
            <BaseContextMenu.Popup
              aria-label={ariaLabel}
              finalFocus={returnFocus}
              render={
                <BaseUISharedPopoverContainer
                  className={MENU_HEIGHT_CLASS_NAME}
                />
              }
            >
              <MenuScrollArea>{children}</MenuScrollArea>
            </BaseContextMenu.Popup>
          </BaseContextMenu.Positioner>
        )}
      </AnimatePresence>
    </BaseContextMenu.Portal>
  );
}

/** How far the menu opens from the start of the element, and below it. */
const START_INSET = 24;
const BELOW_GAP = 4;

/**
 * Opens the context menu around `element` as if the element had been right
 * clicked, for a "More actions" button and for the keyboard. A browser sends
 * `contextmenu` for Shift+F10 on Windows and Linux only, so on macOS the
 * caller has to listen for the keys and call this.
 */
export function openContextMenuAt(element: Element) {
  const rect = element.getBoundingClientRect();
  const inset = Math.min(START_INSET, rect.width / 2);
  const start = isRightToLeft(element) ? rect.right - inset : rect.left + inset;

  element.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX: start,
      clientY: rect.bottom + BELOW_GAP,
    }),
  );
}
