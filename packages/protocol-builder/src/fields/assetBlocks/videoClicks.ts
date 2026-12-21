/**
 * What a click on a video in a block does. A click on a video's picture
 * selects its block and does not also start or stop the video; a click on
 * one of the player's controls acts on it. Browsers draw their controls in
 * different places and do not say where, so a click is left to the
 * controls wherever any browser draws one.
 */

/** A part of the window, as `getBoundingClientRect` measures it. */
type Box = Readonly<{
  top: number;
  bottom: number;
  left: number;
  right: number;
}>;

/**
 * How far above the bottom of a video, in a field that can be changed, a
 * click is left to the player untouched: the bottom of the bar of controls
 * that every browser draws there, where the controls act only on a click that
 * reaches them. That is Chromium's timeline, and the whole of Safari's bar
 * and of Firefox's, which are shorter. Chromium's buttons, above its
 * timeline, act on a click whether it reaches the player or not, and higher
 * than this a click in a shorter bar would be on the picture.
 */
export const PLAYER_CLICK_HEIGHT = 56;

/**
 * Where Safari draws controls along the top of a video once it has started
 * (`videoHasStarted`), 6 pixels in from its edges: the button for the full
 * screen at its top left and the volume at its top right, on the left and
 * the right whatever the direction of the text. Each is as far from the top
 * of the video, and from its side, as these say. Before then, and in other
 * browsers, the picture is drawn there.
 */
export const PLAYER_TOP_CONTROLS = {
  tall: 52,
  left: 53,
  right: 196,
} as const;

/**
 * How wide and tall the button that Safari draws in the middle of a video
 * that has not started (`videoHasStarted`) is: its only control until then.
 * Once the video has started, the picture is drawn there. Firefox's button in
 * the middle is smaller.
 */
export const PLAYER_START_BUTTON_SIZE = 60;

/**
 * Whether `video` has started: it is playing, or has played some of itself.
 * Until then Safari draws only a button in its middle, which starts it; from
 * then on, its controls along the top and the bottom.
 */
export const videoHasStarted = (
  video: Readonly<{ paused: boolean; played: Readonly<{ length: number }> }>,
): boolean => !video.paused || video.played.length > 0;

/**
 * What a click at `x`, `y` on a video in a field that can be changed does,
 * by where it lands on the video, whose box is `video`, and whether the
 * video has `started` (`videoHasStarted`). Browsers draw their controls in
 * different places, and do not say where, so a click is left to the
 * controls wherever any browser draws one:
 *
 * - `player`: on the bar of controls along the bottom of the video
 *   (`PLAYER_CLICK_HEIGHT`). The click is left to the player untouched.
 * - `controls`: on the controls that Safari draws in the top corners of a
 *   video that has started (`PLAYER_TOP_CONTROLS`), or in the middle of one
 *   that has not (`PLAYER_START_BUTTON_SIZE`), which act on a click that
 *   reaches them. The click reaches them, but does not start or stop the
 *   video in Chromium or Firefox, which draw the picture there.
 * - `picture`: on the picture, where no browser draws a control. The click
 *   selects the block and does nothing else: it reaches nothing in the
 *   player, and does not start or stop the video in any browser.
 */
export const videoClickAt = (
  video: Box,
  x: number,
  y: number,
  started: boolean,
): 'player' | 'controls' | 'picture' => {
  if (y >= video.bottom - PLAYER_CLICK_HEIGHT) return 'player';
  if (started) {
    return y < video.top + PLAYER_TOP_CONTROLS.tall &&
      (x < video.left + PLAYER_TOP_CONTROLS.left ||
        x >= video.right - PLAYER_TOP_CONTROLS.right)
      ? 'controls'
      : 'picture';
  }
  const across = (video.left + video.right) / 2;
  const down = (video.top + video.bottom) / 2;
  const half = PLAYER_START_BUTTON_SIZE / 2;
  return x >= across - half &&
    x < across + half &&
    y >= down - half &&
    y < down + half
    ? 'controls'
    : 'picture';
};
