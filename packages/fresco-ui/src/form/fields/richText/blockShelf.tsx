'use client';

import { Collapsible } from '@base-ui/react/collapsible';
import type { Editor } from '@tiptap/core';
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import {
  createContext,
  type HTMLAttributes,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';

import { useAnimationsDisabled } from '../../../hooks/useSafeAnimate';
import { useInterfaceLanguage } from '../../../interfaceLanguage';
import { exitTween, reduced, springs } from '../../../motion';
import {
  prefersReducedMotion,
  usePrefersReducedMotion,
} from '../../../reducedMotion';
import { cx } from '../../../utils/cva';
import { motionSafeProps } from '../../../utils/motionSafeProps';
import {
  BlockChromeContext,
  type BlockChrome,
  blockElementOf,
  BlockFramesContext,
  scrollerOf,
} from './blockFrames';

/**
 * A block's shelf: the block's settings, in the page's flow, immediately
 * after the block's own content and inside its frame, so that they never
 * cover anything. A block that has settings draws its view inside a
 * `BlockShelfRoot`, its settings button (`BlockSettingsButton`) in its tab
 * (`BlockTab`), and its settings in a `BlockShelf`.
 *
 * It follows the WAI disclosure pattern (Base UI's Collapsible): the button
 * says whether the shelf is open (`aria-expanded`) and names it
 * (`aria-controls`). Opening it moves focus to its first control; Escape in
 * it closes it and gives focus back to what opened it. Changes made in it
 * apply at once: it has no Save and no Cancel.
 *
 * It closes as its block stops being selected: then at once, with no
 * animation, and with the page scrolled so that whatever the researcher
 * pressed stays where it was. One editor has at most one shelf open.
 */

/**
 * Takes out of the text what a close takes out (a field or a logic block
 * just put in), once the keyboard has settled (see protocol-builder's
 * `takeOutOnClose`): `remove` is told whether to take the keyboard back
 * into the text.
 */
export type BlockShelfTakeOut = (
  remove: (focus: Readonly<{ focus: boolean }>) => void,
) => void;

/** Why a shelf closes. */
export type BlockShelfCloseReason =
  /** Its button, or what else opened it, was pressed again. */
  | 'trigger'
  /** Escape was pressed in it. */
  | 'escape'
  /** Its block stopped being selected. */
  | 'deselected'
  /** A press landed outside its block (`closesOnOutsidePress`). */
  | 'outside-press'
  /** Its block was picked up to be moved. */
  | 'picked-up';

export type BlockShelfChange = Readonly<{
  takeOut: BlockShelfTakeOut;
  reason: BlockShelfCloseReason | 'opened';
}>;

/** Takes out at once, with the keyboard back in the text. */
const takeOutNow: BlockShelfTakeOut = (remove) => remove({ focus: true });

/** Takes out once the keyboard is where the researcher moved it. */
const takeOutWhereMoved: BlockShelfTakeOut = (remove) =>
  remove({ focus: false });

/**
 * Takes out once the press that closed the shelf has landed (its click, or
 * the end of the task that dispatched it): what is taken out before then
 * would move what was below it into the place that was pressed.
 */
const takeOutAfterPress =
  (view: Window | null): BlockShelfTakeOut =>
  (remove) => {
    if (view === null) {
      remove({ focus: false });
      return;
    }
    let settled = false;
    const landed = () => {
      if (settled) return;
      settled = true;
      view.removeEventListener('click', landed, true);
      view.clearTimeout(finished);
      remove({ focus: false });
    };
    view.addEventListener('click', landed, true);
    const finished = view.setTimeout(landed, 0);
  };

type BlockShelfState = Readonly<{
  panelId: string;
  open: boolean;
  /** Bumped by a close with no animation, which drops the shelf at once. */
  instantCloses: number;
  /** Remembers what opened the shelf, for Escape to give focus back to. */
  setOpener: (opener: HTMLElement | null) => void;
  /** Closes the shelf, as Escape does in it. */
  escape: (shelf: HTMLElement) => void;
  /** Changes whether the shelf is open, as its button does. */
  toggle: (open: boolean) => void;
}>;

const BlockShelfContext = createContext<BlockShelfState | null>(null);

/** Whether the selection is in, or on, the block that `chrome` draws. */
const useSelectionInBlock = (chrome: BlockChrome | null): boolean => {
  const editor = chrome?.editor;
  const subscribe = useCallback(
    (listener: () => void) => {
      if (editor === undefined) return () => undefined;
      editor.on('transaction', listener);
      return () => {
        editor.off('transaction', listener);
      };
    },
    [editor],
  );
  return useSyncExternalStore(subscribe, () => {
    if (chrome === null || chrome.editor.isDestroyed) return false;
    const position = chrome.getPos();
    if (position === undefined) return false;
    const node = chrome.editor.state.doc.nodeAt(position);
    if (node === null) return false;
    const { from, to } = chrome.editor.state.selection;
    return from >= position && to <= position + node.nodeSize;
  });
};

/** Where the top of the selection is drawn, in the window. */
const selectionTopOf = (editor: Editor): number | null => {
  if (editor.isDestroyed) return null;
  try {
    return editor.view.coordsAtPos(editor.state.selection.from).top;
  } catch {
    // The selection is somewhere the view does not draw yet.
    return null;
  }
};

/**
 * Holds whether a block's shelf (`BlockShelf`) is open, for the block's
 * view: the view keeps `open` and is told of each change through
 * `onOpenChange`, with what the change takes out of the text (`takeOut`)
 * and why it happened. Drawn round everything that the block's view draws.
 *
 * The shelf closes as the selection leaves the block (`deselected`), at
 * once and with no animation, holding still what the researcher pressed:
 * whatever is below the shelf would otherwise move up under the pointer.
 * With `closesOnOutsidePress`, a press outside the block closes it too.
 */
export function BlockShelfRoot({
  open,
  onOpenChange,
  closesOnOutsidePress = false,
  className,
  children,
}: Readonly<{
  open: boolean;
  onOpenChange: (open: boolean, change: BlockShelfChange) => void;
  /**
   * A press anywhere outside the block, and outside what the shelf opened
   * over the page, closes it, as well as one that changes the selection.
   */
  closesOnOutsidePress?: boolean;
  className?: string;
  children: ReactNode;
}>) {
  const chrome = useContext(BlockChromeContext);
  const store = useContext(BlockFramesContext);
  const panelId = useId();
  const opener = useRef<HTMLElement | null>(null);
  const [instantCloses, setInstantCloses] = useState(0);
  // The top of the selection as the shelf closed by deselection, until the
  // page has been held still.
  const held = useRef<number | null>(null);
  const latest = useRef({ open, onOpenChange });
  useLayoutEffect(() => {
    latest.current = { open, onOpenChange };
  });

  const inBlock = useSelectionInBlock(chrome);

  // The selection left the block: the shelf closes at once. What the
  // researcher pressed is read before it closes and after, and the page is
  // scrolled by the difference.
  useLayoutEffect(() => {
    if (inBlock || !latest.current.open || chrome === null) return;
    held.current = selectionTopOf(chrome.editor);
    setInstantCloses((count) => count + 1);
    latest.current.onOpenChange(false, {
      takeOut: takeOutWhereMoved,
      reason: 'deselected',
    });
  }, [chrome, inBlock]);

  useLayoutEffect(() => {
    const before = held.current;
    if (open || before === null || chrome === null) return;
    held.current = null;
    const after = selectionTopOf(chrome.editor);
    const block = blockElementOf(chrome.editor, chrome.getPos);
    if (after === null || Math.abs(after - before) < 0.5) return;
    scrollerOf(block ?? chrome.editor.view.dom).scrollBy(0, after - before);
  }, [chrome, open]);

  // One open shelf in the editor, which the frames know of: its block keeps
  // its chrome and its frame, and is closed at once as it is picked up.
  useLayoutEffect(() => {
    if (!open || chrome === null || store === null) return undefined;
    const block = blockElementOf(chrome.editor, chrome.getPos);
    if (block === null) return undefined;
    store.setOpenShelf(block, () =>
      flushSync(() => {
        setInstantCloses((count) => count + 1);
        latest.current.onOpenChange(false, {
          takeOut: takeOutWhereMoved,
          reason: 'picked-up',
        });
      }),
    );
    return () => store.setOpenShelf(null, undefined, block);
  }, [chrome, open, store]);

  useEffect(() => {
    if (!open || !closesOnOutsidePress || chrome === null) return undefined;
    const ownerDocument = chrome.editor.view.dom.ownerDocument;
    const press = (event: PointerEvent) => {
      const block = blockElementOf(chrome.editor, chrome.getPos);
      const { target } = event;
      if (!(target instanceof Element) || block === null) return;
      if (block.contains(target)) return;
      // What the shelf opened over the page (a list, a dialog) is part of it.
      if (
        target.closest(
          '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]',
        ) !== null
      ) {
        return;
      }
      latest.current.onOpenChange(false, {
        takeOut: takeOutAfterPress(ownerDocument.defaultView),
        reason: 'outside-press',
      });
    };
    ownerDocument.addEventListener('pointerdown', press, true);
    return () => ownerDocument.removeEventListener('pointerdown', press, true);
  }, [chrome, closesOnOutsidePress, open]);

  const escape = useCallback(
    (shelf: HTMLElement) => {
      latest.current.onOpenChange(false, {
        takeOut: takeOutNow,
        reason: 'escape',
      });
      // Back to what opened it, unless the close moved the keyboard itself
      // (a field just put in goes, and the keyboard with it into the text).
      const active = shelf.ownerDocument.activeElement;
      const stillHere =
        active === null ||
        active === shelf.ownerDocument.body ||
        shelf.contains(active);
      if (!stillHere) return;
      const back = opener.current;
      if (back !== null && back.isConnected) {
        back.focus({ preventScroll: true });
        return;
      }
      // Opened by no button (a field just put in opens its own shelf): the
      // keyboard goes back into the text.
      if (chrome !== null && !chrome.editor.isDestroyed) {
        chrome.editor.view.focus();
      }
    },
    [chrome],
  );

  const state: BlockShelfState = {
    panelId,
    open,
    instantCloses,
    setOpener: (element) => {
      opener.current = element;
    },
    escape,
    toggle: (next) =>
      onOpenChange(next, {
        takeOut: takeOutNow,
        reason: next ? 'opened' : 'trigger',
      }),
  };

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={(next) => state.toggle(next)}
      className={className}
    >
      <BlockShelfContext value={state}>{children}</BlockShelfContext>
    </Collapsible.Root>
  );
}

/**
 * What a button that opens a block's shelf is given (`BlockSettingsButton`,
 * or another opener such as a field's drawn control): `aria-controls`, and
 * a way to remember itself as what opened the shelf. Null outside a
 * `BlockShelfRoot`.
 */
export const useBlockShelfOpener = (): Readonly<{
  panelId: string;
  open: boolean;
  /** Opens or closes the shelf, as its own button does. */
  toggle: (open: boolean) => void;
  opened: (by: HTMLElement | null) => void;
}> | null => {
  const shelf = useContext(BlockShelfContext);
  if (shelf === null) return null;
  return {
    panelId: shelf.panelId,
    open: shelf.open,
    toggle: shelf.toggle,
    opened: shelf.setOpener,
  };
};

// What a researcher can operate in a block's settings. Elements that take
// focus only to scroll, or a hidden input that stands behind a switch or a
// checkbox, are not controls.
const CONTROL =
  ':is(input:not([type="hidden"]), select, textarea, button, a[href]):not([disabled], [aria-hidden="true"])';

/**
 * The first control that a researcher can operate in `container`: where
 * focus goes as a block's shelf opens.
 */
export const firstSettingsControlIn = (
  container: ParentNode,
): HTMLElement | null =>
  Array.from(container.querySelectorAll<HTMLElement>(CONTROL)).find(
    (control) => control.closest('[aria-hidden="true"], [inert]') === null,
  ) ?? null;

/**
 * The shelf itself: the block's settings, drawn in the page's flow where the
 * block's view puts it (after the block's own content), on the toolbar's
 * surface, in the interface's language and direction, while the shelf is
 * open (`BlockShelfRoot`). Its fields are spaced by their own margins. It
 * has no title and no close button: Escape, its button, or selecting
 * something else closes it.
 *
 * It grows open and shrinks closed, and clips what it contains only while
 * it does, so that focus rings are not cut off. Opening it moves focus to
 * its first control, without scrolling, and once it is open, scrolls the
 * page as little as shows that control's row, if any of it is hidden.
 */
/**
 * Whether `control` has a list open that is not part of `shelf`: a select's
 * list, drawn over the page. A list in the shelf itself, such as the list of
 * attributes under its search box, is part of the shelf.
 */
function opensListOutside(control: Element, shelf: HTMLElement): boolean {
  if (control.getAttribute('aria-expanded') !== 'true') return false;
  const listId = control.getAttribute('aria-controls');
  const list =
    listId === null ? null : control.ownerDocument.getElementById(listId);
  return list === null || !shelf.contains(list);
}

export function BlockShelf({
  name,
  className,
  margins = {},
  children,
}: Readonly<{
  /**
   * What the shelf is called, such as "Video settings": the name of the
   * button that opens it. Read only by a screen reader, so plain English.
   */
  name: string;
  /** Classes for where the shelf stands and how it looks next to its block. */
  className?: string;
  /**
   * Its margins above and below, as CSS lengths: they grow and shrink with
   * it, so that nothing round it jumps as it opens and closes.
   */
  margins?: Readonly<{ top?: string; bottom?: string }>;
  children: ReactNode;
}>) {
  const shelf = useContext(BlockShelfContext);
  if (shelf === null) return null;
  return (
    // A close with no animation (by deselection) starts the presence
    // afresh, which drops the shelf from the page in the same commit.
    <AnimatePresence key={shelf.instantCloses}>
      {shelf.open && (
        <Collapsible.Panel
          key="shelf"
          id={shelf.panelId}
          keepMounted
          render={(props) => (
            <ShelfBody
              renderProps={props}
              name={name}
              className={className}
              margins={margins}
              escape={shelf.escape}
            >
              {children}
            </ShelfBody>
          )}
        />
      )}
    </AnimatePresence>
  );
}

/** Scrolls the row of the shelf's focused control into view, whole. */
function revealFocusedRow(drawn: HTMLElement) {
  const rows = drawn.querySelector('[data-block-shelf-rows]');
  const control = firstSettingsControlIn(drawn);
  if (rows === null || control === null) return;
  const row = Array.from(rows.children).find((child) =>
    child.contains(control),
  );
  row?.scrollIntoView({
    block: 'nearest',
    inline: 'nearest',
    behavior: prefersReducedMotion(drawn) ? 'auto' : 'smooth',
  });
}

function ShelfBody({
  renderProps,
  name,
  className,
  margins,
  escape,
  children,
}: Readonly<{
  renderProps: HTMLAttributes<HTMLElement>;
  name: string;
  className?: string;
  margins: Readonly<{ top?: string; bottom?: string }>;
  escape: (shelf: HTMLElement) => void;
  children: ReactNode;
}>) {
  const reduceMotion = usePrefersReducedMotion();
  const animationsDisabled = useAnimationsDisabled();
  const interfaceLanguage = useInterfaceLanguage();
  const nameId = useId();
  const ref = useRef<HTMLDivElement>(null);
  // With animations off it opens at its full size, so it is settled at once.
  const [settled, setSettled] = useState(animationsDisabled);
  // Whether it is still meant to be open: false while it shrinks closed.
  const present = useIsPresent();
  const latestEscape = useRef(escape);
  useLayoutEffect(() => {
    latestEscape.current = escape;
  });

  // Focus goes to its first control, without scrolling, as it opens.
  useLayoutEffect(() => {
    const drawn = ref.current;
    if (drawn === null) return;
    firstSettingsControlIn(drawn)?.focus({ preventScroll: true });
  }, []);

  // Escape in the shelf, and not in a list that it opened over the page,
  // which closes first by itself: heard on the shelf, so that nothing round
  // it (the editor, a cell of a table) acts on it too. A control whose list
  // is open over the page counts as that list: the keyboard can still be on
  // the control while its list opens.
  useEffect(() => {
    const drawn = ref.current;
    if (drawn === null) return undefined;
    const key = (event: KeyboardEvent) => {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        event.isComposing ||
        !(event.target instanceof Element) ||
        !drawn.contains(event.target) ||
        opensListOutside(event.target, drawn)
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      latestEscape.current(drawn);
    };
    drawn.addEventListener('keydown', key);
    return () => drawn.removeEventListener('keydown', key);
  }, []);

  // Once it is open, the row of the control that took focus is shown whole.
  const reveal = () => {
    const drawn = ref.current;
    if (drawn === null) return;
    revealFocusedRow(drawn);
  };

  // No opening animation completes when animations are off, so the row is
  // shown a frame after the shelf is first drawn.
  useEffect(() => {
    if (!animationsDisabled) return undefined;
    const frame = requestAnimationFrame(() => {
      if (ref.current !== null) revealFocusedRow(ref.current);
    });
    return () => cancelAnimationFrame(frame);
  }, [animationsDisabled]);

  const { hidden: _hidden, ...props } = renderProps;
  return (
    <motion.div
      {...motionSafeProps(props)}
      ref={ref}
      role="group"
      aria-labelledby={nameId}
      contentEditable={false}
      data-block-shelf=""
      initial={
        animationsDisabled
          ? false
          : { height: 0, opacity: 0, marginTop: '0px', marginBottom: '0px' }
      }
      animate={{
        height: 'auto',
        opacity: 1,
        marginTop: margins.top ?? '0px',
        marginBottom: margins.bottom ?? '0px',
      }}
      exit={{
        height: 0,
        opacity: 0,
        marginTop: '0px',
        marginBottom: '0px',
        transition: reduced(exitTween, reduceMotion),
      }}
      transition={reduced(springs.snap, reduceMotion)}
      onAnimationComplete={() => {
        if (settled) return;
        setSettled(true);
        // A frame later, once the shelf is drawn at its full height and
        // margins: an animation that is skipped (reduced motion) completes
        // before they are applied, and the row would then be shown short.
        requestAnimationFrame(reveal);
      }}
      // Clipped whenever it is not wholly open, as it grows and as it
      // shrinks, so that its rows are never drawn over what is below it.
      style={{
        ...props.style,
        overflow: settled && present ? 'visible' : 'clip',
      }}
      {...interfaceLanguage}
      className={cx(
        '@container flow-root',
        'bg-surface-1 text-surface-1-contrast publish-colors',
        // The editor's own text styles do not reach the settings.
        'font-body cursor-auto whitespace-normal select-text',
        className,
      )}
    >
      <span id={nameId} className="sr-only" lang="en">
        {name}
      </span>
      <div data-block-shelf-rows="" className="px-4 pt-3 pb-1">
        {children}
      </div>
    </motion.div>
  );
}
