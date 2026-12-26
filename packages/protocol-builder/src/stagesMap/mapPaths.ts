import {
  type Direction,
  nearestInDirection,
  type Point,
} from '@codaco/fresco-ui/canvas/spatialNavigation';

import type { MapDrawing } from './layout.ts';
import { addKey } from './mapElements.ts';
import type { InsertSpot } from './spots.ts';

type Points = ReadonlyMap<string, Point>;

/** What comes directly after and directly before each item and each button that
 * adds a stage. */
export type MapPaths = Readonly<{
  after: ReadonlyMap<string, readonly string[]>;
  before: ReadonlyMap<string, readonly string[]>;
}>;

/** The id that the lines to the end of a group have as their target. */
const endOf = (group: string) => `${group}:end`;

/** A group is not a stop on a path: the path goes on to its first item, and
 * from its last items to what follows the group. */
export const mapPaths = (
  { nodes, edges }: MapDrawing,
  spots: readonly Pick<InsertSpot, 'edgeId'>[],
): MapPaths => {
  const groups = new Set(
    nodes.flatMap(({ id, item }) => (item.kind === 'group' ? [id] : [])),
  );
  const withButton = new Set(spots.map(({ edgeId }) => edgeId));
  const groupThatEnds = new Map(
    Array.from(groups, (group) => [endOf(group), group]),
  );
  const stopAt = (id: string | undefined): string | undefined => {
    if (id === undefined) return undefined;
    if (groups.has(id)) {
      return stopAt(nodes.find((node) => node.groups.at(-1) === id)?.id);
    }
    const ended = groupThatEnds.get(id);
    return ended === undefined
      ? id
      : stopAt(edges.find(({ from }) => from === ended)?.to);
  };

  const after = new Map<string, string[]>();
  const before = new Map<string, string[]>();
  const connect = (from: string, to: string) => {
    after.set(from, [...(after.get(from) ?? []), to]);
    before.set(to, [...(before.get(to) ?? []), from]);
  };
  for (const { id, from, to } of edges) {
    const stop = stopAt(to);
    const start = from !== undefined && !groups.has(from) ? from : undefined;
    if (!withButton.has(id)) {
      if (start !== undefined && stop !== undefined) connect(start, stop);
      continue;
    }
    if (start !== undefined) connect(start, addKey(id));
    if (stop !== undefined) connect(addKey(id), stop);
  }
  return { after, before };
};

const isInDirection = (from: Point, to: Point, direction: Direction) => {
  switch (direction) {
    case 'up':
      return to.y < from.y - 1;
    case 'down':
      return to.y > from.y + 1;
    case 'left':
      return to.x < from.x - 1;
    case 'right':
    default:
      return to.x > from.x + 1;
  }
};

/** The nearest point in a direction. Where nothing is straight ahead, it is
 * the nearest point on that side. */
export const neighbour = (
  from: Point,
  points: Points,
  direction: Direction,
): string | undefined => {
  const straight = nearestInDirection(from, points, direction);
  if (straight !== undefined) return straight;
  const distance = ({ x, y }: Point) => Math.hypot(x - from.x, y - from.y);
  const [nearest] = Array.from(points)
    .filter(([, point]) => isInDirection(from, point, direction))
    .toSorted(([, a], [, b]) => distance(a) - distance(b));
  return nearest?.[0];
};

/**
 * Where an arrow key leads from an item. Up and down follow the lines, and stay
 * on the same path where they can. Left and right enter the paths that leave a
 * decision point on that side. Where no line leads that way, the key goes to
 * the nearest item.
 */
export const stopInDirection = (
  key: string,
  direction: Direction,
  points: Points,
  { after, before }: MapPaths,
): string | undefined => {
  const from = points.get(key);
  if (from === undefined) return undefined;
  const linked = (direction === 'up' ? before : after).get(key) ?? [];
  const [next] = linked
    .flatMap((id) => {
      const to = points.get(id);
      return to !== undefined && isInDirection(from, to, direction)
        ? [
            {
              id,
              aside: Math.abs(to.x - from.x),
              ahead: Math.abs(to.y - from.y),
            },
          ]
        : [];
    })
    .toSorted((a, b) => a.aside - b.aside || a.ahead - b.ahead);
  return next?.id ?? neighbour(from, points, direction);
};
