'use client';

import type { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';

import { prefersReducedMotion } from '../../../reducedMotion';

// What was just put in: the node at `position` where it is known, otherwise
// the selected block, or the block that the caret is in.
const insertedElementOf = (
  editor: Editor,
  position: number | undefined,
): Element | null => {
  const { selection } = editor.state;
  const at =
    position ??
    (selection instanceof NodeSelection
      ? selection.from
      : selection.$head.depth > 0
        ? selection.$head.before()
        : undefined);
  if (at === undefined) return null;
  const drawn = editor.view.nodeDOM(at);
  if (drawn instanceof Element) return drawn;
  return drawn?.parentElement ?? null;
};

const SCROLLS = /(auto|scroll|overlay)/;

/**
 * The height of what the nearest element that scrolls `element` shows: the
 * first ancestor that scrolls vertically, or else the window.
 */
const visibleHeightAround = (element: Element): number => {
  const view = element.ownerDocument.defaultView;
  for (
    let ancestor = element.parentElement;
    ancestor !== null;
    ancestor = ancestor.parentElement
  ) {
    const { overflowY } = view?.getComputedStyle(ancestor) ?? ancestor.style;
    if (
      SCROLLS.test(overflowY) &&
      ancestor.scrollHeight > ancestor.clientHeight
    ) {
      return ancestor.clientHeight;
    }
  }
  return view?.innerHeight ?? 0;
};

/** Stops the reveal that is following an element as it grows, if any. */
let stopFollowing: (() => void) | undefined;

/**
 * What the researcher does that ends the following of an element that grows
 * (`revealInserted`): from then on the page is theirs to scroll.
 */
const RESEARCHER_INPUT = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

/**
 * Scrolls the page so that what was just put in from the toolbar stands in
 * the middle of what the page shows: smoothly, or at once where motion is
 * reduced. An element taller than what the page shows is aligned to the top
 * instead, so its start is not cut off. Runs on the next frame, by which a
 * block that React draws from what it already has (a field, a conditional section)
 * has its size.
 *
 * A block with no height by then (a file, whose view draws it once the file
 * is read, at the size of the picture or the player) is followed as it
 * grows: it is shown in the middle again, or aligned to the top once it is
 * taller than the page shows, each time its height changes, until the
 * researcher presses, types or scrolls, or something else is put in.
 *
 * Only for what the toolbar (or its key) puts in: what is typed or pasted
 * keeps ProseMirror's own scroll to the nearest edge.
 */
export const revealInserted = (editor: Editor, position?: number) => {
  if (editor.isDestroyed) return;
  const element = insertedElementOf(editor, position);
  if (element === null) return;
  const view = element.ownerDocument.defaultView;
  if (view === null) return;
  view.requestAnimationFrame(() => {
    if (editor.isDestroyed || !element.isConnected) return;
    stopFollowing?.();
    const reveal = () => {
      const tall =
        element.getBoundingClientRect().height > visibleHeightAround(element);
      element.scrollIntoView({
        block: tall ? 'start' : 'center',
        inline: 'nearest',
        behavior: prefersReducedMotion(element) ? 'auto' : 'smooth',
      });
    };
    let height = element.getBoundingClientRect().height;
    reveal();
    if (height > 0 || typeof view.ResizeObserver === 'undefined') return;

    const observer = new view.ResizeObserver(() => {
      if (editor.isDestroyed || !element.isConnected) {
        stop();
        return;
      }
      const now = element.getBoundingClientRect().height;
      if (now === height) return;
      height = now;
      reveal();
    });
    function stop() {
      observer.disconnect();
      for (const input of RESEARCHER_INPUT) {
        view?.removeEventListener(input, stop, { capture: true });
      }
      if (stopFollowing === stop) stopFollowing = undefined;
    }
    observer.observe(element);
    for (const input of RESEARCHER_INPUT) {
      view.addEventListener(input, stop, { capture: true, passive: true });
    }
    stopFollowing = stop;
  });
};
