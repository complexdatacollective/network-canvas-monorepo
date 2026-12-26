import { useDirection } from '@base-ui/react/direction-provider';
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';

import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { layOut } from './layout.ts';
import { useCardMetrics } from './mapMetrics.ts';
import { useMapText } from './useMapText.ts';
import { useStageActions } from './useStageActions.ts';
import type { MapSize } from './view.ts';

/** Narrower than this, the map has the smaller cards. */
const PHONE = 640;

/** The size of an element on the screen, or null before it is known. */
const useElementSize = (ref: RefObject<HTMLElement | null>): MapSize | null => {
  const [size, setSize] = useState<MapSize | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return undefined;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      setSize((known) =>
        known?.width === width && known.height === height
          ? known
          : { width, height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
};

export type StagesMapProps = Readonly<{
  protocol: CurrentProtocol;
  /** The stage that was open before. It gets the focus. */
  startsAt: string | undefined;
  /** Leads to the choice of an interface for a stage at this position. */
  onAddStage: (position: number) => void;
  /** Leads to the skip logic of a stage. */
  onOpenSkipLogic: (stageId: string) => void;
}>;

/** What a map of the stages draws, before it is known where on the screen. */
export const useMapModel = ({
  protocol: stored,
  viewportRef,
  onAddStage,
  onOpenSkipLogic,
}: Omit<StagesMapProps, 'startsAt'> &
  Readonly<{ viewportRef: RefObject<HTMLElement | null> }>) => {
  const direction = useDirection();
  const { announce } = useAccessibilityAnnouncements();
  const wanted = useRef<string | null>(null);
  /** Gives an item the focus as soon as it is on the map. */
  const want = useCallback((itemId: string) => {
    wanted.current = itemId;
  }, []);
  /** The item that gets the focus now, or null. */
  const takeWanted = (isThere: (itemId: string) => boolean) => {
    const itemId = wanted.current;
    if (itemId === null || !isThere(itemId)) return null;
    wanted.current = null;
    return itemId;
  };
  const [, lookForWanted] = useReducer((count: number) => count + 1, 0);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const say = (sentence: string) =>
    announce(sentence, viewportRef.current ?? undefined);
  const { protocol, items, actions } = useStageActions({
    protocol: stored,
    announce: say,
    focusItem: (id) => {
      want(id);
      lookForWanted();
    },
    onAddStage,
    onOpenSkipLogic,
  });

  const size = useElementSize(viewportRef);
  const text = useMapText(protocol, items);
  const isPhone = size !== null && size.width < PHONE;
  const { metrics, hasFonts } = useCardMetrics(items, text, isPhone, direction);
  const drawing = useMemo(() => layOut(items, metrics), [items, metrics]);

  return {
    protocol,
    items,
    actions,
    say,
    want,
    takeWanted,
    size,
    text,
    metrics,
    hasFonts,
    drawing,
    isMenuOpen,
    setIsMenuOpen,
  };
};

export type MapModel = ReturnType<typeof useMapModel>;
