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

// The open drawer's close button and the closed drawer's button replace each
// other, so whichever is on screen names whether the drawer is open.
function expectExpanded(expanded: boolean) {
  expect(
    screen.getByRole('button', {
      name: expanded ? /collapse drawer/i : /expand drawer/i,
    }),
  ).toHaveAttribute('aria-expanded', String(expanded));
}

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
    onLayoutAnimationComplete,
  }: {
    node: NcNode;
    selected?: boolean;
    onLayoutAnimationComplete?: () => void;
  }) => {
    if (onLayoutAnimationComplete) {
      layoutSettled.current = onLayoutAnimationComplete;
    }
    return (
      <span
        data-testid={`drawer-node-${node[entityPrimaryKeyProperty]}`}
        data-node-selected={selected || undefined}
      />
    );
  },
}));

vi.mock('../../interfaces/Sociogram/DrawerSwatches', () => ({
  default: () => null,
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
  it('closes into a button that names and shows how many people are waiting', async () => {
    renderDrawer({
      nodes: ['a', 'b', 'c'].map((id) => ({
        [entityPrimaryKeyProperty]: id,
        [entityAttributesProperty]: {},
        type: PERSON,
      })),
    });

    fireEvent.click(screen.getByRole('button', { name: /collapse drawer/i }));
    const button = await screen.findByRole('button', {
      name: /3 unplaced expand drawer/i,
    });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    const visible = button.cloneNode(true) as HTMLElement;
    visible.querySelectorAll('.sr-only').forEach((el) => el.remove());
    expect(visible.textContent?.trim()).toBe('3');
    // Focus follows the toggle to the control that replaced it.
    expect(button).toHaveFocus();

    fireEvent.click(button);
    const close = await screen.findByRole('button', {
      name: /collapse drawer/i,
    });
    expect(close).toHaveAttribute('aria-expanded', 'true');
    expect(close).toHaveFocus();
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
    fireEvent.click(screen.getByRole('button', { name: /collapse drawer/i }));
    await waitFor(() => expectExpanded(false));

    rerender(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="b" />
      </DndStoreProvider>,
    );

    await waitFor(() => expectExpanded(true));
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
    fireEvent.click(screen.getByRole('button', { name: /collapse drawer/i }));
    await waitFor(() => expectExpanded(false));

    rerender(
      <DndStoreProvider>
        <NodeDrawer nodes={nodes} selectedNodeId="a" selectionKey="prompt-2" />
      </DndStoreProvider>,
    );

    await waitFor(() => expectExpanded(true));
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

    // Collapsing re-renders the host, handing the drawer a new handler. The
    // selection has not changed, so nothing reopens the drawer.
    fireEvent.click(screen.getByRole('button', { name: /collapse drawer/i }));
    await waitFor(() => expectExpanded(false));
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    expectExpanded(false);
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

  it('is off screen and out of reach while empty when it is not a drop target', () => {
    renderDrawer({});
    const button = screen.getByRole('button', {
      name: /expand drawer/i,
      hidden: true,
    });
    expect(button).toBeDisabled();
    expect(button.closest('[inert]')).not.toBeNull();
  });

  it('comes back for a compatible drag while empty, and opens only while the drag is over it', async () => {
    const { getDndStore } = renderDrawer({
      dropTarget: {
        accepts: ['PLACED_NODE'],
        announcedName: 'Drawer',
        dropSound: 'toggle-off',
        onDrop: vi.fn(),
      },
    });
    const drawer = screen.getByLabelText('Drawer');
    expect(drawer).toHaveAttribute('data-zone-id', 'node-drawer');
    expect(drawer).toHaveAttribute('inert');
    // The drop animation only runs while the drawer is open.
    expect(screen.queryByTestId('node-drop-animation')).toBeNull();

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
    await waitFor(() => expect(drawer).not.toHaveAttribute('inert'));
    const button = screen.getByRole('button', { name: /expand drawer/i });
    expect(button.parentElement).toHaveAttribute(
      'data-drop-target-valid',
      'true',
    );
    expectExpanded(false);

    elementsFromPoint.mockReturnValue([drawer]);
    act(() => {
      getDndStore().getState().updateDragPosition(5, 5);
    });
    await waitFor(() => expectExpanded(true));
    expect(screen.getByText('Drop here to remove')).toBeInTheDocument();
    expect(screen.getByTestId('node-drop-animation')).toBeInTheDocument();

    elementsFromPoint.mockReturnValue([]);
    act(() => {
      getDndStore().getState().updateDragPosition(50, 50);
    });
    await waitFor(() => expectExpanded(false));

    act(() => {
      getDndStore().getState().endDrag(true);
    });
    await waitFor(() => expect(drawer).toHaveAttribute('inert'));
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
    const drawer = screen.getByLabelText('Drawer');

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

    // The drawer stays off screen, and a drop does not fire the handler
    expect(drawer).toHaveAttribute('inert');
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
