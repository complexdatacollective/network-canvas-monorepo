import {
  type ReactElement,
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import {
  BlockSettingsButton,
  firstSettingsControlIn,
} from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { surfaceSpacingVariants } from '@codaco/fresco-ui/layout/Surface';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@codaco/fresco-ui/Popover';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import { cx } from '@codaco/fresco-ui/utils/cva';

import {
  type Box,
  COVERED_PROBE_PROPS,
  playerControlsIn,
  scrollerOf,
  SETTINGS_MARGIN,
  useSettingsPlacement,
} from './assetBlocks/settingsPlacement.ts';
import { KEPT_ON_ITS_SIDE } from './popupCollisions.ts';
import { type TakeOut, takeOutOnClose } from './takeOutOnClose.ts';

// The direction text runs in where an element sits: what the nearest `dir`
// says, or what the browser worked out where that says `auto`.
export const directionAt = (element: Element): 'ltr' | 'rtl' => {
  const stated = element.closest('[dir]')?.getAttribute('dir');
  if (stated === 'rtl' || stated === 'ltr') return stated;
  return getComputedStyle(element).direction === 'rtl' ? 'rtl' : 'ltr';
};

// Whether `target` is one of the controls of the block whose settings button
// is `button` (`assetBlockControlsProps`), drawn in its view.
const isOwnControl = (
  button: HTMLElement | null,
  target: EventTarget | null,
): boolean => {
  if (button === null || !(target instanceof Element)) return false;
  const view = button.closest('[data-node-view-wrapper]');
  return (
    view !== null &&
    view.contains(target) &&
    target.closest('[data-asset-block-controls]') !== null
  );
};

// Whether `target` is in the settings whose panel is `panel`, or is their
// button.
const isInSettings = (
  panel: HTMLElement | null,
  button: HTMLElement | null,
  target: EventTarget | null,
): boolean => {
  // Focus on nothing in particular: the page's own Escape.
  if (!(target instanceof Node) || target === target.ownerDocument?.body) {
    return true;
  }
  const popup = panel?.closest('[role="dialog"]') ?? panel;
  return (
    (popup?.contains(target) ?? false) || (button?.contains(target) ?? false)
  );
};

// Whether `target` is in a dialog other than the settings whose panel is
// `panel`: one shown over them.
const isInDialogOver = (
  panel: HTMLElement | null,
  target: EventTarget | null,
): boolean => {
  if (!(target instanceof Element)) return false;
  const dialog = target.closest('[role="dialog"], [role="alertdialog"]');
  const popup = panel?.closest('[role="dialog"]') ?? panel;
  return dialog !== null && dialog !== popup;
};

// Where focus went as it left, for a close asked for by focus leaving.
const focusedNext = (event: Event | undefined): EventTarget | null =>
  event instanceof FocusEvent ? event.relatedTarget : null;

/**
 * Whether the settings whose panel is `panel` and whose button is `button`
 * stay open when Base UI asks to close them for `reason`, with `event` the
 * event that asked. What a setting opened, and the block's own controls, are
 * part of the settings while they are open:
 *
 * - while `hidden`, something they opened is shown over them, and it closes
 *   first;
 * - a press on the block's own controls, which the settings leave uncovered
 *   for that (the corner that resizes a picture, a player's controls), is not
 *   a press outside them;
 * - a press in a dialog that a setting opened over them (a question to
 *   confirm, the rule editor) is not a press outside them, and nor is focus
 *   moving into one as it opens: while one is open, nothing else on the page
 *   can be used;
 * - Escape closes only the popup that focus is in: a list that a setting
 *   opened over the page closes, and the settings stay.
 */
export const keepsSettingsOpen = (
  reason: string,
  event: Event | undefined,
  panel: HTMLElement | null,
  button: HTMLElement | null,
  hidden: boolean,
): boolean => {
  if (hidden) return true;
  const target = event?.target ?? null;
  switch (reason) {
    case 'outside-press':
      return isOwnControl(button, target) || isInDialogOver(panel, target);
    case 'focus-out':
      return isInDialogOver(panel, focusedNext(event));
    case 'escape-key':
      return !isInSettings(panel, button, target);
    default:
      return false;
  }
};

type BlockSettingsPopoverProps = Readonly<{
  /**
   * The name of the button and of the settings, such as "Field settings".
   * Read only by a screen reader, so plain English.
   */
  name: string;
  open: boolean;
  /**
   * Told as the settings open or close. As they close, `takeOut` takes out
   * of the text what the close takes out (`takeOutOnClose`): once the press
   * that closed them has landed, and with the keyboard left where it went.
   */
  onOpenChange: (
    open: boolean,
    closing: Readonly<{ takeOut: TakeOut }>,
  ) => void;
  /** Selects the block: pressing its settings button does, as it opens them. */
  select: () => void;
  /**
   * The parts of the block the settings never cover, read from the settings
   * button as they open. The controls of every media player in the text are
   * never covered either, whichever block they are in.
   */
  keepOut?: (button: HTMLElement) => readonly Box[];
  /**
   * Hidden, not closed, while something they opened is shown over them (a
   * resource browser, a dialog): what they opened belongs to them.
   */
  hidden?: boolean;
  /** Given the panel of the settings while they are drawn. */
  panelRef?: RefObject<HTMLElement | null>;
  /** Attributes for the settings' popup, for finding them. */
  popupProps?: Readonly<Record<`data-${string}`, string>>;
  /**
   * What opens the settings, in place of the block's settings button
   * (`BlockSettingsButton`): a `<button>`, given the props and the ref that
   * open the settings and place them beside it, such as the control drawn in
   * a field. Enter on the selected block presses only a settings button.
   */
  trigger?: ReactElement;
  children: ReactNode;
}>;

/**
 * The settings button of a block (in its tab, `BlockTab`) and the block's
 * settings, attached to the button. They open only from the button (or Enter
 * on the selected block, which presses it), on the first side of the button
 * where they fit (`settingsPlacement`), never covering the parts of the block
 * in `keepOut` or any media player's controls. Opening them selects the block
 * and moves focus to their first control, with the settings shown from their
 * start; Escape closes them and gives focus back to the button.
 */
export function BlockSettingsPopover({
  name,
  open,
  onOpenChange,
  select,
  keepOut,
  hidden = false,
  panelRef,
  popupProps,
  trigger,
  children,
}: BlockSettingsPopoverProps) {
  const nameId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const coveredRef = useRef<HTMLSpanElement>(null);
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  // Whether the researcher has scrolled the settings, or moved in them,
  // since they opened: until then they are shown from their start, wherever
  // they are placed.
  const untouched = useRef(true);
  const drawnPanel = useRef<HTMLElement | null>(null);
  // Read at the button as the settings open: the page they keep inside, and
  // the direction of the block's text, whose end the button is at.
  const [scroller, setScroller] = useState<Element | undefined>(undefined);
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr');
  useLayoutEffect(() => {
    const button = buttonRef.current;
    if (!open || button === null) return;
    setScroller(scrollerOf(button));
    setDirection(directionAt(button));
  }, [open]);
  const placement = useSettingsPlacement({
    open: open && !hidden,
    buttonRef,
    panel,
    scroller,
    probeRef: coveredRef,
    // The players of every block, the block's own among them, which the
    // settings may stand past (`KeptOut`), and the parts of the block.
    keepOut: (button) => [
      ...playerControlsIn(button.ownerDocument, button),
      ...(keepOut?.(button) ?? []),
    ],
    direction,
    onPlaced: () => {
      const viewport = drawnPanel.current;
      if (viewport !== null && untouched.current) viewport.scrollTop = 0;
    },
  });
  // Until the researcher scrolls the settings or moves in them, they are
  // shown from their start, as they open and as they are placed (which can
  // move them to another side, or cut them short, after focus has gone in).
  useLayoutEffect(() => {
    if (!open || panel === null) {
      untouched.current = true;
      return undefined;
    }
    const touched = () => {
      untouched.current = false;
    };
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    for (const event of events) {
      panel.addEventListener(event, touched, { passive: true });
    }
    return () => {
      for (const event of events) panel.removeEventListener(event, touched);
    };
  }, [open, panel]);

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (
          !next &&
          keepsSettingsOpen(
            details.reason,
            details.event,
            panel,
            buttonRef.current,
            hidden,
          )
        ) {
          return;
        }
        if (next) select();
        onOpenChange(next, {
          takeOut: takeOutOnClose(
            details.reason,
            details.event,
            panel?.closest('[role="dialog"]') ?? panel,
          ),
        });
      }}
    >
      <PopoverTrigger
        ref={buttonRef}
        nativeButton
        // The one settings button of every block: in the selected colour
        // while its settings are open, and pressed by Enter on the block.
        // A block whose settings open from something else gives it here.
        render={trigger ?? <BlockSettingsButton name={name} />}
      />
      <span ref={coveredRef} {...COVERED_PROBE_PROPS} />
      <PopoverContent
        side={placement.side}
        align={placement.align}
        sideOffset={placement.offset}
        collisionAvoidance={KEPT_ON_ITS_SIDE}
        // Until they are first placed, inside the page, clear of its edges;
        // then inside the room chosen for them.
        collisionPadding={
          placement.boundary === undefined ? SETTINGS_MARGIN : 0
        }
        collisionBoundary={placement.boundary ?? scroller}
        aria-labelledby={nameId}
        // The first control takes focus without scrolling the settings:
        // they are first drawn where they will not stay, and often shorter,
        // and a scroll made to show the control there would stay after they
        // are placed, hiding what comes before it.
        initialFocus={() => {
          const drawn = drawnPanel.current;
          const control = drawn === null ? null : firstSettingsControlIn(drawn);
          if (control === null) return true;
          control.focus({ preventScroll: true });
          return false;
        }}
        // No taller than the room left clear of the window's edges, and
        // scrolled within, so that every setting can be reached in a short
        // window.
        spacing="none"
        className={cx(
          'max-h-(--available-height) flex-col',
          hidden ? 'hidden' : 'flex',
        )}
        showArrow={!hidden}
        data-block-settings=""
        data-scrolls={placement.scrolls || undefined}
        {...popupProps}
      >
        <span id={nameId} className="sr-only" lang="en">
          {name}
        </span>
        <ScrollArea
          ref={(drawn: HTMLElement | null) => {
            setPanel(drawn);
            drawnPanel.current = drawn;
            if (panelRef !== undefined) panelRef.current = drawn;
          }}
          className="min-h-0"
          // Not a stop of its own: every setting in it can be reached, and
          // is scrolled to as it is.
          tabIndex={-1}
          // A control scrolled to as it takes focus comes clear of the edge
          // it was hidden behind, and of the fade drawn there.
          viewportClassName={cx(
            surfaceSpacingVariants({ spacing: 'sm' }),
            'scroll-py-6',
          )}
        >
          {children}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
