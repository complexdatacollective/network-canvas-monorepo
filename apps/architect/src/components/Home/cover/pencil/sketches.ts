import {
  type ArrangementName,
  ARRANGEMENTS,
  type Way,
  waysThrough,
} from './arrangements';
import type { PencilColor } from './ink';
import {
  arc,
  byHand,
  line,
  type Point,
  type Random,
  type Stroke,
} from './strokes';

/*
 * The small networks that a pencil draws on the empty parts of the first page.
 * No two that follow each other are alike: the arrangement, the size, the shape
 * and the filling of the nodes, the kind of line, the colors and the pace are
 * chosen separately.
 */

type NodeShape = 'circle' | 'square' | 'diamond' | 'triangle';
type Filling = 'scribble' | 'hatch' | 'dot' | 'none';
type LineKind = 'straight' | 'curved' | 'dashed' | 'double' | 'arrow';

export type Style = {
  arrangement: ArrangementName;
  /** The length of a unit of the arrangement, in squares of the paper. */
  spread: number;
  /** The radius of a node, in pixels. */
  nodeSize: number;
  /** The second shape is that of about every third node. */
  shapes: readonly [NodeShape, NodeShape];
  filling: Filling;
  lineKind: LineKind;
  /** The width of the lines, in pixels. */
  width: number;
  colors: readonly [PencilColor, PencilColor];
  /** Whether a loop is drawn around the whole group in the end. */
  hasLoop: boolean;
  /** Pixels in a second. */
  speed: number;
};

/** Where a drawing is, in the pixels of the page. */
export type Box = { x: number; y: number; width: number; height: number };

/** A stroke and when it is drawn, in seconds after the start of its drawing. */
type Mark = Stroke & { start: number; duration: number };

export type Sketch = {
  box: Box;
  marks: readonly Mark[];
  /** Where the point of the pencil goes, one way after another. */
  moves: readonly {
    points: readonly Point[];
    start: number;
    duration: number;
  }[];
  tips: readonly Stroke[];
  /** When the drawing is complete. */
  ends: number;
};

type Choice<Value> = (random: Random) => Value;

/**
 * Takes one of the values at random: all of them before one comes back, and
 * never the same one twice in a row.
 */
const fromBag = <Value>(values: readonly Value[]): Choice<Value> => {
  let bag: Value[] = [];
  let last: Value | undefined;
  return (random) => {
    if (bag.every((value) => value === last)) bag = [...values];
    const fresh = bag.filter((value) => value !== last);
    const value = fresh[Math.floor(random() * fresh.length)] ?? values[0];
    if (value === undefined) throw new Error('There is nothing to choose from');
    bag.splice(bag.indexOf(value), 1);
    last = value;
    return value;
  };
};

const NAMES: readonly ArrangementName[] = [
  'pair',
  'triangle',
  'chain',
  'star',
  'ring',
  'wheel',
  'clique',
  'bowTie',
  'bridge',
  'tree',
  'ladder',
  'cluster',
];

/** Returns what chooses the look of one drawing after another. */
export const createStyles = (random: Random): (() => Style) => {
  const arrangement = fromBag(NAMES);
  const spread = fromBag([0.9, 1.2, 1.6, 2, 2.6]);
  const nodeSize = fromBag([5.5, 7, 9, 11, 14]);
  const shapes = fromBag<Style['shapes']>([
    ['circle', 'circle'],
    ['square', 'square'],
    ['circle', 'square'],
    ['diamond', 'diamond'],
    ['circle', 'triangle'],
    ['triangle', 'triangle'],
    ['circle', 'diamond'],
  ]);
  const filling = fromBag<Filling>(['scribble', 'none', 'hatch', 'dot']);
  const lineKind = fromBag<LineKind>([
    'straight',
    'curved',
    'dashed',
    'straight',
    'double',
    'arrow',
  ]);
  const width = fromBag([1.4, 1.9, 2.6]);
  const colors = fromBag<Style['colors']>([
    ['coral', 'tie'],
    ['green', 'violet'],
    ['tie', 'mustard'],
    ['mustard', 'coral'],
    ['violet', 'green'],
    ['coral', 'coral'],
    ['green', 'mustard'],
    ['tie', 'tie'],
  ]);
  const speed = fromBag([55, 75, 100]);
  const hasLoop = fromBag([true, false, false, false]);
  return () => {
    const name = arrangement(random);
    return {
      arrangement: name,
      spread: spread(random),
      nodeSize: nodeSize(random),
      shapes: shapes(random),
      filling: filling(random),
      lineKind: lineKind(random),
      width: width(random),
      colors: colors(random),
      // A line around two people looks like one more tie.
      hasLoop: hasLoop(random) && name !== 'pair',
      speed: speed(random),
    };
  };
};

const TURN = Math.PI * 2;
/** Seconds: at each person, and to lift the pencil. */
const [STOPS, JUMPS, LOOP] = [0.3, 0.3, 1.4];

/** How far a curved tie goes aside, as a part of its length. */
const BEND = 0.13;

/** The corners of a node, or nothing for a circle. */
const cornersOf = (shape: NodeShape, r: number): Point[] => {
  switch (shape) {
    case 'square':
      return [
        [-r, -r],
        [r, -r],
        [r, r],
        [-r, r],
      ].map(([x = 0, y = 0]) => [x * 0.88, y * 0.88]);
    case 'diamond':
      return [
        [0, -r * 1.2],
        [r * 1.2, 0],
        [0, r * 1.2],
        [-r * 1.2, 0],
      ];
    case 'triangle':
      return [
        [0, -r * 1.25],
        [r * 1.15, r * 0.8],
        [-r * 1.15, r * 0.8],
      ];
    case 'circle':
    default:
      return [];
  }
};

const moved = (points: readonly Point[], [x, y]: Point): Point[] =>
  points.map(([px, py]) => [px + x, py + y]);

const outlineOf = (shape: NodeShape, r: number, random: Random): Point[] => {
  const corners = cornersOf(shape, r);
  // A circle is drawn a little further than once round.
  if (corners.length === 0) return arc([0, 0], r, random() * 6, 6.6, 3);
  return corners.flatMap((corner, at) =>
    line(corner, corners[(at + 1) % corners.length] ?? corner, 3),
  );
};

/** One line that goes to and fro in a circle. */
const scribbled = (r: number, turns: number, random: Random): Point[] => {
  const lean = -0.9 + random() * 0.4;
  return Array.from({ length: turns + 1 }, (_, side) => {
    const across = -1 + (2 * side) / turns;
    const half = Math.sqrt(Math.max(0, 1 - across * across));
    const along = (side % 2 ? 1 : -1) * half * (0.88 + random() * 0.16);
    return [
      (Math.cos(lean) * along - Math.sin(lean) * across) * r,
      (Math.sin(lean) * along + Math.cos(lean) * across) * r,
    ];
  });
};

const fillingOf = (
  filling: Filling,
  shape: NodeShape,
  size: number,
  random: Random,
): Point[] | null => {
  // A circle fits into the other shapes too, if it is smaller.
  const r = shape === 'circle' ? size - 2.5 : size * 0.68;
  switch (filling) {
    case 'dot':
      return scribbled(Math.max(2, size * 0.32), 9, random);
    case 'hatch':
      return scribbled(r, Math.max(5, Math.round(r * 0.7)), random);
    case 'scribble':
      return scribbled(r, Math.max(9, Math.round(r * 1.7)), random);
    case 'none':
    default:
      return null;
  }
};

/** The part of a way that lies between its two nodes. */
const trimmed = (points: Point[], gap: number) => {
  const [first, last] = [points[0], points.at(-1)];
  if (!first || !last) return points;
  return points.filter(
    ([x, y]) =>
      Math.hypot(x - first[0], y - first[1]) >= gap &&
      Math.hypot(x - last[0], y - last[1]) >= gap,
  );
};

/** The strokes of one tie, all of which follow the pencil at the same time. */
const tieStrokes = (
  points: Point[],
  { lineKind, width }: Style,
): { points: Point[]; width: number; from: number; to: number }[] => {
  const whole = { points, width, from: 0, to: 1 };
  if (lineKind === 'dashed') {
    const dash = 5;
    const count = Math.max(1, Math.ceil(points.length / dash));
    return Array.from({ length: count }, (_, at) => ({
      points: points.slice(at * dash, at * dash + 4),
      width,
      from: at / count,
      to: (at + 0.8) / count,
    })).filter((part) => part.points.length > 1);
  }
  const [first, last] = [points[0], points.at(-1)];
  if (!first || !last) return [];
  const angle = Math.atan2(last[1] - first[1], last[0] - first[0]);
  if (lineKind === 'double') {
    return [-1.9, 1.9].map((side) => ({
      ...whole,
      width: width * 0.75,
      points: moved(points, [-Math.sin(angle) * side, Math.cos(angle) * side]),
    }));
  }
  if (lineKind === 'arrow') {
    return [
      whole,
      ...[-0.5, 0.5].map((side) => ({
        points: line(
          last,
          [
            last[0] - Math.cos(angle + side) * 8,
            last[1] - Math.sin(angle + side) * 8,
          ],
          2.5,
        ),
        width,
        from: 0.85,
        to: 1,
      })),
    ];
  }
  return [whole];
};

/** Finds the place of a box in the room that there is, or none. */
export type FindPlace = (
  size: Readonly<{ width: number; height: number }>,
  /**
   * How far inside the box the drawing starts, if it has to start at a crossing
   * of the graph paper.
   */
  inset: number | null,
) => Point | null;

/**
 * Plans one drawing, or returns null if there is no room for it. `square` is
 * the size of a square of the graph paper, in pixels.
 */
export const planSketch = (
  style: Style,
  square: number,
  findPlace: FindPlace,
  random: Random,
): Sketch | null => {
  const { nodeSize, colors, speed, width } = style;
  const { nodes, ties, isOnGrid } = ARRANGEMENTS[style.arrangement](random);
  const quarter = Math.floor(random() * 4) * (Math.PI / 2);
  const angle = isOnGrid ? quarter : random() * TURN;
  const isFlipped = random() < 0.5;
  // Nodes that are large must not touch each other.
  const unit = Math.max(style.spread * square, nodeSize * 1.9);
  const turned = nodes.map(([x, y]): Point => {
    const u = (isFlipped ? -x : x) * unit;
    const v = y * unit;
    return [
      Math.cos(angle) * u - Math.sin(angle) * v,
      Math.sin(angle) * u + Math.cos(angle) * v,
    ];
  });
  const [xs, ys] = [turned.map(([x]) => x), turned.map(([, y]) => y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [across, down] = [Math.max(...xs) - left, Math.max(...ys) - top];
  // A curved tie reaches beside its nodes, and a loop goes around them.
  const loopGap = nodeSize + 14;
  const margin = style.hasLoop
    ? loopGap + Math.max(across, down) * 0.22
    : nodeSize * 1.3 +
      8 +
      (style.lineKind === 'curved' ? Math.max(across, down) * BEND : 0);
  const size = { width: across + margin * 2, height: down + margin * 2 };
  const place = findPlace(size, isOnGrid ? margin : null);
  if (!place) return null;
  const at = turned.map(([x, y]): Point => [
    place[0] + margin + x - left,
    place[1] + margin + y - top,
  ]);

  const marks: Mark[] = [];
  const moves: Sketch['moves'][number][] = [];
  const reached = new Set<number>();
  let clock = 0;
  const visit = (node: number) => {
    const center = at[node];
    if (!center || reached.has(node)) return;
    reached.add(node);
    const shape = style.shapes[node % 3 === 2 ? 1 : 0];
    const color = colors[node === 0 || node % 3 === 2 ? 1 : 0];
    for (const pass of [0, 1]) {
      marks.push({
        points: moved(
          byHand(
            outlineOf(shape, nodeSize + pass * 0.4, random),
            0.6 + pass * 0.3,
            random,
          ),
          center,
        ),
        width: pass ? 1.2 : Math.max(1.6, width * 0.9),
        press: pass ? 0.55 : 1,
        color,
        start: clock + pass * 0.1,
        duration: 0.35,
      });
    }
    const inside = fillingOf(style.filling, shape, nodeSize, random);
    if (inside) {
      marks.push({
        points: moved(inside, center),
        width: style.filling === 'hatch' ? 1.3 : 2.4,
        press: 0.95,
        color,
        start: clock + 0.2,
        duration: 0.35,
      });
    }
    clock += STOPS;
  };
  const follow = ({ from, to, isJump }: Way) => {
    const [a, b] = [at[from], at[to]];
    if (!a || !b) return;
    const bend =
      style.lineKind === 'curved' && !isJump ? (from < to ? BEND : -BEND) : 0;
    const way = line(a, b, 3, bend);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const duration = isJump ? JUMPS : length / speed;
    moves.push({ points: way, start: clock, duration });
    if (!isJump) {
      const seen = trimmed(way, nodeSize * 1.2 + 2);
      for (const part of tieStrokes(seen, style)) {
        for (const pass of style.lineKind === 'double' ? [0] : [0, 1]) {
          marks.push({
            points: byHand(part.points, 0.8 + pass * 0.4, random),
            width: pass ? part.width * 0.62 : part.width,
            press: pass ? 0.55 : 1,
            color: colors[0],
            start: clock + duration * part.from,
            duration: duration * (part.to - part.from),
          });
        }
      }
    }
    clock += duration;
  };

  const ways = waysThrough({ nodes, ties });
  visit(ways[0]?.from ?? 0);
  for (const way of ways) {
    follow(way);
    visit(way.to);
  }
  if (style.hasLoop) {
    const middle: Point = [
      place[0] + size.width / 2,
      place[1] + size.height / 2,
    ];
    const [rx, ry] = [size.width / 2 - 6, size.height / 2 - 6];
    const loop = byHand(
      arc([0, 0], 1, random() * 6, 6.7, 0.06).map(([x, y]): Point => [
        middle[0] + x * rx,
        middle[1] + y * ry,
      ]),
      2,
      random,
    );
    moves.push({ points: loop, start: clock, duration: LOOP });
    marks.push({
      points: loop,
      width: 1.3,
      press: 0.7,
      color: 'graphite',
      start: clock,
      duration: LOOP,
    });
    clock += LOOP;
  }
  return {
    box: { x: place[0], y: place[1], ...size },
    marks,
    moves,
    tips: [0, 1, 2].map(() => ({
      points: scribbled(Math.min(5, 2 + width), 9, random),
      width: 2.2,
      press: 0.95,
      color: colors[0],
    })),
    ends: clock + 0.35,
  };
};
