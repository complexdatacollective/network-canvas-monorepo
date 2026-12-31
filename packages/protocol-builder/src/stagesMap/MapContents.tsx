import { maxBy } from 'es-toolkit';
import { motion } from 'motion/react';
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  type TouchEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { Point } from '@codaco/fresco-ui/canvas/spatialNavigation';
import {
  ContextMenu,
  ContextMenuTrigger,
  openContextMenuAt,
} from '@codaco/fresco-ui/ContextMenu';
import { springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { useToast } from '@codaco/fresco-ui/Toast';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { useEditorReadOnly } from '../host/EditorHostProvider.tsx';
import AddStageButton from './AddStageButton.tsx';
import type { ItemHandlers } from './itemHandlers.ts';
import type { MapNode } from './layout.ts';
import { addKey, itemButton, keyOfItem } from './mapElements.ts';
import { allItems } from './mapItems.ts';
import {
  createMapKeyHandler,
  type MapKeyActions,
  useMoveKeys,
} from './mapKeys.ts';
import MapLines from './MapLines.tsx';
import MapMenu, { type MenuTarget } from './MapMenu.tsx';
import { mapPaths } from './mapPaths.ts';
import { CarriedStage, MoveNotice, MovePlaces } from './MovingStage.tsx';
import type { MapPlace } from './places.ts';
import { lastRevealed, revealDelays } from './reveal.ts';
import SkipDecision, { PathLabel } from './SkipDecision.tsx';
import { insertSpots } from './spots.ts';
import StageCard from './StageCard.tsx';
import StageGroup from './StageGroup.tsx';
import { useMapDrag } from './useMapDrag.ts';
import type { MapModel } from './useMapModel.ts';
import type { MapViewport } from './view.ts';

const messages = defineMessages({
  noPlace: {
    id: 'protocolBuilder.stagesMap.noPlace',
    defaultMessage: 'There is no other place for “{stage}”',
    description:
      'Message shown when a person wants to move a stage that can only be where it is. stage is the name of the stage.',
  },
  notThere: {
    id: 'protocolBuilder.stagesMap.notThere',
    defaultMessage: '“{stage}” cannot go there',
    description:
      'Title of a message shown when a person drops a stage at a place where it cannot be. The sentence below says why. stage is the name of the stage.',
  },
});

const NO_LINES: ReadonlySet<string> = new Set();

const openMenu = (key: string) => {
  const button = itemButton(key);
  if (button !== null) openContextMenuAt(button);
};

/**
 * The stages of a protocol on the paths between them, and everything that a
 * person can do with them. What it is drawn in (`renderFrame`) decides how the
 * drawing is moved on the screen (`view`).
 */
export default function MapContents({
  model,
  view,
  startsAt,
  revealAfter,
  viewKeys,
  noticeClassName,
  renderFrame,
}: Readonly<{
  model: MapModel;
  view: MapViewport;
  /** The stage that was open before. It gets the focus. */
  startsAt?: string | undefined;
  /**
   * The items appear one after another, after this number of seconds. Without
   * it, they are there at once. Only the first value is used.
   */
  revealAfter?: number | undefined;
  /** The keys that move the drawing, where the browser does not. */
  viewKeys?: Pick<MapKeyActions, 'page' | 'showWhole'>;
  /** Where the message about a move with the keyboard is. */
  noticeClassName: string;
  /** Draws the element that contains the drawing. */
  renderFrame: (
    parts: Readonly<{
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
      children: ReactNode;
    }>,
  ) => ReactNode;
}>) {
  const {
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
  } = model;
  const { show, toDrawing } = view;
  const intl = useAppIntl();
  const { add: addToast } = useToast();
  const readOnly = useEditorReadOnly();
  const [current, setCurrent] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [target, setTarget] = useState<MenuTarget | null>(null);
  const [reveal, setReveal] = useState(revealAfter ?? null);
  const isStill = usePrefersReducedMotion();
  const delays = useMemo(
    () => (reveal === null || isStill ? null : revealDelays(drawing, reveal)),
    [reveal, isStill, drawing],
  );

  const spots = useMemo(
    () => (readOnly ? [] : insertSpots(drawing, protocol)),
    [readOnly, drawing, protocol],
  );
  const nodes = useMemo(
    () => new Map(drawing.nodes.map((node) => [node.id, node])),
    [drawing],
  );
  // A group has no button of its own, so the keys go past it.
  const stops = useMemo(
    () => drawing.nodes.filter(({ item }) => item.kind !== 'group'),
    [drawing],
  );
  const points = useMemo(
    () =>
      new Map<string, Point>([
        ...stops.map(
          ({ id, path, y, height }) =>
            [id, { x: path, y: y + height / 2 }] as const,
        ),
        ...spots.map(({ edgeId, x, y }) => [addKey(edgeId), { x, y }] as const),
      ]),
    [stops, spots],
  );
  const paths = useMemo(() => mapPaths(drawing, spots), [drawing, spots]);
  const decisions = useMemo(
    () =>
      new Set(
        allItems(items).flatMap((item) =>
          item.kind === 'decision' && item.guards !== undefined
            ? [item.guards]
            : [],
        ),
      ),
    [items],
  );

  const showKey = (key: string) => {
    const node = nodes.get(key);
    const point = points.get(key);
    if (node !== undefined) show(node);
    else if (point !== undefined) {
      show({ x: point.x - 20, y: point.y - 20, width: 40, height: 40 });
    }
  };
  const focusKey = (key: string) => {
    itemButton(key)?.focus({ preventScroll: true });
    showKey(key);
  };
  useLayoutEffect(() => {
    if (startsAt !== undefined) want(startsAt);
  }, [startsAt, want]);
  // An item that was moved is a new place in the document, and one that was
  // copied is there only after the protocol has changed.
  useLayoutEffect(() => {
    if (size === null || !hasFonts) return;
    const key = takeWanted((wanted) => nodes.has(wanted));
    if (key !== null) focusKey(key);
  });

  const drag = useMapDrag({
    protocol,
    drawing,
    canEdit: !readOnly,
    view,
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
    const half = Math.min(160, size.width / 2 - 24) / view.scale.get();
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
    say(`“${text.nameOfStage(moving.stageId)}” was not moved.`);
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
      `Moving “${stage}”. ${text.describePlace(place, stageId)}. Use the arrow keys to choose another place, Enter to move the stage there, or Escape to cancel.`,
    );
  };

  const stageOf = (key: string) => {
    const item = nodes.get(key)?.item;
    return item?.kind === 'decision' ? (item.guards ?? null) : null;
  };
  const isStage = (key: string) => nodes.get(key)?.item.kind === 'stage';

  const targetAt = (key: string | null, at: Point): MenuTarget | null => {
    const item = key === null ? undefined : nodes.get(key)?.item;
    if (
      item?.kind === 'stage' ||
      (item?.kind === 'decision' && item.guards !== undefined)
    ) {
      return { item, label: text.labelOf(item) };
    }
    // Nothing can be done yet with a decision point that has no stage.
    if (item?.kind === 'decision') return null;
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
    if (guarded !== null) actions.openSkipLogic(guarded);
    else if (isStage(key)) actions.open(key);
  };
  const onMapKey = createMapKeyHandler({
    points,
    paths,
    ends: {
      first: stops[0]?.id ?? '',
      // The last stage of a protocol may be on a branch near the top.
      last: maxBy(stops, ({ y, height }) => y + height)?.id ?? '',
    },
    actions: {
      focus: focusKey,
      ...viewKeys,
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
      ...(!readOnly && {
        drag: (key, event) => latest.current?.drag?.(key, event),
        endDrag: (key, cancelled) => latest.current?.endDrag?.(key, cancelled),
      }),
    }),
    [readOnly],
  );

  const hot = moving === null ? (hovered ?? focused) : null;
  const lit = drawing.edges.find(({ id }) => addKey(id) === hot)?.id ?? null;
  const open = useMemo(
    () =>
      moving === null ? new Set(spots.map(({ edgeId }) => edgeId)) : NO_LINES,
    [moving, spots],
  );

  const tabStop =
    current !== null && points.has(current) ? current : (stops[0]?.id ?? null);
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
        ariaLabel={
          spot.from === undefined
            ? 'Add a stage at the start'
            : `Add a stage after “${text.nameOfStage(spot.from)}”`
        }
        isTabStop={tabStop === key}
        isShown={hovered === key}
        onAdd={actions.add}
      />
    );
  };
  const movingItem =
    moving === null ? undefined : nodes.get(moving.stageId)?.item;

  const mapItem = (node: MapNode): ReactNode => {
    const { id, item } = node;
    const labels = drawing.edges.flatMap(({ id: edgeId, label }) =>
      label?.decision.id === id ? [{ edgeId, label }] : [],
    );
    return (
      <motion.li
        key={id}
        // A group is as large as all that it contains, so it only fades in.
        initial={
          delays !== null && {
            opacity: 0,
            scale: item.kind === 'group' ? 1 : 0,
          }
        }
        animate={{ opacity: 1, scale: 1 }}
        transition={{ ...springs.pop, delay: delays?.get(id) ?? 0 }}
        // While it changes, it would otherwise be under the lines.
        className={cx(
          delays !== null && item.kind !== 'group' && 'relative z-2',
        )}
        // What it contains is placed from the corner of the drawing.
        style={{
          transformOrigin: `${node.path}px ${node.y + node.height / 2}px`,
        }}
        onAnimationComplete={() => {
          if (id === lastRevealed(drawing)) setReveal(null);
        }}
      >
        {node === drawing.nodes[0] && addButton('')}
        {item.kind === 'stage' && (
          <StageCard
            node={node}
            stage={item}
            metrics={metrics}
            text={text}
            isTabStop={tabStop === id}
            isMenuOpen={menuItem === id}
            isMoving={moving?.stageId === id}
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
            isMoving={moving !== null && moving.stageId === item.guards}
            handlers={handlers}
          />
        )}
        {item.kind === 'group' && (
          <>
            <StageGroup
              node={node}
              group={item}
              metrics={metrics}
              text={text}
            />
            <ol aria-label={`Items in “${item.label}”`}>
              {drawing.nodes
                .filter(({ groups }) => groups.at(-1) === id)
                .map(mapItem)}
            </ol>
          </>
        )}
        {labels.map(({ edgeId, label }) => (
          <PathLabel
            key={edgeId}
            label={label}
            text={text}
            isTabStop={tabStop === id}
            isLit={lit === edgeId}
            handlers={handlers}
          />
        ))}
        {addButton(id)}
      </motion.li>
    );
  };

  return (
    <>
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
          {renderFrame({
            onKeyDown: onMapKey,
            children: (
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
                <p className="sr-only" lang="en">
                  {
                    'Use the arrow keys to go to another stage. Press Shift and F10 to open the menu of a stage.'
                  }
                </p>
                {hasFonts && (
                  <MapLines
                    drawing={drawing}
                    lit={lit}
                    open={open}
                    delays={delays}
                  />
                )}
                <ol>
                  {hasFonts &&
                    drawing.nodes
                      .filter(({ groups }) => groups.length === 0)
                      .map(mapItem)}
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
            ),
          })}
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
          className={noticeClassName}
        />
      )}
      {moving?.by === 'pointer' && movingItem?.kind === 'stage' && (
        <CarriedStage
          stage={movingItem}
          metrics={metrics}
          text={text}
          pointerX={drag.pointerX}
          pointerY={drag.pointerY}
          scale={view.scale}
          isFar={view.isFar()}
        />
      )}
    </>
  );
}
