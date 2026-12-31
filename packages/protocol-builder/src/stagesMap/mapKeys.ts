import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useEffectEvent,
} from 'react';

import {
  ARROW_DIRECTIONS,
  type Direction,
  type Point,
} from '@codaco/fresco-ui/canvas/spatialNavigation';

import { keyOfItem } from './mapElements.ts';
import { type MapPaths, neighbour, stopInDirection } from './mapPaths.ts';
import type { MapPlace } from './places.ts';
import type { PlaceSpot } from './spots.ts';

export type MapKeyActions = Readonly<{
  focus: (key: string) => void;
  /** Absent where the page scrolls, so that the browser has these keys. */
  page?: (screens: number) => void;
  showWhole?: () => void;
  openMenu: (key: string) => void;
  /** Absent when the protocol can only be read. */
  remove?: (key: string) => void;
  move?: (key: string) => void;
}>;

/** The keys of the map, apart from + and −, which every canvas has. */
export const createMapKeyHandler = ({
  points,
  paths,
  ends,
  actions,
}: Readonly<{
  /** The middle of each item and of each button that adds a stage. */
  points: ReadonlyMap<string, Point>;
  paths: MapPaths;
  ends: Readonly<{ first: string; last: string }>;
  actions: MapKeyActions;
}>) => {
  /** What a key does on an item of the map. */
  const itemAction = (event: ReactKeyboardEvent<HTMLElement>, key: string) => {
    const { key: pressed, shiftKey, ctrlKey, metaKey, altKey } = event;
    if (pressed === 'ContextMenu' || (shiftKey && pressed === 'F10')) {
      return () => actions.openMenu(key);
    }
    if (ctrlKey && !metaKey && !altKey && pressed.toLowerCase() === 'd') {
      const { move } = actions;
      return move && (() => move(key));
    }
    if (ctrlKey || metaKey || altKey) return undefined;
    const direction = ARROW_DIRECTIONS[pressed];
    if (direction !== undefined) {
      return () => {
        const to = stopInDirection(key, direction, points, paths);
        if (to !== undefined) actions.focus(to);
      };
    }
    if (pressed === 'Delete' || pressed === 'Backspace') {
      const { remove } = actions;
      return remove && (() => remove(key));
    }
    return undefined;
  };

  /** What a key does wherever the focus is on the map. */
  const mapAction = ({
    key,
    ctrlKey,
    metaKey,
    altKey,
  }: ReactKeyboardEvent<HTMLElement>) => {
    if (ctrlKey || metaKey || altKey) return undefined;
    const { page } = actions;
    switch (key) {
      case 'Home':
        return () => actions.focus(ends.first);
      case 'End':
        return () => actions.focus(ends.last);
      case 'PageUp':
        return page && (() => page(-1));
      case 'PageDown':
        return page && (() => page(1));
      case '0':
        return actions.showWhole;
      default:
        return undefined;
    }
  };

  return (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented) return;
    const key = keyOfItem(event.target);
    const action =
      (key === null ? undefined : itemAction(event, key)) ?? mapAction(event);
    if (action === undefined) return;
    event.preventDefault();
    action();
  };
};

/** While a stage is moved with the keyboard, the keys choose its place. */
export const useMoveKeys = ({
  isMoving,
  place,
  spots,
  choose,
  drop,
  cancel,
}: Readonly<{
  isMoving: boolean;
  place: MapPlace | null;
  spots: readonly PlaceSpot[];
  choose: (place: MapPlace) => void;
  drop: (place: MapPlace | null) => void;
  cancel: () => void;
}>) => {
  const chooseInDirection = (direction: Direction) => {
    const from = spots.find((spot) => spot.place.beforeId === place?.beforeId);
    if (from === undefined) return;
    const others = spots.filter(
      (spot) => spot !== from && spot.place.reason === null,
    );
    const to = neighbour(
      from.at,
      new Map(others.map(({ at }, index) => [String(index), at])),
      direction,
    );
    const next = others[Number(to)];
    if (next !== undefined) choose(next.place);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const direction = ARROW_DIRECTIONS[event.key];
    const isOnCancel =
      event.target instanceof Element &&
      event.target.closest('[data-map-cancel]') !== null;
    if (direction !== undefined) {
      chooseInDirection(direction);
    } else if (event.key === 'Escape') {
      cancel();
    } else if ((event.key === 'Enter' || event.key === ' ') && !isOnCancel) {
      // The key that chose Move… in the menu may still be down.
      if (!event.repeat) drop(place);
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  });

  useEffect(() => {
    if (!isMoving) return undefined;
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener('keydown', listener, { capture: true });
    return () =>
      window.removeEventListener('keydown', listener, { capture: true });
  }, [isMoving]);
};
