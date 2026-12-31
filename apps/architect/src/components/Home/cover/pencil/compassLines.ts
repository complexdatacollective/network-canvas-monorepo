import { CENTER, type Level, LEVELS, RADII, type Shape } from './compassShapes';
import type { PencilColor } from './ink';
import { arc, byHand, type Point, type Random, type Stroke } from './strokes';

/** A stroke, and when it is drawn, in seconds. */
export type TimedStroke = Stroke & { start: number; duration: number };

type Outlines = {
  /** Points along the outline of a shape. */
  outlineOf: (shape: Shape, random: Random) => Point[];
  /** Whether a point lies on a shape. */
  isOn: (shape: Shape, point: Point) => boolean;
};

const TURN = Math.PI * 2;

const isCircle = (name: string): name is keyof typeof RADII => name in RADII;

/** The strokes of one level of the picture, in the order of their start. */
export const linesOf = (
  level: Level,
  { outlineOf, isOn }: Outlines,
  random: Random,
): TimedStroke[] => {
  const { name, shapes } = level;
  const index = LEVELS.indexOf(level);
  const strokes: TimedStroke[] = [];
  const add = (
    points: readonly Point[],
    unsteady: number,
    stroke: {
      start: number;
      duration: number;
      color: PencilColor;
      width: number;
      press: number;
    },
  ) => strokes.push({ ...stroke, points: byHand(points, unsteady, random) });

  // Each line is a firm one, and a lighter one over it.
  if (isCircle(name)) {
    for (const pass of [0, 1]) {
      const from = -2 + random();
      add(arc(CENTER, RADII[name] + pass * 0.5, from, TURN + 0.12, 7), 0.6, {
        start: index * 0.16 + pass * 0.12,
        duration: 0.85,
        color: 'circle',
        width: pass ? 1.1 : 1.7,
        press: pass ? 0.45 : 0.95,
      });
    }
  } else if (name === 'ring') {
    // The line that the compasses draw is the heaviest one.
    for (const pass of [0, 1, 2, 3]) {
      const from = (-74 * Math.PI) / 180 - random() * 0.02;
      const turn = 4.32 + random() * 0.02;
      add(arc(CENTER, 176.4 + pass * 1.1, from, turn), 0.5, {
        start: 0.5 + pass * 0.12,
        duration: 0.9,
        color: 'mustard',
        width: 2.4,
        press: 0.9,
      });
    }
  }

  const begin = 0.25 + (index - 3) * 0.16;
  shapes.forEach((shape, place) => {
    const isFaint = shape.color === 'light';
    // What a later piece lies on is left out.
    const covers = shapes
      .slice(place + 1)
      .filter(({ color }) => color !== 'light');
    for (const pass of [0, 1]) {
      const runs: Point[][] = [[]];
      for (const point of outlineOf(shape, random)) {
        if (!covers.some((cover) => isOn(cover, point))) {
          runs.at(-1)?.push(point);
        } else if (runs.at(-1)?.length) runs.push([]);
      }
      for (const run of runs) {
        if (run.length < 2) continue;
        add(run, 0.4 + pass * 0.3, {
          start: begin + place * 0.06 + pass * 0.15,
          duration: 0.55,
          color: shape.color,
          width: isFaint ? 1.1 : pass ? 1.2 : 1.9,
          press: (isFaint ? 0.6 : 1) * (pass ? 0.5 : 1),
        });
      }
    }
    // A person is a token with a rim.
    if (name === 'people' && shape.circle) {
      const [x, y, r] = shape.circle;
      add(arc([x, y], r - 5, random() * 6, TURN + 0.2, 4), 0.35, {
        start: begin + 0.4 + place * 0.06,
        duration: 0.4,
        color: shape.color,
        width: 1.2,
        press: 0.8,
      });
    }
  });
  return strokes.toSorted((a, b) => a.start - b.start);
};

/** When a level hides what lies behind it: as its outlines are drawn. */
export const coversAt = (level: Level) =>
  0.4 + (LEVELS.indexOf(level) - 3) * 0.13;
