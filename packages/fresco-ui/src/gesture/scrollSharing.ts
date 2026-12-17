import type { CSSProperties } from 'react';

import type { ScrollAxes } from '../ScrollArea';
import { SCROLL_CONE_DEGREES } from './constants';

/**
 * Outside any `ScrollArea` nothing says what scrolls. The page itself may
 * scroll vertically, so that pan stays with the browser.
 */
export const PAGE_AXES: ScrollAxes = { x: false, y: true };

/** Where nothing scrolls, such as a canvas. */
export const NO_SCROLL: ScrollAxes = { x: false, y: false };

const SCROLL_CONE = Math.tan((SCROLL_CONE_DEGREES * Math.PI) / 180);

/**
 * Leaves the browser exactly the pans the region can perform. Touch behaviour
 * is fixed when the finger lands, so this has to be in place before any
 * gesture starts: it cannot be switched once a drag is under way.
 */
export const touchActionFor = ({
  x,
  y,
}: ScrollAxes): CSSProperties['touchAction'] => {
  if (x && y) return 'pan-x pan-y';
  if (x) return 'pan-x';
  if (y) return 'pan-y';
  return 'none';
};

/** Whether movement by (dx, dy) runs along an axis the region scrolls. */
export const runsAlongScrollAxis = (
  { x, y }: ScrollAxes,
  dx: number,
  dy: number,
) => {
  // A region scrolling both ways pans in every direction.
  if (x && y) return true;
  if (x) return Math.abs(dy) <= Math.abs(dx) * SCROLL_CONE;
  if (y) return Math.abs(dx) <= Math.abs(dy) * SCROLL_CONE;
  return false;
};
