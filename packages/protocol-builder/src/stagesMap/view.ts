import { clamp } from 'es-toolkit';
import type { MotionValue } from 'motion/react';

import type { MapDrawing } from './layout.ts';

export type MapSize = Readonly<{ width: number; height: number }>;

/** Where the drawing is on the screen: its top left corner and its scale. */
export type MapView = Readonly<{ x: number; y: number; scale: number }>;

export type Box = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

/** Where the drawing is on the screen, and how it is moved there. */
export type MapViewport = Readonly<{
  scale: MotionValue<number>;
  /** Moves the drawing only as far as needed to show a part of it, with this
   * much room above and below. */
  show: (box: Box, room?: number) => void;
  /** From a place in the window to the place in the drawing. */
  toDrawing: (
    clientX: number,
    clientY: number,
  ) => Readonly<{ x: number; y: number }>;
  panBy: (dx: number, dy: number) => void;
  /** The part of the window that the drawing is seen in. */
  bounds: () => Readonly<{
    left: number;
    top: number;
    right: number;
    bottom: number;
  }> | null;
  /** Whether the cards have their far view, with larger names. */
  isFar: () => boolean;
}>;

/** Space at each side of the map, in pixels on the screen. */
export type MapMargin = Readonly<{
  top: number;
  right: number;
  bottom: number;
  left: number;
}>;

const EDGE: MapMargin = { top: 12, right: 16, bottom: 12, left: 16 };

/** The smallest letters of a card are 13 pixels high, and nothing smaller than
 * 12 pixels is easy to read. */
const READABLE_SCALE = 12 / 13;

/** An item counts as seen when at least this much of it is in view. */
const SEEN = 80;

/** The scale at which the whole drawing fits, which may be above 1. */
export const wholeScale = (drawing: MapDrawing, size: MapSize) =>
  Math.min(
    (size.width - EDGE.left - EDGE.right) / drawing.width,
    (size.height - EDGE.top - EDGE.bottom) / drawing.height,
  );

export const wholeView = (drawing: MapDrawing, size: MapSize): MapView => {
  const scale = Math.min(wholeScale(drawing, size), 1);
  return {
    x: (size.width - drawing.width * scale) / 2,
    y: (size.height - drawing.height * scale) / 2,
    scale,
  };
};

const extentOf = (boxes: readonly Box[], scale: number) => ({
  from: Math.min(...boxes.map(({ x }) => x)) * scale,
  to: Math.max(...boxes.map(({ x, width }) => x + width)) * scale,
});

/**
 * The view that the map opens with: all of it when that is readable, or else a
 * readable part, from the start of the interview or around one item. The
 * default path is in the middle unless that would hide a branch that has room.
 */
export const openingView = (
  drawing: MapDrawing,
  size: MapSize,
  itemId?: string,
): MapView => {
  if (wholeScale(drawing, size) >= READABLE_SCALE) {
    return wholeView(drawing, size);
  }
  const width = size.width - EDGE.left - EDGE.right;
  const height = size.height - EDGE.top - EDGE.bottom;
  const scale = clamp(width / drawing.width, READABLE_SCALE, 1);

  const item = drawing.nodes.find(({ id }) => id === itemId);
  const top =
    item === undefined
      ? 0
      : clamp(
          height / 2 - (item.y + item.height / 2) * scale,
          Math.min(height - drawing.height * scale, 0),
          0,
        );

  const isSeen = (box: Box) =>
    box.y * scale + top < height - SEEN * scale &&
    (box.y + box.height) * scale + top > 0;
  const across = () => {
    const centre = width / 2 - drawing.path * scale;
    if (drawing.width * scale <= width) {
      return clamp(centre, 0, width - drawing.width * scale);
    }
    const nodes = drawing.nodes.filter(isSeen);
    const main = extentOf(
      nodes.filter(({ path }) => path === drawing.path),
      scale,
    );
    if (!(main.to - main.from <= width)) return centre;
    const labels = drawing.edges.flatMap(({ label }) =>
      label !== undefined && isSeen(label) ? [label] : [],
    );
    const all = extentOf([...nodes, ...labels], scale);
    if (all.to - all.from <= width) {
      return clamp(centre, -all.from, width - all.to);
    }
    return clamp((width - all.from - all.to) / 2, -main.from, width - main.to);
  };
  return { x: EDGE.left + across(), y: EDGE.top + top, scale };
};

const axis = (
  offset: number,
  from: number,
  length: number,
  low: number,
  high: number,
) =>
  length > high - low
    ? low - from
    : clamp(offset, low - from, high - from - length);

/** The smallest move of a view that shows a box, or its start when it is too
 * large. */
export const viewThatShows = (
  view: MapView,
  box: Box,
  size: MapSize,
  margin: MapMargin,
): MapView => {
  const { scale } = view;
  return {
    x: axis(
      view.x,
      box.x * scale,
      box.width * scale,
      margin.left,
      size.width - margin.right,
    ),
    y: axis(
      view.y,
      box.y * scale,
      box.height * scale,
      margin.top,
      size.height - margin.bottom,
    ),
    scale,
  };
};

const middle = (values: readonly number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) / 2)] ?? 0;

/**
 * The view that keeps what a person looks at in its place after the drawing
 * changed. Most items in view move by the same distance, so that distance is
 * taken, and not that of an item that went somewhere else.
 */
export const viewAfterChange = (
  view: MapView,
  before: MapDrawing,
  after: MapDrawing,
  size: MapSize,
): MapView => {
  const { scale } = view;
  const next = new Map(after.nodes.map((node) => [node.id, node]));
  const shifts = before.nodes.flatMap((node) => {
    const now = next.get(node.id);
    const top = view.y + node.y * scale;
    return now === undefined ||
      top > size.height ||
      top + node.height * scale < 0
      ? []
      : [(node.y - now.y) * scale];
  });
  return {
    x: view.x + (before.path - after.path) * scale,
    y: view.y + middle(shifts),
    scale,
  };
};
