import { describe, expect, it } from 'vitest';

import {
  type ArrangementName,
  ARRANGEMENTS,
  waysThrough,
} from '../arrangements';
import { findIn, type Taken } from '../room';
import { type Box, createStyles, planSketch, type Style } from '../sketches';
import { seeded } from '../strokes';

const NAMES = Object.keys(ARRANGEMENTS) as ArrangementName[];
const SEEDS = Array.from({ length: 25 }, (_, seed) => seed);

describe.each(NAMES)('the network “%s”', (name) => {
  const networks = SEEDS.map((seed) => ARRANGEMENTS[name](seeded(seed)));

  it('leaves nobody out, and joins nobody to themselves', () => {
    for (const { nodes, ties } of networks) {
      const reached = new Set([0]);
      for (let before = 0; before < reached.size;) {
        before = reached.size;
        for (const [a, b] of ties) {
          if (reached.has(a) || reached.has(b)) reached.add(a).add(b);
        }
      }
      expect(reached.size).toBe(nodes.length);
      expect(ties.every(([a, b]) => a !== b)).toBe(true);
    }
  });

  it('is drawn with every tie once, by a pencil that is never in two places', () => {
    for (const network of networks) {
      const ways = waysThrough(network);
      const key = (a: number, b: number) =>
        [a, b].toSorted((x, y) => x - y).join('-');
      expect(
        ways
          .filter(({ isJump }) => !isJump)
          .map(({ from, to }) => key(from, to))
          .toSorted(),
      ).toEqual(network.ties.map(([a, b]) => key(a, b)).toSorted());
      ways.slice(1).forEach(({ from }, index) => {
        expect(from).toBe(ways[index]?.to);
      });
    }
  });
});

describe('the look of the drawings', () => {
  const looks = (count: number) => {
    const next = createStyles(seeded(3));
    return Array.from({ length: count }, next);
  };

  it('has every arrangement before one comes back', () => {
    const names = looks(NAMES.length).map(({ arrangement }) => arrangement);
    expect(names.toSorted()).toEqual(NAMES.toSorted());
  });

  it('is different each time in the arrangement, the size and the nodes', () => {
    const styles = looks(200);
    const parts: ((style: Style) => string | number)[] = [
      ({ arrangement }: Style) => arrangement,
      ({ spread }: Style) => spread,
      ({ nodeSize }: Style) => nodeSize,
      ({ shapes }: Style) => shapes.join(),
      ({ filling }: Style) => filling,
      ({ lineKind }: Style) => lineKind,
      ({ colors }: Style) => colors.join(),
    ];
    for (const part of parts) {
      const values = styles.map(part);
      values.slice(1).forEach((value, index) => {
        expect(value).not.toBe(values[index]);
      });
    }
  });
});

describe('the line around a whole group', () => {
  it('is there only now and then, and never around two people', () => {
    const next = createStyles(seeded(5));
    const styles = Array.from({ length: 400 }, next);
    const looped = styles.filter(({ hasLoop }) => hasLoop);
    expect(looped.length).toBeGreaterThan(40);
    expect(looped.length).toBeLessThan(120);
    expect(looped.every(({ arrangement }) => arrangement !== 'pair')).toBe(
      true,
    );
  });
});

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

describe('a drawing', () => {
  const taken: Taken = {
    width: 900,
    height: 600,
    boxes: [
      { x: 0, y: 0, width: 900, height: 80 },
      { x: 60, y: 200, width: 400, height: 250 },
    ],
    circle: { x: 780, y: 500, r: 260 },
  };

  it.each(SEEDS)('stays in the free space, and in its own box: %i', (seed) => {
    const random = seeded(seed);
    const next = createStyles(random);
    const findPlace = findIn(taken, { square: 24, x: 0, y: 40 }, random);
    let count = 0;
    for (let index = 0; index < 24; index += 1) {
      const sketch = planSketch(next(), 24, findPlace, random);
      if (!sketch) continue;
      count += 1;
      const { box, marks, moves, ends } = sketch;
      expect(taken.boxes.some((other) => overlap(box, other))).toBe(false);
      const [nearX, nearY] = [
        Math.min(box.x + box.width, Math.max(box.x, 780)),
        Math.min(box.y + box.height, Math.max(box.y, 500)),
      ];
      expect(Math.hypot(nearX - 780, nearY - 500)).toBeGreaterThanOrEqual(260);
      for (const [x, y] of [...marks, ...moves].flatMap(
        ({ points }) => points,
      )) {
        expect(x).toBeGreaterThanOrEqual(box.x);
        expect(y).toBeGreaterThanOrEqual(box.y);
        expect(x).toBeLessThanOrEqual(box.x + box.width);
        expect(y).toBeLessThanOrEqual(box.y + box.height);
      }
      for (const { start, duration } of marks) {
        expect(start + duration).toBeLessThanOrEqual(ends + 0.2);
      }
    }
    expect(count).toBeGreaterThan(3);
  });

  it('is left out where there is no room', () => {
    const random = seeded(1);
    const full = {
      ...taken,
      boxes: [{ x: 0, y: 0, width: 900, height: 600 }],
    };
    expect(
      planSketch(
        createStyles(random)(),
        24,
        findIn(full, { square: 24, x: 0, y: 0 }, random),
        random,
      ),
    ).toBeNull();
  });
});
