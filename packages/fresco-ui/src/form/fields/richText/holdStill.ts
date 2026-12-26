import type { Editor } from '@tiptap/core';

import { scrollerOf } from './blockFrames';

/**
 * Where the top of `position` (that of the selection, unless given) is drawn
 * in the window, or null where the view does not draw it.
 */
export const topOf = (editor: Editor, position?: number): number | null => {
  if (editor.isDestroyed) return null;
  try {
    return editor.view.coordsAtPos(position ?? editor.state.selection.from).top;
  } catch {
    // The position is somewhere that the view does not draw yet.
    return null;
  }
};

/**
 * Holds the page still round a change of what is drawn in it: scrolls what
 * scrolls `from` (the text, unless given) by as much as something moved from
 * `before` to `after`, which are places in the window. Nothing is scrolled
 * where one of them is not known.
 */
export const scrollByDifference = (
  editor: Editor,
  before: number | null,
  after: number | null,
  from?: Element,
) => {
  if (editor.isDestroyed || before === null || after === null) return;
  if (Math.abs(after - before) < 0.5) return;
  scrollerOf(from ?? editor.view.dom).scrollBy(0, after - before);
};
