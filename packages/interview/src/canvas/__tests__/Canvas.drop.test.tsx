import { act, render, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

// The canvas's own nodes and edges play no part in a drop onto it.
vi.mock('../CanvasNode', () => ({ default: () => null }));
vi.mock('../EdgeLayer', () => ({ default: () => null }));

import { testTypeId } from '../../__tests__/testIds';
import Canvas from '../Canvas';
import { createCanvasStore } from '../useCanvasStore';

// jsdom implements neither observer; the canvas watches its own size and the
// drop target watches size and visibility.
beforeAll(() => {
  const noopObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  };
  globalThis.ResizeObserver ??=
    noopObserver as unknown as typeof ResizeObserver;
  globalThis.IntersectionObserver ??=
    noopObserver as unknown as typeof IntersectionObserver;
});

const person = (id: string): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: testTypeId('person'),
  [entityAttributesProperty]: {},
});

function CaptureDndStore({
  onStore,
}: {
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  const store = useDndStoreApi();
  useEffect(() => onStore(store), [store, onStore]);
  return null;
}

describe('Canvas drops', () => {
  it('places everyone dropped together, each a little below and to the side of the one before', async () => {
    const onDrop = vi.fn<
      (nodeId: string, position: { x: number; y: number }) => boolean
    >((nodeId) => nodeId !== 'b');
    let dndStore: StoreApi<DndStore> | null = null;
    render(
      <DndStoreProvider>
        <CaptureDndStore
          onStore={(store) => {
            dndStore = store;
          }}
        />
        <Canvas
          background={null}
          selectedNodeId={null}
          nodes={[]}
          edges={[]}
          store={createCanvasStore()}
          onDrop={onDrop}
        />
      </DndStoreProvider>,
    );
    const dnd = () => dndStore!.getState();
    const people = [person('a'), person('b'), person('c')];

    act(() => {
      dnd().startDrag(
        {
          id: 'a',
          type: 'UNPOSITIONED_NODE',
          items: people,
          sourceIds: ['a', 'b', 'c'],
          mode: 'pointer',
          _sourceZone: null,
        },
        { x: 0, y: 0, width: 10, height: 10 },
      );
    });
    await waitFor(() =>
      expect(dnd().getDropTargetState('sociogram-canvas')?.canDrop).toBe(true),
    );
    act(() => {
      dnd().setActiveDropTarget('sociogram-canvas');
      dnd().endDrag(true);
    });

    // With no pointer position, a drop lands in the middle of the canvas.
    // Someone whose placement is refused (b) does not stop the others.
    await waitFor(() => expect(onDrop).toHaveBeenCalledTimes(3));
    const placements = onDrop.mock.calls.map(([nodeId, position]) => [
      nodeId,
      Number(position.x.toFixed(4)),
      Number(position.y.toFixed(4)),
    ]);
    expect(placements).toEqual([
      ['a', 0.5, 0.5],
      ['b', 0.52, 0.52],
      ['c', 0.54, 0.54],
    ]);
  });
});
