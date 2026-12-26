import { useMotionValueEvent } from 'motion/react';
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { usePanZoom } from '@codaco/fresco-ui/canvas/usePanZoom';
import type { MapDrawing } from '~/lib/protocol-editing/map/layout';
import type { MapItem } from '~/lib/protocol-editing/map/mapItems';
import {
  type MapSize,
  openingView,
  viewAfterChange,
  viewThatShows,
  wholeScale,
  wholeView,
} from '~/lib/protocol-editing/map/view';

import type { MapViewMemory } from './mapViewMemory';

/** Below this scale the cards change to their far view, with larger names. */
const FAR_SCALE = 0.65;

/** What is brought into view stays clear of the toolbars at the bottom. */
const CLEAR = { top: 24, right: 16, bottom: 84, left: 16 };

/** The size of the map on the screen, or null before it is known. */
export const useMapSize = (
  viewportRef: RefObject<HTMLElement | null>,
): MapSize | null => {
  const [size, setSize] = useState<MapSize | null>(null);
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null) return undefined;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = viewport;
      setSize((known) =>
        known?.width === width && known.height === height
          ? known
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [viewportRef]);
  return size;
};

const isOnGrab = (target: EventTarget) =>
  target instanceof Element && target.closest('[data-map-grab]') !== null;

/** Which part of the map is on the screen. */
export const useMapView = ({
  viewportRef,
  contentRef,
  size,
  items,
  drawing,
  memory,
  startsAt,
  isMenuOpen,
}: Readonly<{
  viewportRef: RefObject<HTMLElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
  size: MapSize | null;
  items: readonly MapItem[];
  drawing: MapDrawing;
  memory: MapViewMemory;
  /** The item around which the map opens when it has no view to go back to. */
  startsAt: string | undefined;
  /** The map stays where it is under the finger that opened its menu. */
  isMenuOpen: boolean;
}>) => {
  const limits = {
    min: size === null ? 0.3 : Math.min(0.3, wholeScale(drawing, size)),
  };
  // Until a person moves the map, it follows the size of the window.
  const follows = useRef<typeof openingView | null>(null);
  const shown = useRef<Readonly<{
    items: readonly MapItem[];
    drawing: MapDrawing;
  }> | null>(null);

  const panZoom = usePanZoom({
    viewportRef,
    contentRef,
    limits,
    keepBoxes: () =>
      drawing.nodes.map(({ x, y, width, height }) => ({
        left: x,
        top: y,
        right: x + width,
        bottom: y + height,
      })),
    // A finger that lands on a card moves the map, as it does anywhere else.
    startsPan: (target, pointerType) =>
      !isMenuOpen && (pointerType === 'touch' || !isOnGrab(target)),
    onUserMove: () => {
      follows.current = null;
    },
  });
  const { scale, setView, headed } = panZoom;

  const showScale = useCallback(
    (value: number) => {
      const content = contentRef.current;
      content?.style.setProperty('--map-scale', String(value));
      content?.toggleAttribute('data-far', value < FAR_SCALE);
    },
    [contentRef],
  );
  useMotionValueEvent(scale, 'change', showScale);

  useLayoutEffect(
    () => () => {
      if (shown.current === null) return;
      memory.keep(headed());
      shown.current = null;
    },
    [memory, headed],
  );

  useLayoutEffect(() => {
    if (size === null || drawing.nodes.length === 0) return;
    const before = shown.current;
    shown.current = { items, drawing };
    const known = before === null ? memory.read() : null;
    if (known !== null) {
      follows.current = null;
      setView(known, { animated: false });
    } else if (
      before === null ||
      (before.items === items && follows.current !== null)
    ) {
      follows.current ??= openingView;
      setView(follows.current(drawing, size, startsAt), { animated: false });
    } else if (before.drawing !== drawing) {
      follows.current = null;
      setView(viewAfterChange(headed(), before.drawing, drawing, size), {
        animated: false,
      });
    }
    showScale(scale.get());
  }, [
    size,
    items,
    drawing,
    memory,
    startsAt,
    setView,
    headed,
    scale,
    showScale,
  ]);

  const showWhole = () => {
    if (size === null) return;
    follows.current = wholeView;
    setView(wholeView(drawing, size), { animated: true });
  };

  /** Moves the map only as far as needed to show a part of the drawing. */
  const show = useCallback(
    (
      box: Readonly<{ x: number; y: number; width: number; height: number }>,
      room = 0,
    ) => {
      if (size === null) return;
      const margin = {
        ...CLEAR,
        top: CLEAR.top + room,
        bottom: CLEAR.bottom + room,
      };
      const now = headed();
      const next = viewThatShows(now, box, size, margin);
      if (next.x !== now.x || next.y !== now.y) {
        setView(next, { animated: true });
      }
    },
    [size, headed, setView],
  );

  /** From a place in the window to the place in the drawing. */
  const toDrawing = useCallback(
    (clientX: number, clientY: number) => {
      const box = viewportRef.current?.getBoundingClientRect();
      return {
        x: (clientX - (box?.left ?? 0) - panZoom.x.get()) / scale.get(),
        y: (clientY - (box?.top ?? 0) - panZoom.y.get()) / scale.get(),
      };
    },
    [viewportRef, panZoom, scale],
  );

  const isFar = () => scale.get() < FAR_SCALE;

  return { panZoom, limits, showWhole, show, toDrawing, isFar };
};
