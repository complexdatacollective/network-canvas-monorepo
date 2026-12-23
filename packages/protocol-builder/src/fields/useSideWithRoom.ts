import { useLayoutEffect, useState } from 'react';

import { hostClearanceAt } from './hostBars.ts';

// How far a popover stands from its button (`PopoverContent`'s `sideOffset`).
const GAP = 10;

type Side = 'left' | 'right';

const sideWithRoom = (
  button: HTMLElement,
  widthInRem: number,
): Side | undefined => {
  const { ownerDocument: document } = button;
  const root = document.documentElement;
  const rem = Number.parseFloat(getComputedStyle(root).fontSize);
  const needed = widthInRem * rem + GAP;
  const box = button.getBoundingClientRect();
  const margin = hostClearanceAt(null);
  const room = {
    left: box.left - margin.left,
    right: root.clientWidth - box.right - margin.right,
  };
  const sides: readonly Side[] =
    getComputedStyle(button).direction === 'rtl'
      ? ['left', 'right']
      : ['right', 'left'];
  return sides.find((side) => room[side] >= needed);
};

/**
 * The side of `button` that a popover of this width opens on, where the whole
 * popover fits there. Beside its button a popover can use the whole height of
 * the window, which is always more than the room below the button or above
 * it. The side towards the end of the line comes first: the button stands at
 * the end of what it belongs to, which a popover on that side leaves in
 * sight. Undefined where neither side is wide enough, so that the popover
 * opens below or above.
 *
 * Chosen as the popover opens, and again only as the window changes size:
 * what is in the popover can grow and shrink without moving it.
 */
export function useSideWithRoom(
  button: HTMLElement | null,
  open: boolean,
  widthInRem: number,
): Side | undefined {
  const [side, setSide] = useState<Side | undefined>(undefined);
  useLayoutEffect(() => {
    if (!open || button === null) return undefined;
    const measure = () => setSide(sideWithRoom(button, widthInRem));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [button, open, widthInRem]);
  return side;
}
