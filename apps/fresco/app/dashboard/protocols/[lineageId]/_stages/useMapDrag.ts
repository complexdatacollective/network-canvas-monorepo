import { useMotionValue } from 'motion/react';
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from 'react';

import type { PanZoom } from '@codaco/fresco-ui/canvas/usePanZoom';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { MapDrawing } from '~/lib/protocol-editing/map/layout';
import { type MapPlace, placesFor } from '~/lib/protocol-editing/map/places';
import {
  type MapSpot,
  placeAt,
  placeSpots,
  type PlaceSpot,
} from '~/lib/protocol-editing/map/spots';

/** While the pointer is this near to a side of the map, the map moves. */
const EDGE = 44;
const EDGE_SPEED = 9;

type Moving = Readonly<{
  stageId: string;
  by: 'pointer' | 'keys';
  /** Where the stage goes when the move ends now. */
  place: MapPlace | null;
}>;

/** The place that a move with the keyboard begins at: near, and on the path. */
const firstPlace = (
  { nodes }: MapDrawing,
  spots: readonly PlaceSpot[],
  stageId: string,
): MapPlace | null => {
  const node = nodes.find(({ id }) => id === stageId);
  if (node === undefined) return null;
  const score = ({ at }: PlaceSpot) =>
    Math.hypot((at.x - node.path) * 3, at.y - (node.y + node.height));
  const [first] = spots
    .filter(({ place }) => place.reason === null)
    .toSorted((a, b) => score(a) - score(b));
  return first?.place ?? null;
};

const samePlace = (a: MapPlace | null, b: MapPlace | null) =>
  a === b || (a !== null && b !== null && a.beforeId === b.beforeId);

const push = (value: number, from: number, to: number) => {
  if (value < from + EDGE) return EDGE_SPEED;
  return value > to - EDGE ? -EDGE_SPEED : 0;
};

/** Moving a stage to another place, with the pointer or with the keyboard. */
export const useMapDrag = ({
  protocol,
  drawing,
  canEdit,
  viewportRef,
  panZoom,
  toDrawing,
  onDrop,
}: Readonly<{
  protocol: CurrentProtocol;
  drawing: MapDrawing;
  canEdit: boolean;
  viewportRef: RefObject<HTMLElement | null>;
  panZoom: PanZoom;
  toDrawing: (clientX: number, clientY: number) => MapSpot;
  onDrop: (stageId: string, place: MapPlace) => void;
}>) => {
  const [moving, setMoving] = useState<Moving | null>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const stageId = moving?.stageId ?? null;
  const spots = useMemo(
    () =>
      stageId === null ? [] : placeSpots(drawing, placesFor(protocol, stageId)),
    [stageId, drawing, protocol],
  );
  // Another person began to edit, or removed the stage.
  if (
    moving !== null &&
    (!canEdit || !drawing.nodes.some(({ id }) => id === stageId))
  ) {
    setMoving(null);
  }

  const spotsFor = (id: string) =>
    id === stageId ? spots : placeSpots(drawing, placesFor(protocol, id));
  const placeFor = (id: string) => {
    const own = drawing.nodes.find((node) => node.id === id);
    return own === undefined
      ? null
      : placeAt(toDrawing(pointerX.get(), pointerY.get()), spotsFor(id), own);
  };

  const follow = (id: string) => {
    const place = placeFor(id);
    setMoving((current) =>
      current?.stageId === id && samePlace(current.place, place)
        ? current
        : { stageId: id, by: 'pointer', place },
    );
  };

  const isDragging = moving?.by === 'pointer';
  const panAtEdges = useEffectEvent(() => {
    const box = viewportRef.current?.getBoundingClientRect();
    if (box === undefined || stageId === null) return;
    const dx = push(pointerX.get(), box.left, box.right);
    const dy = push(pointerY.get(), box.top, box.bottom);
    if (dx === 0 && dy === 0) return;
    panZoom.panBy(dx, dy);
    follow(stageId);
  });
  useEffect(() => {
    if (!isDragging) return undefined;
    let frame = requestAnimationFrame(function step() {
      panAtEdges();
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [isDragging]);

  const end = (id: string, place: MapPlace | null) => {
    setMoving(null);
    if (place !== null) onDrop(id, place);
  };

  return {
    moving,
    spots,
    pointerX,
    pointerY,
    choose: (place: MapPlace) =>
      setMoving((current) => (current === null ? null : { ...current, place })),
    cancel: () => setMoving(null),
    /** Ends a move with the keyboard at a place. */
    drop: (place: MapPlace | null) => {
      if (stageId !== null) end(stageId, place);
    },
    drag: (id: string, event: PointerEvent) => {
      pointerX.set(event.clientX);
      pointerY.set(event.clientY);
      follow(id);
    },
    /** The pointer can be released before the last movement is drawn, so the
     * place is worked out again. */
    endDrag: (id: string, cancelled: boolean) =>
      end(id, cancelled ? null : placeFor(id)),
    /** Null when there is no other place for the stage. */
    startWithKeys: (id: string): MapPlace | null => {
      const place = firstPlace(drawing, spotsFor(id), id);
      if (place !== null) setMoving({ stageId: id, by: 'keys', place });
      return place;
    },
  };
};
