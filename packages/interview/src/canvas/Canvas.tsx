'use client';

import { clamp } from 'es-toolkit';
import {
  type ReactNode,
  type RefCallback,
  useCallback,
  useEffect,
  useRef,
} from 'react';

import { useDropTarget } from '@codaco/fresco-ui/dnd/dnd';
import type { DragMetadata, DropOutcome } from '@codaco/fresco-ui/dnd/types';
import { cx } from '@codaco/fresco-ui/utils/cva';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import {
  type DragSourceProp,
  readDraggedNodes,
} from '../components/dragAndDropProps';
import type { DropSound } from '../sounds/InteractionSounds';
import CanvasNode, { type NodeActivationDetails } from './CanvasNode';
import EdgeLayer from './EdgeLayer';
import type { CanvasNodeDragEnd } from './useCanvasDrag';
import type { CanvasStoreApi } from './useCanvasStore';

/**
 * How far apart, in normalized canvas space, the people dropped together are
 * placed.
 */
const PLACEMENT_OFFSET = 0.02;

/** Which interaction, if any, makes a node a toggle for the current prompt. */
export type NodeToggle = 'edge' | 'highlight' | null;

/**
 * Mirrors what activating a node actually does. An edge prompt toggles the
 * pending source, a highlight prompt toggles the attribute, and a display-only
 * prompt — one that sets `highlight.variable` for colour but leaves
 * `allowHighlighting` off — toggles nothing, so its nodes are not selectable
 * at all.
 */
export function nodeSelectedForToggle(
  toggle: NodeToggle,
  state: { highlighted: boolean; isEdgeSource: boolean },
): boolean {
  switch (toggle) {
    case 'edge':
      return state.isEdgeSource;
    case 'highlight':
      return state.highlighted;
    case null:
    default:
      return false;
  }
}

type CanvasProps = {
  background: ReactNode;
  backgroundClassName?: string;
  underlays?: ReactNode;
  foreground?: ReactNode;
  nodes: NcNode[];
  edges: NcEdge[];
  store: CanvasStoreApi;
  selectedNodeId: string | null;
  highlightAttribute?: string;
  onNodeSelect?: (nodeId: string, details: NodeActivationDetails) => void;
  /**
   * Which interaction, if any, makes a node a toggle for this prompt. A
   * display-only highlight still colours nodes but cannot be operated, so it
   * must not be announced as something that can be pressed.
   */
  nodeToggle?: NodeToggle;
  onNodeDragEnd?: CanvasNodeDragEnd;
  /** Places a node dropped from outside; says whether it took it. */
  onDrop?: (nodeId: string, position: { x: number; y: number }) => DropOutcome;
  allowRepositioning?: boolean;
  disabled?: boolean;
  simulation?: {
    moveNode: (nodeId: string, position: { x: number; y: number }) => void;
    releaseNode: (nodeId: string) => void;
  } | null;
  /**
   * Offers each node to drop targets outside the canvas (such as the drawer
   * of people not yet placed) while it is dragged.
   */
  nodeDragSource?: DragSourceProp;
  /** Keyboard equivalent of dragging a node off the canvas (Delete/Backspace). */
  onNodeRemove?: ((nodeId: string) => void) | null;
};

export default function Canvas({
  background,
  backgroundClassName,
  underlays,
  foreground,
  nodes,
  edges,
  store,
  selectedNodeId,
  highlightAttribute,
  onNodeSelect,
  nodeToggle = null,
  onNodeDragEnd,
  onDrop,
  allowRepositioning = true,
  disabled = false,
  simulation = null,
  nodeDragSource,
  onNodeRemove = null,
}: CanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);

  // Track canvas dimensions so the store can compute boundary margins
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      store.getState().setCanvasDimensions({ width, height });
    });

    observer.observe(canvas);
    return () => observer.disconnect();
  }, [store]);

  // Track pointer position via a document-level listener.
  // React's onPointerMove on the canvas div does NOT fire during DnD drags
  // because useDragSource calls setPointerCapture on the dragged element,
  // redirecting all pointer events away from the canvas.
  useEffect(() => {
    const handler = (e: PointerEvent) => {
      lastPointerPosRef.current = { x: e.clientX, y: e.clientY };
    };
    document.addEventListener('pointermove', handler);
    return () => document.removeEventListener('pointermove', handler);
  }, []);

  // Places everyone dropped where the pointer was released, each a little
  // below and to the side of the one before, so that nobody hides anyone
  // else. Says whether anyone was placed.
  const handleDrop = useCallback(
    async (items: readonly DragMetadata[]) => {
      if (!onDrop) return false;
      let position = { x: 0.5, y: 0.5 };
      const canvas = canvasRef.current;
      const pointer = lastPointerPosRef.current;

      if (canvas && pointer) {
        const rect = canvas.getBoundingClientRect();
        position = {
          x: clamp((pointer.x - rect.left) / rect.width, 0, 1),
          y: clamp((pointer.y - rect.top) / rect.height, 0, 1),
        };
      }

      let placed = false;
      for (const [index, node] of readDraggedNodes(items).entries()) {
        const offset = index * PLACEMENT_OFFSET;
        const taken = await onDrop(node[entityPrimaryKeyProperty], {
          x: clamp(position.x + offset, 0, 1),
          y: clamp(position.y + offset, 0, 1),
        });
        placed = taken !== false || placed;
      }
      return placed;
    },
    [onDrop],
  );

  const { dropProps } = useDropTarget({
    id: 'sociogram-canvas',
    accepts: ['UNPOSITIONED_NODE'],
    announcedName: 'Placement area',
    dropFeedback: 'drop-node' satisfies DropSound,
    onDrop: handleDrop,
    disabled,
  });

  // Extract the stable ref function to avoid recreating merged ref on every render
  const dropRef = dropProps.ref;
  const mergedRef: RefCallback<HTMLDivElement> = useCallback(
    (el) => {
      canvasRef.current = el;
      dropRef(el);
    },
    [dropRef],
  );

  return (
    <div
      ref={mergedRef}
      // Nodes, edges and hulls sit where the participant put them, by stored
      // coordinates, in either reading direction: the right-to-left mirror
      // check leaves the canvas out.
      data-direction-exempt
      className="relative size-full"
      role="application"
      aria-label={dropProps['aria-label']}
      data-zone-id={dropProps['data-zone-id']}
      tabIndex={dropProps.tabIndex}
    >
      {/* Background layer */}
      <div
        className={cx(
          'absolute inset-0 flex items-center justify-center overflow-hidden',
          backgroundClassName,
        )}
      >
        {background}
      </div>

      {/* Underlays (convex hulls) */}
      {underlays}

      {/* Edge layer */}
      <EdgeLayer edges={edges} store={store} />

      {/* Nodes */}
      {nodes.map((node) => {
        const nodeId = node[entityPrimaryKeyProperty];
        const highlighted = highlightAttribute
          ? !!node[entityAttributesProperty][highlightAttribute]
          : false;
        return (
          <CanvasNode
            key={nodeId}
            node={node}
            canvasRef={canvasRef}
            store={store}
            onDragEnd={onNodeDragEnd}
            // Activation is only wired when it does something: a display-only
            // prompt's nodes are not toggles, take no pointer cursor, and
            // announce no pressed state.
            onSelect={nodeToggle ? onNodeSelect : undefined}
            selected={nodeSelectedForToggle(nodeToggle, {
              highlighted,
              isEdgeSource: selectedNodeId === nodeId,
            })}
            linking={selectedNodeId === nodeId}
            highlighted={highlighted}
            disabled={disabled}
            allowRepositioning={allowRepositioning}
            simulation={simulation}
            dragSource={nodeDragSource}
            onRemove={onNodeRemove}
          />
        );
      })}

      {/* Foreground (annotations/drawing) */}
      {foreground}
    </div>
  );
}
