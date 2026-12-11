'use client';

import { ChevronUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  type Ref,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import CloseButton from '@codaco/fresco-ui/CloseButton';
import { useDndStore, useDropTarget } from '@codaco/fresco-ui/dnd/dnd';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import {
  defineToolbarChild,
  ToolbarButton,
} from '@codaco/fresco-ui/SegmentedToolbar';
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
   * drag it accepts, the drawer's segment appears even when no one is waiting,
   * and lights up, more strongly while the person is over it.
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
   * Shows the people dimmed, so that they can be neither dragged nor tapped,
   * as they are while a prompt does not let nodes be placed.
   */
  nodesDisabled?: boolean;
  /**
   * Changes when the selected person should be brought back into view even
   * if they are still the one selected, as on a new prompt.
   */
  selectionKey?: string;
  /**
   * Sizes the open drawer to the people in it rather than to a queue, as for
   * the one person being placed, with its close button on its corner.
   */
  fit?: boolean;
};

// Where the open drawer comes from and goes to: below the bottom edge.
const HIDDEN_OFFSET = 120;
// The drawer's background is read through `--drawer-bg`, so the swatches in
// its button can separate themselves in whatever colour it currently has.
const restingBackground = '[--drawer-bg:var(--surface)]';
const activeDropTargetBackground =
  '[--drawer-bg:color-mix(in_oklab,var(--surface)_70%,var(--accent)_30%)]';
const activeDropTargetOverBackground =
  '[--drawer-bg:color-mix(in_oklab,var(--surface)_20%,var(--accent)_80%)]';

/**
 * The people waiting to be placed. Collapsed, it is a segment of the
 * navigation cluster that shows their colours and how many there are. Open, it
 * replaces that segment with a row of them in the centre of the bottom row,
 * which floats over the stage.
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
  fit = false,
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

  // The segment is on screen whenever people are waiting, and, when the drawer
  // takes people back, during a drag it accepts, so it can be dropped on. A
  // drag does not open the drawer: opening it would move the drop target out
  // from under the person being dragged.
  const isShown = hasNodes || acceptsDrag;
  // Only someone waiting can be shown in the open drawer.
  const isOpen = hasNodes && (!collapsible || isExpanded);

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

  // The drawer is a drop target wherever it is shown, collapsed or open.
  const dropZoneProps = dropTarget
    ? { 'ref': dropProps.ref, 'data-zone-id': dropZoneId }
    : {};
  const dropTargetState = {
    'data-drop-target-valid': willAccept || undefined,
    'data-drop-target-over': isOver || undefined,
  };

  if (!isShown) return unplacedLabel;

  if (!isOpen) {
    return (
      <>
        {unplacedLabel}
        <StageChrome zone="cluster">
          <DrawerSegment
            key="node-drawer"
            ref={focusOnMount('open')}
            dropZoneProps={dropZoneProps}
            {...dropTargetState}
            className={cx(restingBackground, dropTargetBackground)}
            nodes={nodes}
            count={contentFormat.formatNumber(nodes.length)}
            disabled={!collapsible || isEmpty}
            aria-labelledby={`${unplacedId} ${toggleLabelId}`}
            onClick={() => {
              pendingFocusRef.current = 'close';
              setIsExpanded(true);
            }}
          />
        </StageChrome>
        <span id={toggleLabelId} className="sr-only" lang="en">
          {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
          {'Expand drawer'}
        </span>
      </>
    );
  }

  return (
    <>
      {unplacedLabel}
      <StageChrome zone="bottomCentre">
        <motion.div
          key="node-drawer"
          {...dropZoneProps}
          {...dropTargetState}
          initial={{ y: HIDDEN_OFFSET, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: HIDDEN_OFFSET, opacity: 0 }}
          // The drawer is a large surface, so it arrives and leaves with the
          // weight of the heavy spring.
          transition={reduced(springs.heavy, reduceMotion)}
          className={cx(
            'publish-colors relative max-w-2xl min-w-0 rounded bg-(--drawer-bg) drop-shadow-xl transition-colors',
            fit ? 'w-fit' : 'tablet-landscape:min-w-sm w-full overflow-hidden',
            restingBackground,
            dropTargetBackground,
          )}
        >
          <ScrollArea
            ref={viewportRef}
            orientation="horizontal"
            fade
            remeasureKey={remeasureKey}
            viewportClassName={cx(
              'flex items-center gap-4 p-4',
              collapsible && !fit && 'pe-14',
            )}
            data-testid="node-drawer-nodes"
          >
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
          </ScrollArea>
          {collapsible && (
            <CloseButton
              ref={focusOnMount('close')}
              size="sm"
              aria-labelledby={`${unplacedId} ${closeLabelId}`}
              className={cx(
                'absolute',
                fit ? '-inset-e-3 -top-3' : 'inset-e-2 top-2',
              )}
              aria-expanded
              onClick={() => {
                pendingFocusRef.current = 'open';
                setIsExpanded(false);
              }}
            />
          )}
          <span id={closeLabelId} className="sr-only" lang="en">
            {/* oxlint-disable-next-line formatjs/no-literal-string-in-jsx -- screen-reader text stays English */}
            {'Collapse drawer'}
          </span>
        </motion.div>
      </StageChrome>
    </>
  );
}

type DrawerSegmentProps = {
  'ref'?: Ref<HTMLButtonElement>;
  'nodes': NcNode[];
  'count': string;
  'dropZoneProps': {
    'ref'?: Ref<HTMLButtonElement>;
    'data-zone-id'?: string;
  };
  'className'?: string;
  'disabled': boolean;
  'onClick': () => void;
  'aria-labelledby': string;
  'data-drop-target-valid'?: true;
  'data-drop-target-over'?: true;
};

/**
 * The collapsed drawer, as a segment of the navigation cluster: the colours of
 * the people waiting, how many there are, and an arrow that opens it.
 */
const DrawerSegment = defineToolbarChild(function DrawerSegment({
  ref,
  nodes,
  count,
  dropZoneProps,
  className,
  ...props
}: DrawerSegmentProps) {
  // The button is both the toolbar's control and the drawer's drop zone.
  const dropRef = dropZoneProps.ref;
  const setButton = useCallback(
    (element: HTMLButtonElement | null) => {
      for (const target of [ref, dropRef]) {
        if (typeof target === 'function') target(element);
        else if (target) target.current = element;
      }
    },
    [ref, dropRef],
  );

  return (
    <ToolbarButton
      ref={setButton}
      {...props}
      data-zone-id={dropZoneProps['data-zone-id']}
      aria-expanded={false}
      className={cx(
        'publish-colors gap-3 bg-(--drawer-bg) ps-3 pe-4 transition-colors',
        className,
      )}
    >
      <DrawerSwatches nodes={nodes} />
      <span aria-hidden className="text-lg font-extrabold">
        {count}
      </span>
      <ChevronUp className="size-6" aria-hidden />
    </ToolbarButton>
  );
});
