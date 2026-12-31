import { useIsPresent } from 'motion/react';
import { useEffect, useRef } from 'react';

/**
 * Gives an element of a `StartPage` the focus when the page arrives, also when
 * the page is called back before it has left. The element must not be scrolled
 * into view for that, because the page is still on its way.
 */
export const useFocusOnArrival = <T extends HTMLElement>(
  takesFocus: boolean,
) => {
  const element = useRef<T>(null);
  const isPresent = useIsPresent();
  // oxlint-disable-next-line codaco/no-unreasoned-state-sync -- moves the focus of the document to the page when it arrives, which is after the click or the address change that opened it
  useEffect(() => {
    if (isPresent && takesFocus) {
      element.current?.focus({ preventScroll: true });
    }
  }, [isPresent, takesFocus]);
  return element;
};
