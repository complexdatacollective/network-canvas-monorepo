'use client';

import { ChevronUp } from 'lucide-react';
import { animate, AnimatePresence, motion, useMotionValue } from 'motion/react';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import CloseButton from '@codaco/fresco-ui/CloseButton';
import { useDndStore, useDropTarget } from '@codaco/fresco-ui/dnd/dnd';
import NodeDropAnimation from '@codaco/fresco-ui/NodeDropAnimation';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import { floatingBorderVariants } from '@codaco/fresco-ui/styles/controlVariants';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import DrawerNode from '../interfaces/Sociogram/DrawerNode';
import DrawerSwatches from '../interfaces/Sociogram/DrawerSwatches';
import { useContentFormat } from '../localization/useContentFormat';
import {
  type DragSourceProp,
  type DropTargetProp,
  toDropTargetOptions,
} from './dragAndDropProps';
import { morphContents, morphTransition, OPEN_RADIUS } from './morph';
import { StageChrome } from './StageChrome';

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

// Where the drawer waits off screen, below its place in the bottom row: past
// the bottom edge even from the row above the navigation on a narrow screen.
const OFF_SCREEN = '15rem';
// The drawer's background is read through `--drawer-bg`, so the swatches in
// its button can separate themselves in whatever colour it currently has.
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

  const { dropProps, isOver, willAccept } = useDropTarget({
    id: 'node-drawer',
    ...(dropTarget
      ? toDropTargetOptions(dropTarget)
      : { accepts: [], announcedName: 'Drawer' }),
    disabled: !dropTarget,
  });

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
  const isShown = hasNodes || acceptsDrag;
  const isOpen =
    (hasNodes && (!collapsible || isExpanded)) || (willAccept && isOver);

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
            key="node-drawer"
            isShown={isShown}
            isOpen={isOpen}
            onLeft={() => setIsPresent(false)}
            dropZoneProps={
              dropTarget
                ? {
                    'ref': dropProps.ref,
                    'data-zone-id': dropProps['data-zone-id'],
                  }
                : {}
            }
            dropState={!willAccept ? 'none' : isOver ? 'over' : 'valid'}
            minimised={
              <button
                ref={focusOnMount('open')}
                type="button"
                disabled={!collapsible || isEmpty}
                aria-labelledby={`${unplacedId} ${toggleLabelId}`}
                aria-expanded={false}
                className="focusable flex size-full items-center justify-center rounded-full"
                onClick={() => {
                  pendingFocusRef.current = 'close';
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
                <>
                  <CloseButton
                    ref={focusOnMount('close')}
                    variant="default-inverted"
                    size="sm"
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
                </>
              )
            }
          >
            <ScrollArea
              ref={viewportRef}
              orientation="horizontal"
              fade
              remeasureKey={remeasureKey}
              data-testid="node-drawer-nodes"
            >
              <div
                data-drawer-contents
                className="flex w-max min-w-(--drawer-closed-width) items-center justify-center gap-4 px-4.5 py-4"
              >
                {isEmpty && (
                  // As tall as a person, so the empty drawer opens to a full
                  // row.
                  <div className="flex h-24 items-center px-4">
                    <NodeDropAnimation />
                  </div>
                )}
                <AnimatePresence>
                  {nodes.map((node) => (
                    <DrawerNode
                      key={node[entityPrimaryKeyProperty]}
                      node={node}
                      dragSource={dragSource}
                      onLayoutAnimationComplete={handleLayoutAnimationComplete}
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
  /** The contents of the open drawer. */
  children: ReactNode;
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
  onLeft,
  dropZoneProps: { ref: dropRef, ...dropZoneProps },
  dropState,
  minimised,
  closeButton,
  children,
}: DrawerSurfaceProps) {
  const reduceMotion = usePrefersReducedMotion();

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
      else animate(value, target, morphTransition(reduceMotion));
    }
  }, [size, isOpen, reduceMotion, width, height, borderRadius]);

  const zoneStyle: CSSProperties & { '--drawer-closed-width': string } = {
    '--drawer-closed-width': `${closedSize.width}px`,
  };

  return (
    <div
      ref={zoneRef}
      {...dropZoneProps}
      data-drop-target-valid={dropState !== 'none' || undefined}
      data-drop-target-over={dropState === 'over' || undefined}
      inert={!isShown}
      style={zoneStyle}
      className="relative max-w-full min-w-0"
    >
      <div aria-hidden className="max-w-full" style={wanted} />
      <motion.div
        initial={{ y: OFF_SCREEN }}
        animate={{ y: isShown ? '0rem' : OFF_SCREEN }}
        exit={{ y: OFF_SCREEN }}
        transition={morphTransition(reduceMotion)}
        onAnimationComplete={() => {
          if (!isShown) onLeft();
        }}
        className="absolute inset-0 flex items-end justify-center"
      >
        <motion.div
          // Its place moves, as the button is centred on the row and the open
          // drawer stands on the row's bottom edge. This is not the element
          // that changes size, because Motion alters the corners of an element
          // that it moves in this way.
          layout="position"
          transition={{ layout: morphTransition(reduceMotion) }}
          className="shrink-0"
        >
          <motion.div
            style={{ width, height, borderRadius }}
            className={cx(
              'publish-colors effect-shadow-lg relative bg-(--drawer-bg) transition-colors',
              dropBackgrounds[dropState],
            )}
          >
            <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    key="open"
                    ref={measureOpen}
                    className="absolute bottom-0 left-1/2 -translate-x-1/2"
                    style={{ width: openWidth || 'max-content' }}
                    {...morphContents('open', reduceMotion)}
                  >
                    {children}
                  </motion.div>
                )}
              </AnimatePresence>
              {/* Over the contents, so that it takes no room from them. */}
              <div
                aria-hidden
                className={cx(
                  'pointer-events-none absolute inset-0 rounded-[inherit]',
                  floatingBorderVariants(),
                )}
              />
            </div>
            <AnimatePresence initial={false}>
              {isOpen ? (
                closeButton && (
                  <motion.div
                    key="close"
                    className="absolute -inset-e-3.5 -top-3.5"
                    {...morphContents('open', reduceMotion)}
                  >
                    {closeButton}
                  </motion.div>
                )
              ) : (
                <motion.div
                  key="minimised"
                  ref={measureClosed}
                  className="absolute inset-0"
                  {...morphContents('minimised', reduceMotion)}
                >
                  {minimised}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
}
