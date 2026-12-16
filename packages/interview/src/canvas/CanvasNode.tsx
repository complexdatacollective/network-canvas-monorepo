'use client';

import { type RefObject, useCallback } from 'react';

import {
  type ActivationSource,
  NODE_UNAVAILABLE_CLASS,
} from '@codaco/fresco-ui/Node';
import { cx } from '@codaco/fresco-ui/utils/cva';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import Node from '../components/ConnectedNode';
import type { DragSourceProp } from '../components/dragAndDropProps';
import { NAMELESS_NODE } from '../interfaces/Anonymisation/nodeLabel';
import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import { type CanvasNodeDragEnd, useCanvasDrag } from './useCanvasDrag';
import { type CanvasStoreApi, useCanvasStore } from './useCanvasStore';

/**
 * How a node was activated, with the gesture state a host may need: modifier
 * keys are only meaningful for the pointer gesture that carried them, so a
 * keyboard activation reports none.
 */
export type NodeActivationDetails = {
  source: ActivationSource;
  shiftKey: boolean;
  metaKey: boolean;
};

type CanvasNodeProps = {
  node: NcNode;
  canvasRef: RefObject<HTMLElement | null>;
  store: CanvasStoreApi;
  onDragEnd?: CanvasNodeDragEnd;
  /**
   * Activation. Omit it when activating a node does nothing (a display-only
   * prompt): the node then renders as no kind of toggle, takes no pointer
   * cursor, and announces no pressed state.
   */
  onSelect?: (nodeId: string, details: NodeActivationDetails) => void;
  /**
   * Whether the node reads as "on" for whatever the canvas's active mode makes
   * that mean — selection, a highlight, the source of a pending edge, or
   * membership of the active group. Only the canvas knows which is in play, so
   * it declares the state; the node renders and announces it.
   */
  selected?: boolean;
  linking?: boolean;
  highlighted?: boolean;
  /**
   * A dimmed node cannot be activated: activation is unwired, as when
   * `onSelect` is omitted. `allowRepositioning` decides whether it can be
   * moved.
   */
  dimmed?: boolean;
  /** The element that explains, while the node is dimmed, why it cannot be selected. */
  dimmedDescriptionId?: string;
  disabled?: boolean;
  allowRepositioning?: boolean;
  simulation?: {
    moveNode: (nodeId: string, position: { x: number; y: number }) => void;
    releaseNode: (nodeId: string) => void;
  } | null;
  /**
   * Offers the node to drop targets (such as the drawer of people not yet
   * placed) while it is dragged.
   */
  dragSource?: DragSourceProp;
  /** Keyboard equivalent of dragging the node off the canvas (Delete/Backspace). */
  onRemove?: ((nodeId: string) => void) | null;
};

export default function CanvasNode({
  node,
  canvasRef,
  store,
  onDragEnd,
  onSelect,
  selected = false,
  linking = false,
  highlighted = false,
  dimmed = false,
  dimmedDescriptionId,
  disabled = false,
  allowRepositioning = true,
  simulation = null,
  dragSource,
  onRemove = null,
}: CanvasNodeProps) {
  const nodeId = node[entityPrimaryKeyProperty];

  const position = useCanvasStore(store, (state) =>
    state.positions.get(nodeId),
  );

  const handleClick = useCallback(
    (
      event: React.MouseEvent<HTMLButtonElement>,
      details?: { source: ActivationSource },
    ) => {
      const source = details?.source ?? 'pointer';
      onSelect?.(nodeId, {
        source,
        // A keyboard activation carries no pointer gesture, so it carries no
        // modifiers either — applying held keys would turn a plain Enter into
        // a modified selection.
        shiftKey: source === 'pointer' && event.shiftKey,
        metaKey: source === 'pointer' && event.metaKey,
      });
    },
    [onSelect, nodeId],
  );

  const canReposition = !disabled && allowRepositioning;
  // A keyboard drag names the person by the label that the node shows, and
  // one whose label is blank in plain words.
  const label = useNodeLabel(node) || NAMELESS_NODE;

  const { dragProps, isDragging } = useCanvasDrag({
    node,
    canvasRef,
    store,
    onDragEnd,
    disabled: !canReposition,
    simulation,
    dragSource,
    announcedName: label,
    onRemove,
  });

  if (!position) return null;

  // The node is already a button named by its label: the drag source's role
  // and name are left off.
  const {
    'role': _role,
    'aria-label': _ariaLabel,
    'style': dragStyle,
    ...dragHandlers
  } = dragProps;

  return (
    <Node
      nodeId={nodeId}
      type={node.type}
      selected={selected}
      linking={linking}
      highlighted={highlighted}
      disabled={disabled}
      size="sm"
      onClick={onSelect && !dimmed ? handleClick : undefined}
      // The drag source joins the node's gesture recognizer, so a press is
      // classified once: the cursor, pointer capture, data-dragging and
      // never-also-a-tap all follow. Its keyboard handler (nudging, Delete,
      // Ctrl+D) is the node's claim to a tab stop, so the props are only
      // passed while the node can actually be moved.
      {...(canReposition ? dragHandlers : null)}
      // The canvas itself watches pointer-down for background taps and lasso
      // starts; a press on a node is neither.
      onPointerDown={stopPropagation}
      // While dragged, lift the node above the interview's floating controls
      // (z-40), so it stays visible when carried onto the drawer's segment.
      className={cx(
        'absolute outline-offset-8!',
        dimmed && NODE_UNAVAILABLE_CLASS,
        isDragging && 'z-50',
      )}
      data-node-dimmed={dimmed || undefined}
      aria-describedby={dimmed ? dimmedDescriptionId : undefined}
      style={{
        ...(canReposition ? dragStyle : null),
        // A dimmed node that can be neither tapped nor moved says so; one that
        // can still be moved keeps the drag cursor.
        ...(dimmed && !canReposition ? { cursor: 'not-allowed' } : null),
        left: `${position.x * 100}%`,
        top: `${position.y * 100}%`,
        // The independent `translate` property, not `transform`: the press
        // animation writes `transform: scale(...)` on this same element, and a
        // transform-based centering would be replaced by it — shifting the
        // node by half its size on every press. Separate properties compose.
        translate: '-50% -50%',
      }}
    />
  );
}

function stopPropagation(event: React.PointerEvent) {
  event.stopPropagation();
}
