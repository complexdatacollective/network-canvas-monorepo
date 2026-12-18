import { describe, expect, it, vi } from 'vitest';

import { testTypeId } from '../../../__tests__/testIds';
import { createComposerStore } from '../useComposerStore';

const KNOWS = testTypeId('knows');

describe('createComposerStore', () => {
  it('defaults to the select tool with no selection', () => {
    const s = createComposerStore().getState();
    expect(s.activeTool).toEqual({ kind: 'select' });
    expect(s.selectedNodeIds.size).toBe(0);
    expect(s.selectedEdgeIds).toEqual([]);
    expect(s.pendingEdgeSource).toBeNull();
  });

  it('selectOnlyNode replaces the selection and clears edge selection', () => {
    const store = createComposerStore();
    store.getState().selectEdge(['e1']);
    store.getState().selectOnlyNode('n1');
    expect([...store.getState().selectedNodeIds]).toEqual(['n1']);
    expect(store.getState().selectedEdgeIds).toEqual([]);
  });

  it('toggleNodeInSelection adds then removes a node', () => {
    const store = createComposerStore();
    store.getState().toggleNodeInSelection('n1');
    store.getState().toggleNodeInSelection('n2');
    expect(store.getState().selectedNodeIds.size).toBe(2);
    store.getState().toggleNodeInSelection('n1');
    expect([...store.getState().selectedNodeIds]).toEqual(['n2']);
  });

  it('switching the active tool clears selection and pending edge source', () => {
    const store = createComposerStore();
    store.getState().selectOnlyNode('n1');
    store.getState().setPendingEdgeSource('n1');
    store.getState().setActiveTool({ kind: 'edge', edgeType: KNOWS });
    expect(store.getState().selectedNodeIds.size).toBe(0);
    expect(store.getState().pendingEdgeSource).toBeNull();
    expect(store.getState().activeTool).toEqual({
      kind: 'edge',
      edgeType: KNOWS,
    });
  });

  it('captures a lasso path then clears it on end', () => {
    const store = createComposerStore();
    store.getState().startLasso();
    store.getState().addLassoPoint({ x: 0.1, y: 0.1 });
    store.getState().addLassoPoint({ x: 0.2, y: 0.2 });
    expect(store.getState().lassoPoints).toHaveLength(2);
    store.getState().endLasso();
    expect(store.getState().lassoPoints).toBeNull();
  });
});

describe('createComposerStore holding the selection on a draft', () => {
  type Store = ReturnType<typeof createComposerStore>;

  function deferred() {
    let resolve: (allowed: boolean) => void = () => undefined;
    const promise = new Promise<boolean>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  function holdNode(store: Store) {
    store.getState().selectOnlyNode('n1');
    const answer = deferred();
    const confirmLeave = vi.fn(() => answer.promise);
    const release = store.getState().guardDraft('n1', confirmLeave);
    return { answer, confirmLeave, release };
  }

  const selection = (store: Store) => ({
    nodes: [...store.getState().selectedNodeIds],
    edge: store.getState().selectedEdgeIds,
  });

  const leavingChanges: [string, (store: Store) => void][] = [
    [
      'selecting another node',
      (store) => store.getState().selectOnlyNode('n2'),
    ],
    [
      'adding a node to the selection',
      (store) => store.getState().toggleNodeInSelection('n2'),
    ],
    [
      'taking the node out of the selection',
      (store) => store.getState().toggleNodeInSelection('n1'),
    ],
    [
      'selecting nodes with the lasso',
      (store) => store.getState().selectNodes(['n1', 'n2']),
    ],
    ['clearing the selection', (store) => store.getState().clearSelection()],
    ['selecting an edge', (store) => store.getState().selectEdge(['e1'])],
    [
      'choosing another tool',
      (store) =>
        store.getState().setActiveTool({ kind: 'addNode', entryId: 'entry-1' }),
    ],
  ];

  it.each(leavingChanges)(
    'waits for the draft before %s, then makes the change',
    async (_, change) => {
      const store = createComposerStore();
      const { answer, confirmLeave } = holdNode(store);

      change(store);
      expect(confirmLeave).toHaveBeenCalledTimes(1);
      expect(selection(store)).toEqual({ nodes: ['n1'], edge: [] });
      expect(store.getState().activeTool).toEqual({ kind: 'select' });

      answer.resolve(true);
      await vi.waitFor(() =>
        expect(selection(store)).not.toEqual({ nodes: ['n1'], edge: [] }),
      );
    },
  );

  it.each(leavingChanges)(
    'keeps the selection when the draft is kept, on %s',
    async (_, change) => {
      const store = createComposerStore();
      const { answer } = holdNode(store);

      change(store);
      answer.resolve(false);
      await answer.promise;
      await Promise.resolve();

      expect(selection(store)).toEqual({ nodes: ['n1'], edge: [] });
      expect(store.getState().activeTool).toEqual({ kind: 'select' });
      // A later change is asked about again rather than taken as waiting.
      store.getState().clearSelection();
      expect(selection(store)).toEqual({ nodes: ['n1'], edge: [] });
    },
  );

  it('makes the change at once when the draft has nothing to save', () => {
    const store = createComposerStore();
    store.getState().selectOnlyNode('n1');
    store.getState().guardDraft('n1', () => true);

    store.getState().selectOnlyNode('n2');
    expect(selection(store)).toEqual({ nodes: ['n2'], edge: [] });
  });

  it('does not ask when the change keeps the node selected alone', () => {
    const store = createComposerStore();
    const { confirmLeave } = holdNode(store);

    store.getState().selectOnlyNode('n1');
    store.getState().selectNodes(['n1']);
    expect(confirmLeave).not.toHaveBeenCalled();
  });

  it('holds an edge as it holds a node', () => {
    const store = createComposerStore();
    store.getState().selectEdge(['e1']);
    const confirmLeave = vi.fn(() => deferred().promise);
    store.getState().guardDraft('e1', confirmLeave);

    store.getState().selectEdge(['e1']);
    expect(confirmLeave).not.toHaveBeenCalled();
    store.getState().selectOnlyNode('n1');
    expect(confirmLeave).toHaveBeenCalledTimes(1);
    expect(selection(store)).toEqual({ nodes: [], edge: ['e1'] });
  });

  it('holds both edges of a reciprocal line and asks about each in turn', async () => {
    const store = createComposerStore();
    store.getState().selectEdge(['e1', 'e2']);
    const first = deferred();
    const second = deferred();
    const leaveFirst = vi.fn(() => first.promise);
    const leaveSecond = vi.fn(() => second.promise);
    store.getState().guardDraft('e1', leaveFirst);
    store.getState().guardDraft('e2', leaveSecond);

    store.getState().selectEdge(['e1', 'e2']);
    expect(leaveFirst).not.toHaveBeenCalled();

    store.getState().clearSelection();
    expect(leaveFirst).toHaveBeenCalledTimes(1);
    expect(leaveSecond).not.toHaveBeenCalled();

    first.resolve(true);
    await vi.waitFor(() => expect(leaveSecond).toHaveBeenCalledTimes(1));
    expect(selection(store)).toEqual({ nodes: [], edge: ['e1', 'e2'] });

    second.resolve(true);
    await vi.waitFor(() =>
      expect(selection(store)).toEqual({ nodes: [], edge: [] }),
    );
  });

  it('clears the selection of a deleted entity without asking about its draft', () => {
    const store = createComposerStore();
    const { confirmLeave } = holdNode(store);

    store.getState().deselectDeleted();
    expect(confirmLeave).not.toHaveBeenCalled();
    expect(selection(store)).toEqual({ nodes: [], edge: [] });
    // Its Inspector stays on screen while the drawer closes.
    store.getState().selectOnlyNode('n2');
    expect(confirmLeave).not.toHaveBeenCalled();
    expect(selection(store)).toEqual({ nodes: ['n2'], edge: [] });
  });

  it('stops asking once the hold is released', () => {
    const store = createComposerStore();
    const { confirmLeave, release } = holdNode(store);

    release();
    store.getState().clearSelection();
    expect(confirmLeave).not.toHaveBeenCalled();
    expect(selection(store)).toEqual({ nodes: [], edge: [] });
  });

  it('keeps a newer hold when an older one is released', () => {
    const store = createComposerStore();
    const { release } = holdNode(store);
    const confirmLeave = vi.fn(() => deferred().promise);
    store.getState().guardDraft('n1', confirmLeave);

    release();
    store.getState().clearSelection();
    expect(confirmLeave).toHaveBeenCalledTimes(1);
  });

  it('asks once while a change waits, then makes the latest change', async () => {
    const store = createComposerStore();
    const { answer, confirmLeave } = holdNode(store);

    store.getState().clearSelection();
    store.getState().selectOnlyNode('n3');
    expect(confirmLeave).toHaveBeenCalledTimes(1);

    answer.resolve(true);
    await vi.waitFor(() =>
      expect(selection(store)).toEqual({ nodes: ['n3'], edge: [] }),
    );
  });

  it('lets an answer about a deleted entity decide nothing', async () => {
    const store = createComposerStore();
    const first = holdNode(store);
    store.getState().clearSelection();
    store.getState().deselectDeleted();

    store.getState().selectOnlyNode('n2');
    const second = deferred();
    store.getState().guardDraft('n2', () => second.promise);
    store.getState().selectOnlyNode('n3');

    first.answer.resolve(true);
    await first.answer.promise;
    await Promise.resolve();
    expect(selection(store)).toEqual({ nodes: ['n2'], edge: [] });

    second.resolve(true);
    await vi.waitFor(() =>
      expect(selection(store)).toEqual({ nodes: ['n3'], edge: [] }),
    );
  });

  it('deletes one edge of a selected line once the other edge’s draft may be left, keeping it selected', async () => {
    const store = createComposerStore();
    store.getState().selectEdge(['e1', 'e2']);
    const first = vi.fn(() => true as const);
    const answer = deferred();
    const second = vi.fn(() => answer.promise);
    store.getState().guardDraft('e1', first);
    store.getState().guardDraft('e2', second);
    const remove = vi.fn();

    store.getState().deleteFromSelection(['e1'], remove);
    // The deleted edge's own draft is not asked about.
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();

    answer.resolve(true);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    expect(selection(store)).toEqual({ nodes: [], edge: ['e2'] });
  });

  it('deletes nothing when the participant keeps the other edge’s draft', async () => {
    const store = createComposerStore();
    store.getState().selectEdge(['e1', 'e2']);
    const answer = deferred();
    store.getState().guardDraft('e2', () => answer.promise);
    const remove = vi.fn();

    store.getState().deleteFromSelection(['e1'], remove);
    answer.resolve(false);
    await answer.promise;
    await Promise.resolve();
    expect(remove).not.toHaveBeenCalled();
    expect(selection(store)).toEqual({ nodes: [], edge: ['e1', 'e2'] });
  });
});
