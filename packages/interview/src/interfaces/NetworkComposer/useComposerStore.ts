'use client';

import { createStore, useStore } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

export type ComposerTool =
  | { kind: 'select' }
  // Adding a person of the node entry `entryId`.
  | { kind: 'addNode'; entryId: string }
  | { kind: 'edge'; edgeType: string }
  // Convex-hull group membership: one categorical `variable` is active, and
  // tapping a node toggles its membership in `value` (a value of that variable).
  | { kind: 'group'; variable: string; value: string };

type Point = { x: number; y: number };

/**
 * Whether the Inspector holding a draft may close: true at once when there is
 * nothing to save or ask about, otherwise once the draft is saved or the
 * participant agrees to discard it.
 */
export type LeaveGuard = () => true | Promise<boolean>;

type ComposerState = {
  activeTool: ComposerTool;
  selectedNodeIds: ReadonlySet<string>;
  // The edges of the selected line: one, or both edges of a reciprocal pair.
  selectedEdgeIds: readonly string[];
  pendingEdgeSource: string | null;
  lassoPoints: Point[] | null;
};

type SelectionChange = Partial<ComposerState> &
  Pick<ComposerState, 'selectedNodeIds' | 'selectedEdgeIds'>;

type ComposerActions = {
  setActiveTool: (tool: ComposerTool) => void;
  selectOnlyNode: (id: string) => void;
  toggleNodeInSelection: (id: string) => void;
  selectNodes: (ids: string[]) => void;
  clearSelection: () => void;
  /**
   * Clears the selection once its entities are deleted. A draft of a deleted
   * entity goes with it, so the participant is not asked about it.
   */
  deselectDeleted: () => void;
  /**
   * Deletes some of the selected entities with `remove` and keeps the rest
   * selected (one edge of a reciprocal line). The rest are drawn again on
   * their own, so each one's draft is saved, or the participant asked about
   * it, first; nothing is deleted if they keep a draft.
   */
  deleteFromSelection: (ids: readonly string[], remove: () => void) => void;
  /** Selects the edges of one line: one, or both of a reciprocal pair. */
  selectEdge: (ids: readonly string[]) => void;
  /**
   * Holds the selection on `entityId` while its Inspector has a draft: a
   * change that would close that Inspector waits for `confirmLeave`, and is
   * dropped if it refuses. Several Inspectors may each hold one (the two
   * edges of a reciprocal line). Returns the function that releases the hold.
   */
  guardDraft: (entityId: string, confirmLeave: LeaveGuard) => () => void;
  setPendingEdgeSource: (id: string | null) => void;
  startLasso: () => void;
  addLassoPoint: (point: Point) => void;
  endLasso: () => void;
};

export type ComposerStore = ComposerState & ComposerActions;

// Asks each Inspector being closed in turn, so the participant answers one
// question at a time, and stops at the first that refuses.
const confirmEach = (
  holds: readonly { confirmLeave: LeaveGuard }[],
): true | Promise<boolean> => {
  for (const [index, hold] of holds.entries()) {
    const allowed = hold.confirmLeave();
    if (allowed === true) continue;
    return (async () => {
      if (!(await allowed)) return false;
      for (const rest of holds.slice(index + 1)) {
        const next = rest.confirmLeave();
        if (next !== true && !(await next)) return false;
      }
      return true;
    })();
  }
  return true;
};

export const createComposerStore = () => {
  type Hold = { entityId: string; confirmLeave: LeaveGuard };
  const drafts = new Set<Hold>();
  // A change made while the participant is asked about the draft replaces
  // the one waiting, so they are never asked twice.
  let waiting: { change: SelectionChange } | null = null;

  return createStore<ComposerStore>()(
    subscribeWithSelector((set, get) => {
      const changeSelection = (change: SelectionChange) => {
        if (waiting) {
          waiting.change = change;
          return;
        }
        const keeps = (held: Hold) =>
          change.selectedEdgeIds.length === 0
            ? change.selectedNodeIds.size === 1 &&
              change.selectedNodeIds.has(held.entityId)
            : change.selectedEdgeIds.includes(held.entityId);
        const leaving = [...drafts].filter((held) => !keeps(held));
        if (leaving.length === 0) {
          set(change);
          return;
        }
        const allowed = confirmEach(leaving);
        if (allowed === true) {
          set(change);
          return;
        }
        // Deleting the entity ends this wait, and the answer to it then
        // decides nothing, even once another wait has begun.
        const wait = { change };
        waiting = wait;
        const settle = async () => {
          try {
            const ok = await allowed;
            if (ok && waiting === wait) set(wait.change);
          } finally {
            if (waiting === wait) waiting = null;
          }
        };
        void settle();
      };

      return {
        activeTool: { kind: 'select' },
        selectedNodeIds: new Set<string>(),
        selectedEdgeIds: [],
        pendingEdgeSource: null,
        lassoPoints: null,

        setActiveTool: (tool) =>
          changeSelection({
            activeTool: tool,
            selectedNodeIds: new Set<string>(),
            selectedEdgeIds: [],
            pendingEdgeSource: null,
          }),

        selectOnlyNode: (id) =>
          changeSelection({
            selectedNodeIds: new Set([id]),
            selectedEdgeIds: [],
          }),

        toggleNodeInSelection: (id) => {
          const next = new Set(get().selectedNodeIds);
          if (next.has(id)) {
            next.delete(id);
          } else {
            next.add(id);
          }
          changeSelection({ selectedNodeIds: next, selectedEdgeIds: [] });
        },

        selectNodes: (ids) =>
          changeSelection({
            selectedNodeIds: new Set(ids),
            selectedEdgeIds: [],
          }),

        clearSelection: () =>
          changeSelection({
            selectedNodeIds: new Set<string>(),
            selectedEdgeIds: [],
          }),

        deselectDeleted: () => {
          drafts.clear();
          waiting = null;
          set({ selectedNodeIds: new Set<string>(), selectedEdgeIds: [] });
        },

        deleteFromSelection: (ids, remove) => {
          const gone = new Set(ids);
          const { selectedNodeIds, selectedEdgeIds } = get();
          const kept = {
            selectedNodeIds: new Set(
              [...selectedNodeIds].filter((id) => !gone.has(id)),
            ),
            selectedEdgeIds: selectedEdgeIds.filter((id) => !gone.has(id)),
          };
          if (
            kept.selectedNodeIds.size === 0 &&
            kept.selectedEdgeIds.length === 0
          ) {
            remove();
            get().deselectDeleted();
            return;
          }
          const finish = () => {
            remove();
            for (const held of drafts) {
              if (gone.has(held.entityId)) drafts.delete(held);
            }
            waiting = null;
            set(kept);
          };
          const allowed = confirmEach(
            [...drafts].filter((held) => !gone.has(held.entityId)),
          );
          if (allowed === true) {
            finish();
            return;
          }
          void (async () => {
            if (await allowed) finish();
          })();
        },

        selectEdge: (ids) =>
          changeSelection({
            selectedEdgeIds: ids,
            selectedNodeIds: new Set<string>(),
          }),

        guardDraft: (entityId, confirmLeave) => {
          const hold = { entityId, confirmLeave };
          drafts.add(hold);
          return () => {
            drafts.delete(hold);
          };
        },

        setPendingEdgeSource: (id) => set({ pendingEdgeSource: id }),

        startLasso: () => set({ lassoPoints: [] }),

        addLassoPoint: (point) =>
          set((state) => ({
            lassoPoints: [...(state.lassoPoints ?? []), point],
          })),

        endLasso: () => set({ lassoPoints: null }),
      };
    }),
  );
};

export type ComposerStoreApi = ReturnType<typeof createComposerStore>;

export function useComposerStore<T>(
  store: ComposerStoreApi,
  selector: (state: ComposerStore) => T,
): T {
  return useStore(store, selector);
}
