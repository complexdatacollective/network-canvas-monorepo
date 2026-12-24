import { useDirection } from '@base-ui/react/direction-provider';
import {
  type KeyboardEvent,
  type MouseEvent,
  type SyntheticEvent,
  type TouchEvent,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  CanvasViewport,
  zoomForKey,
} from '@codaco/fresco-ui/canvas/CanvasViewport';
import type { Point } from '@codaco/fresco-ui/canvas/spatialNavigation';
import { useCanvasZoomButtons } from '@codaco/fresco-ui/canvas/useCanvasZoomButtons';
import {
  ContextMenu,
  ContextMenuTrigger,
  openContextMenuAt,
} from '@codaco/fresco-ui/ContextMenu';
import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import { SegmentedToolbar } from '@codaco/fresco-ui/SegmentedToolbar';
import { useToast } from '@codaco/fresco-ui/Toast';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { layOut, type MapEdge } from '~/lib/protocol-editing/map/layout';
import type { MapPlace } from '~/lib/protocol-editing/map/places';
import { insertSpots } from '~/lib/protocol-editing/map/spots';

import { useProtocol } from '../_shell/ProtocolContext';
import AddStageButton, { addKey } from './AddStageButton';
import type { ItemHandlers } from './itemHandlers';
import { itemButton, keyOfItem } from './mapElements';
import MapLines from './MapLines';
import MapMenu, { type MenuTarget } from './MapMenu';
import { useCardMetrics } from './mapMetrics';
import { CarriedStage, MoveNotice, MovePlaces } from './MovingStage';
import SkipDecision, { PathLabel } from './SkipDecision';
import StageCard from './StageCard';
import { useMapDrag } from './useMapDrag';
import { useMapKeys, useMoveKeys } from './useMapKeys';
import { useMapText } from './useMapText';
import { useMapSize, useMapView } from './useMapView';
import { useStageActions } from './useStageActions';

const messages = defineMessages({
  map: {
    id: 'fresco.StagesMap.map',
    defaultMessage: 'Map of the stages',
    description:
      'Accessible name of the region that shows the stages of a protocol as cards that are connected by lines.',
  },
  help: {
    id: 'fresco.StagesMap.help',
    defaultMessage:
      'Use the arrow keys to go to another stage. Press Shift and F10 to open the menu of a stage.',
    description:
      'Explains to people who use a screen reader how to use the map of the stages of a protocol.',
  },
  add: {
    id: 'fresco.StagesMap.add',
    defaultMessage: 'Add a stage after “{stage}”',
    description:
      'Accessible name of a button on a line of the map. It adds a stage there. stage is the name of the stage before it.',
  },
  addFirst: {
    id: 'fresco.StagesMap.addFirst',
    defaultMessage: 'Add a stage at the start',
    description:
      'Accessible name of a button on the first line of the map. It adds a stage before all others.',
  },
  zoom: {
    id: 'fresco.StagesMap.zoom',
    defaultMessage: 'Zoom',
    description:
      'Accessible name of the toolbar with the buttons that make the map larger or smaller.',
  },
  zoomIn: {
    id: 'fresco.StagesMap.zoomIn',
    defaultMessage: 'Zoom in',
    description: 'Button that makes the map larger.',
  },
  zoomOut: {
    id: 'fresco.StagesMap.zoomOut',
    defaultMessage: 'Zoom out',
    description: 'Button that makes the map smaller.',
  },
  showWhole: {
    id: 'fresco.StagesMap.showWhole',
    defaultMessage: 'Show the whole interview',
    description:
      'Button that makes the map so small that all of the stages are visible.',
  },
  moving: {
    id: 'fresco.StagesMap.moving',
    defaultMessage:
      'Moving “{stage}”. {place}. Use the arrow keys to choose another place, Enter to move the stage there, or Escape to cancel.',
    description:
      'Spoken by a screen reader when a person begins to move a stage with the keyboard. stage is the name of the stage. place is where it goes now, for example “Between “A” and “B””.',
  },
  notMoved: {
    id: 'fresco.StagesMap.notMoved',
    defaultMessage: '“{stage}” was not moved.',
    description:
      'Spoken by a screen reader when a person cancels the move of a stage. stage is the name of the stage.',
  },
  noPlace: {
    id: 'fresco.StagesMap.noPlace',
    defaultMessage: 'There is no other place for “{stage}”',
    description:
      'Message shown when a person wants to move a stage that can only be where it is. stage is the name of the stage.',
  },
  notThere: {
    id: 'fresco.StagesMap.notThere',
    defaultMessage: '“{stage}” cannot go there',
    description:
      'Title of a message shown when a person drops a stage at a place where it cannot be. The sentence below says why. stage is the name of the stage.',
  },
});

/** Narrower than this, the map has the smaller cards. */
const PHONE = 640;

const NO_LINES: ReadonlySet<string> = new Set();

const isLitBy = ({ id, from, to }: MapEdge, key: string) =>
  from === key || to === key || addKey(id) === key;

const openMenu = (key: string) => {
  const button = itemButton(key);
  if (button !== null) openContextMenuAt(button);
};

type StagesMapProps = Readonly<{
  protocol: CurrentProtocol;
  /** The stage that was open before. It gets the focus. */
  startsAt: string | undefined;
}>;

/** The stages of a protocol on the paths between them. */
export default function StagesMap({
  protocol: stored,
  startsAt,
}: StagesMapProps) {
  const intl = useAppIntl();
  const direction = useDirection();
  const { add: addToast } = useToast();
  const { announce } = useAccessibilityAnnouncements();
  const { readOnly, mapView } = useProtocol();
  const viewportRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  /** The item that gets the focus as soon as it is on the map. */
  const wanted = useRef<string | null>(null);
  const [, lookForWanted] = useReducer((count: number) => count + 1, 0);
  const [current, setCurrent] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [target, setTarget] = useState<MenuTarget | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const say = (sentence: string) =>
    announce(sentence, viewportRef.current ?? undefined);
  const { protocol, items, actions } = useStageActions({
    protocol: stored,
    announce: say,
    focusItem: (id) => {
      wanted.current = id;
      lookForWanted();
    },
  });

  const size = useMapSize(viewportRef);
  const text = useMapText(protocol, items);
  const isPhone = size !== null && size.width < PHONE;
  const { metrics, hasFonts } = useCardMetrics(items, text, isPhone, direction);
  const drawing = useMemo(() => layOut(items, metrics), [items, metrics]);
  const { panZoom, limits, showWhole, show, toDrawing, isFar } = useMapView({
    viewportRef,
    contentRef,
    size,
    items,
    drawing,
    memory: mapView,
    startsAt,
    isMenuOpen,
  });

  const spots = useMemo(
    () => (readOnly ? [] : insertSpots(drawing, protocol)),
    [readOnly, drawing, protocol],
  );
  const nodes = useMemo(
    () => new Map(drawing.nodes.map((node) => [node.id, node])),
    [drawing],
  );
  const points = useMemo(
    () =>
      new Map<string, Point>([
        ...drawing.nodes.map(
          ({ id, path, y, height }) =>
            [id, { x: path, y: y + height / 2 }] as const,
        ),
        ...spots.map(({ edgeId, x, y }) => [addKey(edgeId), { x, y }] as const),
      ]),
    [drawing, spots],
  );
  const decisions = useMemo(
    () =>
      new Set(
        items.flatMap((item) =>
          item.kind === 'decision' ? [item.guards ?? ''] : [],
        ),
      ),
    [items],
  );

  const showKey = (key: string) => {
    const node = nodes.get(key);
    const point = points.get(key);
    if (node !== undefined) show(node);
    else if (point !== undefined) {
      show({ x: point.x - 14, y: point.y - 14, width: 28, height: 28 });
    }
  };
  const focusKey = (key: string) => {
    itemButton(key)?.focus({ preventScroll: true });
    showKey(key);
  };
  useLayoutEffect(() => {
    if (startsAt !== undefined) wanted.current = startsAt;
  }, [startsAt]);
  // An item that was moved is a new place in the document, and one that was
  // copied is there only after the protocol has changed.
  useLayoutEffect(() => {
    const key = wanted.current;
    if (key === null || size === null || !hasFonts || !nodes.has(key)) return;
    wanted.current = null;
    focusKey(key);
  });

  const drag = useMapDrag({
    protocol,
    drawing,
    canEdit: !readOnly,
    viewportRef,
    panZoom,
    toDrawing,
    onDrop: (stageId, place) => {
      if (place.reason === null) {
        actions.move(stageId, place);
      } else if (place.reason.kind !== 'unchanged') {
        addToast({
          title: intl.formatMessage(messages.notThere, {
            stage: text.nameOfStage(stageId),
          }),
          description: text.describePlace(place, stageId),
          variant: 'info',
        });
      }
    },
  });
  const { moving } = drag;
  const isMovingByKeys = moving?.by === 'keys';

  const showPlace = (place: MapPlace) => {
    const spot = drag.spots.find(
      (one) => one.place.beforeId === place.beforeId,
    );
    if (spot === undefined || size === null) return;
    // The message about the place is below it.
    const half = Math.min(160, size.width / 2 - 24) / panZoom.scale.get();
    show(
      { x: spot.at.x - half, y: spot.at.y - 5, width: half * 2, height: 10 },
      58,
    );
  };
  const choose = (place: MapPlace) => {
    if (moving === null) return;
    drag.choose(place);
    showPlace(place);
    say(text.describePlace(place, moving.stageId));
  };
  const cancelMove = () => {
    if (moving === null) return;
    drag.cancel();
    itemButton(moving.stageId)?.focus({ preventScroll: true });
    showKey(moving.stageId);
    say(
      intl.formatMessage(messages.notMoved, {
        stage: text.nameOfStage(moving.stageId),
      }),
    );
  };
  useMoveKeys({
    isMoving: isMovingByKeys,
    place: moving?.place ?? null,
    spots: drag.spots,
    choose,
    drop: drag.drop,
    cancel: cancelMove,
  });
  const startMove = (stageId: string) => {
    const stage = text.nameOfStage(stageId);
    const place = drag.startWithKeys(stageId);
    if (place === null) {
      addToast({
        title: intl.formatMessage(messages.noPlace, { stage }),
        variant: 'info',
      });
      return;
    }
    say(
      intl.formatMessage(messages.moving, {
        stage,
        place: text.describePlace(place, stageId),
      }),
    );
  };

  const stageOf = (key: string) => {
    const item = nodes.get(key)?.item;
    return item?.kind === 'decision' ? (item.guards ?? null) : null;
  };
  const isStage = (key: string) => nodes.get(key)?.item.kind === 'stage';

  const targetAt = (key: string | null, at: Point): MenuTarget | null => {
    const item = key === null ? undefined : nodes.get(key)?.item;
    if (item !== undefined && item.kind !== 'group') {
      return { item, label: text.labelOf(item) };
    }
    if (readOnly) return null;
    const line = spots.find(({ edgeId }) => addKey(edgeId) === key);
    if (line !== undefined) return { position: line.position };
    const point = toDrawing(at.x, at.y);
    const far = ({ x, y }: Point) => Math.hypot(x - point.x, y - point.y);
    const [nearest] = spots.toSorted((a, b) => far(a) - far(b));
    return nearest === undefined ? null : { position: nearest.position };
  };
  const aim = (event: SyntheticEvent, at: Point) => {
    const next = moving === null ? targetAt(keyOfItem(event.target), at) : null;
    // The browser shows its own menu where the map has none.
    if (next === null) event.stopPropagation();
    else setTarget(next);
  };

  const openItem = (key: string) => {
    if (moving !== null) return;
    const guarded = stageOf(key);
    if (guarded === null) actions.open(key);
    else actions.openSkipLogic(guarded);
  };
  const onMapKey = useMapKeys({
    points,
    ends: {
      first: drawing.nodes[0]?.id ?? '',
      last: drawing.nodes.at(-1)?.id ?? '',
    },
    actions: {
      focus: focusKey,
      page: (screens) => panZoom.panBy(0, -screens * 0.8 * (size?.height ?? 0)),
      showWhole,
      openMenu,
      ...(!readOnly && {
        remove: (key: string) => {
          const guarded = stageOf(key);
          if (guarded !== null) actions.removeSkipLogic(guarded);
          else if (isStage(key)) actions.remove(key);
        },
        move: (key: string) => {
          if (isStage(key)) startMove(key);
        },
      }),
    },
  });

  // The items are drawn again only when they look different, so what they call
  // stays the same and reads the latest state.
  const latest = useRef<Omit<ItemHandlers, 'openMenu'>>(undefined);
  useLayoutEffect(() => {
    latest.current = {
      open: openItem,
      drag: drag.drag,
      endDrag: drag.endDrag,
    };
  });
  const handlers = useMemo(
    (): ItemHandlers => ({
      open: (key) => latest.current?.open(key),
      openMenu,
      drag: (key, event) => latest.current?.drag(key, event),
      endDrag: (key, cancelled) => latest.current?.endDrag(key, cancelled),
    }),
    [],
  );

  const hot = moving === null ? (hovered ?? focused) : null;
  const lit = useMemo(
    () =>
      hot === null
        ? NO_LINES
        : new Set(
            drawing.edges.filter((edge) => isLitBy(edge, hot)).map((e) => e.id),
          ),
    [hot, drawing],
  );
  const open = useMemo(
    () =>
      moving === null ? new Set(spots.map(({ edgeId }) => edgeId)) : NO_LINES,
    [moving, spots],
  );

  const tabStop =
    current !== null && points.has(current)
      ? current
      : (drawing.nodes[0]?.id ?? null);
  const menuItem =
    isMenuOpen && target !== null && 'item' in target ? target.item.id : null;
  const spotAfter = new Map(spots.map((spot) => [spot.from ?? '', spot]));
  const addButton = (from: string) => {
    const spot = spotAfter.get(from);
    if (spot === undefined || moving !== null) return null;
    const key = addKey(spot.edgeId);
    return (
      <AddStageButton
        spot={spot}
        label={
          spot.from === undefined
            ? intl.formatMessage(messages.addFirst)
            : intl.formatMessage(messages.add, {
                stage: text.nameOfStage(spot.from),
              })
        }
        isTabStop={tabStop === key}
        isShown={hovered === key}
        onAdd={actions.add}
      />
    );
  };
  const movingItem =
    moving === null ? undefined : nodes.get(moving.stageId)?.item;

  const zoomButtons = useCanvasZoomButtons({
    panZoom,
    limits,
    onShowWhole: showWhole,
    labels: {
      zoomOut: { name: intl.formatMessage(messages.zoomOut) },
      zoomIn: { name: intl.formatMessage(messages.zoomIn) },
      showWhole: { name: intl.formatMessage(messages.showWhole) },
    },
  });

  return (
    <div className="relative size-full">
      <ContextMenu onOpenChange={setIsMenuOpen}>
        <ContextMenuTrigger
          className="flex size-full"
          onContextMenuCapture={(event: MouseEvent) =>
            aim(event, { x: event.clientX, y: event.clientY })
          }
          onTouchStartCapture={(event: TouchEvent) => {
            const touch = event.touches[0];
            if (touch !== undefined) {
              aim(event, { x: touch.clientX, y: touch.clientY });
            }
          }}
        >
          <CanvasViewport
            viewportRef={viewportRef}
            contentRef={contentRef}
            panZoom={panZoom}
            label={intl.formatMessage(messages.map)}
            contentClassName="group/map"
            onKeyDown={onMapKey}
            isFocusable
          >
            <div
              className="relative"
              style={{ width: drawing.width, height: drawing.height }}
              onPointerOver={(event) => {
                if (event.pointerType !== 'touch') {
                  setHovered(keyOfItem(event.target));
                }
              }}
              onPointerLeave={() => setHovered(null)}
              onFocus={(event) => {
                const key = keyOfItem(event.target);
                setCurrent(key);
                setFocused(key);
              }}
              onBlur={() => setFocused(null)}
            >
              <p className="sr-only">{intl.formatMessage(messages.help)}</p>
              {hasFonts && <MapLines drawing={drawing} lit={lit} open={open} />}
              <ol>
                {(hasFonts ? drawing.nodes : []).map((node, index) => {
                  const { id, item } = node;
                  const labels = drawing.edges.flatMap(
                    ({ id: edgeId, label }) =>
                      label?.decision.id === id ? [{ edgeId, label }] : [],
                  );
                  return (
                    <li key={id}>
                      {index === 0 && addButton('')}
                      {item.kind === 'stage' && (
                        <StageCard
                          node={node}
                          stage={item}
                          metrics={metrics}
                          text={text}
                          isTabStop={tabStop === id}
                          isMenuOpen={menuItem === id}
                          isMoving={moving?.stageId === id}
                          isReadOnly={readOnly}
                          handlers={handlers}
                        />
                      )}
                      {item.kind === 'decision' && (
                        <SkipDecision
                          node={node}
                          decision={item}
                          metrics={metrics}
                          text={text}
                          isTabStop={tabStop === id}
                          isMenuOpen={menuItem === id}
                          isMoving={
                            moving !== null && moving.stageId === item.guards
                          }
                          handlers={handlers}
                        />
                      )}
                      {labels.map(({ edgeId, label }) => (
                        <PathLabel
                          key={edgeId}
                          label={label}
                          text={text}
                          isTabStop={tabStop === id}
                          isLit={lit.has(edgeId)}
                          handlers={handlers}
                        />
                      ))}
                      {addButton(id)}
                    </li>
                  );
                })}
              </ol>
              {moving !== null && (
                <MovePlaces
                  stageId={moving.stageId}
                  spots={drag.spots}
                  place={moving.place}
                  by={moving.by}
                  metrics={metrics}
                  text={text}
                  onChoose={drag.drop}
                />
              )}
            </div>
          </CanvasViewport>
        </ContextMenuTrigger>
        <MapMenu
          target={target}
          isReadOnly={readOnly}
          skipped={decisions}
          actions={actions}
          onMove={startMove}
        />
      </ContextMenu>
      {isMovingByKeys && (
        <MoveNotice
          name={text.nameOfStage(moving.stageId)}
          onCancel={cancelMove}
        />
      )}
      {moving?.by === 'pointer' && movingItem?.kind === 'stage' && (
        <CarriedStage
          stage={movingItem}
          place={moving.place}
          metrics={metrics}
          text={text}
          pointerX={drag.pointerX}
          pointerY={drag.pointerY}
          scale={panZoom.scale}
          isFar={isFar()}
        />
      )}
      <SegmentedToolbar
        aria-label={intl.formatMessage(messages.zoom)}
        size="sm"
        className="max-tablet-portrait:inset-e-4 absolute inset-e-8 bottom-4 z-20 print:hidden"
        onKeyDown={(event: KeyboardEvent<HTMLElement>) => {
          if (zoomForKey(event, panZoom) || event.key !== '0') return;
          event.preventDefault();
          showWhole();
        }}
      >
        {zoomButtons}
      </SegmentedToolbar>
    </div>
  );
}
