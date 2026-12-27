import { subscribeWithSelector } from 'zustand/middleware';
import { createStore } from 'zustand/vanilla';

import type { DragItem, DragMode, DropTarget, DropTargetState } from './types';
import { domHitDetector } from './utils';

/**
 * How long the sources of a drag dropped on a target stay hidden afterwards.
 * The drop usually takes them out of their list, and a source shown again
 * for the length of its exit animation would flash back in where it was. If
 * the drop left them where they were, they reappear after this.
 */
const LANDING_DURATION = 500;

const NO_SOURCES: ReadonlySet<string> = new Set();

// State types
type DndState = {
  dragItem: DragItem | null;
  dragPosition: { x: number; y: number; width: number; height: number } | null;
  dragPreview: React.ReactNode | null;
  dropTargets: Map<string, DropTargetState>;
  activeDropTargetId: string | null;
  isDragging: boolean;
  /** The sources of a pointer drag just dropped on a target. */
  landingSourceIds: ReadonlySet<string>;
};

// Action types
type DndActions = {
  startDrag: (
    item: DragItem,
    position: { x: number; y: number; width: number; height: number },
    preview?: React.ReactNode,
  ) => void;
  updateDragPosition: (x: number, y: number) => void;
  /**
   * Ends the drag. When `drop` is true, the drag is dropped on the active drop
   * target, if there is one; otherwise it is cancelled. A drag dropped on the
   * target it came from is cancelled too, since nothing moved. Returns the id
   * of the target it was dropped on, or null.
   */
  endDrag: (drop: boolean) => string | null;
  registerDropTarget: (target: DropTarget) => void;
  unregisterDropTarget: (id: string) => void;
  updateDropTarget: (
    id: string,
    bounds: { x: number; y: number; width: number; height: number },
  ) => void;
  setActiveDropTarget: (id: string | null) => void;
  getCompatibleTargets: () => DropTargetState[];
  getDropTargetState: (
    id: string,
  ) => { canDrop: boolean; isOver: boolean } | null;
};

// Combined store type
export type DndStore = DndState & DndActions;

// Default initial state
export const defaultInitState: DndState = {
  dragItem: null,
  dragPosition: null,
  dragPreview: null,
  dropTargets: new Map(),
  activeDropTargetId: null,
  isDragging: false,
  landingSourceIds: NO_SOURCES,
};

/**
 * Whether a drag source shows as dragged: carried by a drag in flight (by
 * pointer or by keyboard), or `'landing'` just after a pointer drag carrying
 * it was dropped on a target. Null otherwise.
 */
export const getSourceDragState = (
  state: DndState,
  sourceId: string,
): DragMode | 'landing' | null => {
  if (state.dragItem?.sourceIds.includes(sourceId)) return state.dragItem.mode;
  if (state.landingSourceIds.has(sourceId)) return 'landing';
  return null;
};

const isSourceOf = (target: DropTarget, dragItem: DragItem): boolean =>
  dragItem._sourceZone !== null && target.id === dragItem._sourceZone;

// Helper function to check if target accepts drag item
function doesTargetAccept(target: DropTarget, dragItem: DragItem): boolean {
  // Nothing is dropped into the zone it came from, unless that zone takes
  // things back. A keyboard drag is put back with Escape, so the zone is not
  // one of the places that the arrow keys move between.
  if (isSourceOf(target, dragItem)) {
    return target.acceptsReturns === true && dragItem.mode === 'pointer';
  }

  if (!target.accepts.includes(dragItem.type)) {
    return false;
  }

  // A drag is taken only when every thing it carries is.
  const { acceptsFilter } = target;
  if (acceptsFilter && !dragItem.items.every((item) => acceptsFilter(item))) {
    return false;
  }

  return true;
}

// Helper to update canDrop for all targets
function updateCanDropStates(
  targets: Map<string, DropTargetState>,
  dragItem: DragItem | null,
): Map<string, DropTargetState> {
  const newTargets = new Map(targets);

  for (const [id, target] of newTargets) {
    const canDrop = dragItem ? doesTargetAccept(target, dragItem) : false;
    newTargets.set(id, { ...target, canDrop });
  }

  return newTargets;
}

// Factory function to create DnD store
export const createDndStore = (
  initState: DndState = defaultInitState,
  hitDetector = domHitDetector,
) => {
  return createStore<DndStore>()(
    subscribeWithSelector((set, get) => ({
      ...initState,

      startDrag: (item, position, preview) => {
        const currentTargets = get().dropTargets;
        const updatedTargets = updateCanDropStates(currentTargets, item);
        // The drag starts over the zone it came from.
        const source =
          item._sourceZone === null
            ? undefined
            : updatedTargets.get(item._sourceZone);
        const startsOver = source?.canDrop ? source : null;
        if (startsOver) {
          updatedTargets.set(startsOver.id, { ...startsOver, isOver: true });
        }

        set({
          dragItem: item,
          dragPosition: position,
          dragPreview: preview ?? null,
          isDragging: true,
          activeDropTargetId: startsOver?.id ?? null,
          dropTargets: updatedTargets,
          landingSourceIds: NO_SOURCES,
        });
      },

      updateDragPosition: (x, y) => {
        const state = get();
        if (!state.dragItem || !state.dragPosition) return;

        // Find the best drop target at current position
        const newActiveDropTargetId = hitDetector(x, y, state.dropTargets);

        // Only update if position or active drop target changed
        const positionChanged =
          state.dragPosition &&
          (state.dragPosition.x !== x || state.dragPosition.y !== y);
        const activeDropTargetChanged =
          state.activeDropTargetId !== newActiveDropTargetId;

        if (positionChanged || activeDropTargetChanged) {
          // Update isOver state for drop targets
          const newTargets = new Map(state.dropTargets);

          // Clear previous isOver
          if (
            state.activeDropTargetId &&
            state.activeDropTargetId !== newActiveDropTargetId
          ) {
            const prevTarget = newTargets.get(state.activeDropTargetId);
            if (prevTarget) {
              newTargets.set(state.activeDropTargetId, {
                ...prevTarget,
                isOver: false,
              });
            }
          }

          // Set new isOver
          if (newActiveDropTargetId) {
            const newTarget = newTargets.get(newActiveDropTargetId);
            if (newTarget) {
              newTargets.set(newActiveDropTargetId, {
                ...newTarget,
                isOver: true,
              });
            }
          }

          set({
            dragPosition: state.dragPosition
              ? { ...state.dragPosition, x, y }
              : null,
            activeDropTargetId: newActiveDropTargetId,
            dropTargets: newTargets,
          });
        }
      },

      endDrag: (drop) => {
        const {
          dragItem,
          activeDropTargetId,
          dropTargets: currentTargets,
        } = get();
        const isReturned =
          activeDropTargetId !== null &&
          activeDropTargetId === dragItem?._sourceZone;
        const droppedOn = drop && !isReturned ? activeDropTargetId : null;
        // A cancelled drag must not reach the target it happened to be over.
        if (droppedOn === null) set({ activeDropTargetId: null });
        const landing =
          droppedOn !== null && dragItem?.mode === 'pointer'
            ? new Set(dragItem.sourceIds)
            : NO_SOURCES;

        // Clear all canDrop and isOver states
        const clearedTargets = new Map<string, DropTargetState>();
        for (const [id, target] of currentTargets) {
          clearedTargets.set(id, { ...target, canDrop: false, isOver: false });
        }

        // First, set isDragging to false to trigger drop target callbacks
        set({
          dragItem: null,
          dragPosition: null,
          dragPreview: null,
          isDragging: false,
          dropTargets: clearedTargets,
          landingSourceIds: landing,
          // Keep activeDropTargetId for a moment so drop targets can read it
        });

        // Reset activeDropTargetId after a short delay to allow drop targets to process
        setTimeout(() => {
          set({ activeDropTargetId: null });
        }, 0);
        if (landing.size > 0) {
          setTimeout(() => {
            if (get().landingSourceIds === landing) {
              set({ landingSourceIds: NO_SOURCES });
            }
          }, LANDING_DURATION);
        }
        return droppedOn;
      },

      registerDropTarget: (target) => {
        set((state) => {
          const newTargets = new Map(state.dropTargets);

          // Initialize with current drag state
          const canDrop = state.dragItem
            ? doesTargetAccept(target, state.dragItem)
            : false;
          const isOver = state.activeDropTargetId === target.id;

          const targetWithState: DropTargetState = {
            ...target,
            canDrop,
            isOver,
          };

          newTargets.set(target.id, targetWithState);

          return { dropTargets: newTargets };
        });
      },

      unregisterDropTarget: (id) => {
        set((state) => {
          const newTargets = new Map(state.dropTargets);
          newTargets.delete(id);

          return {
            dropTargets: newTargets,
            activeDropTargetId:
              state.activeDropTargetId === id ? null : state.activeDropTargetId,
          };
        });
      },

      updateDropTarget: (id, bounds) => {
        set((state) => {
          const target = state.dropTargets.get(id);
          if (!target) return state;

          const updatedTarget: DropTargetState = { ...target, ...bounds };
          const newTargets = new Map(state.dropTargets);
          newTargets.set(id, updatedTarget);

          return { dropTargets: newTargets };
        });
      },

      setActiveDropTarget: (id) => {
        set({ activeDropTargetId: id });
      },

      // Selectors
      getCompatibleTargets: () => {
        const state = get();
        return Array.from(state.dropTargets.values()).filter(
          (target) => target.canDrop,
        );
      },

      getDropTargetState: (id) => {
        const target = get().dropTargets.get(id);
        if (!target) return null;
        return { canDrop: target.canDrop, isOver: target.isOver };
      },
    })),
  );
};
