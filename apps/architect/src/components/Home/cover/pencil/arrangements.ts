import type { Point, Random } from './strokes';

/** A small network: where its people are, and who knows whom. */
export type Arrangement = {
  nodes: readonly Point[];
  ties: readonly (readonly [from: number, to: number])[];
  /**
   * Whether the nodes lie at crossings of the graph paper. The others are
   * turned by any angle.
   */
  isOnGrid: boolean;
};

const between = (random: Random, low: number, high: number) =>
  low + Math.floor(random() * (high - low + 1));

const around = (count: number, r: number): Point[] =>
  Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  });

const grid = (
  nodes: Point[],
  ties: [from: number, to: number][],
): Arrangement => ({ nodes, ties, isOnGrid: true });

const free = (
  nodes: Point[],
  ties: [from: number, to: number][],
): Arrangement => ({ nodes, ties, isOnGrid: false });

/** Each kind of network, in units of about a square of the graph paper. */
export const ARRANGEMENTS = {
  pair: (random) =>
    grid(
      [
        [0, 0],
        [between(random, 2, 3), 1],
      ],
      [[0, 1]],
    ),
  triangle: () =>
    grid(
      [
        [0, 2],
        [1.5, 0],
        [3, 2],
      ],
      [
        [0, 1],
        [1, 2],
        [2, 0],
      ],
    ),
  /** Everybody in a line knows the next one. */
  chain: (random) => {
    const count = between(random, 3, 6);
    return grid(
      Array.from({ length: count }, (_, at) => [at * 1.5, at % 2 ? 0 : 1.5]),
      Array.from({ length: count - 1 }, (_, at) => [at, at + 1]),
    );
  },
  /** One person who knows all the others. */
  star: (random) => {
    const count = between(random, 4, 7);
    return free(
      [[0, 0], ...around(count, 2.2)],
      Array.from({ length: count }, (_, at) => [0, at + 1]),
    );
  },
  ring: (random) => {
    const count = between(random, 5, 8);
    return free(
      around(count, 1 + count * 0.22),
      Array.from({ length: count }, (_, at) => [at, (at + 1) % count]),
    );
  },
  /** A person in the middle, and a ring of people around them. */
  wheel: (random) => {
    const count = between(random, 5, 6);
    return free(
      [[0, 0], ...around(count, 2.3)],
      Array.from({ length: count }, (_, at): [number, number][] => [
        [0, at + 1],
        [at + 1, ((at + 1) % count) + 1],
      ]).flat(),
    );
  },
  /** Everybody knows everybody. */
  clique: (random) => {
    const count = between(random, 4, 5);
    const nodes = around(count, 2);
    return free(
      nodes,
      nodes.flatMap((_, from) =>
        nodes.flatMap((__, to): [number, number][] =>
          to > from ? [[from, to]] : [],
        ),
      ),
    );
  },
  /** Two groups that one person belongs to. */
  bowTie: () =>
    grid(
      [
        [2, 1],
        [0, 0],
        [0, 2],
        [4, 0],
        [4, 2],
      ],
      [
        [0, 1],
        [1, 2],
        [2, 0],
        [0, 3],
        [3, 4],
        [4, 0],
      ],
    ),
  /** Two groups with one tie between them. */
  bridge: () =>
    grid(
      [
        [0, 0],
        [0, 3],
        [2, 1.5],
        [5, 1.5],
        [7, 0],
        [7, 3],
      ],
      [
        [0, 1],
        [1, 2],
        [2, 0],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 3],
      ],
    ),
  tree: () =>
    grid(
      [
        [3, 0],
        [1, 2],
        [5, 2],
        [0, 4],
        [2, 4],
        [4, 4],
        [6, 4],
      ],
      [
        [0, 1],
        [1, 3],
        [1, 4],
        [0, 2],
        [2, 5],
        [2, 6],
      ],
    ),
  /** Two rows of people who know each other. */
  ladder: (random) => {
    const count = between(random, 3, 4);
    return grid(
      Array.from({ length: count * 2 }, (_, at) => [
        Math.floor(at / 2) * 2,
        (at % 2) * 2,
      ]),
      Array.from({ length: count }, (_, at): [number, number][] => [
        [at * 2, at * 2 + 1],
        ...(at + 1 < count
          ? ([
              [at * 2, at * 2 + 2],
              [at * 2 + 1, at * 2 + 3],
            ] satisfies [number, number][])
          : []),
      ]).flat(),
    );
  },
  /** An irregular group, in which people know those near them. */
  cluster: (random) => {
    const nodes: Point[] = [];
    const count = between(random, 6, 9);
    for (let tries = 0; nodes.length < count && tries < 400; tries += 1) {
      const node: Point = [random() * 6, random() * 4];
      if (
        nodes.every(([x, y]) => Math.hypot(x - node[0], y - node[1]) > 1.45)
      ) {
        nodes.push(node);
      }
    }
    const distance = (a: number, b: number) => {
      const [[ax, ay], [bx, by]] = [nodes[a] ?? [0, 0], nodes[b] ?? [0, 0]];
      return Math.hypot(ax - bx, ay - by);
    };
    const ties: [number, number][] = [];
    // Each one knows the nearest of those before them, so that nobody is left
    // out, and sometimes one more.
    nodes.forEach((_, node) => {
      const nearest = nodes
        .map((__, other) => other)
        .slice(0, node)
        .toSorted((a, b) => distance(node, a) - distance(node, b));
      const known = nearest.slice(0, random() < 0.55 ? 2 : 1);
      ties.push(...known.map((other): [number, number] => [other, node]));
    });
    return free(nodes, ties);
  },
} satisfies Record<string, (random: Random) => Arrangement>;

export type ArrangementName = keyof typeof ARRANGEMENTS;

/** One tie that the pencil follows. `isJump`: it was lifted to get there. */
export type Way = { from: number; to: number; isJump: boolean };

/**
 * The order in which the pencil draws the ties: it goes on from where it is for
 * as long as it can, and then to the nearest person with a tie still to draw.
 */
export const waysThrough = ({
  nodes,
  ties,
}: Pick<Arrangement, 'nodes' | 'ties'>): Way[] => {
  const left = [...ties];
  const ways: Way[] = [];
  let at = left[0]?.[0] ?? 0;
  while (left.length > 0) {
    const [hereX, hereY] = nodes[at] ?? [0, 0];
    const start = left
      .flat()
      .map((node) => {
        const [x, y] = nodes[node] ?? [0, 0];
        return { node, distance: Math.hypot(x - hereX, y - hereY) };
      })
      .reduce((near, next) => (next.distance < near.distance ? next : near));
    if (start.node !== at)
      ways.push({ from: at, to: start.node, isJump: true });
    at = start.node;
    const next = left.findIndex(([a, b]) => a === at || b === at);
    const [tie] = left.splice(next, 1);
    if (!tie) break;
    const to = tie[0] === at ? tie[1] : tie[0];
    ways.push({ from: at, to, isJump: false });
    at = to;
  }
  return ways;
};
