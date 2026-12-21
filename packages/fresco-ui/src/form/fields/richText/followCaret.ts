'use client';

import type { Editor } from '@tiptap/core';
import { type RefObject, useLayoutEffect, useRef } from 'react';

/** A place in an editor's text that something on screen is drawn beside. */
export type CaretAt = Readonly<{ editor: Editor; position: number }>;

/** Where that place is drawn in the window, as `coordsAtPos` gives it. */
type CaretRect = Readonly<{
  left: number;
  top: number;
  bottom: number;
}>;

const caretRectOf = ({ editor, position }: CaretAt): CaretRect | null => {
  if (editor.isDestroyed) return null;
  const size = editor.state.doc.content.size;
  try {
    return editor.view.coordsAtPos(Math.max(0, Math.min(position, size)));
  } catch {
    // A position the view cannot draw, as its text changes under it.
    return null;
  }
};

/**
 * Keeps `element`, a `position: fixed` element, beside a place in an
 * editor's text (`caret`) for as long as it is drawn: `place` is given where
 * that place is in the window each time it moves.
 *
 * The place is read from the editor each time, not kept from when the
 * element was drawn: the text scrolls after a key is typed (the editor
 * brings the caret into view, smoothly where the page scrolls smoothly), and
 * the researcher may scroll it too. Every scroll on the page is followed
 * while it happens, in the capture phase, so the element has moved before
 * a popup anchored to it (Base UI's `anchor`) reads where it is.
 */
export function useFollowCaret<T extends HTMLElement>(
  element: RefObject<T | null>,
  caret: CaretAt | null,
  place: (element: T, rect: CaretRect) => void,
) {
  const latest = useRef({ caret, place });
  useLayoutEffect(() => {
    latest.current = { caret, place };
  });
  const following = caret !== null;
  useLayoutEffect(() => {
    if (!following) return undefined;
    const follow = () => {
      const drawn = element.current;
      const { caret: at, place: put } = latest.current;
      if (drawn === null || at === null) return;
      const rect = caretRectOf(at);
      if (rect !== null) put(drawn, rect);
    };
    follow();
    // The editor's window: the element may not be drawn yet (a list waits
    // for what it lists).
    const at = latest.current.caret;
    const view =
      at === null || at.editor.isDestroyed
        ? null
        : at.editor.view.dom.ownerDocument.defaultView;
    if (view === null) return undefined;
    view.addEventListener('scroll', follow, { capture: true, passive: true });
    view.addEventListener('resize', follow);
    return () => {
      view.removeEventListener('scroll', follow, { capture: true });
      view.removeEventListener('resize', follow);
    };
  }, [following, element]);
  // Drawn again (more typed, other suggestions), the element is placed again:
  // the text and the element's size may have changed.
  useLayoutEffect(() => {
    const drawn = element.current;
    if (drawn === null || caret === null) return;
    const rect = caretRectOf(caret);
    if (rect !== null) place(drawn, rect);
  });
}

/** Draws a caret anchor (an element with no width) over the caret. */
export const placeOverCaret = (element: HTMLElement, rect: CaretRect) => {
  element.style.left = `${rect.left}px`;
  element.style.top = `${rect.top}px`;
  element.style.height = `${rect.bottom - rect.top}px`;
};

/** The space between the caret's line and a list drawn below or above it. */
const LIST_GAP = 4;
/** The space a list keeps from the edges of the window. */
const WINDOW_MARGIN = 8;

/**
 * Draws a list under the caret, or above it where the window has no room for
 * it below and more room above, and inside the window from side to side.
 */
export const placeListAtCaret = (element: HTMLElement, rect: CaretRect) => {
  const view = element.ownerDocument.defaultView;
  const windowHeight = view?.innerHeight ?? Number.POSITIVE_INFINITY;
  const windowWidth = view?.innerWidth ?? Number.POSITIVE_INFINITY;
  const { height, width } = element.getBoundingClientRect();
  const below = rect.bottom + LIST_GAP;
  const roomBelow = windowHeight - WINDOW_MARGIN - below;
  const roomAbove = rect.top - LIST_GAP - WINDOW_MARGIN;
  const top =
    height > roomBelow && roomAbove > roomBelow
      ? rect.top - LIST_GAP - height
      : below;
  const left = Math.max(
    WINDOW_MARGIN,
    Math.min(rect.left, windowWidth - WINDOW_MARGIN - width),
  );
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
};
