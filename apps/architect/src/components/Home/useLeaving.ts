import { useIsPresent } from 'motion/react';
import { type RefObject, useLayoutEffect } from 'react';

import { findRouteFocusTarget } from '@codaco/fresco-ui/navigation/RouteFocus';

/**
 * Where focus belongs once a dialog that was opened from the list closes.
 *
 * Resolved lazily, at focus-return, rather than captured as a single element:
 * which control still exists depends on what the action did. Cancelling a
 * delete, or closing the info dialog, leaves the row's Actions button exactly
 * where it was; confirming the delete removes the row and that button with it.
 * The enclosing list is the next choice because it outlives its items and is
 * itself focusable, so the researcher lands back in the list they were working
 * in. When the last item goes, the list goes too, and the page's heading is
 * what remains.
 */
export type ResolveFocus = () => HTMLElement | null;

// What is animated out of the page is still in the document, but focus that is
// given to it is lost a moment later.
const stays = (element: HTMLElement | null): element is HTMLElement =>
  element !== null &&
  element.isConnected &&
  element.closest('[data-leaving]') === null;

/**
 * Called while the control is still in the document: after a confirmed delete
 * neither the row nor its button is, and `closest` would have nothing to walk
 * up from.
 */
export const captureFocus = (origin: HTMLElement | null): ResolveFocus => {
  const list = origin?.closest<HTMLElement>('[role="grid"]') ?? null;
  return () => [origin, list].find(stays) ?? findRouteFocusTarget();
};

/**
 * Props for a part of the page that is animated out by an `AnimatePresence`.
 * While it leaves, it is out of reach and out of the accessibility tree, and
 * focus that was in it goes to what remains.
 */
export const useLeaving = (part: RefObject<HTMLElement | null>) => {
  const isPresent = useIsPresent();

  useLayoutEffect(() => {
    if (isPresent) return;
    const { activeElement } = document;
    if (
      activeElement instanceof HTMLElement &&
      part.current?.contains(activeElement)
    ) {
      captureFocus(activeElement)()?.focus({ preventScroll: true });
    }
  }, [isPresent, part]);

  return {
    'inert': !isPresent,
    'data-leaving': isPresent ? undefined : '',
  };
};
