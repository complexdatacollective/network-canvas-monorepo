'use client';

import { useSyncExternalStore } from 'react';

let measured: number | undefined;

const measureScrollbar = (): number => {
  if (measured === undefined) {
    const scroller = document.createElement('div');
    scroller.style.cssText =
      'position:absolute;visibility:hidden;width:100px;height:100px;overflow:scroll;';
    document.body.appendChild(scroller);
    measured = scroller.offsetWidth - scroller.clientWidth;
    scroller.remove();
  }
  return measured;
};

const neverChanges = () => () => undefined;

/**
 * The width in pixels that a scrollbar takes from what it scrolls: nothing
 * where scrollbars are drawn over the content, as on a touch screen.
 */
export const useScrollbarWidth = (): number =>
  useSyncExternalStore(neverChanges, measureScrollbar, () => 0);
