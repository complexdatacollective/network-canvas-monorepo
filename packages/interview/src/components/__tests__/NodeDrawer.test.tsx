import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useEffect, useState } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import { type DndStore, DndStoreProvider } from '@codaco/fresco-ui/dnd/dnd';
import { useDndStoreApi } from '@codaco/fresco-ui/dnd/DndStoreProvider';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { testTypeId } from '../../__tests__/testIds';
import NodeDrawer from '../NodeDrawer';

const PERSON = testTypeId('person');

/** A person placed on the canvas, dragged back to the drawer. */
const placed: NcNode = {
  [entityPrimaryKeyProperty]: 'n1',
  type: PERSON,
  [entityAttributesProperty]: {},
};

// The drawer sits inside a stage, whose node type its drop hint may name.
vi.mock('../../hooks/useStageSubjectName', () => ({
  useStageSubjectName: () => 'Person',
}));

// A drawn person reads the session store; what these tests own is the drawer
// around them.
const layoutSettled = vi.hoisted(() => ({ current: () => {} }));
vi.mock('../../interfaces/Sociogram/DrawerNode', () => ({
  default: ({
    node,
    selected,
    disabled,
    onLayoutAnimationComplete,
  }: {
    node: NcNode;
    selected?: boolean;
    disabled?: boolean;
    onLayoutAnimationComplete?: () => void;
  }) => {
    if (onLayoutAnimationComplete) {
      layoutSettled.current = onLayoutAnimationComplete;
    }
    return (
      <span
        data-testid={`drawer-node-${node[entityPrimaryKeyProperty]}`}
        data-node-selected={selected || undefined}
        data-node-disabled={disabled || undefined}
      />
    );
  },
}));

const elementsFromPoint = vi.fn<(x: number, y: number) => Element[]>();

beforeAll(() => {
  if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (typeof window.IntersectionObserver === 'undefined') {
    window.IntersectionObserver = class IntersectionObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = '';
      thresholds = [];
    } as unknown as typeof window.IntersectionObserver;
  }
  Object.defineProperty(document, 'elementsFromPoint', {
    configurable: true,
    value: elementsFromPoint,
  });
});

beforeEach(() => {
  elementsFromPoint.mockReset();
  elementsFromPoint.mockReturnValue([]);
});

function CaptureDndStore({
  onStore,
}: {
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  const store = useDndStoreApi();
  useEffect(() => {
    onStore(store);
  }, [store, onStore]);
  return null;
}

function renderDrawer(props: Partial<React.ComponentProps<typeof NodeDrawer>>) {
  let dndStore: StoreApi<DndStore> | null = null;
  render(
    <DndStoreProvider>
      <CaptureDndStore
        onStore={(store) => {
          dndStore = store;
        }}
      />
      <NodeDrawer nodes={[]} {...props} />
    </DndStoreProvider>,
  );
  return { getDndStore: () => dndStore! };
}

describe('NodeDrawer', () => {
  it('disables every person when nodesDisabled is set', () => {
    renderDrawer({
      nodes: ['a', 'b'].map((id) => ({
        [entityPrimaryKeyProperty]: id,
        [entityAttributesProperty]: {},
        type: PERSON,
      })),
      nodesDisabled: true,
    });

    expect(screen.getByTestId('drawer-node-a')).toHaveAttribute(
      'data-node-disabled',
    );
    expect(screen.getByTestId('drawer-node-b')).toHaveAttribute(
      'data-node-disabled',
    );
  });

  it('disables no one by default', () => {
    renderDrawer({
      nodes: [
        {
          [entityPrimaryKeyProperty]: 'a',
          [entityAttributesProperty]: {},
          type: PERSON,
        },
      ],
    });

    expect(screen.getByTestId('drawer-node-a')).not.toHaveAttribute(
      'data-node-disabled',
    );
  });

  it('names how many people are in the drawer without showing a count', () => {
    renderDrawer({
      nodes: ['a', 'b', 'c'].map((id) => ({
        [entityPrimaryKeyProperty]: id,
        [entityAttributesProperty]: {},
        type: PERSON,
      })),
    });

    const tab = screen.getByRole('button', { name: /3 unplaced/i });
    // Whatever carries it, no text is visible beside the chevron.
    const visible = tab.cloneNode(true) as HTMLElement;
    visible.querySelectorAll('.sr-only').forEach((el) => el.remove());
    expect(visible.textContent?.trim()).toBe('');
  });

  it('cannot be collapsed when it is not collapsible, and still names how many people are left', () => {
    renderDrawer({
      collapsible: false,
      selectedNodeId: 'a',
      nodes: ['a', 'b'].map((id) => ({
        [entityPrimaryKeyProperty]: id,
        [entityAttributesProperty]: {},
        type: PERSON,
      })),
    });
    expect(screen.queryByRole('button', { name: /drawer/i })).toBeNull();
    expect(screen.getByText(/2 unplaced/i)).toBeInTheDocument();
  });

  it('reopens when a newly selected person is in it, so the person being placed stays visible', async () => {
    const nodes = ['a', 'b'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    const { rerender } = render(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="a" />
      </DndStoreProvider>,
    );
    const tab = screen.getByRole('button', { name: /collapse drawer/i });
    fireEvent.click(tab);
    await waitFor(() => expect(tab).toHaveAttribute('aria-expanded', 'false'));

    rerender(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="b" />
      </DndStoreProvider>,
    );

    await waitFor(() => expect(tab).toHaveAttribute('aria-expanded', 'true'));
  });

  it('reopens on a new prompt even when the same person is still selected', async () => {
    const nodes = ['a', 'b'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    const { rerender } = render(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="a" selectionKey="prompt-1" />
      </DndStoreProvider>,
    );
    const tab = screen.getByRole('button', { name: /collapse drawer/i });
    fireEvent.click(tab);
    await waitFor(() => expect(tab).toHaveAttribute('aria-expanded', 'false'));

    rerender(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="a" selectionKey="prompt-2" />
      </DndStoreProvider>,
    );

    await waitFor(() => expect(tab).toHaveAttribute('aria-expanded', 'true'));
  });

  it('stays collapsed when a host re-renders it with a new expansion handler', async () => {
    const nodes = ['a', 'b'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    function ControlledHost() {
      const [expanded, setExpanded] = useState(true);
      // A fresh handler every render, as an inline arrow in a host is.
      return (
        <DndStoreProvider>
          <NodeDrawer
            nodes={nodes}
            selectedNodeId="a"
            expanded={expanded}
            onExpandedChange={(next) => setExpanded(next)}
          />
        </DndStoreProvider>
      );
    }
    render(<ControlledHost />);
    const tab = screen.getByRole('button', { name: /collapse drawer/i });

    // Collapsing re-renders the host, handing the drawer a new handler. The
    // selection has not changed, so nothing reopens the drawer.
    fireEvent.click(tab);
    await waitFor(() => expect(tab).toHaveAttribute('aria-expanded', 'false'));
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expect(tab).toHaveAttribute('aria-expanded', 'false');
  });

  it('collapses when emptied and expands again when people arrive', async () => {
    const people = ['a', 'b'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    const onExpandedChange = vi.fn();
    const drawer = (nodes: NcNode[]) => (
      <DndStoreProvider>
        <NodeDrawer
          nodes={nodes}
          expanded
          onExpandedChange={onExpandedChange}
        />
      </DndStoreProvider>
    );
    const { rerender } = render(drawer(people));
    expect(onExpandedChange).not.toHaveBeenCalled();

    rerender(drawer([]));
    expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith(false);

    rerender(drawer(people));
    expect(onExpandedChange).toHaveBeenCalledTimes(2);
    expect(onExpandedChange).toHaveBeenLastCalledWith(true);
  });

  it('scrolls a newly selected person into view along the row', async () => {
    const nodes = ['a', 'b', 'c'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    const { rerender } = render(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="a" />
      </DndStoreProvider>,
    );
    const person = screen.getByTestId('drawer-node-c');
    // The row the people sit in is the scroll area's viewport.
    const viewport = person.parentElement!;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 300, height: 100 }),
    );
    // The person sits past the right edge until the row scrolls.
    vi.spyOn(person, 'getBoundingClientRect').mockImplementation(() =>
      DOMRect.fromRect({
        x: 400 - viewport.scrollLeft,
        y: 0,
        width: 80,
        height: 80,
      }),
    );

    rerender(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="c" />
      </DndStoreProvider>,
    );

    await waitFor(() => expect(viewport.scrollLeft).toBe(180));
  });

  it('brings the selected person back into view when the drawer reorders', () => {
    const nodes = ['a', 'b', 'c'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    render(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="c" />
      </DndStoreProvider>,
    );
    const person = screen.getByTestId('drawer-node-c');
    const viewport = person.parentElement!;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 300, height: 100 }),
    );
    // A reorder has moved the selected person past the right edge.
    vi.spyOn(person, 'getBoundingClientRect').mockImplementation(() =>
      DOMRect.fromRect({
        x: 400 - viewport.scrollLeft,
        y: 0,
        width: 80,
        height: 80,
      }),
    );

    act(() => layoutSettled.current());

    expect(viewport.scrollLeft).toBe(180);
  });

  it('disables the toggle while empty when it is not a drop target', () => {
    renderDrawer({});
    const tab = screen.getByRole('button', { name: /expand drawer/i });
    expect(tab).toBeDisabled();
  });

  it('expands while empty when it is a drop target, revealing the drop hint', async () => {
    renderDrawer({
      dropTarget: {
        accepts: ['PLACED_NODE'],
        announcedName: 'Drawer',
        dropSound: 'toggle-off',
        onDrop: vi.fn(),
      },
    });
    const tab = screen.getByRole('button', { name: /expand drawer/i });
    expect(tab).toBeEnabled();
    expect(tab.textContent).toContain('0 unplaced');
    // The drop animation only runs while the drawer is open.
    expect(screen.queryByTestId('node-drop-animation')).toBeNull();

    fireEvent.click(tab);
    await waitFor(() => {
      expect(tab).toHaveAttribute('aria-expanded', 'true');
    });
    expect(screen.getByText('Drop here to remove')).toBeInTheDocument();
    expect(screen.getByTestId('node-drop-animation')).toBeInTheDocument();
  });

  it('illuminates for a compatible drag and expands only while the drag is over it', async () => {
    const { getDndStore } = renderDrawer({
      dropTarget: {
        accepts: ['PLACED_NODE'],
        announcedName: 'Drawer',
        dropSound: 'toggle-off',
        onDrop: vi.fn(),
      },
    });
    const tab = screen.getByRole('button', { name: /expand drawer/i });
    const drawer = screen.getByLabelText('Drawer');
    expect(tab).toHaveAttribute('aria-expanded', 'false');
    expect(tab).toHaveAttribute('data-zone-id', 'node-drawer');
    expect(drawer).not.toHaveAttribute('data-zone-id');

    act(() => {
      getDndStore()
        .getState()
        .startDrag(
          {
            id: 'n1',
            type: 'PLACED_NODE',
            items: [placed],
            sourceIds: ['n1'],
            mode: 'pointer',
            _sourceZone: null,
          },
          { x: 0, y: 0, width: 10, height: 10 },
        );
    });
    await waitFor(() => {
      expect(tab).toHaveAttribute('data-drop-target-valid', 'true');
    });
    expect(tab).toHaveAttribute('aria-expanded', 'false');

    elementsFromPoint.mockReturnValue([tab]);
    act(() => {
      getDndStore().getState().updateDragPosition(5, 5);
    });
    await waitFor(() => {
      expect(tab).toHaveAttribute('aria-expanded', 'true');
      expect(tab).toHaveAttribute('data-drop-target-over', 'true');
    });
    expect(tab).not.toHaveAttribute('data-zone-id');
    expect(drawer).toHaveAttribute('data-zone-id', 'node-drawer');
    expect(screen.getByText('Drop here to remove')).toBeInTheDocument();

    elementsFromPoint.mockReturnValue([]);
    act(() => {
      getDndStore().getState().updateDragPosition(50, 50);
    });
    await waitFor(() => {
      expect(tab).toHaveAttribute('aria-expanded', 'false');
    });
    expect(tab).toHaveAttribute('data-zone-id', 'node-drawer');
    expect(drawer).not.toHaveAttribute('data-zone-id');

    act(() => {
      getDndStore().getState().endDrag(true);
    });
    await waitFor(() => {
      expect(tab).not.toHaveAttribute('data-drop-target-valid');
    });
  });

  it('calls onDrop with the people dragged when a compatible drag is dropped on it', async () => {
    const onDrop = vi.fn();
    const { getDndStore } = renderDrawer({
      dropTarget: {
        accepts: ['PLACED_NODE'],
        announcedName: 'Drawer',
        dropSound: 'toggle-off',
        onDrop,
      },
    });

    act(() => {
      getDndStore()
        .getState()
        .startDrag(
          {
            id: 'n1',
            type: 'PLACED_NODE',
            items: [placed],
            sourceIds: ['n1'],
            mode: 'pointer',
            _sourceZone: null,
          },
          { x: 0, y: 0, width: 10, height: 10 },
        );
    });
    // Wait for the drop target's canDrop state to propagate before dropping
    await waitFor(() => {
      expect(
        getDndStore().getState().getDropTargetState('node-drawer')?.canDrop,
      ).toBe(true);
    });

    act(() => {
      getDndStore().getState().setActiveDropTarget('node-drawer');
      getDndStore().getState().endDrag(true);
    });

    await waitFor(() => {
      expect(onDrop).toHaveBeenCalledWith([placed]);
    });
  });

  it('ignores drags whose type it does not accept', async () => {
    const onDrop = vi.fn();
    const { getDndStore } = renderDrawer({
      dropTarget: {
        accepts: ['PLACED_NODE'],
        announcedName: 'Drawer',
        dropSound: 'toggle-off',
        onDrop,
      },
    });
    const tab = screen.getByRole('button', { name: /expand drawer/i });

    act(() => {
      getDndStore()
        .getState()
        .startDrag(
          {
            id: 'x',
            type: 'OTHER_TYPE',
            items: [placed],
            sourceIds: ['x'],
            mode: 'pointer',
            _sourceZone: null,
          },
          { x: 0, y: 0, width: 10, height: 10 },
        );
    });

    // No illumination or expansion, and a drop does not fire the handler
    expect(tab).not.toHaveAttribute('data-drop-target-valid');
    expect(tab).toHaveAttribute('aria-expanded', 'false');
    act(() => {
      getDndStore().getState().setActiveDropTarget('node-drawer');
      getDndStore().getState().endDrag(true);
    });
    await waitFor(() => {
      expect(getDndStore().getState().isDragging).toBe(false);
    });
    expect(onDrop).not.toHaveBeenCalled();
  });
});
