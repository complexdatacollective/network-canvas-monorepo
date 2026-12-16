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
 * What a popup that stays on the side it was given does where it does not
 * fit: it is moved along that side to stay in the window, and never moved
 * to another side by the popover. Whoever places it chooses the side, and
 * makes sure that the side has room (a block's settings, `settingsPlacement`;
 * a new field's attribute list while the field is scrolled to the middle of
 * the page).
 */
export const KEPT_ON_ITS_SIDE = {
  side: 'none',
  align: 'shift',
  fallbackAxisSide: 'none',
} as const;
