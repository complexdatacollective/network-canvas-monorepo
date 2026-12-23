import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { AnimatePresence, motion } from 'motion/react';
import { type ReactElement, type ReactNode, useEffect, useState } from 'react';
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
import { StandaloneStageChrome } from '../../storybook-support/StandaloneStageChrome';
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

function InChrome({ children }: { children: ReactNode }) {
  return (
    <DndStoreProvider>
      <StandaloneStageChrome>{children}</StandaloneStageChrome>
    </DndStoreProvider>
  );
}

const renderInChrome = (ui: ReactElement) => render(ui, { wrapper: InChrome });

function renderDrawer(props: Partial<React.ComponentProps<typeof NodeDrawer>>) {
  let dndStore: StoreApi<DndStore> | null = null;
  renderInChrome(
    <>
      <CaptureDndStore
        onStore={(store) => {
          dndStore = store;
        }}
      />
      <NodeDrawer nodes={[]} {...props} />
    </>,
  );
  return { getDndStore: () => dndStore! };
}

const startDragOf = (
  store: StoreApi<DndStore>,
  type: string,
  sourceZone: string | null = null,
) =>
  act(() => {
    store.getState().startDrag(
      {
        id: 'n1',
        type,
        items: [placed],
        sourceIds: ['n1'],
        mode: 'pointer',
        _sourceZone: sourceZone,
      },
      { x: 0, y: 0, width: 10, height: 10 },
    );
  });

const dropTarget = (onDrop = vi.fn()) => ({
  accepts: ['PLACED_NODE'],
  announcedName: 'Drawer',
  dropSound: 'toggle-off' as const,
  onDrop,
});

const drawerButton = () =>
  screen.queryByRole('button', { name: /drawer/i, hidden: true });

describe('NodeDrawer', () => {
  it('disables every person when nodesDisabled is set', async () => {
    renderDrawer({
      nodes: ['a', 'b'].map((id) => ({
        [entityPrimaryKeyProperty]: id,
        [entityAttributesProperty]: {},
        type: PERSON,
      })),
      nodesDisabled: true,
    });

    expect(await screen.findByTestId('drawer-node-a')).toHaveAttribute(
      'data-node-disabled',
    );
    expect(screen.getByTestId('drawer-node-b')).toHaveAttribute(
      'data-node-disabled',
    );
  });

  it('disables no one by default', async () => {
    renderDrawer({
      nodes: [
        {
          [entityPrimaryKeyProperty]: 'a',
          [entityAttributesProperty]: {},
          type: PERSON,
        },
      ],
    });

    expect(await screen.findByTestId('drawer-node-a')).not.toHaveAttribute(
      'data-node-disabled',
    );
  });

  it('comes on screen collapsed, and then opens', async () => {
    renderDrawer({ nodes: [placed] });

    expectExpanded(false);
    await waitFor(() => expectExpanded(true));
  });

  it('stays open and fades out as its stage is left', async () => {
    function Stage({ isLeft }: { isLeft: boolean }) {
      return (
        <AnimatePresence>
          {!isLeft && (
            <motion.div key="stage" exit={{ opacity: 0 }}>
              <NodeDrawer
                nodes={[placed]}
                dragSource={{ type: 'UNPLACED_NODE' }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      );
    }
    const { rerender } = renderInChrome(<Stage isLeft={false} />);
    await waitFor(() => expectExpanded(true));

    const zone = document.querySelector('[data-zone-id="node-drawer"]');

    rerender(<Stage isLeft />);
    await waitFor(() => expect(zone).toHaveStyle({ opacity: '0' }));
    expect(
      zone?.querySelector('[data-testid="node-drawer-nodes"]'),
    ).toBeInTheDocument();
  });

  it('takes back a person dragged out of it, and lights up only once they have been outside it', async () => {
    const onDrop = vi.fn();
    const { getDndStore } = renderDrawer({
      nodes: [placed],
      dragSource: { type: 'UNPLACED_NODE' },
      dropTarget: dropTarget(onDrop),
    });
    await waitFor(() => expectExpanded(true));
    const zone = document.querySelector('[data-zone-id="node-drawer"]')!;

    startDragOf(getDndStore(), 'UNPLACED_NODE', 'node-drawer');
    expect(zone).not.toHaveAttribute('data-drop-target-valid');

    elementsFromPoint.mockReturnValue([]);
    act(() => {
      getDndStore().getState().updateDragPosition(50, 50);
    });
    await waitFor(() =>
      expect(zone).toHaveAttribute('data-drop-target-valid', 'true'),
    );
    expect(zone).not.toHaveAttribute('data-drop-target-over');

    elementsFromPoint.mockReturnValue([zone]);
    act(() => {
      getDndStore().getState().updateDragPosition(5, 5);
    });
    await waitFor(() =>
      expect(zone).toHaveAttribute('data-drop-target-over', 'true'),
    );

    // Nothing moved, so the drag ends as a cancelled one does.
    act(() => {
      expect(getDndStore().getState().endDrag(true)).toBeNull();
    });
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('closes into a button that names and shows how many people are waiting', async () => {
    renderDrawer({
      nodes: ['a', 'b', 'c'].map((id) => ({
        [entityPrimaryKeyProperty]: id,
        [entityAttributesProperty]: {},
        type: PERSON,
      })),
    });

    fireEvent.click(
      await screen.findByRole('button', { name: /collapse drawer/i }),
    );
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

  it('cannot be collapsed when it is not collapsible, and still names how many people are left', async () => {
    renderDrawer({
      collapsible: false,
      selectedNodeId: 'a',
      nodes: ['a', 'b'].map((id) => ({
        [entityPrimaryKeyProperty]: id,
        [entityAttributesProperty]: {},
        type: PERSON,
      })),
    });
    // It opens once it is on screen, and nothing closes it again.
    expect(await screen.findByTestId('drawer-node-a')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /drawer/i })).toBeNull(),
    );
    expect(screen.getByText(/2 unplaced/i)).toBeInTheDocument();
  });

  it('reopens when a newly selected person is in it, so the person being placed stays visible', async () => {
    const nodes = ['a', 'b'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    const { rerender } = renderInChrome(
      <NodeDrawer nodes={nodes} selectedNodeId="a" />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /collapse drawer/i }),
    );
    await waitFor(() => expectExpanded(false));

    rerender(<NodeDrawer nodes={nodes} selectedNodeId="b" />);

    await waitFor(() => expectExpanded(true));
  });

  it('reopens on a new prompt even when the same person is still selected', async () => {
    const nodes = ['a', 'b'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    const { rerender } = renderInChrome(
      <NodeDrawer nodes={nodes} selectedNodeId="a" selectionKey="prompt-1" />,
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /collapse drawer/i }),
    );
    await waitFor(() => expectExpanded(false));

    rerender(
      <NodeDrawer nodes={nodes} selectedNodeId="a" selectionKey="prompt-2" />,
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
        <NodeDrawer
          nodes={nodes}
          selectedNodeId="a"
          expanded={expanded}
          onExpandedChange={(next) => setExpanded(next)}
        />
      );
    }
    renderInChrome(<ControlledHost />);

    // Collapsing re-renders the host, handing the drawer a new handler. The
    // selection has not changed, so nothing reopens the drawer.
    fireEvent.click(
      await screen.findByRole('button', { name: /collapse drawer/i }),
    );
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
      <NodeDrawer nodes={nodes} expanded onExpandedChange={onExpandedChange} />
    );
    const { rerender } = renderInChrome(drawer(people));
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
    const { rerender } = renderInChrome(
      <NodeDrawer nodes={nodes} selectedNodeId="a" />,
    );
    const person = await screen.findByTestId('drawer-node-c');
    const viewport = person.closest('section')!;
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

    rerender(<NodeDrawer nodes={nodes} selectedNodeId="c" />);

    await waitFor(() => expect(viewport.scrollLeft).toBe(180));
  });

  it('brings the selected person back into view when the drawer reorders', async () => {
    const nodes = ['a', 'b', 'c'].map((id) => ({
      [entityPrimaryKeyProperty]: id,
      [entityAttributesProperty]: {},
      type: PERSON,
    }));
    renderInChrome(<NodeDrawer nodes={nodes} selectedNodeId="c" />);
    const person = await screen.findByTestId('drawer-node-c');
    const viewport = person.closest('section')!;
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

  it('is not shown while empty when it is not a drop target', () => {
    renderDrawer({});
    expect(drawerButton()).toBeNull();
    expect(screen.getByText('0 unplaced')).toBeInTheDocument();
  });

  it('comes back for a compatible drag while empty, and opens while the person is over it', async () => {
    const { getDndStore } = renderDrawer({ dropTarget: dropTarget() });
    expect(drawerButton()).toBeNull();

    startDragOf(getDndStore(), 'PLACED_NODE');
    const button = await screen.findByRole('button', {
      name: /0 unplaced expand drawer/i,
    });
    const zone = button.closest('[data-zone-id="node-drawer"]')!;
    expect(zone).toHaveAttribute('data-drop-target-valid', 'true');
    expect(zone).not.toHaveAttribute('data-drop-target-over');
    expectExpanded(false);

    elementsFromPoint.mockReturnValue([zone]);
    act(() => {
      getDndStore().getState().updateDragPosition(5, 5);
    });
    await waitFor(() =>
      expect(zone).toHaveAttribute('data-drop-target-over', 'true'),
    );
    expect(screen.getByTestId('node-drop-animation')).toBeInTheDocument();
    await waitFor(() => expect(drawerButton()).toBeNull());

    elementsFromPoint.mockReturnValue([]);
    act(() => {
      getDndStore().getState().updateDragPosition(50, 50);
    });
    await waitFor(() =>
      expect(zone).not.toHaveAttribute('data-drop-target-over'),
    );
    await waitFor(() => expectExpanded(false));

    act(() => {
      getDndStore().getState().endDrag(true);
    });
    await waitFor(() => expect(drawerButton()).toBeNull());
  });

  it('returns to being collapsed when a person is carried away from it again', async () => {
    const onExpandedChange = vi.fn();
    const { getDndStore } = renderDrawer({
      nodes: [{ ...placed, [entityPrimaryKeyProperty]: 'a' }],
      expanded: false,
      onExpandedChange,
      dropTarget: dropTarget(),
    });
    expectExpanded(false);
    const zone = document.querySelector('[data-zone-id="node-drawer"]')!;

    startDragOf(getDndStore(), 'PLACED_NODE');
    elementsFromPoint.mockReturnValue([zone]);
    act(() => {
      getDndStore().getState().updateDragPosition(5, 5);
    });
    await screen.findByRole('button', { name: /collapse drawer/i });

    elementsFromPoint.mockReturnValue([]);
    act(() => {
      getDndStore().getState().updateDragPosition(50, 50);
    });
    await screen.findByRole('button', { name: /expand drawer/i });
    expect(onExpandedChange).not.toHaveBeenCalled();
  });

  it('calls onDrop with the people dragged when a compatible drag is dropped on it', async () => {
    const onDrop = vi.fn();
    const { getDndStore } = renderDrawer({ dropTarget: dropTarget(onDrop) });

    startDragOf(getDndStore(), 'PLACED_NODE');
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
    const { getDndStore } = renderDrawer({ dropTarget: dropTarget(onDrop) });

    startDragOf(getDndStore(), 'OTHER_TYPE');

    // The drawer stays away, and a drop does not fire the handler
    expect(drawerButton()).toBeNull();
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
