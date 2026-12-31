import { useIsPresent } from 'motion/react';
import { type RefObject, useLayoutEffect } from 'react';

import { findRouteFocusTarget } from '@codaco/fresco-ui/navigation/RouteFocus';

/**
 * Where focus belongs once a dialog that was opened from the list closes.
 *
 * Called only when focus returns, because the action can remove the control that
 * opened the dialog, and even the list around it.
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

  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- moves the focus of the document out of a part that `AnimatePresence` is about to remove, before the browser drops it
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
