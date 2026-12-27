import type { CurrentProtocol } from '@codaco/protocol-validation';

import { FIRST_EDGE, type MapDrawing, type MapNode } from './layout.ts';
import { skipDecisionId } from './mapItems.ts';
import type { MapPlace } from './places.ts';

export type MapSpot = Readonly<{ x: number; y: number }>;

/** A place on a line where a stage can be added. */
export type InsertSpot = MapSpot &
  Readonly<{
    edgeId: string;
    /** The item that the line leaves, or undefined for the first line. */
    from: string | undefined;
    /** The position that a stage added here gets. */
    position: number;
  }>;

/**
 * The lines that a stage can be added to. The lines that leave a decision
 * point are not among them: what is on them belongs to the skip logic.
 */
export const insertSpots = (
  { edges }: MapDrawing,
  { stages }: Pick<CurrentProtocol, 'stages'>,
): InsertSpot[] =>
  edges.flatMap(({ id, from, spot }) => {
    if (spot === undefined) return [];
    // The first line in a group is not the start of the interview.
    if (from === undefined && id !== FIRST_EDGE) return [];
    const before =
      from === undefined ? -1 : stages.findIndex((stage) => stage.id === from);
    if (from !== undefined && before === -1) return [];
    return [{ x: spot[0], y: spot[1], edgeId: id, from, position: before + 1 }];
  });

/** How far a place without a line of its own is from the nearest item. */
const BESIDE = 30;

export type PlaceSpot = Readonly<{ place: MapPlace; at: MapSpot }>;

/** Where the places for a stage are on the map. */
export const placeSpots = (
  { nodes, edges }: MapDrawing,
  places: readonly MapPlace[],
): PlaceSpot[] => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const incoming = new Map(
    edges.flatMap(({ from, to, spot }) => {
      const leavesDecision =
        from !== undefined && byId.get(from)?.item.kind === 'decision';
      return to === undefined || spot === undefined || leavesDecision
        ? []
        : [[to, spot] as const];
    }),
  );
  return places.flatMap((place) => {
    if (place.beforeId === null) {
      const last = nodes.findLast(({ groups }) => groups.length === 0);
      if (last === undefined) return [];
      const y = last.y + last.height + BESIDE;
      return [{ place, at: { x: last.path, y } }];
    }
    // The skip logic of a stage moves with it.
    const decisionId = skipDecisionId(place.beforeId);
    const head = byId.has(decisionId) ? decisionId : place.beforeId;
    const spot = incoming.get(head);
    if (spot !== undefined) return [{ place, at: { x: spot[0], y: spot[1] } }];
    const node = byId.get(head);
    return node === undefined
      ? []
      : [{ place, at: { x: node.path, y: node.y - BESIDE } }];
  });
};

const distance = (a: MapSpot, b: MapSpot) => Math.hypot(a.x - b.x, a.y - b.y);

/** How near a card has to be to a place, in the units of the drawing. */
const REACH = 320;
const REFUSED_REACH = 64;

/**
 * The place that a card goes to when it is dropped at a point: the one that it
 * has now when it is still on `own`, or else the nearest one that accepts it.
 * A place that refuses it is found only when the card is on it, so that the map
 * can say why.
 */
export const placeAt = (
  point: MapSpot,
  spots: readonly PlaceSpot[],
  own: Pick<MapNode, 'x' | 'y' | 'width' | 'height'>,
): MapPlace | null => {
  const isOnOwn =
    point.x >= own.x &&
    point.x <= own.x + own.width &&
    point.y >= own.y &&
    point.y <= own.y + own.height;
  if (isOnOwn) {
    const here = spots.find(({ place }) => place.reason?.kind === 'unchanged');
    return here?.place ?? null;
  }
  const near = spots
    .map(({ place, at }) => ({ place, far: distance(point, at) }))
    .toSorted((a, b) => a.far - b.far);
  const [nearest] = near;
  if (
    nearest !== undefined &&
    nearest.place.reason !== null &&
    nearest.far < REFUSED_REACH
  ) {
    return nearest.place;
  }
  const accepting = near.find(({ place }) => place.reason === null);
  return accepting !== undefined && accepting.far < REACH
    ? accepting.place
    : null;
};
