/**
 * The timing and distances every pointer gesture is classified by. A `Node`,
 * a drag source and a canvas node all go through the one recognizer that
 * reads these (`recognizer.ts`), so a press is a tap, a hold or a drag by the
 * same rules wherever it lands.
 */

/**
 * Movement past this distance stops a press being a tap or a hold, and is
 * where a drag begins.
 */
export const DRAG_DISTANCE = 5;

/** How long a still press lasts before it is a hold, as on iOS and Android. */
export const HOLD_DURATION = 500;

/**
 * How long a press has to last before it counts as deliberate. Ordinary taps
 * are shorter than this, so they never flash the hold feedback on their way
 * past. At this moment the hold feedback appears, and a touch drag source in
 * a scrolling region is freed to move along the scroll axis.
 */
export const DELIBERATE_PRESS_DELAY = 150;

/**
 * Touch movement within this angle of an axis that the regions around a drag
 * source scroll along scrolls them; anything steeper drags. Leaning towards
 * the drag lets a participant aim diagonally out of a scrolling region, at a
 * drop target off to one side.
 */
export const SCROLL_CONE_DEGREES = 30;
