'use client';

import { clamp } from 'es-toolkit';
import { type RefObject, useCallback, useMemo, useRef } from 'react';

import { useDragFeedback } from '@codaco/fresco-ui/dnd/DragFeedbackListener';
import type { DropOutcome } from '@codaco/fresco-ui/dnd/types';
import { useDragSource } from '@codaco/fresco-ui/dnd/useDragSource';
import type { ActivationSource } from '@codaco/fresco-ui/Node';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import type { DragSourceProp } from '../components/dragAndDropProps';
import type { DropSound } from '../sounds/InteractionSounds';
import type { CanvasStoreApi } from './useCanvasStore';

const NUDGE_AMOUNT = 0.02;

/**
 * Called when the participant has moved a node to a new position: at the end
 * of a pointer drag (`source: 'pointer'`), or after each arrow-key nudge
 * (`source: 'keyboard'`). Says, as a drop handler does, whether the move was
 * taken (stored), so that a drop on the canvas is heard only then.
 */
export type CanvasNodeDragEnd = (
  nodeId: string,
  position: { x: number; y: number },
  details: { source: ActivationSource },
) => DropOutcome;

type UseCanvasDragOptions = {
  node: NcNode;
  canvasRef: RefObject<HTMLElement | null>;
  store: CanvasStoreApi;
  onDragEnd?: CanvasNodeDragEnd;
  /** Whether the node cannot be moved now. Disabling it ends a drag under way. */
  disabled?: boolean;
  simulation?: {
    moveNode: (nodeId: string, position: { x: number; y: number }) => void;
    releaseNode: (nodeId: string) => void;
  } | null;
  /**
   * Offers the node to drop targets (such as the drawer of people not yet
   * placed) while it is dragged, by pointer or from the keyboard (Ctrl+D). A
   * drop on a target is that target's to carry out, and the node is not
   * moved on the canvas.
   */
  dragSource?: DragSourceProp | null;
  /** The name announced while the node is dragged from the keyboard. */
  announcedName?: string;
  /** Keyboard equivalent of dragging the node off the canvas (Delete/Backspace). */
  onRemove?: ((nodeId: string) => void) | null;
};

/**
 * Makes a canvas node a drag source that moves itself. The node's gesture
 * recognizer decides when a press is a drag (and makes sure that it is never
 * also a tap or a hold); this hook carries out what a drag means on a canvas:
 * moving the node in normalized canvas space, driving a simulation, and
 * offering the node to drop targets. It adds the keyboard equivalents:
 * arrow keys nudge the node, and Delete or Backspace removes it, except
 * during a keyboard drag, when the arrow keys move between drop targets.
 *
 * A drag is reported to the enclosing `DragFeedbackListener` as any other
 * drag is: picked up when it starts, and dropped on the canvas (as a
 * placement) when it is released there. A drag released on a drop target is
 * that target's drop; a cancelled one, and a keyboard nudge, are no drop.
 */
export function useCanvasDrag({
  node,
  canvasRef,
  store,
  onDragEnd,
  disabled = false,
  simulation = null,
  dragSource = null,
  announcedName,
  onRemove = null,
}: UseCanvasDragOptions) {
  const nodeId = node[entityPrimaryKeyProperty];
  const rafRef = useRef<number | null>(null);
  const dragFeedback = useDragFeedback();

  const screenToNormalized = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0.5, y: 0.5 };
      const rect = canvas.getBoundingClientRect();
      return {
        x: clamp((clientX - rect.left) / rect.width, 0, 1),
        y: clamp((clientY - rect.top) / rect.height, 0, 1),
      };
    },
    [canvasRef],
  );

  const handleDragMove = useCallback(
    (event: PointerEvent) => {
      const { clientX, clientY } = event;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(() => {
        const pos = screenToNormalized(clientX, clientY);
        store.getState().setPosition(nodeId, pos);
        simulation?.moveNode(nodeId, pos);
        rafRef.current = null;
      });
    },
    [nodeId, screenToNormalized, simulation, store],
  );

  const handleDragEnd = useCallback(
    ({
      cancelled,
      droppedOnTarget,
    }: {
      cancelled: boolean;
      droppedOnTarget: boolean;
    }) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const pos = store.getState().positions.get(nodeId);
      if (!pos) return;
      simulation?.releaseNode(nodeId);
      // When a drop target took the node, its drop decides what happens to
      // it: storing the position on the canvas as well would race with it.
      if (droppedOnTarget) return;
      const settle = () => onDragEnd?.(nodeId, pos, { source: 'pointer' });
      // Released on the canvas, the node is dropped there. A cancelled drag
      // stays where it was last moved to, but nobody dropped it.
      if (cancelled) void settle();
      else dragFeedback.onDrop('drop-node' satisfies DropSound, settle);
    },
    [nodeId, onDragEnd, simulation, store, dragFeedback],
  );

  const payload = useMemo(
    () =>
      dragSource ? () => ({ type: dragSource.type, items: [node] }) : undefined,
    [dragSource, node],
  );

  const { dragProps, isDragging } = useDragSource({
    payload,
    announcedName,
    // The node itself follows the pointer, and a canvas scrolls nowhere, so
    // a touch drags in every direction at once.
    sourceMoves: true,
    scrollAware: false,
    disabled,
    onDragMove: handleDragMove,
    onDragEnd: handleDragEnd,
  });

  const { onKeyDown: dragKeyDown } = dragProps;
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // A keyboard drag (Ctrl+D) has the keys while it is under way.
      dragKeyDown(e);
      if (disabled || e.defaultPrevented) return;

      const pos = store.getState().positions.get(nodeId);
      if (!pos) return;

      let newPos: { x: number; y: number } | null = null;

      switch (e.key) {
        case 'Delete':
        case 'Backspace':
          if (!onRemove) return;
          e.preventDefault();
          onRemove(nodeId);
          return;
        case 'ArrowUp':
          newPos = { x: pos.x, y: clamp(pos.y - NUDGE_AMOUNT, 0, 1) };
          break;
        case 'ArrowDown':
          newPos = { x: pos.x, y: clamp(pos.y + NUDGE_AMOUNT, 0, 1) };
          break;
        case 'ArrowLeft':
          newPos = { x: clamp(pos.x - NUDGE_AMOUNT, 0, 1), y: pos.y };
          break;
        case 'ArrowRight':
          newPos = { x: clamp(pos.x + NUDGE_AMOUNT, 0, 1), y: pos.y };
          break;
        default:
          return;
      }

      e.preventDefault();
      store.getState().setPosition(nodeId, newPos);
      // Move then release so the node settles at the nudged position without
      // staying pinned — otherwise an automatic-layout simulation would freeze it
      // (mirrors the pointer-drag path, which releases before onDragEnd).
      simulation?.moveNode(nodeId, newPos);
      simulation?.releaseNode(nodeId);
      void onDragEnd?.(nodeId, newPos, { source: 'keyboard' });
    },
    [dragKeyDown, disabled, nodeId, store, simulation, onDragEnd, onRemove],
  );

  return {
    dragProps: { ...dragProps, onKeyDown },
    isDragging,
  };
}
