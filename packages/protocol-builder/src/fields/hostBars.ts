import type { CSSProperties } from 'react';

import { RICH_TEXT_COVERED_TOP } from '@codaco/fresco-ui/form/fields/RichTextEditor';

/**
 * How much of the top and of the bottom of the page that a stage editor
 * scrolls in its host covers with bars of its own, which a researcher still
 * needs while working in the page (a title, the bar that saves the stage). A
 * host with such bars declares them as these custom properties, as any CSS
 * length, on the element that the page scrolls in or on any element round
 * the editor (`hostBarsStyle`); one that declares none covers nothing.
 */
const COVERED_TOP = '--protocol-builder-covered-top';
const COVERED_BOTTOM = '--protocol-builder-covered-bottom';
/** The top again, for what is placed in the window and not in the page. */
const WINDOW_COVERED_TOP = '--protocol-builder-window-covered-top';

/**
 * The inline style that a host puts on the element that the stage editor's
 * page scrolls in, or on any element round the editor, to say how much of
 * the page its own bars cover at the top and at the bottom: any CSS length,
 * such as a `var()` that the host keeps measured. A pill's popover keeps
 * clear of both (`hostClearanceAt`), and a block's tab sticks below the top
 * one as the page scrolls (`RICH_TEXT_COVERED_TOP`).
 *
 * `windowTop` is for a host with a header that scrolls away above its bar: how
 * far down the window the bar reaches now. It is `top` unless it is given.
 */
export const hostBarsStyle = (
  covered: Readonly<{ top: string; bottom: string; windowTop?: string }>,
): CSSProperties &
  Record<
    | typeof COVERED_TOP
    | typeof COVERED_BOTTOM
    | typeof WINDOW_COVERED_TOP
    | typeof RICH_TEXT_COVERED_TOP,
    string
  > => ({
  [COVERED_TOP]: covered.top,
  [COVERED_BOTTOM]: covered.bottom,
  [WINDOW_COVERED_TOP]: covered.windowTop ?? covered.top,
  [RICH_TEXT_COVERED_TOP]: covered.top,
});

/** How much of the page a host's own bars cover, at the top and bottom. */
type Covered = Readonly<{ top: number; bottom: number }>;

/**
 * The element that the host's bars are read from (`WINDOW_COVERED_TOP`,
 * `COVERED_BOTTOM`), drawn by a popover that stands over the page beside the
 * editor (a pill's popover) where it inherits them: in the editor, outside
 * the popup, which is drawn elsewhere. It is as high as the bars at the top and
 * as wide as those at the bottom are high, since a custom property is read back
 * as the string that it was given, and so that a `ResizeObserver` tells when
 * either changes. `hostClearanceAt` reads it.
 */
export const COVERED_PROBE_PROPS = {
  'aria-hidden': true,
  // Fixed, so that it adds nothing to what scrolls.
  'className': 'pointer-events-none invisible fixed start-0 top-0',
  'style': {
    height: `var(${WINDOW_COVERED_TOP}, 0px)`,
    width: `var(${COVERED_BOTTOM}, 0px)`,
  } satisfies CSSProperties,
} as const;

const pixelsIn = (length: string): number => {
  const pixels = Number.parseFloat(length);
  return Number.isFinite(pixels) ? Math.max(pixels, 0) : 0;
};

/** What the host's bars cover, in pixels, read from the probe. */
export const coveredAt = (probe: HTMLElement | null): Covered => {
  if (probe === null) return { top: 0, bottom: 0 };
  const style = getComputedStyle(probe);
  return {
    top: pixelsIn(style.height),
    bottom: pixelsIn(style.width),
  };
};

// A popover keeps this far clear of the host's bars, which a popup at their
// edge would seem to belong to, and of the window's edges.
const MARGIN = 8;

/**
 * How far a popover opened from a pill in text keeps from each edge of the
 * window, as Base UI's `collisionPadding`: 8 pixels, and past the host's bars
 * at the top and bottom. `probe` is drawn with `COVERED_PROBE_PROPS`.
 */
export const hostClearanceAt = (
  probe: HTMLElement | null,
): Readonly<{ top: number; bottom: number; left: number; right: number }> => {
  const covered = coveredAt(probe);
  return {
    top: covered.top + MARGIN,
    bottom: covered.bottom + MARGIN,
    left: MARGIN,
    right: MARGIN,
  };
};
