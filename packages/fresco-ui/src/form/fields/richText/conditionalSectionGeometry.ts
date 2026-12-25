/*
 * Where the frame of a conditional section stands, in one place: `BlockFrameLayer`
 * draws the frame in pixels from the block's text, and the block's own views
 * draw what reaches the frame (its settings, and the band of each case) with
 * classes. The two must agree.
 */

/**
 * How far outside the text of a conditional section its frame is drawn, in pixels:
 * past the start and the end of its lines, and above and below it.
 */
export const LOGIC_FRAME = { start: 20, end: 16, block: 10 } as const;

/** How far before the text the handle of a conditional section stands: clear of its frame. */
export const LOGIC_HANDLE_BEFORE = 48;

/**
 * How much of the top of its settings the handle of a conditional section is centred
 * on: the row of the first control.
 */
export const LOGIC_SETTINGS_LINE = 48;

/**
 * To the inside of the frame at both ends (`LOGIC_FRAME`, less the 2px that
 * the frame takes), for what is as wide as the frame.
 */
export const LOGIC_BLEED = '-ms-4.5 -me-3.5';

/** Back in from the frame to the text, for what is in a full-width band. */
export const LOGIC_INSET = 'ps-4.5 pe-3.5';
