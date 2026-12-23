/**
 * What a list that opens under a control does where it does not fit there:
 * it opens above the control instead, never beside it, and is moved along
 * the line to stay in the window. A list given this is made as tall as the
 * room on its side allows (`max-h-(--available-height)`, or less) and
 * scrolls within, so that it can be used wherever its control stands in the
 * window: Base UI puts it on the side that has room for it, or else on the
 * side with more room.
 */
export const DROPDOWN_COLLISIONS = {
  side: 'flip',
  align: 'shift',
  fallbackAxisSide: 'none',
} as const;

/**
 * What a popup beside its button does: it stays on the side that it was put
 * on, and is moved up or down to stay in the window.
 */
export const BESIDE_COLLISIONS = {
  side: 'none',
  align: 'shift',
  fallbackAxisSide: 'none',
} as const;
