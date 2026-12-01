import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import { useDropTarget } from '@codaco/fresco-ui/dnd/useDropTarget';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { type CanvasNodeDragEnd, useCanvasDrag } from '../useCanvasDrag';
import { type CanvasStoreApi, createCanvasStore } from '../useCanvasStore';

const NODE_ID = 'n1';

const node: NcNode = {
  [entityPrimaryKeyProperty]: NODE_ID,
  type: 'person',
  [entityAttributesProperty]: {},
};

type DragNodeProps = {
  store: CanvasStoreApi;
  onDragEnd?: CanvasNodeDragEnd;
  onRemove?: (nodeId: string) => void;
  draggable?: boolean;
  disabled?: boolean;
  onDragging?: (isDragging: boolean) => void;
};

function DragNode({
  store,
  onDragEnd,
  onRemove,
  draggable = false,
  disabled = false,
  onDragging,
}: DragNodeProps) {
  const canvasRef = useRef<HTMLElement | null>(null);
  const { dragProps, isDragging } = useCanvasDrag({
    node,
    canvasRef,
    store,
    onDragEnd,
    onRemove,
    disabled,
    dragSource: draggable ? { type: 'PLACED_NODE' } : null,
    announcedName: 'Ada',
  });
  onDragging?.(isDragging);
  return (
    <button type="button" data-testid="drag-node" {...dragProps}>
      node
    </button>
  );
}

/** A drop target for placed people, such as the drawer. */
function Drawer({ onDrop }: { onDrop: (items: unknown) => void }) {
  const { dropProps } = useDropTarget({
    id: 'drawer',
    accepts: ['PLACED_NODE'],
    announcedName: 'Drawer',
    onDrop,
  });
  return <div data-testid="drawer" {...dropProps} />;
}

function CaptureDndStore({
  onStore,
}: {
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  onStore(useDndStoreApi());
  return null;
}

function renderNode(props: DragNodeProps, onDrawerDrop = vi.fn()) {
  let dndStore: StoreApi<DndStore> | null = null;
  const tree = (nodeProps: DragNodeProps) => (
    <DndStoreProvider>
      <CaptureDndStore onStore={(captured) => (dndStore = captured)} />
      <DragNode {...nodeProps} />
      <Drawer onDrop={onDrawerDrop} />
    </DndStoreProvider>
  );
  const utils = render(tree(props));
  return {
    rerenderNode: (nodeProps: DragNodeProps) => utils.rerender(tree(nodeProps)),
    dnd: () => dndStore!.getState(),
    onDrawerDrop,
  };
}

function makeSeededStore() {
  const store = createCanvasStore();
  store.getState().setPosition(NODE_ID, { x: 0.5, y: 0.5 });
  return store;
}

const dragNode = () => screen.getByTestId('drag-node');

/** jsdom has no PointerEvent; a MouseEvent carries the coordinates. */
const pointer = (
  type: string,
  target: EventTarget,
  { x = 50, y = 50, pointerType = 'mouse' } = {},
) => {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
  });
  Object.assign(event, { pointerId: 1, pointerType });
  act(() => {
    target.dispatchEvent(event);
  });
};

/** Position updates follow the pointer a frame behind. */
const nextFrame = () =>
  act(
    () => new Promise((resolve) => requestAnimationFrame(() => resolve(null))),
  );

const startPointerDrag = async () => {
  pointer('pointerdown', dragNode());
  pointer('pointermove', document, { x: 90 });
  await nextFrame();
};

// jsdom has neither observer; a drop target measures itself with them.
class StubObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', StubObserver);
  vi.stubGlobal('IntersectionObserver', StubObserver);
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
  document.elementsFromPoint = () => [];
});

afterEach(() => {
  act(() => {
    window.dispatchEvent(new Event('blur'));
  });
});

describe('useCanvasDrag from the keyboard', () => {
  it('calls onRemove when Delete is pressed on the node', () => {
    const onRemove = vi.fn();
    renderNode({ store: makeSeededStore(), onRemove, draggable: true });

    fireEvent.keyDown(dragNode(), { key: 'Delete' });
    expect(onRemove).toHaveBeenCalledWith(NODE_ID);

    fireEvent.keyDown(dragNode(), { key: 'Backspace' });
    expect(onRemove).toHaveBeenCalledTimes(2);
  });

  it('nudges the node with arrow keys and settles the move', () => {
    const store = makeSeededStore();
    const onDragEnd = vi.fn();
    renderNode({ store, onDragEnd, draggable: true });

    fireEvent.keyDown(dragNode(), { key: 'ArrowRight' });

    const pos = store.getState().positions.get(NODE_ID)!;
    expect(pos.x).toBeCloseTo(0.52);
    expect(onDragEnd).toHaveBeenCalledWith(NODE_ID, pos, {
      source: 'keyboard',
    });
  });

  it('picks the node up with Ctrl+D, as the person it is', () => {
    const { dnd } = renderNode({ store: makeSeededStore(), draggable: true });

    fireEvent.keyDown(dragNode(), { key: 'd', ctrlKey: true });

    expect(dnd().dragItem).toMatchObject({
      type: 'PLACED_NODE',
      items: [node],
      mode: 'keyboard',
    });
    expect(dragNode()).toHaveAttribute('data-dragging', 'true');
  });

  it('moves between drop targets with the arrow keys during a keyboard drag, without nudging', async () => {
    const store = makeSeededStore();
    const onDragEnd = vi.fn();
    const { dnd, onDrawerDrop } = renderNode({
      store,
      onDragEnd,
      draggable: true,
    });

    fireEvent.keyDown(dragNode(), { key: 'd', ctrlKey: true });
    fireEvent.keyDown(dragNode(), { key: 'ArrowDown' });

    expect(dnd().activeDropTargetId).toBe('drawer');
    expect(store.getState().positions.get(NODE_ID)).toEqual({
      x: 0.5,
      y: 0.5,
    });
    expect(onDragEnd).not.toHaveBeenCalled();

    fireEvent.keyDown(dragNode(), { key: 'Enter' });
    await waitFor(() =>
      expect(onDrawerDrop).toHaveBeenCalledExactlyOnceWith([node]),
    );
    expect(onDragEnd).not.toHaveBeenCalled();
  });

  it('does not delete the node during a keyboard drag', () => {
    const onRemove = vi.fn();
    renderNode({ store: makeSeededStore(), onRemove, draggable: true });

    fireEvent.keyDown(dragNode(), { key: 'd', ctrlKey: true });
    fireEvent.keyDown(dragNode(), { key: 'Delete' });

    expect(onRemove).not.toHaveBeenCalled();
  });

  it('cannot be picked up from the keyboard without a drag source', () => {
    const store = makeSeededStore();
    const { dnd } = renderNode({ store });

    fireEvent.keyDown(dragNode(), { key: 'd', ctrlKey: true });
    expect(dnd().isDragging).toBe(false);

    // The arrow keys still nudge it.
    fireEvent.keyDown(dragNode(), { key: 'ArrowDown' });
    expect(store.getState().positions.get(NODE_ID)!.y).toBeCloseTo(0.52);
  });
});

describe('useCanvasDrag by pointer', () => {
  it('leaves the browser no pan, so a touch drags in every direction', () => {
    renderNode({ store: makeSeededStore(), draggable: true });
    expect(dragNode().style.touchAction).toBe('none');
  });

  it('moves the node and reports dragging while the drag is under way', async () => {
    const store = makeSeededStore();
    const dragging: boolean[] = [];
    renderNode({
      store,
      onDragging: (value) => dragging.push(value),
    });

    await startPointerDrag();

    expect(dragging.at(-1)).toBe(true);
    // jsdom lays nothing out, so the canvas is nowhere and the node is
    // moved to its middle.
    expect(store.getState().positions.get(NODE_ID)).toEqual({
      x: 0.5,
      y: 0.5,
    });
    pointer('pointerup', document, { x: 90 });
    expect(dragging.at(-1)).toBe(false);
  });

  it('offers the node to drop targets without a preview, and never hides it', async () => {
    const { dnd } = renderNode({ store: makeSeededStore(), draggable: true });

    await startPointerDrag();

    expect(dnd().dragItem).toMatchObject({
      type: 'PLACED_NODE',
      items: [node],
      mode: 'pointer',
    });
    expect(dnd().dragPreview).toBeNull();
    expect(dragNode().style.visibility).toBe('');
  });

  it('leaves a drop on a target to that target', async () => {
    const onDragEnd = vi.fn();
    const { onDrawerDrop } = renderNode({
      store: makeSeededStore(),
      onDragEnd,
      draggable: true,
    });
    document.elementsFromPoint = () => [screen.getByTestId('drawer')];

    await startPointerDrag();
    pointer('pointermove', document, { x: 95 });
    await nextFrame();
    pointer('pointerup', document, { x: 95 });

    await waitFor(() =>
      expect(onDrawerDrop).toHaveBeenCalledExactlyOnceWith([node]),
    );
    expect(onDragEnd).not.toHaveBeenCalled();
  });

  it('settles the node on the canvas when it is released over no target', async () => {
    const onDragEnd = vi.fn();
    renderNode({ store: makeSeededStore(), onDragEnd, draggable: true });

    await startPointerDrag();
    pointer('pointerup', document, { x: 90 });

    expect(onDragEnd).toHaveBeenCalledWith(NODE_ID, expect.any(Object), {
      source: 'pointer',
    });
  });

  it('does not drop on a target when the drag is cancelled', async () => {
    const onDragEnd = vi.fn();
    const { dnd, onDrawerDrop } = renderNode({
      store: makeSeededStore(),
      onDragEnd,
      draggable: true,
    });

    await startPointerDrag();
    act(() => dnd().setActiveDropTarget('drawer'));
    pointer('pointercancel', document, { x: 90 });

    // The cancelled drag must not hand the node to the target; the canvas
    // keeps it and settles it where it was last moved to.
    expect(dnd().activeDropTargetId).toBeNull();
    expect(onDrawerDrop).not.toHaveBeenCalled();
    expect(onDragEnd).toHaveBeenCalled();
  });

  it('ends a drag on release when the node unmounts mid-drag', async () => {
    const onDragEnd = vi.fn();
    const store = makeSeededStore();
    function Removable() {
      const [shown, setShown] = useState(true);
      return (
        <>
          {shown && <DragNode store={store} onDragEnd={onDragEnd} />}
          <button type="button" onClick={() => setShown(false)}>
            remove
          </button>
        </>
      );
    }
    render(
      <DndStoreProvider>
        <Removable />
      </DndStoreProvider>,
    );

    await startPointerDrag();
    await act(async () => {
      screen.getByRole('button', { name: 'remove' }).click();
    });
    expect(onDragEnd).not.toHaveBeenCalled();

    pointer('pointerup', document, { x: 90 });
    expect(onDragEnd).toHaveBeenCalledWith(NODE_ID, expect.any(Object), {
      source: 'pointer',
    });
  });

  it('cancels a drag when the node stops being movable', async () => {
    const onDragEnd = vi.fn();
    const store = makeSeededStore();
    const { rerenderNode, dnd } = renderNode({
      store,
      onDragEnd,
      draggable: true,
    });

    await startPointerDrag();
    rerenderNode({ store, onDragEnd, draggable: true, disabled: true });

    expect(dnd().isDragging).toBe(false);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    pointer('pointerup', document, { x: 90 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
});
