import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createDndStore, defaultInitState, getSourceDragState } from '../store';
import type { DragItem, DropTarget } from '../types';
import { boundsHitDetector } from '../utils';

const makeDragItem = (overrides: Partial<DragItem> = {}): DragItem => ({
  id: 'drag-1',
  type: 'test',
  items: [{ name: 'Ash' }],
  sourceIds: ['drag-1'],
  mode: 'pointer',
  _sourceZone: null,
  ...overrides,
});

describe('DnD Store', () => {
  let store: ReturnType<typeof createDndStore>;

  beforeEach(() => {
    // Create a fresh store instance for each test
    store = createDndStore(defaultInitState, boundsHitDetector);
  });

  describe('startDrag', () => {
    it('should initialize drag state', () => {
      const dragItem = makeDragItem();

      const position = {
        x: 100,
        y: 200,
        width: 50,
        height: 50,
      };

      store.getState().startDrag(dragItem, position);

      const state = store.getState();
      expect(state.isDragging).toBe(true);
      expect(state.dragItem).toEqual(dragItem);
      expect(state.dragPosition).toEqual(position);
      expect(state.activeDropTargetId).toBe(null);
    });

    it('should update canDrop for compatible drop targets', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        accepts: ['test'],
      };

      const dragItem = makeDragItem();

      const position = {
        x: 100,
        y: 200,
        width: 50,
        height: 50,
      };

      store.getState().registerDropTarget(dropTarget);
      store.getState().startDrag(dragItem, position);

      const state = store.getState();
      const storedTarget = state.dropTargets.get('drop-1');
      expect(storedTarget?.canDrop).toBe(true);
    });
  });

  describe('updateDragPosition', () => {
    it('should update drag item position', () => {
      const dragItem = makeDragItem();

      const position = {
        x: 100,
        y: 200,
        width: 50,
        height: 50,
      };

      store.getState().startDrag(dragItem, position);
      store.getState().updateDragPosition(150, 250);

      const state = store.getState();
      expect(state.dragPosition?.x).toBe(150);
      expect(state.dragPosition?.y).toBe(250);
    });

    it('should not update if no drag item', () => {
      store.getState().updateDragPosition(150, 250);
      const state = store.getState();
      expect(state.dragItem).toBe(null);
    });
  });

  describe('endDrag', () => {
    it('should clear drag state', () => {
      const dragItem = makeDragItem();

      const position = {
        x: 100,
        y: 200,
        width: 50,
        height: 50,
      };

      store.getState().startDrag(dragItem, position);
      store.getState().endDrag(false);

      const state = store.getState();
      expect(state.isDragging).toBe(false);
      expect(state.dragItem).toBe(null);
      expect(state.dragPosition).toBe(null);
      expect(state.activeDropTargetId).toBe(null);
    });

    it('should clear canDrop and isOver states', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        accepts: ['test'],
      };

      const dragItem = makeDragItem();

      const position = {
        x: 100,
        y: 200,
        width: 50,
        height: 50,
      };

      store.getState().registerDropTarget(dropTarget);
      store.getState().startDrag(dragItem, position);
      store.getState().endDrag(false);

      const state = store.getState();
      const storedTarget = state.dropTargets.get('drop-1');
      expect(storedTarget?.canDrop).toBe(false);
      expect(storedTarget?.isOver).toBe(false);
    });
  });

  describe('registerDropTarget', () => {
    it('should add drop target to store', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        accepts: ['test'],
      };

      store.getState().registerDropTarget(dropTarget);

      const state = store.getState();
      const storedTarget = state.dropTargets.get('drop-1');
      expect(storedTarget).toEqual({
        ...dropTarget,
        canDrop: false,
        isOver: false,
      });
    });
  });

  describe('unregisterDropTarget', () => {
    it('should remove drop target from store', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        accepts: ['test'],
      };

      store.getState().registerDropTarget(dropTarget);
      store.getState().unregisterDropTarget('drop-1');

      const state = store.getState();
      expect(state.dropTargets.has('drop-1')).toBe(false);
    });

    it('should clear activeDropTargetId if it matches', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        accepts: ['test'],
      };

      store.getState().registerDropTarget(dropTarget);
      store.getState().setActiveDropTarget('drop-1');
      store.getState().unregisterDropTarget('drop-1');

      const state = store.getState();
      expect(state.activeDropTargetId).toBe(null);
    });
  });

  describe('hit detection', () => {
    it('should detect drop target at position and set isOver', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 50,
        y: 50,
        width: 100,
        height: 100,
        accepts: ['test'],
      };

      const dragItem = makeDragItem();

      const position = {
        x: 100,
        y: 100,
        width: 50,
        height: 50,
      };

      store.getState().registerDropTarget(dropTarget);
      store.getState().startDrag(dragItem, position);
      store.getState().updateDragPosition(100, 100);

      const state = store.getState();
      expect(state.activeDropTargetId).toBe('drop-1');
      const storedTarget = state.dropTargets.get('drop-1');
      expect(storedTarget?.isOver).toBe(true);
    });

    it('should not set activeDropTargetId if target does not accept', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 50,
        y: 50,
        width: 100,
        height: 100,
        accepts: ['other'],
      };

      const dragItem = makeDragItem();

      const position = {
        x: 100,
        y: 100,
        width: 50,
        height: 50,
      };

      store.getState().registerDropTarget(dropTarget);
      store.getState().startDrag(dragItem, position);
      store.getState().updateDragPosition(100, 100);

      const state = store.getState();
      expect(state.activeDropTargetId).toBe(null);
      const storedTarget = state.dropTargets.get('drop-1');
      expect(storedTarget?.isOver).toBe(false);
    });

    it('should not set activeDropTargetId if point is outside target', () => {
      const dropTarget: DropTarget = {
        id: 'drop-1',
        x: 50,
        y: 50,
        width: 100,
        height: 100,
        accepts: ['test'],
      };

      const dragItem = makeDragItem();

      const position = {
        x: 200,
        y: 200,
        width: 50,
        height: 50,
      };

      store.getState().registerDropTarget(dropTarget);
      store.getState().startDrag(dragItem, position);
      store.getState().updateDragPosition(200, 200);

      const state = store.getState();
      expect(state.activeDropTargetId).toBe(null);
      const storedTarget = state.dropTargets.get('drop-1');
      expect(storedTarget?.isOver).toBe(false);
    });
  });

  describe('returning to the source zone', () => {
    const source: DropTarget = {
      id: 'zone',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      accepts: [],
      acceptsReturns: true,
    };
    const position = { x: 50, y: 50, width: 10, height: 10 };
    const canDrop = () => store.getState().dropTargets.get('zone')?.canDrop;

    it('starts over the source zone, and can go back to it after leaving', () => {
      store.getState().registerDropTarget(source);
      store
        .getState()
        .startDrag(makeDragItem({ _sourceZone: 'zone' }), position);
      expect(store.getState().activeDropTargetId).toBe('zone');

      store.getState().updateDragPosition(200, 200);
      expect(store.getState().activeDropTargetId).toBe(null);
      expect(canDrop()).toBe(true);

      store.getState().updateDragPosition(50, 50);
      expect(store.getState().activeDropTargetId).toBe('zone');
    });

    it('cancels the drag when it is dropped on the source zone', () => {
      store.getState().registerDropTarget(source);
      store
        .getState()
        .startDrag(makeDragItem({ _sourceZone: 'zone' }), position);
      store.getState().updateDragPosition(50, 50);

      expect(store.getState().endDrag(true)).toBe(null);
      expect(getSourceDragState(store.getState(), 'drag-1')).toBe(null);
    });

    it('does not take back a keyboard drag, or a drag from a zone that does not accept returns', () => {
      store.getState().registerDropTarget(source);
      store
        .getState()
        .startDrag(
          makeDragItem({ _sourceZone: 'zone', mode: 'keyboard' }),
          position,
        );
      expect(canDrop()).toBe(false);
      store.getState().endDrag(false);

      store.getState().registerDropTarget({
        ...source,
        accepts: ['test'],
        acceptsReturns: false,
      });
      store
        .getState()
        .startDrag(makeDragItem({ _sourceZone: 'zone' }), position);
      expect(canDrop()).toBe(false);
      expect(store.getState().activeDropTargetId).toBe(null);
    });
  });

  describe('ending a drag', () => {
    const target: DropTarget = {
      id: 'drop-1',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      accepts: ['test'],
    };
    const position = { x: 50, y: 50, width: 10, height: 10 };

    afterEach(() => {
      vi.useRealTimers();
    });

    it('returns the target a drop landed on', () => {
      store.getState().registerDropTarget(target);
      store.getState().startDrag(makeDragItem(), position);
      store.getState().updateDragPosition(50, 50);

      expect(store.getState().endDrag(true)).toBe('drop-1');
    });

    it('does not reach the target under a cancelled drag', () => {
      store.getState().registerDropTarget(target);
      store.getState().startDrag(makeDragItem(), position);
      store.getState().updateDragPosition(50, 50);

      expect(store.getState().endDrag(false)).toBe(null);
      // A drop target reads the active target when the drag ends.
      expect(store.getState().activeDropTargetId).toBe(null);
    });

    it('keeps the sources of a pointer drop hidden while the drop takes them away', () => {
      vi.useFakeTimers();
      store.getState().registerDropTarget(target);
      store
        .getState()
        .startDrag(makeDragItem({ sourceIds: ['a', 'b'] }), position);
      store.getState().updateDragPosition(50, 50);
      store.getState().endDrag(true);

      expect(getSourceDragState(store.getState(), 'a')).toBe('landing');
      expect(getSourceDragState(store.getState(), 'b')).toBe('landing');
      expect(getSourceDragState(store.getState(), 'c')).toBe(null);

      vi.advanceTimersByTime(500);
      expect(getSourceDragState(store.getState(), 'a')).toBe(null);
    });

    it('shows the sources again at once when a drag is cancelled or dropped from the keyboard', () => {
      store.getState().registerDropTarget(target);
      store.getState().startDrag(makeDragItem(), position);
      store.getState().updateDragPosition(50, 50);
      store.getState().endDrag(false);
      expect(getSourceDragState(store.getState(), 'drag-1')).toBe(null);

      store.getState().startDrag(makeDragItem({ mode: 'keyboard' }), position);
      store.getState().setActiveDropTarget('drop-1');
      store.getState().endDrag(true);
      expect(getSourceDragState(store.getState(), 'drag-1')).toBe(null);
    });

    it('marks every source a drag carries with how it is dragged', () => {
      store
        .getState()
        .startDrag(
          makeDragItem({ sourceIds: ['a', 'b'], mode: 'keyboard' }),
          position,
        );

      expect(getSourceDragState(store.getState(), 'a')).toBe('keyboard');
      expect(getSourceDragState(store.getState(), 'b')).toBe('keyboard');
      expect(getSourceDragState(store.getState(), 'c')).toBe(null);
    });
  });

  describe('acceptsFilter', () => {
    const filtered: DropTarget = {
      id: 'drop-1',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      accepts: ['test'],
      acceptsFilter: (item) => item.name !== 'Blake',
    };
    const position = { x: 50, y: 50, width: 10, height: 10 };

    it('takes a drag when it takes every thing the drag carries', () => {
      store.getState().registerDropTarget(filtered);
      store
        .getState()
        .startDrag(
          makeDragItem({ items: [{ name: 'Ash' }, { name: 'Cam' }] }),
          position,
        );

      expect(store.getState().dropTargets.get('drop-1')?.canDrop).toBe(true);
    });

    it('refuses a drag when it refuses any one thing the drag carries', () => {
      store.getState().registerDropTarget(filtered);
      store
        .getState()
        .startDrag(
          makeDragItem({ items: [{ name: 'Ash' }, { name: 'Blake' }] }),
          position,
        );
      store.getState().updateDragPosition(50, 50);

      expect(store.getState().dropTargets.get('drop-1')?.canDrop).toBe(false);
      expect(store.getState().activeDropTargetId).toBe(null);
    });
  });
});
