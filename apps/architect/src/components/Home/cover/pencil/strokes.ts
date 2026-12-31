/*
 * Lines as a pencil draws them, before they are put on a canvas: plain points,
 * a little unsteady, in the units of the drawing that they are part of.
 */

export type Point = readonly [x: number, y: number];

export type Stroke = {
  points: readonly Point[];
  width: number;
  /** How hard the pencil is pressed, from 0 to 1. */
  press: number;
  /** The name of a color, or a CSS color once the names have been read. */
  color: string;
};

export type Random = () => number;

/** Random numbers from 0 to 1 that are the same for the same seed. */
export const seeded = (seed: number): Random => {
  let state = (seed * 7919 + 13) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

/** A slow, even wave without a visible period, between -1 and 1. */
const wave = (random: Random) => {
  const [a, b, c] = [random() * 7, random() * 7, random() * 7];
  return (at: number) =>
    Math.sin(at * 0.021 + a) * 0.5 +
    Math.sin(at * 0.053 + b) * 0.32 +
    Math.sin(at * 0.127 + c) * 0.18;
};

/** Points along a line as an unsteady hand would follow them. */
export const byHand = (
  points: readonly Point[],
  amount: number,
  random: Random,
): Point[] => {
  const [across, up] = [wave(random), wave(random)];
  let along = 0;
  return points.map(([x, y], index) => {
    const [beforeX, beforeY] = points[index - 1] ?? [x, y];
    along += Math.hypot(x - beforeX, y - beforeY);
    return [x + across(along) * amount, y + up(along) * amount];
  });
};

/**
 * Points along a line. `bend` is how far the middle of the line lies beside the
 * straight way, as a part of its length.
 */
export const line = (
  [ax, ay]: Point,
  [bx, by]: Point,
  step = 6,
  bend = 0,
): Point[] => {
  const [width, height] = [bx - ax, by - ay];
  const count = Math.max(1, Math.round(Math.hypot(width, height) / step));
  return Array.from({ length: count + 1 }, (_, index) => {
    const t = index / count;
    const aside = 4 * t * (1 - t) * bend;
    return [ax + width * t - height * aside, ay + height * t + width * aside];
  });
};

/** Points along a circle, or a part of one. Angles are in radians. */
export const arc = (
  [x, y]: Point,
  r: number,
  from: number,
  turn: number,
  step = 6,
): Point[] => {
  const count = Math.max(8, Math.round((Math.abs(turn) * r) / step));
  return Array.from({ length: count + 1 }, (_, index) => {
    const angle = from + (turn * index) / count;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
  });
};
