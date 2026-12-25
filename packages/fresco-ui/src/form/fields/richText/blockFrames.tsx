'use client';

import type { Editor, NodeViewRenderer } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  type EditorState,
  NodeSelection,
  type Transaction,
} from '@tiptap/pm/state';
import type { EditorView, ViewMutationRecord } from '@tiptap/pm/view';
import { GripVertical } from 'lucide-react';
import {
  createContext,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';

import { useAccessibilityAnnouncements } from '../../../dnd/useAccessibilityAnnouncements';
import { cx } from '../../../utils/cva';
import { blockDragOf, copyOfBlock, showBlockDrag } from './blockDrag';
import {
  LOGIC_FRAME,
  LOGIC_HANDLE_BEFORE,
  LOGIC_SETTINGS_LINE,
} from './conditionalSectionGeometry';
import {
  blockAtSelection,
  type BlockMove,
  blockMoveOf,
  branchedSectionAround,
  holdsBranches,
  holdsSections,
  moveBlockTo,
  selectedBlockOf,
} from './sectionBlocks';

/**
 * Block frames: what the editor draws round and beside its blocks, so that a
 * researcher sees what a block is, can move it, and can reach its own
 * buttons. A block is one of the document's own blocks or one in a conditional
 * section's branch: a paragraph, a heading, a whole list, a rule, a field, a
 * conditional section or a file. The items of a list are not blocks.
 *
 * Nothing here is ever drawn over a block's content. The frame of the
 * selected block and the grip that moves a block are drawn over the page,
 * outside the text (`BlockFrameLayer`), in the gutter at the start of the
 * line. A block with buttons of its own has a tab (`BlockTab`) in the gutter
 * at the end of the line, or on the top edge of its box, and its settings
 * open in a shelf in the page's flow, after the block's own content
 * (`BlockShelf`). The tab and the shelf are drawn by the block's
 * own view, so that they keep their place in the page's Tab order.
 * Only one block shows its grip and tab at a time (`BlockFrameStore`).
 */

/** A block, where the document holds it and where the editor draws it. */
type DrawnBlock = Readonly<{
  pos: number;
  node: ProseMirrorNode;
  dom: HTMLElement;
}>;

/**
 * Whether `block` is the one empty line of a conditional section's branch that shows
 * nothing. It is where the branch's content is written, not a block that the
 * researcher made: it has no handle, and is not moved.
 */
const isEmptyBranchLine = (view: EditorView, block: DrawnBlock): boolean => {
  if (!block.node.isTextblock || block.node.content.size !== 0) return false;
  const $block = view.state.doc.resolve(block.pos);
  return (
    $block.depth > 0 &&
    holdsSections($block.parent.type) &&
    $block.parent.childCount === 1
  );
};

const drawnChildren = (
  view: EditorView,
  container: ProseMirrorNode,
  start: number,
): DrawnBlock[] => {
  const blocks: DrawnBlock[] = [];
  container.forEach((node, offset) => {
    const pos = start + offset;
    const dom = view.nodeDOM(pos);
    // A block in the branches of a conditional section that does not show them yet
    // (while its kind is being chosen) is not drawn.
    if (dom instanceof HTMLElement && dom.closest('[hidden]') === null) {
      blocks.push({ pos, node, dom });
    }
  });
  return blocks;
};

/** The block of `blocks` nearest `y`, and how far from it `y` is. */
const nearestTo = (blocks: readonly DrawnBlock[], y: number) => {
  let nearest: Readonly<{ block: DrawnBlock; distance: number }> | null = null;
  for (const block of blocks) {
    const box = block.dom.getBoundingClientRect();
    const distance =
      y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
    if (nearest === null || distance < nearest.distance) {
      nearest = { block, distance };
    }
  }
  return nearest;
};

/**
 * The innermost block level with `y` in the window. Every point level with a
 * block counts as over it, its gutter included, and a point in the space
 * between two blocks counts as over the nearer. A point level with a conditional
 * section is over the block in its branch at that height, or over the conditional
 * section itself where its branches show no block (a branch's caption, a
 * branch that shows nothing).
 */
export const blockAtPoint = (
  view: EditorView,
  y: number,
): DrawnBlock | null => {
  let current =
    nearestTo(drawnChildren(view, view.state.doc, 0), y)?.block ?? null;
  while (current !== null && holdsBranches(current.node)) {
    const box = current.dom.getBoundingClientRect();
    if (y < box.top || y > box.bottom) {
      return current;
    }
    let inner: DrawnBlock | null = null;
    const block = current;
    block.node.forEach((branch, offset) => {
      const branchPos = block.pos + 1 + offset;
      const branchDom = view.nodeDOM(branchPos);
      if (!(branchDom instanceof HTMLElement)) return;
      const shown =
        branchDom.querySelector('[data-node-view-content]') ?? branchDom;
      const shownBox = shown.getBoundingClientRect();
      if (y < shownBox.top || y > shownBox.bottom) return;
      const nearest =
        nearestTo(drawnChildren(view, branch, branchPos + 1), y)?.block ?? null;
      // A branch that shows nothing has no block of its own in it: the
      // pointer there is over the conditional section.
      inner =
        nearest === null || isEmptyBranchLine(view, nearest) ? null : nearest;
    });
    if (inner === null) return current;
    current = inner;
  }
  return current;
};

/** Every block the document draws, at any depth. */
const drawnBlocks = (view: EditorView): DrawnBlock[] => {
  const all: DrawnBlock[] = [];
  const visit = (container: ProseMirrorNode, start: number) => {
    for (const block of drawnChildren(view, container, start)) {
      all.push(block);
      if (!holdsBranches(block.node)) continue;
      block.node.forEach((branch, offset) =>
        visit(branch, block.pos + 1 + offset + 1),
      );
    }
  };
  visit(view.state.doc, 0);
  return all;
};

/** Where a block's tab stands beside its line (`tabColumnOf`). */
export type TabColumn = Readonly<{
  /** The block that the tab belongs to, as the editor draws it. */
  block: HTMLElement;
  top: number;
  height: number;
}>;

/**
 * What the editor knows of its blocks apart from its state: the block under
 * the pointer, the block whose tab has focus, the block whose settings are open,
 * and what the frame layer last drew. Hovering changes nothing in the
 * document or its selection, so none of this is in the editor's state.
 *
 * Exactly one block shows its grip and, if it has one, its tab: the
 * "chromed" block (`chromed`). It is the first of these that applies:
 *
 * 1. the block whose tab has focus, unless a press of the pointer gave the
 *    tab focus and the pointer has since moved over another block
 *    (`BlockTab`);
 * 2. the block whose settings are open, in its shelf;
 * 3. the block under the pointer, unless a key has been pressed in the text
 *    since the pointer last moved;
 * 4. the selected block, while the editor is active.
 */
export type BlockFrameStore = Readonly<{
  hovered: () => HTMLElement | null;
  setHovered: (element: HTMLElement | null) => void;
  /** The pointer moved: the block under it claims the chrome again. */
  pointerMoved: () => void;
  /** A key was pressed in the text: the pointer's claim lapses. */
  keyPressed: () => void;
  focusedTab: () => HTMLElement | null;
  /**
   * Says which block's tab has focus, and whether a press of the pointer
   * gave it focus (`byPointer`).
   */
  setFocusedTab: (block: HTMLElement | null, byPointer?: boolean) => void;
  openSettings: () => HTMLElement | null;
  /**
   * Says which block's settings are open (`useBlockSettingsOpen`), and how to
   * close them at once, or (given null) that the settings of `closing` have
   * closed.
   */
  setOpenSettings: (
    block: HTMLElement | null,
    close?: () => void,
    closing?: HTMLElement,
  ) => void;
  /** Closes the open settings at once: as a block is picked up. */
  closeOpenSettings: () => void;
  /** The block that shows its grip and tab, if any. */
  chromed: () => HTMLElement | null;
  /**
   * The block that the researcher is working in, which has the focus ring in
   * place of the editor, if any (see `BlockFrameLayer`).
   */
  framed: () => HTMLElement | null;
  /** Where the chromed block's tab stands, once the layer has measured it. */
  tabColumn: () => TabColumn | null;
  /** Called by the frame layer with what it drew. */
  publish: (
    drawn: Readonly<{
      selected: HTMLElement | null;
      framed: HTMLElement | null;
      tabColumn: TabColumn | null;
    }>,
  ) => void;
  /** Asks the frame layer to measure and draw again. */
  redraw: () => void;
  /** Given by the frame layer: how it draws again. */
  setRedraw: (redraw: (() => void) | null) => void;
  subscribe: (listener: () => void) => () => void;
}>;

const sameColumn = (one: TabColumn | null, other: TabColumn | null) =>
  one === other ||
  (one !== null &&
    other !== null &&
    one.block === other.block &&
    one.top === other.top &&
    one.height === other.height);

export const createBlockFrameStore = (): BlockFrameStore => {
  let hovered: HTMLElement | null = null;
  let pointerClaims = true;
  let focusedTab: HTMLElement | null = null;
  let focusedByPointer = false;
  let openSettings: HTMLElement | null = null;
  let closeSettings: (() => void) | null = null;
  let selected: HTMLElement | null = null;
  let framed: HTMLElement | null = null;
  let tabColumn: TabColumn | null = null;
  let redraw: (() => void) | null = null;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  // Focus that a press of the pointer gave a tab's button keeps its block's
  // chrome only until the pointer moves over another block.
  const focusKeeps = () =>
    !focusedByPointer ||
    !pointerClaims ||
    hovered === null ||
    hovered === focusedTab;
  const chromed = () =>
    (focusKeeps() ? focusedTab : null) ??
    openSettings ??
    (pointerClaims ? hovered : null) ??
    selected;
  return {
    hovered: () => hovered,
    setHovered: (element) => {
      if (element === hovered) return;
      hovered = element;
      notify();
    },
    pointerMoved: () => {
      if (pointerClaims) return;
      pointerClaims = true;
      if (hovered !== null) notify();
    },
    keyPressed: () => {
      if (!pointerClaims) return;
      pointerClaims = false;
      if (hovered !== null) notify();
    },
    focusedTab: () => focusedTab,
    setFocusedTab: (block, byPointer = false) => {
      const pointer = block !== null && byPointer;
      if (block === focusedTab && pointer === focusedByPointer) return;
      focusedTab = block;
      focusedByPointer = pointer;
      notify();
    },
    openSettings: () => openSettings,
    setOpenSettings: (block, close, closing) => {
      // Settings that close say so only for themselves: another block's may
      // have opened since.
      if (block === null && closing !== undefined && closing !== openSettings) {
        return;
      }
      closeSettings = block === null ? null : (close ?? null);
      if (block === openSettings) return;
      openSettings = block;
      notify();
    },
    closeOpenSettings: () => closeSettings?.(),
    chromed,
    framed: () => framed,
    tabColumn: () => tabColumn,
    publish: (drawn) => {
      const column =
        drawn.tabColumn !== null && drawn.tabColumn.block !== chromed()
          ? null
          : drawn.tabColumn;
      if (
        drawn.selected === selected &&
        drawn.framed === framed &&
        sameColumn(column, tabColumn)
      ) {
        return;
      }
      selected = drawn.selected;
      framed = drawn.framed;
      tabColumn = column;
      notify();
    },
    redraw: () => redraw?.(),
    setRedraw: (next) => {
      redraw = next;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

/** The store of the editor a block view is in; null where blocks have no frames. */
export const BlockFramesContext = createContext<BlockFrameStore | null>(null);

/**
 * The block that a node view draws, for what it draws inside the
 * consumer's view (`BlockTab`, `BlockShelf`): given by the asset, field and
 * logic node views round the consumer's view.
 */
export type BlockChrome = Readonly<{
  editor: Editor;
  getPos: () => number | undefined;
}>;

export const BlockChromeContext = createContext<BlockChrome | null>(null);

const NOTHING_HOVERED = () => () => undefined;

/** The element that the editor draws the block at `getPos` in. */
export const blockElementOf = (
  editor: Editor,
  getPos: () => number | undefined,
): HTMLElement | null => {
  if (editor.isDestroyed) return null;
  const position = getPos();
  if (position === undefined) return null;
  const dom = editor.view.nodeDOM(position);
  return dom instanceof HTMLElement ? dom : null;
};

/**
 * Selects the block at `getPos` as one whole thing, and leaves focus where
 * it is (in the block's tab or shelf, or in the text).
 */
export const selectBlockKeepingFocus = (
  editor: Editor,
  getPos: () => number | undefined,
): void => {
  const position = getPos();
  if (position === undefined) return;
  editor.commands.setNodeSelection(position);
};

/**
 * Selects the block at `getPos` as one whole thing, and then gives the text
 * focus: the same for every block (a file, a field, a conditional section). The block
 * is selected first, because focusing the text first would scroll the page to
 * where its caret was (the start of the text, in Chromium) before the block is
 * selected.
 */
export const selectBlock = (
  editor: Editor,
  getPos: () => number | undefined,
): void => {
  if (getPos() === undefined) return;
  selectBlockKeepingFocus(editor, getPos);
  editor.view.focus();
};

/**
 * Whether the block that a node view draws shows its grip and its tab
 * (`shows`), where its tab stands (`column`, once measured), and whether it
 * is the block being worked in, which has the focus ring (`framed`).
 */
export function useBlockChrome(
  editor: Editor,
  getPos: () => number | undefined,
): Readonly<{ shows: boolean; column: TabColumn | null; framed: boolean }> {
  const store = useContext(BlockFramesContext);
  const subscribe = store?.subscribe ?? NOTHING_HOVERED;
  const own = () => blockElementOf(editor, getPos);
  const shows = useSyncExternalStore(subscribe, () => {
    const chromed = store?.chromed() ?? null;
    return chromed !== null && own() === chromed;
  });
  const column = useSyncExternalStore(subscribe, () => {
    const placed = store?.tabColumn() ?? null;
    return placed !== null && own() === placed.block ? placed : null;
  });
  const framed = useSyncExternalStore(subscribe, () => {
    const drawn = store?.framed() ?? null;
    return drawn !== null && own() === drawn;
  });
  return { shows, column, framed };
}

/**
 * Whether the block whose view this is drawn in shows its grip and its tab:
 * while it does, the controls that it draws in its own content (a field's
 * drawn input control) are stops for Tab, as its tab's buttons are.
 * False outside a block's view.
 */
export function useBlockShowsChrome(): boolean {
  const chrome = useContext(BlockChromeContext);
  const store = useContext(BlockFramesContext);
  const subscribe = store?.subscribe ?? NOTHING_HOVERED;
  return useSyncExternalStore(subscribe, () => {
    if (chrome === null) return false;
    const chromed = store?.chromed() ?? null;
    return (
      chromed !== null &&
      blockElementOf(chrome.editor, chrome.getPos) === chromed
    );
  });
}

/**
 * Says that the settings of the block whose view this is called in are open:
 * the block keeps its grip, its tab and its frame while they are,
 * wherever the keyboard and the pointer go, and `close` closes them at once
 * as the block is picked up to be moved. A block's shelf (`BlockShelfRoot`)
 * calls it.
 */
export function useBlockSettingsOpen(open: boolean, close: () => void): void {
  const chrome = useContext(BlockChromeContext);
  const store = useContext(BlockFramesContext);
  const latestClose = useRef(close);
  useLayoutEffect(() => {
    latestClose.current = close;
  });
  useLayoutEffect(() => {
    if (!open || chrome === null || store === null) return undefined;
    const block = blockElementOf(chrome.editor, chrome.getPos);
    if (block === null) return undefined;
    store.setOpenSettings(block, () => latestClose.current());
    return () => store.setOpenSettings(null, undefined, block);
  }, [chrome, open, store]);
}

// The attributes that a modal dialog sets on the page outside it, to take
// it out of the tab order and the accessibility tree while the dialog is
// open (Base UI's `aria-hidden`, fresco-ui's `inertOthers`).
const MODAL_MARKS = new Set([
  'aria-hidden',
  'inert',
  'tabindex',
  'data-base-ui-inert',
]);

/**
 * Keeps ProseMirror from taking the marks that a modal dialog sets on the
 * page outside it for edits of the text, until the returned function is
 * called. A dialog opened from a block's shelf (the resource browser, a
 * question that asks first) keeps the way to any live region in the shelf
 * open, and marks everything beside that way, which includes the text's own
 * paragraphs. ProseMirror reads a changed attribute on a paragraph as a
 * change to the text, and draws again the blocks beside it, which closes
 * their shelves and drops the dialog with them.
 *
 * ProseMirror has no option for this: what it ignores is decided by each
 * node's view, and a paragraph has none. So its observer of the page is
 * told directly, through `registerMutation`, which it calls for each change
 * it sees; the method is not part of its typed interface, and is left as it
 * was where it is missing.
 */
export const ignoreModalMarks = (view: EditorView): (() => void) => {
  const observer: unknown = Reflect.get(view, 'domObserver');
  if (typeof observer !== 'object' || observer === null) {
    return () => undefined;
  }
  const original: unknown = Reflect.get(observer, 'registerMutation');
  if (typeof original !== 'function') return () => undefined;
  const filtered = function (this: unknown, ...args: unknown[]): unknown {
    const [mutation] = args;
    if (
      mutation instanceof MutationRecord &&
      mutation.type === 'attributes' &&
      mutation.attributeName !== null &&
      MODAL_MARKS.has(mutation.attributeName)
    ) {
      return null;
    }
    return Reflect.apply(original, this, args);
  };
  Reflect.set(observer, 'registerMutation', filtered);
  return () => {
    if (Reflect.get(observer, 'registerMutation') === filtered) {
      Reflect.set(observer, 'registerMutation', original);
    }
  };
};

/**
 * Marks the element that a block's frame is drawn round, where that is not
 * the whole block: the file drawn in a file's block, which can be narrower
 * than the line it stands on. `boxed` for a file with a shape of its own (a
 * picture, a video), whose frame follows its corners.
 */
export const blockBoxProps = (boxed: boolean) =>
  ({
    'data-block-box': '',
    ...(boxed && { 'data-block-boxed': '' }),
  }) as const;

/** How far past the end of its line a block's tab stands. */
const TAB_GAP = 10;

/** How far above the resize handle a block's tab stops. */
const TAB_HANDLE_CLEARANCE = 4;

/**
 * Where the column that a block's tab stands in goes, beside the block's
 * line: every value is a distance down from the top of the line. The column
 * starts level with the top of the block's frame and reaches its bottom, or
 * as far as the tab needs where the block is shorter than the tab. It never
 * reaches past the bottom of what the block is in (the editor, or a branch
 * of a conditional section: `containerTop`, `containerBottom`) or to within 4 pixels
 * of the resize handle (`handleTop`; `Infinity` where there is none). A
 * column that would is first cut short, down to the tab's height, and then
 * moved up, never above the top of what the block is in. The tab sticks to
 * the top of its column as the page scrolls (`BlockTab`).
 */
export const tabColumnOf = ({
  frameTop,
  frameBottom,
  containerTop,
  containerBottom,
  handleTop,
  tabHeight,
}: Readonly<{
  frameTop: number;
  frameBottom: number;
  containerTop: number;
  containerBottom: number;
  handleTop: number;
  tabHeight: number;
}>): Readonly<{ top: number; height: number }> => {
  const limit = Math.min(containerBottom, handleTop - TAB_HANDLE_CLEARANCE);
  let top = frameTop;
  let bottom = Math.max(frameBottom, frameTop + tabHeight);
  if (bottom > limit) {
    bottom = Math.max(limit, top + tabHeight);
    if (bottom > limit) {
      top = Math.max(containerTop, limit - tabHeight);
      bottom = top + tabHeight;
    }
  }
  return { top, height: bottom - top };
};

/**
 * How far a tab on the top edge of a block's box reaches above it, in pixels:
 * its whole height, so that it never covers the first line of its own block.
 * It can cover the end of the line before the block, which shows again as the
 * pointer moves over that line.
 */
const EDGE_TAB_RISE = 36;

/**
 * Where the tab of a block whose tab stands on the top edge of its box goes:
 * a distance down from what the tab is placed in, as in `tabColumnOf`. The
 * tab stands on the edge, or lower where it would reach above the top of
 * the editor's text area (`editorTop`).
 */
export const edgeTabTopOf = ({
  boxTop,
  editorTop,
}: Readonly<{ boxTop: number; editorTop: number }>) =>
  Math.max(boxTop - EDGE_TAB_RISE, editorTop);

/**
 * Where a block's tab stands: `gutter`, past the end of its line, with its
 * buttons one above the other; or `top-edge`, a row on the top edge of the
 * block's box, at the end of the line, for a block that says more in its tab
 * than the gutter has room for (a field, whose tab names its attribute).
 */
export type BlockTabPlace = 'gutter' | 'top-edge';

/**
 * The tab of a block with buttons of its own (a file, a field, a conditional
 * section): a pill that contains what the block's consumer puts in it: the
 * settings button (`BlockSettingsButton`) and then the delete button
 * (`BlockDeleteButton`). It is drawn only while its block shows its chrome
 * (`BlockFrameStore.chromed`), by the block's own view, so that its buttons
 * come in the page's Tab order just before the block's shelf (`BlockShelf`).
 *
 * In the gutter, it stands beside the block and never over it, in a column
 * beside the line, as tall as the block (`tabColumnOf`), at whose top it
 * sticks as the page scrolls, below the bars that the host draws over the
 * page (`RICH_TEXT_COVERED_TOP`). On the block's top edge, it is a row that
 * stands on the edge, above the block (`edgeTabTopOf`). It is
 * never wider than the block: what its consumer puts before the buttons gives way to them
 * (`min-w-0`). The element that it is drawn in must be `relative` and as
 * wide as the line.
 *
 * The first button in it is what Tab from the selected block moves to; the
 * button marked `data-block-action` (the settings button) is what Enter on
 * the selected block presses.
 */
export function BlockTab({
  place = 'gutter',
  children,
}: Readonly<{ place?: BlockTabPlace; children: ReactNode }>) {
  const chrome = useContext(BlockChromeContext);
  if (chrome === null) return null;
  return (
    <DrawnBlockTab chrome={chrome} place={place}>
      {children}
    </DrawnBlockTab>
  );
}

function DrawnBlockTab({
  chrome,
  place,
  children,
}: Readonly<{
  chrome: BlockChrome;
  place: BlockTabPlace;
  children: ReactNode;
}>) {
  const store = useContext(BlockFramesContext);
  const { editor, getPos } = chrome;
  const { shows, column, framed } = useBlockChrome(editor, getPos);
  const tab = useRef<HTMLDivElement>(null);
  // Whether the pointer is pressed on one of the tab's buttons: the focus
  // that the press gives the button (in Chromium and Firefox, not in Safari)
  // keeps the block's chrome only until the pointer moves over another
  // block, so that the pointer goes on showing the chrome of the blocks that
  // it moves over. Focus that the keyboard moves to a button, or gives back
  // to it, keeps the chrome (`BlockFrameStore.chromed`).
  const pressed = useRef(false);
  // Measured as it is drawn, and again as its buttons change.
  useLayoutEffect(() => {
    const drawn = tab.current;
    if (!shows || drawn === null || store === null) return undefined;
    store.redraw();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => store.redraw());
    observer.observe(drawn);
    return () => observer.disconnect();
  }, [shows, store]);
  // Focus that leaves with the tab (a button that deletes its block) leaves
  // nothing behind.
  useEffect(
    () => () => {
      const block = blockElementOf(editor, getPos);
      if (store !== null && block !== null && store.focusedTab() === block) {
        store.setFocusedTab(null);
      }
    },
    [editor, getPos, store],
  );
  if (!shows || store === null) return null;
  return (
    <div
      data-block-tab-column=""
      className={cx(
        // Over everything the document draws (its own layers go up to
        // z-10), and under the bars of the page the editor is on, which
        // stand at z-20 and above.
        'pointer-events-none absolute z-15',
        // A block being dragged shows only where it would go.
        '[[data-block-lifted]_&]:hidden',
        place === 'top-edge' && 'inset-e-3 max-w-[calc(100%-1.5rem)]',
      )}
      style={{
        ...(place === 'gutter' && {
          insetInlineStart: `calc(100% + ${TAB_GAP}px)`,
        }),
        top: column?.top ?? 0,
        height: column?.height ?? undefined,
        // Measured before it is first shown.
        visibility: column === null ? 'hidden' : undefined,
      }}
    >
      <div
        ref={tab}
        contentEditable={false}
        data-block-tab={place}
        onPointerDown={(event) => {
          pressed.current = true;
          const released = () => {
            pressed.current = false;
          };
          const page = event.currentTarget.ownerDocument;
          page.addEventListener('pointerup', released, {
            capture: true,
            once: true,
          });
          page.addEventListener('pointercancel', released, {
            capture: true,
            once: true,
          });
        }}
        onFocus={() => {
          const block = blockElementOf(editor, getPos);
          if (block !== null) store.setFocusedTab(block, pressed.current);
        }}
        onBlur={(event) => {
          if (
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          ) {
            return;
          }
          const block = blockElementOf(editor, getPos);
          if (store.focusedTab() === block) store.setFocusedTab(null);
        }}
        className={cx(
          'bg-input pointer-events-auto flex items-center gap-1 rounded-full border-2 select-none',
          place === 'gutter' &&
            'sticky top-[calc(var(--rich-text-covered-top,0px)+0.5rem)] w-10 flex-col p-0.5',
          // The editor's own text styles do not reach what the tab says.
          place === 'top-edge' &&
            'font-body h-9 max-w-full min-w-0 px-0.5 text-base whitespace-nowrap',
          framed ? 'border-(--focus-color,currentColor)' : 'border-current/15',
          // The tab of a field with a problem matches the field's ring.
          framed &&
            '[[data-block-own-frame]:has([data-field-invalid])_&]:border-destructive',
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Spread on the button of a block's tab that Enter on the selected block presses. */
export const blockActionProps = { 'data-block-action': '' } as const;

/**
 * The custom property that says how much of the top of the page the host's
 * own bars cover, as any CSS length: a block's tab sticks below it as the
 * page scrolls. A host with such bars declares it on the element that the
 * page scrolls in, or on any element round the editor.
 */
export const RICH_TEXT_COVERED_TOP = '--rich-text-covered-top';

/**
 * Whether `target` (or the target of `target`, an event) is in a block's
 * tab or its shelf, or in the settings of a conditional section: what the block's
 * node view keeps from the editor, so that ProseMirror never handles a key, a
 * press, a paste or a composition there, nor reads a change made there as a
 * change of the text.
 */
export const isInBlockChrome = (
  target: Event | EventTarget | Node | null,
): boolean => {
  const at = target instanceof Event ? target.target : target;
  const element =
    at instanceof Element ? at : at instanceof Node ? at.parentElement : null;
  return (
    element?.closest(
      '[data-block-tab], [data-block-shelf], [data-logic-settings]',
    ) != null
  );
};

const BLOCK_OWN_FRAME_ATTRIBUTE = 'data-block-own-frame';

/**
 * Spread on the element a block's view is drawn in (its line) when the block
 * draws its own selected frame, such as a field's ring: the frame layer then
 * draws none round it.
 */
export const BLOCK_OWN_FRAME_PROPS = {
  [BLOCK_OWN_FRAME_ATTRIBUTE]: '',
} as const;

/**
 * How far outside a picture or a video its frame is drawn, in pixels, and
 * how wide the frame's line is: for a consumer that places something on the
 * frame, such as the corner that resizes a picture.
 */
export const BLOCK_FRAME_OFFSET = 4;

/** How far outside a field its own ring is drawn, to its outer edge. */
const OWN_FRAME_OFFSET = 10;
export const BLOCK_FRAME_WIDTH = 2;

/** How far outside a block its frame is drawn, and its corners. */
type FrameShape = Readonly<{
  /** Past the start and the end of its line, in the reading direction. */
  start: number;
  end: number;
  block: number;
  /** A block with a shape of its own: its frame follows its corners. */
  boxed: boolean;
}>;

const FRAME_SHAPES = {
  // A conditional section's frame goes round its rail, and round its settings while
  // they are shown.
  logic: { ...LOGIC_FRAME, boxed: false },
  boxed: {
    start: BLOCK_FRAME_OFFSET,
    end: BLOCK_FRAME_OFFSET,
    block: BLOCK_FRAME_OFFSET,
    boxed: true,
  },
  // A rule is a line: its frame takes in room to point at.
  rule: { start: 4, end: 4, block: 12, boxed: false },
  text: { start: 4, end: 4, block: 4, boxed: false },
} as const satisfies Record<string, FrameShape>;

/** The handle's size: 26 × 34 pixels, 40 pixels before the block. */
const HANDLE = { width: 26, height: 34, before: 40 } as const;

/**
 * The line a block stands on: the element its view draws, or the block's own
 * element. As wide as the text, whatever is drawn on it.
 */
const lineOf = (block: DrawnBlock): HTMLElement => {
  const wrapper = block.dom.querySelector(':scope > [data-node-view-wrapper]');
  return wrapper instanceof HTMLElement ? wrapper : block.dom;
};

/** Whether `element` belongs to the block whose line is `line`, and not to a block in it. */
const isOwnPart = (line: HTMLElement, element: Element): boolean => {
  const wrapper = element.closest('[data-node-view-wrapper]');
  return wrapper === null ? line.contains(element) : wrapper === line;
};

/** The open shelf of the block whose line is `line` (`BlockShelf`), if any. */
const shelfOf = (line: HTMLElement): HTMLElement | null =>
  Array.from(line.querySelectorAll<HTMLElement>('[data-block-shelf]')).find(
    (shelf) => isOwnPart(line, shelf),
  ) ?? null;

/** The tab of the block whose line is `line` (`BlockTab`), while it is drawn. */
const tabElementOf = (line: HTMLElement): HTMLElement | null =>
  Array.from(line.querySelectorAll<HTMLElement>('[data-block-tab]')).find(
    (tab) => isOwnPart(line, tab),
  ) ?? null;

/** The file drawn in a file's block (`blockBoxProps`), if the block is a file. */
const fileOf = (block: DrawnBlock): HTMLElement | null => {
  if (!block.node.isAtom) return null;
  const box = block.dom.querySelector('[data-block-box]');
  return box instanceof HTMLElement ? box : null;
};

/**
 * What a block's frame is drawn round: its file, which can be narrower than
 * its line, or the whole block. A file whose shelf is open has its frame
 * round the file and the shelf together: the whole line.
 */
const boxOf = (block: DrawnBlock): HTMLElement => {
  const line = lineOf(block);
  const file = fileOf(block);
  return file !== null && shelfOf(line) === null ? file : line;
};

/**
 * How a block's frame is drawn. A file with a shape of its own keeps the
 * frame that follows its corners while its frame goes round its shelf too.
 */
const shapeOf = (block: DrawnBlock, box: HTMLElement): FrameShape => {
  if (holdsBranches(block.node)) return FRAME_SHAPES.logic;
  if ((fileOf(block) ?? box).hasAttribute('data-block-boxed')) {
    return FRAME_SHAPES.boxed;
  }
  if (block.node.type.name === 'horizontalRule') return FRAME_SHAPES.rule;
  return FRAME_SHAPES.text;
};

/** Where the first line of a block's text is, if it has text. */
const firstLineOf = (
  view: EditorView,
  block: DrawnBlock,
): Readonly<{ top: number; bottom: number }> | null => {
  if (block.node.isTextblock) return view.coordsAtPos(block.pos + 1);
  let found: number | null = null;
  block.node.descendants((node, offset) => {
    if (found !== null) return false;
    if (node.isTextblock) {
      found = block.pos + 1 + offset + 1;
      return false;
    }
    return !holdsBranches(node);
  });
  return found === null ? null : view.coordsAtPos(found);
};

type Placed = Readonly<{ left: number; top: number }>;

/** What the frames are placed from: the inside of the editor's border. */
const originOf = (container: HTMLElement): Placed => {
  const outer = container.getBoundingClientRect();
  return {
    left: outer.left + container.clientLeft,
    top: outer.top + container.clientTop,
  };
};

type DrawnFrame = Placed &
  Readonly<{ width: number; height: number; boxed: boolean }>;

type DrawnHandle = Placed &
  Readonly<{
    position: number;
    /** Whether its block is in a branch of a conditional section. */
    inBranch: boolean;
  }>;

type Drawing = Readonly<{
  selected: DrawnFrame | null;
  /** The conditional section that the caret or the selected block is in. */
  around: DrawnFrame | null;
  /** The conditional section under the pointer. */
  hovered: DrawnFrame | null;
  handle: DrawnHandle | null;
}>;

const NOTHING: Drawing = {
  selected: null,
  around: null,
  hovered: null,
  handle: null,
};

/** Whether the text of `element` runs from right to left. */
const isRightToLeft = (element: HTMLElement): boolean =>
  getComputedStyle(element).direction === 'rtl';

const frameOf = (block: DrawnBlock, origin: Placed): DrawnFrame => {
  const box = boxOf(block);
  const shape = shapeOf(block, box);
  const drawn = box.getBoundingClientRect();
  const before = isRightToLeft(block.dom) ? shape.end : shape.start;
  return {
    left: drawn.left - origin.left - before,
    top: drawn.top - origin.top - shape.block,
    width: drawn.width + shape.start + shape.end,
    height: drawn.height + shape.block * 2,
    boxed: shape.boxed,
  };
};

const handleOf = (
  view: EditorView,
  block: DrawnBlock,
  origin: Placed,
): DrawnHandle => {
  // A file's handle stays level with the top of the file, whether or not
  // its frame goes round its open shelf too.
  const box = fileOf(block) ?? boxOf(block);
  const shape = shapeOf(block, box);
  const drawn = box.getBoundingClientRect();
  // The start of the block's line, in the direction of its own text: every
  // block's handle stands in the same gutter, a file's too, however narrow
  // the file is drawn.
  const line = lineOf(block).getBoundingClientRect();
  const before = holdsBranches(block.node)
    ? LOGIC_HANDLE_BEFORE
    : HANDLE.before;
  const left = isRightToLeft(block.dom)
    ? line.right + before - HANDLE.width
    : line.left - before;
  // Level with the top of a boxed block; centred on the first line of text,
  // on the first caption of a conditional section, or, while the block shows its
  // settings, on the first line of those.
  const caption = holdsBranches(block.node)
    ? block.dom.querySelector('[data-logic-settings], [data-logic-caption]')
    : null;
  const captionBox = caption?.getBoundingClientRect();
  const text = shape.boxed
    ? null
    : captionBox === undefined
      ? firstLineOf(view, block)
      : caption?.hasAttribute('data-logic-settings') === true
        ? { top: captionBox.top, bottom: captionBox.top + LOGIC_SETTINGS_LINE }
        : captionBox;
  const middle =
    text === null
      ? shape.boxed
        ? drawn.top + HANDLE.height / 2
        : (drawn.top + drawn.bottom) / 2
      : (text.top + text.bottom) / 2;
  return {
    left: left - origin.left,
    top: middle - HANDLE.height / 2 - origin.top,
    position: block.pos,
    inBranch: view.state.doc.resolve(block.pos).depth > 0,
  };
};

const sameFrame = (one: DrawnFrame | null, other: DrawnFrame | null) =>
  one === other ||
  (one !== null &&
    other !== null &&
    one.left === other.left &&
    one.top === other.top &&
    one.width === other.width &&
    one.height === other.height &&
    one.boxed === other.boxed);

const sameDrawing = (one: Drawing, other: Drawing) =>
  sameFrame(one.selected, other.selected) &&
  sameFrame(one.around, other.around) &&
  sameFrame(one.hovered, other.hovered) &&
  one.handle?.left === other.handle?.left &&
  one.handle?.top === other.handle?.top &&
  one.handle?.position === other.handle?.position &&
  one.handle?.inBranch === other.handle?.inBranch;

const frameStyle = (frame: DrawnFrame): CSSProperties => ({
  left: frame.left,
  top: frame.top,
  width: frame.width,
  height: frame.height,
});

/**
 * A block as it was drawn when a drag began, placed from the editor's
 * corner: where a block being dragged can go is worked out from where every
 * block was then, not from the page as the drag changes it, so that what it
 * would do depends only on where the pointer is.
 */
type MeasuredBlock = Readonly<{
  pos: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** A conditional section's branches, each a place blocks can go. */
  branches: readonly MeasuredBranch[];
}>;

type MeasuredBranch = Readonly<{
  top: number;
  bottom: number;
  /** The position at the end of the branch's blocks. */
  end: number;
  blocks: readonly MeasuredBlock[];
}>;

const measureBlocks = (
  view: EditorView,
  container: ProseMirrorNode,
  start: number,
  origin: Placed,
): MeasuredBlock[] =>
  drawnChildren(view, container, start).map((block) => {
    const box = block.dom.getBoundingClientRect();
    const branches: MeasuredBranch[] = [];
    if (holdsBranches(block.node)) {
      block.node.forEach((branch, offset) => {
        const branchPos = block.pos + 1 + offset;
        const branchDom = view.nodeDOM(branchPos);
        if (!(branchDom instanceof HTMLElement)) return;
        const shown = (
          branchDom.querySelector('[data-node-view-content]') ?? branchDom
        ).getBoundingClientRect();
        branches.push({
          top: shown.top - origin.top,
          bottom: shown.bottom - origin.top,
          end: branchPos + branch.nodeSize - 1,
          blocks: measureBlocks(view, branch, branchPos + 1, origin),
        });
      });
    }
    return {
      pos: block.pos,
      top: box.top - origin.top,
      bottom: box.bottom - origin.top,
      left: box.left - origin.left,
      right: box.right - origin.left,
      branches,
    };
  });

/**
 * Where the block at `dragged` goes if it is dropped at (`x`, `y`): before
 * the first block (other than itself) whose middle is below the point, or
 * at `end`. A point inside a conditional section, level with one of its branches,
 * is a place in that branch; the gutter beside a conditional section is not, so a
 * block dragged straight up or down by its handle goes past it whole. For a
 * block dragged from inside the conditional section the gutter is one, since that is
 * where its own handle is.
 */
const dropTargetIn = (
  blocks: readonly MeasuredBlock[],
  end: number,
  dragged: number,
  x: number,
  y: number,
): number => {
  for (const block of blocks) {
    if (block.pos === dragged || block.branches.length === 0) continue;
    const within =
      dragged > block.pos && dragged < (block.branches.at(-1)?.end ?? 0);
    if (!within && (x < block.left || x > block.right)) continue;
    if (y < block.top || y > block.bottom) continue;
    const branch = block.branches.find(
      (each) => y >= each.top && y <= each.bottom,
    );
    if (branch !== undefined) {
      return dropTargetIn(branch.blocks, branch.end, dragged, x, y);
    }
  }
  const before = blocks.find(
    (block) => block.pos !== dragged && y < (block.top + block.bottom) / 2,
  );
  return before?.pos ?? end;
};

/** How near the edge of what scrolls the editor a drag scrolls it. */
const AUTO_SCROLL_EDGE = 48;

/** What scrolls `element` into view: its nearest scrolling ancestor. */
export const scrollerOf = (element: Element): Element => {
  for (
    let parent = element.parentElement;
    parent !== null;
    parent = parent.parentElement
  ) {
    const { overflowY } = getComputedStyle(parent);
    if (
      (overflowY === 'auto' || overflowY === 'scroll') &&
      parent.scrollHeight > parent.clientHeight
    ) {
      return parent;
    }
  }
  return element.ownerDocument.scrollingElement ?? element.ownerDocument.body;
};

/** A block being dragged by its handle, from the pointer going down on it. */
type HandleDrag = {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  readonly position: number;
  /** Set once the pointer has moved far enough for this to be a drag. */
  started: null | {
    readonly size: number;
    readonly blocks: readonly MeasuredBlock[];
    readonly preview: HTMLElement;
    /** Where the copy is placed from: the corner of what it is fixed to. */
    readonly previewOrigin: Placed;
    readonly grab: Placed;
    readonly scroller: Element;
    to: number | null;
    x: number;
    y: number;
    scrolling: number | undefined;
  };
};

/** How far the pointer moves on a handle before it drags the block. */
const DRAG_THRESHOLD = 5;

/** How far the card a dragged text block is drawn on reaches past its text. */
const PREVIEW_INSET = 8;

/**
 * What a block is called when its move is announced. Read only by a screen
 * reader, so plain English.
 */
const BLOCK_NAMES: Readonly<Record<string, string>> = {
  paragraph: 'paragraph',
  heading: 'heading',
  bulletList: 'list',
  orderedList: 'list',
  horizontalRule: 'thematic break',
  fieldBlock: 'field',
  conditionalSection: 'conditional section',
};

const nameOf = (view: EditorView, pos: number, node: ProseMirrorNode) => {
  const named = BLOCK_NAMES[node.type.name];
  if (named !== undefined) return named;
  // A file is called what its view draws.
  const dom = view.nodeDOM(pos);
  const media =
    dom instanceof HTMLElement ? dom.querySelector('img, video, audio') : null;
  if (media instanceof HTMLImageElement) return 'image';
  if (media instanceof HTMLVideoElement) return 'video';
  if (media instanceof HTMLAudioElement) return 'audio';
  return 'block';
};

/**
 * What a screen reader says after `move`, in `state` as it leaves the
 * selected block: what moved and where it is now among the blocks beside
 * it, or that it is already at the top or the bottom.
 */
const announcementOf = (
  view: EditorView,
  state: EditorState,
  move: BlockMove,
): string | null => {
  const block = blockAtSelection(state);
  if (block === null) return null;
  const name = nameOf(view, block.pos, block.node);
  if (!move.moved) {
    return `The ${name} is already at the ${move.direction === 'up' ? 'top' : 'bottom'}.`;
  }
  const $block = state.doc.resolve(block.pos);
  const Name = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  return `${Name} moved ${move.direction}, position ${$block.index() + 1} of ${$block.parent.childCount}.`;
};

/** The content box of `element`, in the window's coordinates. */
const contentBoxOf = (
  element: HTMLElement,
): Readonly<{ top: number; bottom: number }> => {
  const box = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  return {
    top:
      box.top + element.clientTop + (Number.parseFloat(style.paddingTop) || 0),
    bottom:
      box.top +
      element.clientTop +
      element.clientHeight -
      (Number.parseFloat(style.paddingBottom) || 0),
  };
};

/**
 * Where the tab of `block` stands (`tabColumnOf`, or `edgeTabTopOf` for a
 * tab on the block's top edge), measured from the element that its column is
 * placed in. Null while its tab is not drawn.
 */
const columnOf = (view: EditorView, block: DrawnBlock): TabColumn | null => {
  const line = lineOf(block);
  const tab = tabElementOf(line);
  const column = tab?.parentElement;
  // Measured from what the column is placed in: its offset parent, or,
  // where none is known (a column that is not drawn, or a page that does
  // no layout), the element that contains it.
  const placedIn = column?.offsetParent ?? column?.parentElement;
  if (
    tab === null ||
    column === null ||
    column === undefined ||
    !(placedIn instanceof HTMLElement)
  ) {
    return null;
  }
  const top = placedIn.getBoundingClientRect().top + placedIn.clientTop;
  const box = boxOf(block);
  const edge: BlockTabPlace = 'top-edge';
  if (tab.getAttribute('data-block-tab') === edge) {
    const area = view.dom.parentElement;
    return {
      block: block.dom,
      top: edgeTabTopOf({
        boxTop: box.getBoundingClientRect().top - top,
        editorTop:
          area === null ? -Infinity : area.getBoundingClientRect().top - top,
      }),
      height: tab.offsetHeight,
    };
  }
  // A field's ring is drawn further out than the frame of other blocks.
  const shape = line.hasAttribute(BLOCK_OWN_FRAME_ATTRIBUTE)
    ? { block: OWN_FRAME_OFFSET }
    : shapeOf(block, box);
  const drawn = box.getBoundingClientRect();
  const branch = block.dom.parentElement?.closest<HTMLElement>(
    '[data-logic-branch-content]',
  );
  const content = view.dom.parentElement;
  const holder =
    branch !== null && branch !== undefined && view.dom.contains(branch)
      ? branch
      : content;
  const within =
    holder === null
      ? { top: -Infinity, bottom: Infinity }
      : contentBoxOf(holder);
  const handle = line.querySelector('[data-asset-block-resize]');
  return {
    block: block.dom,
    ...tabColumnOf({
      frameTop: drawn.top - shape.block - top,
      frameBottom: drawn.bottom + shape.block - top,
      containerTop: within.top - top,
      containerBottom: within.bottom - top,
      handleTop:
        handle === null ? Infinity : handle.getBoundingClientRect().top - top,
      tabHeight: tab.offsetHeight,
    }),
  };
};

const FRAME_CLASSES =
  'pointer-events-none absolute z-10 border-2 data-boxed:rounded-[calc(var(--radius-sm)+4px)] not-data-boxed:rounded-sm';

/**
 * The frame and the drag handle of an editor's blocks, drawn over the
 * editor, which it must be placed in (as its last child, in an element that
 * is `relative`). The block being worked in has the focus ring of a form
 * field, and the editor then has none (`data-focused-part`): the block whose
 * settings are open, or else the selected block (while focus is in the
 * editor), unless it is a paragraph or a heading, or else the field that the
 * caret is in. The block under the pointer has none. The handle stands in the
 * gutter at the start of the block under the pointer, or of the selected one.
 * They appear and go at once. Clicking the handle selects its block.
 *
 * Dragging the handle, in any direction, picks the block up: a copy of the
 * block alone follows the pointer, and the document shows at once what
 * dropping it would do (`blockDragPlugin`), the blocks around making room
 * for it. Letting go moves it there, as one edit; Escape, or letting go where
 * it would not move, leaves it where it was. Near the top or bottom of what
 * scrolls the editor, the drag scrolls it. The keyboard's way is
 * Mod-Shift-ArrowUp and Mod-Shift-ArrowDown on the selected block, which the
 * editor names in its `aria-keyshortcuts`, so the handle is hidden from
 * assistive technology and out of the Tab order. Every move, either way, is
 * announced in a polite live region outside the hidden layer.
 */
export function BlockFrameLayer({
  editor,
  store,
  active,
}: Readonly<{ editor: Editor; store: BlockFrameStore; active: boolean }>) {
  const layer = useRef<HTMLDivElement>(null);
  const [drawing, setDrawing] = useState<Drawing>(NOTHING);
  // Where the pointer last was over the editor, to find the block under it
  // again as the text changes under a still pointer.
  const pointer = useRef<Readonly<{ x: number; y: number }> | null>(null);
  const latestActive = useRef(active);

  // Each move of a block, by the keyboard or by its handle, is announced,
  // since the handle and the frames are hidden from assistive technology.
  const { announce } = useAccessibilityAnnouncements();
  useEffect(() => {
    const onTransaction = ({
      transaction,
    }: Readonly<{ transaction: Transaction }>) => {
      const move = blockMoveOf(transaction);
      if (move === null || editor.isDestroyed) return;
      const said = announcementOf(editor.view, editor.state, move);
      if (said !== null) announce(said);
    };
    editor.on('transaction', onTransaction);
    return () => {
      editor.off('transaction', onTransaction);
    };
  }, [announce, editor]);

  const hoverAt = useCallback(
    (y: number, target: EventTarget | null) => {
      if (editor.isDestroyed) return;
      const { view } = editor;
      if (blockDragOf(view.state) !== null) return;
      const element = target instanceof Element ? target : null;
      // The handle belongs to the block it stands beside, and the corner that
      // resizes a picture to the picture: while either is held, the pointer
      // stays over that block, wherever it goes.
      if (element?.closest('[data-block-handle], [data-asset-block-resize]')) {
        return;
      }
      // A block's tab and its shelf belong to their block, however far
      // from it the tab has stuck as the page scrolls.
      const chrome =
        element?.closest('[data-block-tab], [data-block-shelf]') ?? null;
      if (chrome !== null) {
        const owner =
          chrome.closest('[data-node-view-wrapper]')?.parentElement ?? null;
        if (owner instanceof HTMLElement) store.setHovered(owner);
        return;
      }
      const content = view.dom.parentElement;
      if (element === null || content === null || !content.contains(element)) {
        store.setHovered(null);
        return;
      }
      store.setHovered(blockAtPoint(view, y)?.dom ?? null);
    },
    [editor, store],
  );

  const draw = useCallback(() => {
    const own = layer.current;
    const container = own?.parentElement;
    if (own === null || container === null || container === undefined) return;
    if (editor.isDestroyed || !editor.isEditable) {
      store.publish({ selected: null, framed: null, tabColumn: null });
      setDrawing(NOTHING);
      return;
    }
    const { view } = editor;
    // A block being dragged shows where it would go, and nothing else. It is
    // still the block being worked in, so the editor does not take its ring.
    if (blockDragOf(view.state) !== null) {
      const dragged = selectedBlockOf(view.state);
      const dom = dragged === null ? null : view.nodeDOM(dragged.pos);
      store.publish({
        selected: null,
        framed: dom instanceof HTMLElement ? dom : null,
        tabColumn: null,
      });
      setDrawing(NOTHING);
      return;
    }
    const origin = originOf(container);
    const blocks = drawnBlocks(view);
    let hoveredDom = store.hovered();
    if (hoveredDom !== null && !hoveredDom.isConnected) {
      const at = pointer.current;
      store.setHovered(null);
      if (at !== null) {
        hoverAt(at.y, document.elementFromPoint(at.x, at.y));
      }
      hoveredDom = store.hovered();
    }
    const showsSettings =
      view.dom.querySelector('[data-logic-settings]') !== null;
    const chosen = selectedBlockOf(view.state);
    const chosenBlock =
      chosen === null
        ? undefined
        : blocks.find((block) => block.pos === chosen.pos);
    // The selected block, while the editor is active, or while its settings
    // are open: focus may then be in them, or in a list or a dialog opened
    // from them, outside the text.
    const selected =
      chosenBlock !== undefined &&
      (latestActive.current ||
        store.openSettings() === chosenBlock.dom ||
        (showsSettings && holdsBranches(chosenBlock.node)))
        ? chosenBlock
        : undefined;
    // Published first, so that the chrome below is worked out from it.
    store.publish({
      selected: selected?.dom ?? null,
      framed: store.framed(),
      tabColumn: store.tabColumn(),
    });
    const chromedDom = store.chromed();
    const chromed =
      chromedDom === null
        ? undefined
        : blocks.find((block) => block.dom === chromedDom);
    const forHandle =
      chromed === undefined || isEmptyBranchLine(view, chromed)
        ? undefined
        : chromed;
    const openDom = store.openSettings();
    const open =
      openDom === null
        ? undefined
        : blocks.find((block) => block.dom === openDom);
    const caretBlock =
      chosen === null && latestActive.current
        ? blockAtSelection(view.state)
        : null;
    // The caret is in the question or the hint of this field.
    const written = blocks.find(
      (block) =>
        block.pos === caretBlock?.pos &&
        lineOf(block).hasAttribute(BLOCK_OWN_FRAME_ATTRIBUTE),
    );
    // A paragraph or a heading is text, which the caret and the selection
    // already mark: only a block of another kind has a frame. A block that
    // draws its own frame (a field's ring) is not framed again, but its ring
    // and its tab show the focus.
    const framed =
      open ??
      (selected === undefined || selected.node.isTextblock
        ? undefined
        : selected) ??
      written;
    // The conditional section that the caret, or the selected block, is in has a
    // frame of its own, outside that of the block in it. A conditional section that
    // is itself framed is not framed twice.
    // Its frame stays while its settings are shown: a question about them can
    // have the keyboard, outside the field.
    const enclosing = branchedSectionAround(view.state);
    const around =
      enclosing !== null &&
      (latestActive.current || open !== undefined || showsSettings) &&
      (framed === undefined || !holdsBranches(framed.node))
        ? blocks.find((block) => block.pos === enclosing.pos)
        : undefined;
    const next: Drawing = {
      around: around === undefined ? null : frameOf(around, origin),
      hovered:
        chromed === undefined ||
        !holdsBranches(chromed.node) ||
        chromed === framed ||
        chromed === around
          ? null
          : frameOf(chromed, origin),
      selected:
        framed === undefined ||
        lineOf(framed).hasAttribute(BLOCK_OWN_FRAME_ATTRIBUTE)
          ? null
          : frameOf(framed, origin),
      handle:
        forHandle === undefined ? null : handleOf(view, forHandle, origin),
    };
    store.publish({
      selected: selected?.dom ?? null,
      framed: (framed ?? around)?.dom ?? null,
      tabColumn: chromed === undefined ? null : columnOf(view, chromed),
    });
    setDrawing((current) => (sameDrawing(current, next) ? current : next));
  }, [editor, hoverAt, store]);

  useLayoutEffect(() => {
    latestActive.current = active;
    // oxlint-disable-next-line react/set-state-in-effect -- the frames are placed from the drawn page, which is measured only once it is drawn
    draw();
  }, [active, draw]);

  useLayoutEffect(() => {
    const container = layer.current?.parentElement;
    if (container === null || container === undefined) return undefined;
    let frame: number | undefined;
    const later = () => {
      frame ??= requestAnimationFrame(() => {
        frame = undefined;
        draw();
      });
    };
    const onMove = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      store.pointerMoved();
      hoverAt(event.clientY, event.target);
    };
    // A key pressed in the text gives the chrome back to the selected
    // block, so that Tab and Enter on it reach its own tab, until the
    // pointer next moves.
    const onKey = (event: KeyboardEvent) => {
      if (
        !editor.isDestroyed &&
        event.target instanceof Node &&
        editor.view.dom.contains(event.target) &&
        !isInBlockChrome(event.target)
      ) {
        // Drawn before the key reaches the editor, which may move to the
        // selected block's tab (Tab) or press its settings button (Enter).
        flushSync(() => store.keyPressed());
      }
    };
    const onLeave = () => {
      pointer.current = null;
      store.setHovered(null);
    };
    // The text changed or the selection moved: the block under a still
    // pointer may be another, and every frame may have moved.
    const onTransaction = () => {
      const at = pointer.current;
      if (at !== null && !editor.view.composing) {
        hoverAt(at.y, document.elementFromPoint(at.x, at.y));
      }
      draw();
    };
    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerleave', onLeave);
    container.addEventListener('keydown', onKey, true);
    const marksIgnored = editor.isDestroyed
      ? () => undefined
      : ignoreModalMarks(editor.view);
    store.setRedraw(draw);
    editor.on('transaction', onTransaction);
    const unsubscribe = store.subscribe(draw);
    window.addEventListener('scroll', later, { capture: true, passive: true });
    window.addEventListener('resize', later);
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(later);
    if (!editor.isDestroyed) observer?.observe(editor.view.dom);
    observer?.observe(container);
    // A view that places what its frame goes round itself, such as a picture
    // drawn narrower than its block once it has loaded, moves it without the
    // text changing size: its frame follows.
    const moved =
      typeof MutationObserver === 'undefined'
        ? undefined
        : new MutationObserver(later);
    if (!editor.isDestroyed) {
      moved?.observe(editor.view.dom, {
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class'],
      });
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
      container.removeEventListener('keydown', onKey, true);
      marksIgnored();
      store.setRedraw(null);
      editor.off('transaction', onTransaction);
      unsubscribe();
      window.removeEventListener('scroll', later, { capture: true });
      window.removeEventListener('resize', later);
      observer?.disconnect();
      moved?.disconnect();
    };
  }, [draw, editor, hoverAt, store]);

  const { handle } = drawing;
  const selectHandled = () => {
    if (handle === null || editor.isDestroyed) return;
    const { view } = editor;
    view.dispatch(
      view.state.tr.setSelection(
        NodeSelection.create(view.state.doc, handle.position),
      ),
    );
    view.focus();
  };
  // The drag of the handle the pointer went down on, while it lasts, and
  // what ends it (without a drop).
  const handleDrag = useRef<HandleDrag | null>(null);
  const cancelDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => cancelDrag.current?.(), []);

  // Picks the block up, once the pointer has moved far enough.
  const pickUp = (drag: HandleDrag): boolean => {
    const own = layer.current;
    const container = own?.parentElement;
    if (own === null || container === null || container === undefined) {
      return false;
    }
    if (editor.isDestroyed) return false;
    // Open settings go first, so that the block is measured, and copied, as
    // it is drawn without its shelf.
    store.closeOpenSettings();
    const { view } = editor;
    const node = view.state.doc.nodeAt(drag.position);
    const dom = view.nodeDOM(drag.position);
    if (node === null || !(dom instanceof HTMLElement)) return false;
    const origin = originOf(container);
    // Measured as it is drawn before the drag changes anything.
    const blocks = measureBlocks(view, view.state.doc, 0, origin);
    const block = { pos: drag.position, node, dom };
    const box = boxOf(block);
    const drawn = box.getBoundingClientRect();
    // The block alone, as it is drawn: a copy of its line, none of what is
    // drawn over it or around it, cut to what its frame goes round, so that
    // a file is the picture or the player itself.
    const line = lineOf(block);
    const lineBox = line.getBoundingClientRect();
    const copy = copyOfBlock(line);
    Object.assign(copy.style, {
      position: 'relative',
      margin: '0',
      width: `${lineBox.width}px`,
      left: `${lineBox.left - drawn.left}px`,
      top: `${lineBox.top - drawn.top}px`,
    });
    // Text, which has no edge of its own, stands on a card a little larger
    // than it; a block with a shape of its own is the card.
    const inset = shapeOf(block, box).boxed ? 0 : PREVIEW_INSET;
    const preview = document.createElement('div');
    preview.setAttribute('data-block-drag-preview', '');
    preview.setAttribute('aria-hidden', 'true');
    preview.inert = true;
    preview.className =
      'bg-input elevation-high box-border overflow-hidden rounded-sm';
    // Fixed, so that the editor's own edges do not cut it off, and placed
    // from the pointer's coordinates, which are physical.
    Object.assign(preview.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      // As the tabs and the handle are: over the document, and under the
      // bars of the page the editor is on.
      zIndex: '15',
      pointerEvents: 'none',
      opacity: '0.9',
      padding: `${inset}px`,
      width: `${drawn.width + inset * 2}px`,
    });
    // Cut to the file, where the line is more than its file.
    if (line !== box) {
      preview.style.height = `${drawn.height + inset * 2}px`;
    }
    preview.append(copy);
    own.append(preview);
    // At 0, 0 of what it is fixed to: the window, unless something round
    // the editor is transformed.
    const placedAt = preview.getBoundingClientRect();
    drag.started = {
      size: node.nodeSize,
      blocks,
      preview,
      previewOrigin: { left: placedAt.left, top: placedAt.top },
      // Where on the copy the pointer holds it, kept as it moves: the
      // block stays under the pointer, inside the card's edge.
      grab: {
        left:
          inset + Math.min(Math.max(drag.startX - drawn.left, 0), drawn.width),
        top:
          inset + Math.min(Math.max(drag.startY - drawn.top, 0), drawn.height),
      },
      scroller: scrollerOf(container),
      to: null,
      x: drag.startX,
      y: drag.startY,
      scrolling: undefined,
    };
    store.setHovered(null);
    view.dispatch(
      view.state.tr.setSelection(
        NodeSelection.create(view.state.doc, drag.position),
      ),
    );
    showBlockDrag(view, { from: drag.position, to: null });
    view.focus();
    return true;
  };

  // The pointer is at (`x`, `y`): the copy follows it, and the document
  // shows what dropping the block there would do.
  const dragTo = (drag: HandleDrag, x: number, y: number) => {
    const { started } = drag;
    const container = layer.current?.parentElement;
    if (started === null || container === null || container === undefined) {
      return;
    }
    if (editor.isDestroyed) return;
    started.x = x;
    started.y = y;
    const origin = originOf(container);
    const { previewOrigin, grab } = started;
    started.preview.style.translate = `${x - previewOrigin.left - grab.left}px ${y - previewOrigin.top - grab.top}px`;
    const { view } = editor;
    const to = dropTargetIn(
      started.blocks,
      view.state.doc.content.size,
      drag.position,
      x - origin.left,
      y - origin.top,
    );
    const moves = to !== drag.position && to !== drag.position + started.size;
    const next = moves ? to : null;
    if (next === started.to) return;
    started.to = next;
    showBlockDrag(view, { from: drag.position, to: next });
  };

  // Near the top or bottom of what scrolls the editor, scrolls it, faster
  // the nearer, for as long as the pointer stays there.
  const scrollNear = (drag: HandleDrag) => {
    const { started } = drag;
    if (started === null || started.scrolling !== undefined) return;
    const step = () => {
      started.scrolling = undefined;
      if (handleDrag.current !== drag) return;
      const { scroller, y } = started;
      const page = scroller === scroller.ownerDocument.scrollingElement;
      const edges = page
        ? { top: 0, bottom: window.innerHeight }
        : scroller.getBoundingClientRect();
      const above = edges.top + AUTO_SCROLL_EDGE - y;
      const below = y - (edges.bottom - AUTO_SCROLL_EDGE);
      const by =
        above > 0
          ? -Math.min(above, AUTO_SCROLL_EDGE) / 3
          : below > 0
            ? Math.min(below, AUTO_SCROLL_EDGE) / 3
            : 0;
      if (by === 0) return;
      const before = scroller.scrollTop;
      scroller.scrollTop += by;
      if (scroller.scrollTop === before) return;
      dragTo(drag, started.x, started.y);
      started.scrolling = requestAnimationFrame(step);
    };
    started.scrolling = requestAnimationFrame(step);
  };

  // The drag is over: dropped (`drop`), or given up.
  const putDown = (drag: HandleDrag, drop: boolean) => {
    const { started } = drag;
    if (started === null) return;
    if (started.scrolling !== undefined) {
      cancelAnimationFrame(started.scrolling);
    }
    started.preview.remove();
    if (editor.isDestroyed) return;
    const { view } = editor;
    const moved =
      drop &&
      started.to !== null &&
      moveBlockTo(view, drag.position, started.to);
    if (!moved) showBlockDrag(view, null);
    view.focus();
  };

  const pressHandle = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || handle === null || editor.isDestroyed) return;
    // Keeps the focus in the text, and starts no selection of the page.
    event.preventDefault();
    cancelDrag.current?.();
    const drag: HandleDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      position: handle.position,
      started: null,
    };
    handleDrag.current = drag;
    const onMove = (moved: PointerEvent) => {
      if (moved.pointerId !== drag.pointerId) return;
      if (drag.started === null) {
        const distance = Math.hypot(
          moved.clientX - drag.startX,
          moved.clientY - drag.startY,
        );
        if (distance < DRAG_THRESHOLD) return;
        if (!pickUp(drag)) {
          finish(false);
          return;
        }
      }
      moved.preventDefault();
      dragTo(drag, moved.clientX, moved.clientY);
      scrollNear(drag);
    };
    const onUp = (released: PointerEvent) => {
      if (released.pointerId === drag.pointerId) finish(true);
    };
    const onCancel = () => finish(false);
    const onKey = (pressed: KeyboardEvent) => {
      if (pressed.key !== 'Escape' || drag.started === null) return;
      pressed.preventDefault();
      pressed.stopPropagation();
      finish(false);
    };
    const finish = (drop: boolean) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      if (handleDrag.current === drag) handleDrag.current = null;
      if (cancelDrag.current === cancel) cancelDrag.current = null;
      putDown(drag, drop);
    };
    const cancel = () => finish(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
    cancelDrag.current = cancel;
  };

  return (
    <div
      ref={layer}
      aria-hidden
      data-block-frames=""
      // Placed from measured coordinates, which are physical.
      className="pointer-events-none absolute inset-0"
    >
      {drawing.hovered !== null && (
        // The same ring as a field under the pointer.
        <div
          data-block-frame="hovered"
          className={cx(FRAME_CLASSES, 'border-platinum')}
          style={frameStyle(drawing.hovered)}
        />
      )}
      {drawing.around !== null && (
        <div
          data-block-frame="around"
          className={cx(FRAME_CLASSES, 'border-(--focus-color,currentColor)')}
          style={frameStyle(drawing.around)}
        />
      )}
      {drawing.selected !== null && (
        <div
          data-block-frame="selected"
          data-boxed={drawing.selected.boxed || undefined}
          className={cx(FRAME_CLASSES, 'border-(--focus-color,currentColor)')}
          style={frameStyle(drawing.selected)}
        />
      )}
      {handle !== null && (
        // The keyboard moves a block with Mod-Shift-ArrowUp and
        // Mod-Shift-ArrowDown, and selects one with Escape.
        // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <div
          data-block-handle=""
          onClick={selectHandled}
          onPointerDown={pressHandle}
          className={cx(
            // Opaque: the handle of a block in a conditional section stands over the
            // conditional section's frame.
            'group/handle bg-input pointer-events-auto absolute z-15 flex h-8.5 w-6.5 cursor-grab touch-none rounded-xs active:cursor-grabbing',
            // It reaches as far as its block's text, over the border of the
            // branch, so that the pointer gets to it from the text.
            handle.inBranch &&
              'before:absolute before:inset-y-0 before:inset-s-full before:w-3.5',
          )}
          style={{ left: handle.left, top: handle.top }}
        >
          <span className="pointer-events-none flex size-full items-center justify-center rounded-xs bg-current/8 text-current/70 group-hover/handle:bg-current/15">
            <GripVertical aria-hidden className="size-4.5" />
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * A node view renderer (`ReactNodeViewRenderer`) whose views keep their
 * block's tab and shelf from the editor (`isInBlockChrome`): ProseMirror
 * never handles an event there, nor reads a change or a selection there as
 * one of the text's, whatever the view does elsewhere.
 */
export const withBlockChrome =
  (render: NodeViewRenderer): NodeViewRenderer =>
  (props) => {
    const view = render(props);
    const stop = view.stopEvent?.bind(view);
    const ignore = view.ignoreMutation?.bind(view);
    return Object.assign(view, {
      stopEvent: (event: Event) =>
        isInBlockChrome(event) || (stop?.(event) ?? false),
      ignoreMutation: (mutation: ViewMutationRecord) =>
        isInBlockChrome(mutation.target) || (ignore?.(mutation) ?? false),
    });
  };
