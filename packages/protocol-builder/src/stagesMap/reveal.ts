import { maxBy } from 'es-toolkit';

import { stagger } from '@codaco/fresco-ui/motion';

import type { MapDrawing, MapPoint } from './layout.ts';
import { addKey } from './mapElements.ts';

/** What comes later than this is below the screen, and appears with it. */
const MOST_STEPS = 30;

export const joinKey = ([x, y]: MapPoint) => `${x}:${y}`;

/**
 * How long each item and each line waits before it appears, in seconds. They
 * appear one after another from the top to the bottom of the map.
 */
export const revealDelays = (
  { nodes, edges, joins }: MapDrawing,
  after: number,
): ReadonlyMap<string, number> =>
  new Map(
    [
      ...nodes.map(({ id, y }) => ({ key: id, y })),
      ...edges.map(({ id, points }) => ({
        key: addKey(id),
        y: points[0]?.[1] ?? 0,
      })),
      ...joins.map((join) => ({ key: joinKey(join), y: join[1] })),
    ]
      .toSorted((a, b) => a.y - b.y)
      .map(({ key }, step) => [
        key,
        after + Math.min(step, MOST_STEPS) * stagger.tight,
      ]),
  );

/** The item that appears last. */
export const lastRevealed = ({ nodes }: MapDrawing) =>
  maxBy(nodes, ({ y }) => y)?.id;
