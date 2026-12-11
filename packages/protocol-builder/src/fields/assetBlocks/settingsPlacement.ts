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
 * (a player's controls, the corner that resizes a picture) when they cover
 * the rest of it.
 */
export const KEEP_OUT_CLEARANCE = 12;

/**
 * How tall the bar of controls that a browser draws along the bottom of a
 * video is, which the settings never cover.
 */
export const PLAYER_CONTROLS_HEIGHT = 56;

/**
 * What of every media player in the text on `page` a block's settings never
 * cover, whichever block they belong to: the bar of controls along the
 * bottom of each video, and all of each audio player.
 */
export const playerControlsIn = (page: ParentNode): Box[] =>
  Array.from(
    page.querySelectorAll('[data-asset-block] video, [data-asset-block] audio'),
    (player) => {
      const { top, bottom, left, right } = player.getBoundingClientRect();
      return player.tagName === 'VIDEO'
        ? {
            top: Math.max(top, bottom - PLAYER_CONTROLS_HEIGHT),
            bottom,
            left,
            right,
          }
        : { top, bottom, left, right };
    },
  ).filter((part) => part.bottom > part.top && part.right > part.left);

/** The sides of the settings button, in the order they are tried. */
export type SettingsSide = 'bottom' | 'top' | 'end' | 'start';

const SIDES: readonly SettingsSide[] = ['bottom', 'top', 'end', 'start'];

/**
 * Which side of the settings button the settings stand on, how far from the
 * button, and the part of the window they keep inside. `scrolls` where they
 * fit on no side and are cut short, to be scrolled within.
 *
 * `offset` is `SETTINGS_OFFSET`, except under a button that stands on a part
 * of what the settings never cover (an audio player under its block's tab):
 * there it takes them past that part, to stand under it.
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
  keepOut: readonly Box[],
  left: number,
  right: number,
): readonly Box[] =>
  keepOut.filter(
    (part) =>
      part.left < right + SETTINGS_OFFSET &&
      part.right > left - SETTINGS_OFFSET,
  );

/**
 * Where the top of settings under `button` comes, across `parts`:
 * `SETTINGS_OFFSET` under the button, or, where that is on one of `parts`
 * (an audio player under its block's tab), as far under that part, and past
 * each part that then
 * follows. The settings then stand under what they never cover, with their
 * arrow pointing up at the button.
 */
const topBelow = (button: Box, parts: readonly Box[]): number => {
  let top = button.bottom + SETTINGS_OFFSET;
  for (;;) {
    const on = parts.filter(
      (part) =>
        part.top - SETTINGS_OFFSET < top && part.bottom + SETTINGS_OFFSET > top,
    );
    if (on.length === 0) return top;
    top = Math.max(...on.map((part) => part.bottom)) + SETTINGS_OFFSET;
  }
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
 * up with its end and moved along the line to stay inside `room` (under it,
 * past a part of `keepOut` that the button stands on, `topBelow`); beside it
 * lined up with its top and moved up or down to stay inside `room`. Null
 * where they do not fit there.
 */
const standingOn = (
  side: SettingsSide,
  button: Box,
  { wide, tall }: Readonly<{ wide: number; tall: number }>,
  room: Box,
  keepOut: readonly Box[],
  direction: 'ltr' | 'rtl',
): Readonly<{ box: Box; offset: number }> | null => {
  if (side === 'bottom' || side === 'top') {
    if (wide > room.right - room.left) return null;
    const left = leftUnder(button, wide, room, direction);
    const top =
      side === 'bottom'
        ? topBelow(button, partsAcross(keepOut, left, left + wide))
        : button.top - SETTINGS_OFFSET - tall;
    if (top < room.top || top + tall > room.bottom) return null;
    return {
      box: { top, bottom: top + tall, left, right: left + wide },
      offset: side === 'bottom' ? top - button.bottom : SETTINGS_OFFSET,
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
 * `keepOut` that they would reach. Under the button they start past a part it
 * stands on (`topBelow`); over it, they stop `KEEP_OUT_CLEARANCE` short of a
 * part above it; beside it, they start at `from` (the top of the room where
 * they are first placed, where they stand once they are open), or past a
 * part above the button's middle.
 */
const roomCutOn = (
  side: SettingsSide,
  button: Box,
  wide: number,
  room: Box,
  keepOut: readonly Box[],
  direction: 'ltr' | 'rtl',
  from = room.top,
): Readonly<{ room: Box; offset: number }> => {
  if (side === 'bottom' || side === 'top') {
    const across = Math.min(wide, room.right - room.left);
    const left = leftUnder(button, across, room, direction);
    const parts = partsAcross(keepOut, left, left + across);
    if (side === 'top') {
      const edge = button.top - SETTINGS_OFFSET;
      const top = Math.max(
        room.top,
        ...parts
          .filter((part) => part.top < edge)
          .map((part) => part.bottom + KEEP_OUT_CLEARANCE),
      );
      return { room: { ...room, top }, offset: SETTINGS_OFFSET };
    }
    const top = topBelow(button, parts);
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
 * cover any of `keepOut` (a player's controls, the corner that resizes a
 * picture, the drawn input control that a field's input control popup
 * configures). Below a button that stands on a part
 * of `keepOut`, they stand under that part (`topBelow`).
 *
 * Where no side has room, they are cut short and scroll within, on whichever
 * side gives them the most height: they stop `KEEP_OUT_CLEARANCE` short of
 * whatever of `keepOut` is in their way, and beside the button they may move
 * up to the top of the room, as long as their arrow still reaches it. On a
 * tie, the first side in the order above is used.
 *
 * `room` is the part of the window they may stand in, `settings` how wide
 * and how tall the whole of them is, and `direction` that of the block's
 * text, whose end the button stands at.
 */
export const settingsPlacement = (
  button: Box,
  settings: Readonly<{ wide: number; tall: number }>,
  room: Box,
  keepOut: readonly Box[] = [],
  direction: 'ltr' | 'rtl' = 'ltr',
): SettingsPlacement => {
  for (const side of SIDES) {
    const standing = standingOn(
      side,
      button,
      settings,
      room,
      keepOut,
      direction,
    );
    if (
      standing !== null &&
      !keepOut.some((part) => comesNear(standing.box, part))
    ) {
      // Beside the button, the room starts where they do, so that the
      // popover, which moves them along the button's side to keep them in
      // the room, keeps their top there as they grow (`settingsKeptOn`).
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
  // Below the button always has a height, even where it has none to give.
  const below = roomCutOn(
    'bottom',
    button,
    settings.wide,
    room,
    keepOut,
    direction,
  );
  let best: SettingsPlacement = { side: 'bottom', ...below, scrolls: true };
  let bestTall = heightCutTo('bottom', button, below.room, below.offset);
  for (const side of SIDES) {
    if (side === 'bottom') continue;
    // Beside the button, only where they fit across.
    if (side === 'end' || side === 'start') {
      const left = leftBeside(side, button, settings.wide, direction);
      if (left < room.left || left + settings.wide > room.right) continue;
    }
    const cut = roomCutOn(
      side,
      button,
      settings.wide,
      room,
      keepOut,
      direction,
    );
    // Beside the button, as far up and down as their arrow still points at
    // it from.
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
 * short instead of moving them up.
 */
export const settingsKeptOn = (
  side: SettingsSide,
  button: Box,
  settings: Readonly<{ wide: number; tall: number }>,
  room: Box,
  keepOut: readonly Box[] = [],
  direction: 'ltr' | 'rtl' = 'ltr',
  standingTop?: number,
): SettingsPlacement => {
  const cut = roomCutOn(
    side,
    button,
    settings.wide,
    room,
    keepOut,
    direction,
    standingTop ??
      linedUpWith(button.top, (button.top + button.bottom) / 2, -1),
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
  keepOut?: (button: HTMLElement) => readonly Box[];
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
 * (`settingsPlacement`) as they open, and again as the page scrolls or the
 * window changes size; kept on the side they stand on while they change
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
    let moved = true;
    // Where they were last placed, since they opened.
    let placed: SettingsLayout | undefined;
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
            );
      moved = false;
      standing = side;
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
