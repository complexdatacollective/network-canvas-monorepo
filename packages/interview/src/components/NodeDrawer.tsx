'use client';

import { ChevronUp } from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';

import CloseButton from '@codaco/fresco-ui/CloseButton';
import { useDropTarget } from '@codaco/fresco-ui/dnd/dnd';
import { exitTween, reduced, springs } from '@codaco/fresco-ui/motion';
import NodeDropAnimation from '@codaco/fresco-ui/NodeDropAnimation';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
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
  /** When true, drawer is absolutely positioned (for Sociogram canvas overlay). Defaults to false (inline flex). */
  floating?: boolean;
  /**
   * When provided, the drawer registers as a DnD drop target so dragged nodes
   * can be returned to it (e.g. unplacing a placed sociogram node). Also makes
   * the drawer manually expandable while empty, illuminates its tab during a
   * compatible drag, and expands it when that drag reaches the tab.
   */
  dropTarget?: DropTargetProp;
  /**
   * False keeps the drawer open whenever it holds people and drops the tab
   * that collapses it, as a bin stage in select mode needs so the person
   * being placed stays in view.
   */
  collapsible?: boolean;
  /** The person shown as the one being placed. */
  selectedNodeId?: string;
  /** Called when a person who cannot be dragged is tapped. */
  onNodeClick?: (node: NcNode) => void;
  /**
   * Changes when the selected person should be brought back into view even
   * if they are still the one selected, as on a new prompt.
   */
  selectionKey?: string;
};

// Where the drawer waits while it has no one in it: below the bottom edge.
const HIDDEN_OFFSET = 120;
// The interview theme's `rounded` and `rounded-full` radii, given as numbers
// so the open and closed shapes morph without distorting.
const OPEN_RADIUS = 32;
const CLOSED_RADIUS = 28;
// The drawer's background is read through `--drawer-bg`, so the swatches in
// its button can separate themselves in whatever colour it currently has.
const restingBackground = '[--drawer-bg:var(--surface)]';
const activeDropTargetBackground =
  '[--drawer-bg:color-mix(in_oklab,var(--surface)_70%,var(--accent)_30%)]';
const activeDropTargetOverBackground =
  '[--drawer-bg:color-mix(in_oklab,var(--surface)_20%,var(--accent)_80%)]';

export default function NodeDrawer({
  nodes,
  dragSource,
  expanded,
  onExpandedChange,
  floating = false,
  dropTarget,
  collapsible = true,
  selectedNodeId,
  onNodeClick,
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
  const canExpandWhenEmpty = !!dropTarget;

  const { dropProps, isOver, willAccept } = useDropTarget({
    id: 'node-drawer',
    ...(dropTarget
      ? toDropTargetOptions(dropTarget)
      : { accepts: [], announcedName: 'Drawer' }),
    disabled: !dropTarget,
  });

  // Hover expansion is temporary, so leaving the drawer restores the canvas
  // without mutating the participant's chosen state.
  const isExpandedEffective = isExpanded || isOver;
  const dropZoneId = dropTarget ? dropProps['data-zone-id'] : undefined;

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

  const [isLayoutAnimating, setIsLayoutAnimating] = useState(false);
  // The node count the layout animation last started for. Undefined at first,
  // so a drawer that mounts with nodes animates them in.
  const [animatedNodeCount, setAnimatedNodeCount] = useState<
    number | undefined
  >(undefined);

  if (nodes.length !== animatedNodeCount) {
    setAnimatedNodeCount(nodes.length);
    if (nodes.length > 0 && !isLayoutAnimating) {
      setIsLayoutAnimating(true);
    }
  }

  // Safety timeout in case onLayoutAnimationComplete doesn't fire
  // (e.g. no nodes actually moved).
  useEffect(() => {
    if (!isLayoutAnimating) return undefined;
    const timeout = setTimeout(() => setIsLayoutAnimating(false), 500);
    return () => clearTimeout(timeout);
  }, [isLayoutAnimating]);

  const [remeasureKey, setRemeasureKey] = useState(0);

  // The drawer can reorder without the selection changing (a sort value
  // decrypting, say), so check the selected person is still in view once the
  // people have settled.
  const handleLayoutAnimationComplete = useCallback(() => {
    setIsLayoutAnimating(false);
    setRemeasureKey((k) => k + 1);
    revealSelected();
  }, [revealSelected]);

  // The button is on screen whenever people are waiting, and, when the drawer
  // takes people back, during a drag it accepts, so an empty drawer slides
  // back in to be dropped on.
  const isShown = hasNodes || (canExpandWhenEmpty && (willAccept || isOver));
  const isOpen = isShown && (collapsible ? isExpandedEffective : hasNodes);

  // A toggle unmounts the button that was pressed, so focus moves to the
  // control that replaces it.
  const pendingFocusRef = useRef<'close' | 'open' | null>(null);
  const focusOnMount =
    (control: 'close' | 'open') => (element: HTMLButtonElement | null) => {
      if (!element || pendingFocusRef.current !== control) return;
      pendingFocusRef.current = null;
      element.focus();
    };

  const reduceMotion = usePrefersReducedMotion();
  const dropTargetBackground =
    willAccept &&
    (isOver ? activeDropTargetOverBackground : activeDropTargetBackground);

  const unplacedLabel = (
    <span id={unplacedId} className="sr-only" lang="en">
      {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
      {`${nodes.length} unplaced`}
    </span>
  );

  return (
    <LayoutGroup>
      <div
        className={cx(
          'pointer-events-none z-10 flex justify-center pb-6',
          floating ? 'absolute inset-x-0 bottom-0' : 'w-full shrink-0',
        )}
      >
        {/* The drop zone is never transformed, so it measures where the
            drawer sits even while the drawer is off screen. */}
        <div
          {...(dropTarget ? dropProps : {})}
          data-zone-id={dropZoneId}
          inert={!isShown}
          className={cx(
            'flex justify-center',
            isShown && 'pointer-events-auto',
            isOpen
              ? 'tablet-landscape:min-w-sm tablet-landscape:w-fit w-full max-w-2xl'
              : 'w-fit',
          )}
        >
          <motion.div
            layout
            initial={{ y: HIDDEN_OFFSET, opacity: 0 }}
            animate={{
              y: isShown ? 0 : HIDDEN_OFFSET,
              opacity: isShown ? 1 : 0,
            }}
            transition={{
              // The drawer is a large surface, so it opens, closes and
              // arrives with the weight of the heavy spring.
              layout: reduced(springs.heavy, reduceMotion),
              // Leaving waits for the drawer to close into the button first.
              default: reduced(
                isShown
                  ? springs.heavy
                  : {
                      ...exitTween,
                      delay: springs.heavy.visualDuration,
                    },
                reduceMotion,
              ),
            }}
            style={{ borderRadius: isOpen ? OPEN_RADIUS : CLOSED_RADIUS }}
            data-drop-target-valid={willAccept || undefined}
            data-drop-target-over={isOver || undefined}
            className={cx(
              'publish-colors relative overflow-hidden bg-(--drawer-bg) drop-shadow-xl transition-colors',
              restingBackground,
              dropTargetBackground,
              isOpen && 'w-full',
            )}
          >
            {unplacedLabel}
            <AnimatePresence initial={false} mode="popLayout">
              {isOpen ? (
                <motion.div
                  key="open"
                  layout
                  className="relative"
                  initial={{ opacity: 0 }}
                  animate={{
                    opacity: 1,
                    transition: reduced(
                      { duration: 0.15, delay: 0.12 },
                      reduceMotion,
                    ),
                  }}
                  exit={{
                    opacity: 0,
                    transition: reduced({ duration: 0.1 }, reduceMotion),
                  }}
                >
                  <ScrollArea
                    ref={viewportRef}
                    orientation="horizontal"
                    fade
                    remeasureKey={remeasureKey}
                    viewportClassName={cx(
                      'flex items-center gap-4 p-4',
                      collapsible && 'pe-14',
                    )}
                  >
                    {isEmpty ? (
                      // Matches the height of a drawer node so the empty
                      // drawer opens to a full row.
                      <div className="flex min-h-24 w-full items-center justify-center px-8 text-sm opacity-70">
                        <NodeDropAnimation />
                        <span className="sr-only" lang="en">
                          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                          {'Drop here to remove'}
                        </span>
                      </div>
                    ) : (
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
                            selected={
                              selectedNodeId !== undefined &&
                              node[entityPrimaryKeyProperty] === selectedNodeId
                            }
                          />
                        ))}
                      </AnimatePresence>
                    )}
                  </ScrollArea>
                  {collapsible ? (
                    <CloseButton
                      ref={focusOnMount('close')}
                      size="sm"
                      aria-labelledby={`${unplacedId} ${closeLabelId}`}
                      className="absolute inset-e-2 top-2"
                      aria-expanded
                      onClick={() => {
                        pendingFocusRef.current = 'open';
                        setIsExpanded(false);
                      }}
                    />
                  ) : null}
                  <span id={closeLabelId} className="sr-only" lang="en">
                    {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                    {'Collapse drawer'}
                  </span>
                </motion.div>
              ) : (
                <motion.button
                  key="closed"
                  ref={focusOnMount('open')}
                  layout
                  type="button"
                  initial={{ opacity: 0 }}
                  animate={{
                    opacity: 1,
                    transition: reduced(
                      { duration: 0.15, delay: 0.12 },
                      reduceMotion,
                    ),
                  }}
                  exit={{
                    opacity: 0,
                    transition: reduced({ duration: 0.1 }, reduceMotion),
                  }}
                  onClick={() => {
                    pendingFocusRef.current = 'close';
                    setIsExpanded(true);
                  }}
                  disabled={!collapsible || isEmpty}
                  className="focusable flex h-14 min-w-32 items-center justify-center gap-3 ps-3 pe-4"
                  aria-labelledby={`${unplacedId} ${toggleLabelId}`}
                  aria-expanded={false}
                >
                  <DrawerSwatches nodes={nodes} />
                  <span aria-hidden className="text-lg font-extrabold">
                    {contentFormat.formatNumber(nodes.length)}
                  </span>
                  <ChevronUp className="size-7" aria-hidden />
                  <span id={toggleLabelId} className="sr-only" lang="en">
                    {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
                    {'Expand drawer'}
                  </span>
                </motion.button>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </LayoutGroup>
  );
}
