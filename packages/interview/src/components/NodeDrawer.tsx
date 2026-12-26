'use client';

import { ChevronUp, X } from 'lucide-react';
import {
  animate,
  AnimatePresence,
  motion,
  useIsPresent,
  useMotionValue,
} from 'motion/react';
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { useDndStore, useDropTarget } from '@codaco/fresco-ui/dnd/dnd';
import { springs } from '@codaco/fresco-ui/motion';
import NodeDropAnimation from '@codaco/fresco-ui/NodeDropAnimation';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import DrawerNode from '../interfaces/Sociogram/DrawerNode';
import DrawerSwatches from '../interfaces/Sociogram/DrawerSwatches';
import { useContentFormat } from '../localization/useContentFormat';
import CornerButton from './CornerButton';
import {
  type DragSourceProp,
  type DropTargetProp,
  toDropTargetOptions,
} from './dragAndDropProps';
import { morphContents, morphTransition, OPEN_RADIUS } from './morph';
import { StageChrome, stageFade } from './StageChrome';
import SurfaceBorder from './SurfaceBorder';

type NodeDrawerProps = {
  nodes: NcNode[];
  /**
   * Makes the people in the drawer drag sources. Without it the drawer is a
   * queue that the participant reads but does not drag from, as a bin stage
   * in select mode is (#1652).
   */
  dragSource?: DragSourceProp;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /**
   * When provided, the drawer registers as a DnD drop target so dragged nodes
   * can be returned to it (e.g. unplacing a placed sociogram node). During a
   * drag it accepts, the drawer comes on screen even when no one is waiting,
   * and lights up. While the person is over it, it lights up more strongly and
   * is open, whether or not the participant had opened it.
   */
  dropTarget?: DropTargetProp;
  /**
   * False keeps the drawer open whenever there are people in it and leaves
   * out the button that collapses it, as a bin stage in select mode needs so
   * the person being placed stays in view.
   */
  collapsible?: boolean;
  /** The person shown as the one being placed. */
  selectedNodeId?: string;
  /** Called when a person who cannot be dragged is tapped. */
  onNodeClick?: (node: NcNode) => void;
  /**
   * Shows the people dimmed, so that they can be neither dragged nor tapped,
   * as they are while a prompt does not let nodes be placed.
   */
  nodesDisabled?: boolean;
  /**
   * Changes when the selected person should be brought back into view even
   * if they are still the one selected, as on a new prompt.
   */
  selectionKey?: string;
};

const DROP_ZONE_ID = 'node-drawer';

// Where the drawer waits off screen, below its place in the bottom row: past
// the bottom edge even from the row above the navigation on a narrow screen.
// It is 15rem, but in pixels: Motion measures where the surface inside is while
// it comes in, and can leave out a distance in pixels but not one in rem, which
// it would take for a change of the surface's place and animate as well.
const offScreen = () =>
  15 *
  (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) ||
    16);
// The drawer's background is `--drawer-bg`, which is what changes gradually
// (`styles.css` registers it as a colour), so that the swatches in its button
// and the fades at the ends of its row always have the colour that it has.
const HOVER_BACKGROUND =
  'hover:[--drawer-bg:color-mix(in_oklab,var(--surface)_85%,var(--surface-contrast)_15%)]';
// How long the drawer rests, collapsed, between reaching its place and opening,
// in seconds. The end of the spring that brings it in takes up some of it.
const REST_BEFORE_OPENING = 0.4;

const dropBackgrounds = {
  none: '[--drawer-bg:var(--surface)]',
  valid:
    '[--drawer-bg:color-mix(in_oklab,var(--surface)_70%,var(--accent)_30%)]',
  over: '[--drawer-bg:color-mix(in_oklab,var(--surface)_20%,var(--accent)_80%)]',
};

/**
 * The people waiting to be placed, in the centre of the bottom row. Collapsed,
 * it is a button that shows their colours and how many there are. Open, that
 * button has grown into a row of them, which floats over the stage. With no
 * one waiting, it drops off the bottom of the screen.
 *
 * It always comes on screen collapsed, rests there, and then opens. If it is
 * open when its last person is placed, it collapses before it drops away. When
 * its stage is left, it fades out with the stage.
 */
export default function NodeDrawer({
  nodes,
  dragSource,
  expanded,
  onExpandedChange,
  dropTarget,
  collapsible = true,
  selectedNodeId,
  onNodeClick,
  nodesDisabled = false,
  selectionKey,
}: NodeDrawerProps) {
  const contentFormat = useContentFormat();
  const unplacedId = useId();
  const toggleLabelId = useId();
  const closeLabelId = useId();
  const [internalExpanded, setInternalExpanded] = useState(nodes.length > 0);
  const isExpanded = collapsible
    ? (expanded ?? internalExpanded)
    : nodes.length > 0;
  const setIsExpanded = onExpandedChange ?? setInternalExpanded;

  const hasNodes = nodes.length > 0;
  const isEmpty = !hasNodes;

  // A person dragged out of the drawer can be put back into it, whether or not
  // it takes anyone else.
  const acceptsReturns = dragSource !== undefined && !nodesDisabled;
  const isDropZone = dropTarget !== undefined || acceptsReturns;
  const { dropProps, isOver, willAccept } = useDropTarget({
    id: DROP_ZONE_ID,
    ...(dropTarget
      ? toDropTargetOptions(dropTarget)
      : { accepts: [], announcedName: 'Drawer' }),
    acceptsReturns,
    disabled: !isDropZone,
  });

  // The drawer does not light up as one of its own people is picked up, only
  // once they have been carried out of it.
  const isOwnDrag = useDndStore(
    (state) => state.dragItem?._sourceZone === DROP_ZONE_ID,
  );
  const [isCarriedOut, setIsCarriedOut] = useState(false);
  if (isCarriedOut && !isOwnDrag) setIsCarriedOut(false);
  if (!isCarriedOut && isOwnDrag && willAccept && !isOver) {
    setIsCarriedOut(true);
  }
  const showsDrop = willAccept && (!isOwnDrag || isCarriedOut);

  // Whether a drag the drawer takes is under way, read from the drag itself:
  // the drop target registers only once its element is on screen, so it
  // cannot be what brings the drawer on screen.
  const dragType = useDndStore((state) => state.dragItem?.type);
  const acceptsDrag =
    !!dropTarget &&
    dragType !== undefined &&
    toDropTargetOptions(dropTarget).accepts.includes(dragType);

  // Collapse when emptied, expand when nodes arrive. Whether the drawer had
  // nodes is as this effect last saw it, read and written by the effect alone,
  // so a re-run for another reason (a new `onExpandedChange`) changes nothing.
  const hadNodesRef = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    const hadNodes = hadNodesRef.current;
    hadNodesRef.current = hasNodes;
    if (hadNodes === undefined) return;
    if (hadNodes && !hasNodes) {
      setIsExpanded(false);
    } else if (!hadNodes && hasNodes) {
      setIsExpanded(true);
    }
  }, [hasNodes, setIsExpanded]);

  // A newly selected person is the one being placed, so it must be visible:
  // reopen the drawer if the participant had collapsed it, and scroll the row
  // to them if they are out of view. A new prompt counts as a new selection.
  const viewportRef = useRef<HTMLElement>(null);
  const revealSelected = useCallback(() => {
    const viewport = viewportRef.current;
    const selected = viewport?.querySelector('[data-node-selected]');
    if (!viewport || !selected) return;
    // Only the row scrolls: scrollIntoView would also scroll the drawer's
    // clipped, height-animating container.
    const row = viewport.getBoundingClientRect();
    const person = selected.getBoundingClientRect();
    if (person.left < row.left) {
      viewport.scrollLeft -= row.left - person.left;
    } else if (person.right > row.right) {
      viewport.scrollLeft += person.right - row.right;
    }
  }, []);
  const selectionIsInDrawer =
    selectedNodeId !== undefined &&
    nodes.some((node) => node[entityPrimaryKeyProperty] === selectedNodeId);
  const selection =
    selectedNodeId === undefined
      ? undefined
      : `${selectionKey ?? ''}:${selectedNodeId}`;
  // The selection as this effect last saw it, read and written by the effect
  // alone: only a change of selection reveals, not a re-run for another
  // reason. Starts undefined, so a drawer that mounts with a selection in it
  // reveals that person.
  const seenSelectionRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const seenSelection = seenSelectionRef.current;
    seenSelectionRef.current = selection;
    if (selection === seenSelection) return;
    if (!selectionIsInDrawer) return;
    setIsExpanded(true);
    // A frame later, once the selected state has rendered.
    requestAnimationFrame(revealSelected);
  }, [selection, selectionIsInDrawer, setIsExpanded, revealSelected]);

  const [remeasureKey, setRemeasureKey] = useState(0);

  // The drawer can reorder without the selection changing (a sort value
  // decrypting, say), so check the selected person is still in view once the
  // people have settled.
  const handleLayoutAnimationComplete = useCallback(() => {
    setRemeasureKey((k) => k + 1);
    revealSelected();
  }, [revealSelected]);

  // The drawer is on screen whenever people are waiting, and, when it takes
  // people back, during a drag it accepts, so it can be dropped on. Carrying
  // a person over it opens it only for as long as they are there, without
  // changing what the participant chose.
  const isLeaving = !useIsPresent();
  const reduceMotion = usePrefersReducedMotion();
  const [hasArrived, setHasArrived] = useState(false);
  const [hasRested, setHasRested] = useState(false);
  const isShown = hasNodes || acceptsDrag;
  const isOpen =
    (hasRested && hasNodes && (!collapsible || isExpanded)) ||
    (willAccept && isOver);
  // A person carried over the drawer opens it before it has rested. It must
  // not close and open again when they are dropped into it.
  if (isOpen && !hasRested) setHasRested(true);

  useEffect(() => {
    if (!hasArrived) return undefined;
    // Timed by Motion, not by a timeout, so that it is skipped wherever
    // animation is turned off.
    const rest = animate(0, 1, {
      duration: reduceMotion ? 0 : REST_BEFORE_OPENING,
      onComplete: () => setHasRested(true),
    });
    return () => rest.stop();
  }, [hasArrived, reduceMotion]);

  // The row is on screen only while the drawer is open, so the selected person
  // is brought into view each time that it opens.
  useEffect(() => {
    if (!isOpen) return undefined;
    const frame = requestAnimationFrame(revealSelected);
    return () => cancelAnimationFrame(frame);
  }, [isOpen, revealSelected]);

  // It stays in the row until it has left the screen, and then gives up its
  // place there.
  const [isPresent, setIsPresent] = useState(isShown);
  if (isShown && !isPresent) setIsPresent(true);

  // A toggle unmounts the button that was pressed, so focus moves to the
  // control that replaces it.
  const pendingFocusRef = useRef<'close' | 'open' | null>(null);
  const focusOnMount =
    (control: 'close' | 'open') => (element: HTMLButtonElement | null) => {
      if (!element || pendingFocusRef.current !== control) return;
      pendingFocusRef.current = null;
      element.focus();
    };

  return (
    <>
      <span id={unplacedId} className="sr-only" lang="en">
        {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
        {`${nodes.length} unplaced`}
      </span>
      {isPresent && (
        <StageChrome zone="bottomCentre">
          <DrawerSurface
            // The next stage's drawer is another one, which comes on screen
            // for itself.
            key={`node-drawer-${unplacedId}`}
            isShown={isShown}
            isOpen={isOpen}
            isLeaving={isLeaving}
            isPressable={collapsible && hasNodes}
            onArrived={() => setHasArrived(true)}
            onLeft={() => {
              setHasArrived(false);
              setHasRested(false);
              setIsPresent(false);
            }}
            dropZoneProps={
              isDropZone
                ? {
                    'ref': dropProps.ref,
                    'data-zone-id': dropProps['data-zone-id'],
                  }
                : {}
            }
            dropState={!showsDrop ? 'none' : isOver ? 'over' : 'valid'}
            minimised={
              <button
                ref={focusOnMount('open')}
                type="button"
                disabled={!collapsible || isEmpty}
                aria-labelledby={`${unplacedId} ${toggleLabelId}`}
                aria-expanded={false}
                className="focusable flex items-center justify-center rounded-full enabled:cursor-pointer"
                onClick={() => {
                  pendingFocusRef.current = 'close';
                  setHasRested(true);
                  setIsExpanded(true);
                }}
              >
                <span
                  data-drawer-contents
                  className="flex h-16 w-max shrink-0 items-center gap-3 px-4.5"
                >
                  {hasNodes && <DrawerSwatches nodes={nodes} />}
                  <span aria-hidden className="text-xl font-extrabold">
                    {contentFormat.formatNumber(nodes.length)}
                  </span>
                  <ChevronUp className="size-6" aria-hidden />
                </span>
                <span id={toggleLabelId} className="sr-only" lang="en">
                  {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                  {'Expand drawer'}
                </span>
              </button>
            }
            closeButton={
              collapsible &&
              hasNodes && (
                <Fragment key="close">
                  <CornerButton
                    icon={<X />}
                    ref={focusOnMount('close')}
                    aria-labelledby={`${unplacedId} ${closeLabelId}`}
                    aria-expanded
                    onClick={() => {
                      pendingFocusRef.current = 'open';
                      setIsExpanded(false);
                    }}
                  />
                  <span id={closeLabelId} className="sr-only" lang="en">
                    {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                    {'Collapse drawer'}
                  </span>
                </Fragment>
              )
            }
          >
            {(canScroll) => (
              <ScrollArea
                ref={viewportRef}
                orientation="horizontal"
                // People moving to their new places briefly reach past the end
                // of a row that they fit in. That must not add a scrollbar or
                // cut them off before the drawer has shrunk around them.
                viewportClassName={canScroll ? undefined : 'overflow-visible'}
                fade={canScroll}
                remeasureKey={remeasureKey}
                data-testid="node-drawer-nodes"
              >
                <div
                  data-drawer-contents
                  // At least as wide as the empty drawer, whose contents need
                  // this much room.
                  className="flex w-max min-w-56 items-center justify-center gap-4 px-4.5 py-4"
                >
                  {isEmpty && (
                    // As tall as a person, so the empty drawer opens to a full
                    // row.
                    <div className="flex h-24 items-center">
                      <NodeDropAnimation />
                    </div>
                  )}
                  <AnimatePresence>
                    {nodes.map((node) => (
                      <DrawerNode
                        key={node[entityPrimaryKeyProperty]}
                        node={node}
                        dragSource={dragSource}
                        onLayoutAnimationComplete={
                          handleLayoutAnimationComplete
                        }
                        onClick={onNodeClick}
                        disabled={nodesDisabled}
                        selected={
                          selectedNodeId !== undefined &&
                          node[entityPrimaryKeyProperty] === selectedNodeId
                        }
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </ScrollArea>
            )}
          </DrawerSurface>
        </StageChrome>
      )}
    </>
  );
}

type Size = { width: number; height: number };

const NO_SIZE: Size = { width: 0, height: 0 };

const updateSize = (current: Size, changes: Partial<Size>): Size => {
  const next = { ...current, ...changes };
  return next.width === current.width && next.height === current.height
    ? current
    : next;
};

// Rounded up, so that a row of people never overflows by part of a pixel.
const layoutSize = (element: HTMLElement): Size => {
  const { width, height } = getComputedStyle(element);
  return {
    width: Math.ceil(parseFloat(width)) || 0,
    height: Math.ceil(parseFloat(height)) || 0,
  };
};

const findSized = (contents: HTMLElement | null) =>
  contents?.querySelector<HTMLElement>('[data-drawer-contents]');

/** Reports an element's size when it mounts and whenever it changes. */
function observeSize(element: HTMLElement, report: (size: Size) => void) {
  const measure = () => report(layoutSize(element));
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  return () => observer.disconnect();
}

type DrawerSurfaceProps = {
  isShown: boolean;
  isOpen: boolean;
  /** Whether the drawer's stage is being left, and so fading out. */
  isLeaving: boolean;
  /** Whether pressing the collapsed drawer opens it. */
  isPressable: boolean;
  /** Called when the drawer has come on screen. */
  onArrived: () => void;
  /** Called once the drawer has left the screen. */
  onLeft: () => void;
  dropZoneProps: {
    'ref'?: (element: HTMLElement | null) => void;
    'data-zone-id'?: string;
  };
  dropState: 'none' | 'valid' | 'over';
  /**
   * The contents of the collapsed drawer. In these and in the open contents,
   * the element marked `data-drawer-contents` is the one that the drawer is
   * sized to.
   */
  minimised: ReactNode;
  /** On the open drawer's corner. */
  closeButton: ReactNode;
  /** The contents of the open drawer, given whether they are cut off. */
  children: (canScroll: boolean) => ReactNode;
};

/**
 * The drawer's surface, which grows from the collapsed button into the open
 * drawer and shrinks back, in the same way as the prompt on a canvas.
 *
 * Its place in the row takes the size that it is changing to at once. That
 * place is the drop zone, so the zone never moves out from under a person who
 * is being dragged, and a stage that keeps clear of the row moves once. Only
 * the visible surface springs.
 */
function DrawerSurface({
  isShown,
  isOpen,
  isLeaving,
  isPressable,
  onArrived,
  onLeft,
  dropZoneProps: { ref: dropRef, ...dropZoneProps },
  dropState,
  minimised,
  closeButton,
  children,
}: DrawerSurfaceProps) {
  const reduceMotion = usePrefersReducedMotion();
  const morph = morphTransition(reduceMotion);
  const [offScreenY] = useState(offScreen);
  // A drawer whose stage has gone is already invisible, and must not take up
  // room in the row while the next stage's drawer comes in.
  const isInRow = useIsPresent();
  const morphRef = useRef(morph);
  useLayoutEffect(() => {
    morphRef.current = morph;
  });

  // The size that each state's contents would like, which the row may limit.
  // Both are kept, because contents that are shown again before they have
  // faded out are not mounted, and so not measured, again.
  const [closedSize, setClosedSize] = useState(NO_SIZE);
  const [openSize, setOpenSize] = useState(NO_SIZE);
  const measureClosed = useCallback((contents: HTMLElement | null) => {
    const element = findSized(contents);
    if (!element) return undefined;
    return observeSize(element, (next) =>
      setClosedSize((current) => updateSize(current, next)),
    );
  }, []);
  // The row of people says how wide it would like to be, and the scrollable
  // area around it how tall, since a scrollbar adds to its height.
  const measureOpen = useCallback((contents: HTMLElement | null) => {
    const row = findSized(contents);
    if (!contents || !row) return undefined;
    const stopWidth = observeSize(row, (next) =>
      setOpenSize((current) => updateSize(current, { width: next.width })),
    );
    const stopHeight = observeSize(contents, (next) =>
      setOpenSize((current) => updateSize(current, { height: next.height })),
    );
    return () => {
      stopWidth();
      stopHeight();
    };
  }, []);
  const wanted = isOpen ? openSize : closedSize;

  // The size that the row allows. The open contents keep theirs while they
  // fade out of the shrinking drawer.
  const [size, setSize] = useState(NO_SIZE);
  const [openWidth, setOpenWidth] = useState(0);
  const zoneElementRef = useRef<HTMLDivElement | null>(null);
  const zoneRef = useCallback(
    (zone: HTMLDivElement | null) => {
      zoneElementRef.current = zone;
      dropRef?.(zone);
    },
    [dropRef],
  );
  useLayoutEffect(() => {
    const zone = zoneElementRef.current;
    if (!zone || wanted.width === 0) return undefined;
    return observeSize(zone, (next) => {
      setSize((current) => updateSize(current, next));
      if (isOpen) setOpenWidth(next.width);
    });
  }, [wanted, isOpen]);

  const width = useMotionValue(0);
  const height = useMotionValue(0);
  const borderRadius = useMotionValue(OPEN_RADIUS);
  const hasSizeRef = useRef(false);
  useLayoutEffect(() => {
    if (size.width === 0) return;
    const targets = [
      [width, size.width],
      [height, size.height],
      [borderRadius, isOpen ? OPEN_RADIUS : size.height / 2],
    ] as const;
    // It arrives on screen at its own size.
    const isFirst = !hasSizeRef.current;
    hasSizeRef.current = true;
    for (const [value, target] of targets) {
      if (isFirst) value.jump(target);
      else animate(value, target, morphRef.current);
    }
  }, [size, isOpen, width, height, borderRadius]);

  // A drawer that is open when it is emptied collapses in its place first, and
  // only then leaves the screen.
  const [previous, setPrevious] = useState({ isShown, isOpen });
  const [collapsesFirst, setCollapsesFirst] = useState(false);
  if (previous.isShown !== isShown || previous.isOpen !== isOpen) {
    setPrevious({ isShown, isOpen });
    if (isShown) setCollapsesFirst(false);
    else if (previous.isShown) setCollapsesFirst(previous.isOpen);
  }

  return (
    <motion.div
      ref={zoneRef}
      {...dropZoneProps}
      data-drop-target-valid={dropState !== 'none' || undefined}
      data-drop-target-over={dropState === 'over' || undefined}
      inert={!isShown || isLeaving}
      // The bottom row is outside the stage, so the drawer fades by itself, in
      // step with the stage.
      initial={false}
      animate={{ opacity: isLeaving ? 0 : 1 }}
      transition={stageFade}
      className={cx(
        'relative min-w-0',
        !isInRow && 'hidden',
        // Three people and half of the next, which shows that there are more.
        isOpen ? 'max-w-[min(100%,--spacing(100.5))]' : 'max-w-full',
      )}
    >
      <div aria-hidden className="max-w-full" style={wanted} />
      <motion.div
        initial={{ y: offScreenY }}
        animate={{ y: isShown ? 0 : offScreenY }}
        transition={
          collapsesFirst
            ? morphTransition(reduceMotion, springs.heavy.visualDuration)
            : morph
        }
        // It has arrived when it first reaches its place, before the spring has
        // settled.
        onUpdate={({ y }) => {
          if (isShown && parseFloat(String(y)) <= 0) onArrived();
        }}
        onAnimationComplete={() => {
          if (isShown) onArrived();
          else onLeft();
        }}
        className="absolute inset-0 flex items-end justify-center"
      >
        <motion.div
          // Its place moves, as the button is centred on the row and the open
          // drawer stands on the row's bottom edge. This is not the element
          // that changes size, because Motion alters the corners of an element
          // that it moves in this way.
          layout="position"
          transition={{ layout: morph }}
          className="shrink-0"
        >
          <motion.div
            style={{ width, height, borderRadius }}
            className={cx(
              'publish-colors effect-shadow-lg relative bg-(--drawer-bg) transition-[--drawer-bg]',
              dropBackgrounds[dropState],
              isPressable &&
                !isOpen &&
                dropState === 'none' &&
                HOVER_BACKGROUND,
            )}
          >
            <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    key="open"
                    ref={measureOpen}
                    // The contents of both states are layers of their own that
                    // keep their size, so that the browser moves them with the
                    // surface and does not draw them again in every frame.
                    className="absolute bottom-0 left-1/2 -translate-x-1/2 will-change-transform"
                    style={{ width: openWidth || 'max-content' }}
                    {...morphContents('open', reduceMotion)}
                  >
                    {children(openWidth > 0 && openSize.width > openWidth)}
                  </motion.div>
                )}
              </AnimatePresence>
              <SurfaceBorder />
            </div>
            <AnimatePresence initial={false}>
              {isOpen ? (
                closeButton
              ) : (
                <motion.div
                  key="minimised"
                  ref={measureClosed}
                  className="absolute top-1/2 left-1/2 -translate-1/2 will-change-transform"
                  {...morphContents('minimised', reduceMotion)}
                >
                  {minimised}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
