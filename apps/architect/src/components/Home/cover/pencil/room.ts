import { CENTER, RADII, SPACE } from './compassShapes';
import type { Box, FindPlace } from './sketches';
import type { Random } from './strokes';

/** What a drawing keeps away from: words, and everything that can be used. */
const TAKEN = 'header, h1, p, a, button, [role="toolbar"]';
/** The empty space at the foot of the header, which a drawing may use. */
const HEADER_FOOT = 26;
/** Pixels between a drawing and those, and between two drawings. */
const CLEAR = 6;
/** Pixels between a drawing and the outermost circle of the compasses. */
const AROUND_PICTURE = 16;
/** Pixels between the places that are looked at. */
const STEP = 10;

/** What is on a sheet, in its own pixels. */
export type Taken = {
  width: number;
  height: number;
  boxes: readonly Box[];
  circle: { x: number; y: number; r: number } | null;
};

/** Looks at what is on the page now. */
export const lookAt = (
  sheet: HTMLElement,
  picture: HTMLElement | null,
): Taken => {
  const own = sheet.getBoundingClientRect();
  const isMirrored = getComputedStyle(sheet).direction === 'rtl';
  // Its place in the layout, which it may not have reached yet.
  const across =
    picture &&
    picture.offsetLeft + (picture.offsetWidth * CENTER[0]) / SPACE.width;
  return {
    width: own.width,
    height: own.height,
    boxes: Array.from(document.querySelectorAll(TAKEN), (element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      const foot = element.matches('header') ? HEADER_FOOT : 0;
      return { x: x - own.x, y: y - own.y, width, height: height - foot };
    }).filter(({ width, height }) => width > 0 && height > 0),
    circle:
      picture && across !== null
        ? {
            x: isMirrored ? own.width - across : across,
            y:
              picture.offsetTop +
              (picture.offsetHeight * CENTER[1]) / SPACE.height,
            r:
              (picture.offsetWidth * RADII.outer) / SPACE.width +
              AROUND_PICTURE,
          }
        : null,
  };
};

const isFree = (
  { x, y, width, height }: Box,
  { width: right, height: bottom, boxes, circle }: Taken,
) =>
  x >= 0 &&
  y >= 0 &&
  x + width <= right &&
  y + height <= bottom &&
  boxes.every(
    (box) =>
      x + width + CLEAR <= box.x ||
      x >= box.x + box.width + CLEAR ||
      y + height + CLEAR <= box.y ||
      y >= box.y + box.height + CLEAR,
  ) &&
  (circle === null ||
    Math.hypot(
      Math.max(x - circle.x, 0, circle.x - x - width),
      Math.max(y - circle.y, 0, circle.y - y - height),
    ) >= circle.r);

/**
 * Returns what finds a place for a drawing: one of all the places in which it
 * covers nothing.
 */
export const findIn =
  (
    taken: Taken,
    /** The squares of the paper, and where the sheet lies on it. */
    paper: Readonly<{ square: number; x: number; y: number }>,
    random: Random,
  ): FindPlace =>
  (size, inset) => {
    const { square } = paper;
    const snapped = (at: number, before: number) =>
      inset === null
        ? at
        : Math.round((at + inset + before) / square) * square +
          1 -
          inset -
          before;
    const places: [x: number, y: number][] = [];
    for (let left = 0; left + size.width <= taken.width; left += STEP) {
      for (let top = 0; top + size.height <= taken.height; top += STEP) {
        const [x, y] = [snapped(left, paper.x), snapped(top, paper.y)];
        if (isFree({ x, y, ...size }, taken)) places.push([x, y]);
      }
    }
    return places[Math.floor(random() * places.length)] ?? null;
  };
