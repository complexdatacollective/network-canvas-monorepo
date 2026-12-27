import type { MapView } from './view.ts';

/** Keeps the view of the map while another page of the protocol is open. */
export type MapViewMemory = Readonly<{
  read: () => MapView | null;
  keep: (view: MapView) => void;
}>;

export const createMapViewMemory = (): MapViewMemory => {
  let kept: MapView | null = null;
  return {
    read: () => kept,
    keep: (view) => {
      kept = view;
    },
  };
};
