import {
  type CSSProperties,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { POPOVER_ARROW_PADDING } from '@codaco/fresco-ui/popoverArrow';

/**
 * How much of the top and of the bottom of the page a block scrolls in its
 * host covers with bars of its own, which a researcher still needs while a
 * block's settings are open (a title, the bar that saves the stage). A host
 * with such bars declares them as these custom properties, as any CSS length,
 * on the element the page scrolls in or on any element around the editor
 * (`hostBarsStyle`); one that declares none covers nothing.
 */
const COVERED_TOP = '--protocol-builder-covered-top';
const COVERED_BOTTOM = '--protocol-builder-covered-bottom';

/**
 * The inline style a host puts on the element the stage editor's page
 * scrolls in, or on any element around the editor, to say how much of the
 * page its own bars cover at the top and at the bottom: any CSS length,
 * such as a `var()` the host keeps measured. A block's settings over the
 * page keep clear of both.
 */
export const hostBarsStyle = (
  covered: Readonly<{ top: string; bottom: string }>,
): CSSProperties &
  Record<typeof COVERED_TOP | typeof COVERED_BOTTOM, string> => ({
  [COVERED_TOP]: covered.top,
  [COVERED_BOTTOM]: covered.bottom,
});

/** How much of the page a host's own bars cover, at the top and bottom. */
type Covered = Readonly<{ top: number; bottom: number }>;

const UNCOVERED: Covered = { top: 0, bottom: 0 };

/**
 * The element the host's bars are read from (`COVERED_TOP`,
 * `COVERED_BOTTOM`), drawn by whatever stands over the page beside the
 * editor (a block's settings, a pill's popover) where it inherits them: in
 * the editor, outside the popup, which is drawn elsewhere. It resolves each
 * as one of its margins, since a custom property is read back as the text it
 * was given. `useSettingsPlacement` reads it as `probeRef`, and
 * `hostClearanceAt` reads it.
 */
export const COVERED_PROBE_PROPS = {
  'aria-hidden': true,
  'className': 'invisible absolute size-0',
  'style': {
    marginTop: `var(${COVERED_TOP}, 0px)`,
    marginBottom: `var(${COVERED_BOTTOM}, 0px)`,
  } satisfies CSSProperties,
} as const;

const pixelsIn = (length: string): number => {
  const pixels = Number.parseFloat(length);
  return Number.isFinite(pixels) ? Math.max(pixels, 0) : 0;
};

const coveredAt = (probe: HTMLElement | null): Covered => {
  if (probe === null) return UNCOVERED;
  const style = getComputedStyle(probe);
  return {
    top: pixelsIn(style.marginTop),
    bottom: pixelsIn(style.marginBottom),
  };
};

// The settings stay open for as long as the block is selected, so they keep
// this far clear of the host's bars, which a popup at their edge would seem
// to belong to.
export const SETTINGS_MARGIN = 8;

/** How far the settings stand from the file: the popover's own distance. */
export const SETTINGS_OFFSET = 10;

/**
 * What the page a block is in scrolls inside: the nearest box around it that
 * scrolls, or nothing where the window itself does. Below whatever an app
 * shows above its pages, such as a banner, so the settings keep inside it.
 */
export const scrollerOf = (element: Element): Element | undefined => {
  for (
    let at = element.parentElement;
    at !== null && at !== element.ownerDocument.body;
    at = at.parentElement
  ) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return undefined;
};

/**
 * How far in from the top and bottom of the page the settings keep: past the
 * host's bars, and clear of them. What the popover keeps clear of the edges
 * of `scrollerOf` too.
 */
const clearanceOf = (covered: Covered): Covered => ({
  top: covered.top + SETTINGS_MARGIN,
  bottom: covered.bottom + SETTINGS_MARGIN,
});

/**
 * How far a popover opened from a pill in text keeps from each edge of the
 * window, as Base UI's `collisionPadding`: `SETTINGS_MARGIN`, and past the
 * host's bars at the top and bottom, as a block's settings keep. `probe` is
 * drawn with `COVERED_PROBE_PROPS`.
 */
export const hostClearanceAt = (
  probe: HTMLElement | null,
): Readonly<{ top: number; bottom: number; left: number; right: number }> => ({
  ...clearanceOf(coveredAt(probe)),
  left: SETTINGS_MARGIN,
  right: SETTINGS_MARGIN,
});

/** A part of the window, as `getBoundingClientRect` measures it. */
export type Box = Readonly<{
  top: number;
  bottom: number;
  left: number;
  right: number;
}>;

/** What of the window `scroller` shows of the page, or the whole window. */
const shownBy = (scroller: Element | undefined): Box => {
  const box = scroller?.getBoundingClientRect();
  return {
    top: Math.max(box?.top ?? 0, 0),
    bottom: Math.min(box?.bottom ?? window.innerHeight, window.innerHeight),
    left: Math.max(box?.left ?? 0, 0),
    right: Math.min(box?.right ?? window.innerWidth, window.innerWidth),
  };
};

/**
 * The part of the window that a popup over the page of a stage editor (a
 * block's settings, a new field's attribute list) stands in: what `scroller`
 * (`scrollerOf`) shows of the page, less the host's bars at its top and
 * bottom (read at `probe`, drawn with `COVERED_PROBE_PROPS`), and
 * `SETTINGS_MARGIN` in from each of its four edges. Nothing that the host
 * draws outside the page, such as a banner above it, is in it.
 */
export const roomOverThePage = (
  scroller: Element | undefined,
  probe: HTMLElement | null,
): Box => {
  const shown = shownBy(scroller);
  const covered = clearanceOf(coveredAt(probe));
  return {
    top: shown.top + covered.top,
    bottom: shown.bottom - covered.bottom,
    left: shown.left + SETTINGS_MARGIN,
    right: shown.right - SETTINGS_MARGIN,
  };
};

/** A part of the window as Base UI's `collisionBoundary` takes it. */
type Boundary = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

/** `room` as Base UI's `collisionBoundary` takes a part of the window. */
export const boundaryOf = (room: Box): Boundary => ({
  x: room.left,
  y: room.top,
  width: Math.max(room.right - room.left, 0),
  height: Math.max(room.bottom - room.top, 0),
});

/**
 * How far the settings stop short of a part of a block they must not cover
 * (a media player, the corner that resizes a picture) when they cover the
 * rest of it.
 */
export const KEEP_OUT_CLEARANCE = 12;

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

/**
 * A part of the page that a block's settings never cover. `ownPlayer` where
 * it is the player of the block whose settings they are (its video, its
 * audio player): only past such a part do the settings stand away from their
 * button (`edgesOn`). Past a part of another block, they would stand by that
 * block, with their arrow pointing at it.
 */
export type KeptOut = Box & Readonly<{ ownPlayer?: boolean }>;

/** The block in the text that `element` is in, if it is in a media block. */
const assetBlockOf = (element: Element): Element | null =>
  element.closest('[data-asset-block]');

/**
 * The media players in the text on `page`, which a block's settings never
 * cover, whichever block they belong to: the whole of each video, and of each
 * audio player. A browser draws a video's controls where it chooses, not
 * only along its bottom: Chromium draws a bar along the bottom; Safari draws
 * one there, a button for the full screen and the volume along the top, and
 * a button in the middle before the video has played; Firefox draws a bar
 * along the bottom, a button in the middle and a button for picture in
 * picture at the right edge. Each is `ownPlayer` where it is in the block
 * whose settings button is `button`.
 */
export const mediaPlayersIn = (
  page: ParentNode,
  button?: Element,
): KeptOut[] => {
  const block = button === undefined ? null : assetBlockOf(button);
  return Array.from(
    page.querySelectorAll('[data-asset-block] video, [data-asset-block] audio'),
    (player) => {
      const { top, bottom, left, right } = player.getBoundingClientRect();
      const ownPlayer = block !== null && assetBlockOf(player) === block;
      return { top, bottom, left, right, ownPlayer };
    },
  ).filter((part) => part.bottom > part.top && part.right > part.left);
};

/** The sides of the settings button, in the order they are tried. */
export type SettingsSide = 'bottom' | 'top' | 'end' | 'start';

const SIDES: readonly SettingsSide[] = ['bottom', 'top', 'end', 'start'];

/**
 * Which side of the settings button the settings stand on, how far from the
 * button, and the part of the window they keep inside. `scrolls` where they
 * fit on no side and are cut short, to be scrolled within.
 *
 * `offset` is `SETTINGS_OFFSET`, except under or over a button that stands on
 * or beside a part of what the settings never cover (an audio player, whose
 * tab is beside it): there it takes them past that part, to stand under it
 * or over it.
 */
export type SettingsPlacement = Readonly<{
  side: SettingsSide;
  offset: number;
  room: Box;
  scrolls: boolean;
}>;

const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(value, high));

/** Whether `one` comes within `SETTINGS_OFFSET` of `other`. */
const comesNear = (one: Box, other: Box): boolean =>
  one.top < other.bottom + SETTINGS_OFFSET &&
  one.bottom > other.top - SETTINGS_OFFSET &&
  one.left < other.right + SETTINGS_OFFSET &&
  one.right > other.left - SETTINGS_OFFSET;

/** How wide the arrow the settings point at their button with is drawn. */
const ARROW_WIDE = 20;

/**
 * How far from a corner of the settings their arrow is, at the least: the
 * popover keeps the middle of the arrow this far in from the corner, and
 * moves the settings along to keep it so, past the end of a small button.
 */
const ARROW_INSET = POPOVER_ARROW_PADDING + ARROW_WIDE / 2;

/**
 * Where the edge of the settings lined up with an edge of `button` (its end,
 * under or over it; its top, beside it) comes: on that edge, or past it as
 * far as the arrow pointing at the button's middle needs (`ARROW_INSET`).
 */
const linedUpWith = (edge: number, middle: number, towards: 1 | -1): number =>
  towards === 1
    ? Math.max(edge, middle + ARROW_INSET)
    : Math.min(edge, middle - ARROW_INSET);

/** The parts of `keepOut` that settings from `left` to `right` come near across. */
const partsAcross = (
  keepOut: readonly KeptOut[],
  left: number,
  right: number,
): readonly KeptOut[] =>
  keepOut.filter(
    (part) =>
      part.left < right + SETTINGS_OFFSET &&
      part.right > left - SETTINGS_OFFSET,
  );

/** Whether `edge`, the top or bottom of settings, comes within `SETTINGS_OFFSET` of `part`. */
const edgeOn = (edge: number, part: Box): boolean =>
  part.top - SETTINGS_OFFSET < edge && part.bottom + SETTINGS_OFFSET > edge;

/**
 * Where the top of settings that would start at `from` comes, across
 * `parts`: at `from`, or, where that is on one of `parts`, `SETTINGS_OFFSET`
 * under that part, and past each part that then follows.
 */
const clearBelow = (from: number, parts: readonly Box[]): number => {
  let top = from;
  for (;;) {
    const on = parts.filter((part) => edgeOn(top, part));
    if (on.length === 0) return top;
    top = Math.max(...on.map((part) => part.bottom)) + SETTINGS_OFFSET;
  }
};

/** As `clearBelow`, upwards: where the bottom of settings that would end at `from` comes. */
const clearAbove = (from: number, parts: readonly Box[]): number => {
  let bottom = from;
  for (;;) {
    const on = parts.filter((part) => edgeOn(bottom, part));
    if (on.length === 0) return bottom;
    bottom = Math.min(...on.map((part) => part.top)) - SETTINGS_OFFSET;
  }
};

/**
 * Where the top of settings under `button` comes, across `parts`:
 * `SETTINGS_OFFSET` under the button, or, where that is on one of `parts`
 * (a video whose tab is inside its top corner, an audio player beside its
 * block's tab), as far under that part, and past each part that then
 * follows. The settings then stand under what they never
 * cover, with their arrow pointing up at the button.
 */
const topBelow = (button: Box, parts: readonly Box[]): number =>
  clearBelow(button.bottom + SETTINGS_OFFSET, parts);

/**
 * Where the bottom of settings over `button` comes, across `parts`: as
 * `topBelow`, upwards. `SETTINGS_OFFSET` over the button, or, where that is
 * on one of `parts` (a video whose tab is inside its top corner, an audio
 * player beside its block's tab), as far over that part, and past each part
 * that then follows.
 */
const bottomAbove = (button: Box, parts: readonly Box[]): number =>
  clearAbove(button.top - SETTINGS_OFFSET, parts);

/**
 * The edges that settings under (`side` is `bottom`) or over `button` can
 * start from, across `parts`, the nearest first: next to the button
 * (`topBelow`, `bottomAbove`), and then past the block's own player
 * (`KeptOut`) where it is further from the button: under or over the block's
 * video, or over its audio player. The arrow of settings
 * that stand past the player still points at the button, which is in the
 * same block. They never stand past any other part of `parts`.
 */
const edgesOn = (
  side: 'bottom' | 'top',
  button: Box,
  parts: readonly KeptOut[],
): readonly number[] => {
  if (side === 'bottom') {
    const near = topBelow(button, parts);
    const past = parts
      .filter((part) => part.ownPlayer === true && part.top >= near)
      .map((part) => clearBelow(part.bottom + SETTINGS_OFFSET, parts));
    return [...new Set([near, ...past])].toSorted((one, other) => one - other);
  }
  const near = bottomAbove(button, parts);
  const past = parts
    .filter((part) => part.ownPlayer === true && part.bottom <= near)
    .map((part) => clearAbove(part.top - SETTINGS_OFFSET, parts));
  return [...new Set([near, ...past])].toSorted((one, other) => other - one);
};

/**
 * The parts of `keepOut` that settings `wide` across under or over `button`
 * come near across, where the popover puts them (`leftUnder`), cut to the
 * width of `room` where they are wider.
 */
const partsUnder = (
  button: Box,
  wide: number,
  room: Box,
  keepOut: readonly KeptOut[],
  direction: 'ltr' | 'rtl',
): readonly KeptOut[] => {
  const across = Math.min(wide, room.right - room.left);
  const left = leftUnder(button, across, room, direction);
  return partsAcross(keepOut, left, left + across);
};

/**
 * Where the left edge of settings `wide` under or over `button` comes: lined
 * up with the button's end, and moved along the line to stay inside `room`.
 */
const leftUnder = (
  button: Box,
  wide: number,
  room: Box,
  direction: 'ltr' | 'rtl',
): number => {
  const across = (button.left + button.right) / 2;
  const end =
    direction === 'rtl'
      ? linedUpWith(button.left, across, -1) + wide
      : linedUpWith(button.right, across, 1);
  return clamp(end - wide, room.left, room.right - wide);
};

/** Where the left edge of settings `wide` beside `button` on `side` comes. */
const leftBeside = (
  side: 'end' | 'start',
  button: Box,
  wide: number,
  direction: 'ltr' | 'rtl',
): number =>
  (side === 'end') === (direction === 'ltr')
    ? button.right + SETTINGS_OFFSET
    : button.left - SETTINGS_OFFSET - wide;

/**
 * Where settings `wide` and `tall` would stand on `side` of `button`, as
 * the popover puts them, and how far from the button: under or over it lined
 * up with its end and moved along the line to stay inside `room`, their edge
 * nearest the button at `edge` (one of `edgesOn`); beside it lined up with
 * its top and moved up or down to stay inside `room`. Null where they do not
 * fit there.
 */
const standingOn = (
  side: SettingsSide,
  button: Box,
  { wide, tall }: Readonly<{ wide: number; tall: number }>,
  room: Box,
  direction: 'ltr' | 'rtl',
  edge: number,
): Readonly<{ box: Box; offset: number }> | null => {
  if (side === 'bottom' || side === 'top') {
    if (wide > room.right - room.left) return null;
    const left = leftUnder(button, wide, room, direction);
    const top = side === 'bottom' ? edge : edge - tall;
    if (top < room.top || top + tall > room.bottom) return null;
    return {
      box: { top, bottom: top + tall, left, right: left + wide },
      offset:
        side === 'bottom' ? top - button.bottom : button.top - (top + tall),
    };
  }
  if (tall > room.bottom - room.top) return null;
  const left = leftBeside(side, button, wide, direction);
  if (left < room.left || left + wide > room.right) return null;
  const down = (button.top + button.bottom) / 2;
  const top = clamp(
    linedUpWith(button.top, down, -1),
    room.top,
    room.bottom - tall,
  );
  return {
    box: { top, bottom: top + tall, left, right: left + wide },
    offset: SETTINGS_OFFSET,
  };
};

/**
 * The part of `room` that settings `wide` across have on `side` of `button`
 * where they are cut short to fit, and how far from the button they stand:
 * from where they start to `KEEP_OUT_CLEARANCE` short of the first part of
 * `keepOut` that they would reach. Under the button they start at `edge` (one
 * of `edgesOn`: next to the button, or past the block's own player); over it,
 * they end at `edge`, and stop `KEEP_OUT_CLEARANCE` short of a part above
 * that; beside it, they start at `from` (the top of the room where
 * they are first placed, where they stand once they are open), or past a
 * part above the button's middle.
 */
const roomCutOn = (
  side: SettingsSide,
  button: Box,
  wide: number,
  room: Box,
  keepOut: readonly KeptOut[],
  direction: 'ltr' | 'rtl',
  from = room.top,
  edge?: number,
): Readonly<{ room: Box; offset: number }> => {
  if (side === 'bottom' || side === 'top') {
    const parts = partsUnder(button, wide, room, keepOut, direction);
    if (side === 'top') {
      const bottom = edge ?? bottomAbove(button, parts);
      const top = Math.max(
        room.top,
        ...parts
          .filter((part) => part.top < bottom)
          .map((part) => part.bottom + KEEP_OUT_CLEARANCE),
      );
      return { room: { ...room, top }, offset: button.top - bottom };
    }
    const top = edge ?? topBelow(button, parts);
    const bottom = Math.min(
      room.bottom,
      ...parts
        .filter((part) => part.bottom > top)
        .map((part) => part.top - KEEP_OUT_CLEARANCE),
    );
    return { room: { ...room, bottom }, offset: top - button.bottom };
  }
  const left = leftBeside(side, button, wide, direction);
  const parts = partsAcross(keepOut, left, left + wide);
  const middle = (button.top + button.bottom) / 2;
  const top = Math.max(
    room.top,
    from,
    ...parts
      .filter((part) => part.bottom <= middle)
      .map((part) => part.bottom + KEEP_OUT_CLEARANCE),
  );
  const bottom = Math.min(
    room.bottom,
    ...parts
      .filter((part) => part.bottom > top)
      .map((part) => part.top - KEEP_OUT_CLEARANCE),
  );
  return { room: { ...room, top, bottom }, offset: SETTINGS_OFFSET };
};

/**
 * How tall settings cut short to `room` on `side` of `button` can be: the
 * room's height under or beside the button, and from its top to the button
 * over it.
 */
const heightCutTo = (
  side: SettingsSide,
  button: Box,
  room: Box,
  offset: number,
): number => {
  if (side === 'bottom') return room.bottom - (button.bottom + offset);
  if (side === 'top') return button.top - offset - room.top;
  return room.bottom - room.top;
};

/**
 * Whether settings that fill `room` beside `button` still point at it: their
 * arrow, which the popover keeps `ARROW_INSET` in from their corners, lies
 * against the button.
 */
const arrowReaches = (button: Box, room: Box): boolean =>
  room.top + ARROW_INSET + ARROW_WIDE / 2 <= button.bottom &&
  room.bottom - ARROW_INSET - ARROW_WIDE / 2 >= button.top;

/**
 * Where a block's settings stand beside its settings button: on the first
 * side of the button where the whole of them fits in `room` (below it, above
 * it, at the end of the line, at its start), skipping a side where they would
 * cover any of `keepOut` (a media player, the corner that resizes a
 * picture, the drawn input control that a field's input control popup
 * configures). Below or above a button that stands on or beside a part of
 * `keepOut`, they stand under or over that part (`topBelow`, `bottomAbove`).
 * Where they fit whole on no side next to the button, they stand past the
 * block's own player (`KeptOut`) below or above it, on the first side where
 * they fit whole there (`edgesOn`): under or over the block's video, or over
 * its audio player.
 *
 * Where they fit whole nowhere, they are cut short and scroll within,
 * wherever shows the most of them: next to the button or past the block's
 * own player, on any side. They stop `KEEP_OUT_CLEARANCE` short of whatever of
 * `keepOut` is in their way, and beside the button they may move up to the
 * top of the room, as long as their arrow still reaches it. On a tie, the
 * first side in the order above is used, and on it the place nearest the
 * button.
 *
 * `room` is the part of the window they may stand in, `settings` how wide
 * and how tall the whole of them is, and `direction` that of the block's
 * text, whose end the button stands at.
 */
export const settingsPlacement = (
  button: Box,
  settings: Readonly<{ wide: number; tall: number }>,
  room: Box,
  keepOut: readonly KeptOut[] = [],
  direction: 'ltr' | 'rtl' = 'ltr',
): SettingsPlacement => {
  // The edges each side can start from (`edgesOn`): beside the button, only
  // next to it.
  const edges = (side: SettingsSide): readonly number[] =>
    side === 'bottom' || side === 'top'
      ? edgesOn(
          side,
          button,
          partsUnder(button, settings.wide, room, keepOut, direction),
        )
      : [Number.NaN];
  // Next to the button on the first side where they fit; then past what they
  // never cover, on the first side where they fit there.
  for (const nearest of [true, false]) {
    for (const side of SIDES) {
      const tried = nearest ? edges(side).slice(0, 1) : edges(side).slice(1);
      for (const edge of tried) {
        const standing = standingOn(
          side,
          button,
          settings,
          room,
          direction,
          edge,
        );
        if (
          standing !== null &&
          !keepOut.some((part) => comesNear(standing.box, part))
        ) {
          // Beside the button, the room starts where they do, so that the
          // popover, which moves them along the button's side to keep them
          // in the room, keeps their top there as they grow
          // (`settingsKeptOn`).
          return {
            side,
            offset: standing.offset,
            room:
              side === 'bottom' || side === 'top'
                ? room
                : { ...room, top: standing.box.top },
            scrolls: false,
          };
        }
      }
    }
  }
  let best: SettingsPlacement | undefined;
  let bestTall = Number.NEGATIVE_INFINITY;
  for (const side of SIDES) {
    // Beside the button, only where they fit across.
    if (side === 'end' || side === 'start') {
      const left = leftBeside(side, button, settings.wide, direction);
      if (left < room.left || left + settings.wide > room.right) continue;
    }
    for (const edge of edges(side)) {
      const cut = roomCutOn(
        side,
        button,
        settings.wide,
        room,
        keepOut,
        direction,
        room.top,
        side === 'bottom' || side === 'top' ? edge : undefined,
      );
      // Beside the button, as far up and down as their arrow still points
      // at it from.
      if (
        (side === 'end' || side === 'start') &&
        !arrowReaches(button, cut.room)
      ) {
        continue;
      }
      const tall = heightCutTo(side, button, cut.room, cut.offset);
      if (tall > bestTall) {
        best = { side, ...cut, scrolls: true };
        bestTall = tall;
      }
    }
  }
  // Below the button always has a height, even where it has none to give.
  return (
    best ?? {
      side: 'bottom',
      ...roomCutOn('bottom', button, settings.wide, room, keepOut, direction),
      scrolls: true,
    }
  );
};

/**
 * The least height that a block's settings are shown at as they open, where
 * they are taller than this: enough for a few of their settings. They can be
 * left less room than this on every side of their button, since they never
 * cover a media player: beside a video almost as tall as the page, or taller.
 * The page is then scrolled as they open, to give them this much
 * (`scrollForRoom`).
 */
export const SETTINGS_LEAST_TALL = 240;

/** How tall settings `tall` are shown where `placement` puts them. */
export const shownTall = (
  placement: SettingsPlacement,
  button: Box,
  tall: number,
): number =>
  placement.scrolls
    ? clamp(
        heightCutTo(placement.side, button, placement.room, placement.offset),
        0,
        tall,
      )
    : tall;

/**
 * Where `part` is drawn once the page has scrolled `by` further down. Read
 * field by field: a box that `getBoundingClientRect` measured has none of
 * its own to spread.
 */
const scrolledBy = (part: KeptOut, by: number): KeptOut => ({
  top: part.top - by,
  bottom: part.bottom - by,
  left: part.left,
  right: part.right,
  ...(part.ownPlayer !== undefined && { ownPlayer: part.ownPlayer }),
});

/**
 * How far to scroll the page as a block's settings open, so that they are
 * shown at least `SETTINGS_LEAST_TALL` tall (or whole, where they are
 * shorter), with their button still inside `room`: nothing where they
 * already are. Otherwise, the least distance that gives them that much, or,
 * where none does, the least distance that shows the most of them. A
 * positive distance scrolls the page down, and what is on it moves up.
 * `scrolls` is how far the page can scroll from where it is, `back` up and
 * `on` down.
 *
 * Everything on the page (the button, every part of `keepOut`) moves with
 * it; `room` does not.
 */
export const scrollForRoom = (
  button: Box,
  settings: Readonly<{ wide: number; tall: number }>,
  room: Box,
  keepOut: readonly KeptOut[],
  direction: 'ltr' | 'rtl',
  scrolls: Readonly<{ back: number; on: number }>,
): number => {
  const needed = Math.min(settings.tall, SETTINGS_LEAST_TALL);
  const tallAfter = (by: number): number => {
    const moved = scrolledBy(button, by);
    return shownTall(
      settingsPlacement(
        moved,
        settings,
        room,
        keepOut.map((part) => scrolledBy(part, by)),
        direction,
      ),
      moved,
      settings.tall,
    );
  };
  let best = 0;
  let bestTall = tallAfter(0);
  if (bestTall >= needed) return 0;
  // As far as the page scrolls, with the button still in the room.
  const least = Math.max(
    -Math.floor(scrolls.back),
    Math.ceil(button.bottom - room.bottom),
  );
  const most = Math.min(
    Math.floor(scrolls.on),
    Math.floor(button.top - room.top),
  );
  for (let distance = 1; distance <= Math.max(-least, most); distance += 1) {
    for (const by of [-distance, distance]) {
      if (by < least || by > most) continue;
      const tall = tallAfter(by);
      if (tall >= needed) return by;
      if (tall > bestTall) {
        best = by;
        bestTall = tall;
      }
    }
  }
  return best;
};

/**
 * Where a block's settings stand once they are open and have changed size (a
 * section in them opened or closed): on the side they opened on, with the
 * edge that faces the button where it was. They grow away from the button,
 * and are cut short and scroll within where the room on that side ends, or
 * where something in `keepOut` in their way begins (`KEEP_OUT_CLEARANCE`
 * short of it). Moving them to another side, or cutting them short to fit the
 * room of another, would move the control the researcher has just used out
 * from under the pointer.
 *
 * Beside the button, their top stays at `standingTop`, where they stand now:
 * the room they keep inside starts there, so that the popover, which moves
 * settings along the side of the button to keep them in the room, cuts them
 * short instead of moving them up. Under or over it, they stay `offset` from
 * it (`SettingsPlacement`), where they stand now: past the block's own
 * player, where they stand past it.
 */
export const settingsKeptOn = (
  side: SettingsSide,
  button: Box,
  settings: Readonly<{ wide: number; tall: number }>,
  room: Box,
  keepOut: readonly KeptOut[] = [],
  direction: 'ltr' | 'rtl' = 'ltr',
  standingTop?: number,
  offset?: number,
): SettingsPlacement => {
  const edge =
    offset === undefined
      ? undefined
      : side === 'bottom'
        ? button.bottom + offset
        : side === 'top'
          ? button.top - offset
          : undefined;
  const cut = roomCutOn(
    side,
    button,
    settings.wide,
    room,
    keepOut,
    direction,
    standingTop ??
      linedUpWith(button.top, (button.top + button.bottom) / 2, -1),
    edge,
  );
  return {
    side,
    ...cut,
    scrolls: settings.tall > heightCutTo(side, button, cut.room, cut.offset),
  };
};

/**
 * The part of the window that the settings keep inside, as the popover is
 * told it: its collision boundary, with no padding, so that the popover keeps
 * them inside the room itself. (Given as padding inside a larger boundary,
 * the room would also hold back how far the popover moves them along the
 * side of the button, which Base UI limits by half that padding.)
 */
/**
 * Where the settings stand, as the popover is told: the side of the button
 * (a physical side: the end of the line is the right in left-to-right text),
 * which edge of them lines up with the button, how far from it they stand,
 * the part of the window they keep inside (none until they are first
 * placed), and whether they are cut short to be scrolled within.
 */
type SettingsLayout = Readonly<{
  side: 'top' | 'bottom' | 'left' | 'right';
  align: 'start' | 'end';
  /** How far from the button they stand (`SettingsPlacement`'s `offset`). */
  offset: number;
  boundary: Boundary | undefined;
  scrolls: boolean;
}>;

const sameBoundary = (one: Boundary | undefined, other: Boundary | undefined) =>
  one === other ||
  (one !== undefined &&
    other !== undefined &&
    one.x === other.x &&
    one.y === other.y &&
    one.width === other.width &&
    one.height === other.height);

const sameLayout = (one: SettingsLayout, other: SettingsLayout) =>
  one.side === other.side &&
  one.align === other.align &&
  one.offset === other.offset &&
  one.scrolls === other.scrolls &&
  sameBoundary(one.boundary, other.boundary);

/** The popover's side for `side` of a button at the end of a line in `direction`. */
const physicalSide = (
  side: SettingsSide,
  direction: 'ltr' | 'rtl',
): SettingsLayout['side'] => {
  if (side === 'top' || side === 'bottom') return side;
  return (side === 'end') === (direction === 'ltr') ? 'right' : 'left';
};

/**
 * The size that the popover limits a popup to (Base UI's `--available-width`
 * and `--available-height`): the room on the side of what it stands against
 * that it is drawn on now, which the popup's surface takes as its greatest
 * size.
 */
const AVAILABLE_SIZE = ['--available-width', '--available-height'] as const;

/**
 * How wide and how tall `popup` (the element of a popover's popup, with
 * `role="dialog"`) is drawn by itself, with all of what it contains in sight:
 * measured free of the room that the popover gives it on the side it is
 * drawn on now (`AVAILABLE_SIZE`), and back in that room before anything is
 * drawn. Drawn on a side with no room, a popup is squeezed to the room
 * there, and that size, taken as its own, would fit a strip far too small
 * for it, where it would stay squeezed. Whatever scrolls inside the popup
 * may set no greater height of its own, and is left scrolled as it was.
 */
export const popupOwnSize = (
  popup: HTMLElement,
): Readonly<{ wide: number; tall: number }> => {
  const { style } = popup;
  const limits = AVAILABLE_SIZE.map((name) => style.getPropertyValue(name));
  const width = style.width;
  // Drawn with everything in sight, nothing in the popup is scrolled, and
  // the browser moves each scrolled element back to its start. Each is put
  // back where the researcher had scrolled it.
  const scrolled = [popup, ...popup.querySelectorAll('*')]
    .filter((element) => element.scrollTop !== 0 || element.scrollLeft !== 0)
    .map((element) => ({
      element,
      top: element.scrollTop,
      left: element.scrollLeft,
    }));
  for (const name of AVAILABLE_SIZE) style.setProperty(name, 'none');
  style.width = 'max-content';
  const size = { wide: popup.offsetWidth, tall: popup.offsetHeight };
  for (const [at, name] of AVAILABLE_SIZE.entries()) {
    const limit = limits[at] ?? '';
    if (limit === '') style.removeProperty(name);
    else style.setProperty(name, limit);
  }
  style.width = width;
  for (const { element, top, left } of scrolled) {
    element.scrollTop = top;
    element.scrollLeft = left;
  }
  return size;
};

/**
 * How wide and how tall the popup `panel` is drawn in would be with the whole
 * of what `panel` holds in sight, at the size the popup takes by itself
 * (`popupOwnSize`).
 */
const popupSizeAround = (
  panel: HTMLElement,
): Readonly<{ wide: number; tall: number }> => {
  const popup = panel.closest('[role="dialog"]');
  return popup instanceof HTMLElement
    ? popupOwnSize(popup)
    : { wide: panel.offsetWidth, tall: panel.scrollHeight };
};

/** What `useSettingsPlacement` places the settings of a block from. */
type SettingsPlacementSource = Readonly<{
  /** Whether the settings are open. */
  open: boolean;
  /** The settings button, which the settings are attached to. */
  buttonRef: RefObject<HTMLElement | null>;
  /** What scrolls inside the settings, whose full height is theirs. */
  panel: HTMLElement | null;
  /** What the page scrolls in (`scrollerOf`). */
  scroller: Element | undefined;
  /** Where the host's bars are read (`COVERED_PROBE_PROPS`). */
  probeRef: RefObject<HTMLElement | null>;
  /**
   * The parts of the page that the settings never cover, read from the
   * settings button as they open.
   */
  keepOut?: (button: HTMLElement) => readonly KeptOut[];
  /** The direction of the block's text. */
  direction: 'ltr' | 'rtl';
  /**
   * Told each time the settings are placed somewhere new: as they open, and
   * as they move to another side or are cut short to another height.
   */
  onPlaced?: () => void;
}>;

/**
 * Where a block's settings stand beside its settings button: chosen
 * (`settingsPlacement`) as they open, with the page scrolled first where it
 * leaves them too little room (`scrollForRoom`), and again as the page
 * scrolls or the window changes size; kept on the side they stand on while they change
 * height (`settingsKeptOn`), so that opening a section in them does not move
 * them. Scrolling inside the settings is not the page scrolling.
 */
export function useSettingsPlacement({
  open,
  buttonRef,
  panel,
  scroller,
  probeRef,
  keepOut,
  direction,
  onPlaced,
}: SettingsPlacementSource): SettingsLayout {
  const [layout, setLayout] = useState<SettingsLayout>({
    side: 'bottom',
    align: 'end',
    offset: SETTINGS_OFFSET,
    boundary: undefined,
    scrolls: false,
  });
  const latestKeepOut = useRef(keepOut);
  const latestOnPlaced = useRef(onPlaced);
  useLayoutEffect(() => {
    latestKeepOut.current = keepOut;
    latestOnPlaced.current = onPlaced;
  });
  useLayoutEffect(() => {
    if (!open || panel === null) return undefined;
    let frame: number | undefined;
    // The side they stand on, once chosen; and whether the page has moved
    // under them since (a scroll, a change of the window's size), so that it
    // is chosen again.
    let standing: SettingsSide | undefined;
    let standingOffset: number | undefined;
    let moved = true;
    // Where they were last placed, since they opened.
    let placed: SettingsLayout | undefined;
    // Whether the page has been scrolled to give them room, as they open.
    let roomMade = false;
    const measure = () => {
      frame = undefined;
      const button = buttonRef.current;
      if (button === null) return;
      const roomShown = roomOverThePage(scroller, probeRef.current);
      const at = button.getBoundingClientRect();
      const size = popupSizeAround(panel);
      // Not drawn yet (the popover lays the popup out after it mounts): a
      // popup of no size fits anywhere, and would be placed on a side too
      // small for it. It is placed once it is drawn, as its size changes.
      if (size.wide === 0 && size.tall === 0) return;
      const keptOut = latestKeepOut.current?.(button) ?? [];
      // As they open, the page is scrolled where it leaves them too little
      // room (`scrollForRoom`), once: after that, where the researcher
      // scrolls the page is theirs.
      if (!roomMade) {
        roomMade = true;
        const page = scroller ?? button.ownerDocument.scrollingElement;
        const by =
          page === null
            ? 0
            : scrollForRoom(at, size, roomShown, keptOut, direction, {
                back: page.scrollTop,
                on: page.scrollHeight - page.clientHeight - page.scrollTop,
              });
        if (page !== null && by !== 0) {
          page.scrollTop += by;
          measure();
          return;
        }
      }
      const { side, offset, room, scrolls } =
        moved || standing === undefined
          ? settingsPlacement(at, size, roomShown, keptOut, direction)
          : settingsKeptOn(
              standing,
              at,
              size,
              roomShown,
              keptOut,
              direction,
              (
                panel.closest('[role="dialog"]') ?? panel
              ).getBoundingClientRect().top,
              standingOffset,
            );
      moved = false;
      standing = side;
      standingOffset = offset;
      const next: SettingsLayout = {
        side: physicalSide(side, direction),
        align: side === 'top' || side === 'bottom' ? 'end' : 'start',
        offset,
        scrolls,
        boundary: boundaryOf(room),
      };
      setLayout((current) => (sameLayout(current, next) ? current : next));
      if (placed === undefined || !sameLayout(placed, next)) {
        placed = next;
        latestOnPlaced.current?.();
      }
    };
    const schedule = () => {
      frame ??= requestAnimationFrame(measure);
    };
    const pageMoved = () => {
      moved = true;
      schedule();
    };
    // Scrolling inside the settings (as a control in them takes focus) is
    // not the page moving under them.
    const scrolled = (event: Event) => {
      const popup = panel.closest('[role="dialog"]') ?? panel;
      if (event.target instanceof Node && popup.contains(event.target)) return;
      pageMoved();
    };
    measure();
    window.addEventListener('scroll', scrolled, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', pageMoved);
    const observers =
      typeof ResizeObserver === 'undefined'
        ? []
        : [new ResizeObserver(schedule), new ResizeObserver(pageMoved)];
    const [settingsObserver, pageObserver] = observers;
    for (const child of panel.children) settingsObserver?.observe(child);
    if (buttonRef.current !== null) pageObserver?.observe(buttonRef.current);
    if (scroller !== undefined) pageObserver?.observe(scroller);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scrolled, { capture: true });
      window.removeEventListener('resize', pageMoved);
      for (const observer of observers) observer.disconnect();
    };
  }, [open, buttonRef, panel, scroller, probeRef, direction]);
  return layout;
}
