import type { MapView } from '~/lib/protocol-editing/map/view';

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
