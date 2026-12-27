/*
 * Where the frame of a conditional section stands, in one place: `BlockFrameLayer`
 * draws the frame in pixels from the block's text, and the block's own views
 * draw what reaches the frame (its settings, and the band of each case) with
 * classes. The two must agree.
 */

/**
 * How far outside the text of a conditional section its frame is drawn, in pixels:
 * past the start and the end of its lines, and above and below it. What is as
 * wide as the inside of the frame has `-ms-4.5 -me-3.5`, and what is in such a
 * band goes back in to the text with `ps-4.5 pe-3.5`: `start` and `end`, less
 * the 2px that the frame takes.
 */
export const LOGIC_FRAME = { start: 20, end: 16, block: 10 } as const;

/** How far before the text the handle of a conditional section stands: clear of its frame. */
export const LOGIC_HANDLE_BEFORE = 48;

/**
 * How much of the top of its settings the handle of a conditional section is centred
 * on: the row of the first control.
 */
export const LOGIC_SETTINGS_LINE = 48;
