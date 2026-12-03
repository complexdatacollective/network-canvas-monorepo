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

/**
 * Scrolls the page so that what was just put in from the toolbar stands in
 * the middle of what the page shows: smoothly, or at once where motion is
 * reduced. An element taller than what the page shows is aligned to the top
 * instead, so its start is not cut off. Runs on the next frame, by which a
 * block that React draws (a field, a logic block, a file) has its size.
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
    const tall =
      element.getBoundingClientRect().height > visibleHeightAround(element);
    element.scrollIntoView({
      block: tall ? 'start' : 'center',
      inline: 'nearest',
      behavior: prefersReducedMotion(element) ? 'auto' : 'smooth',
    });
  });
};
