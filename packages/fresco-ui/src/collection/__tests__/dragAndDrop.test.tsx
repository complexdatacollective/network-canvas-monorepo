import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoreApi } from 'zustand';

import { DndStoreProvider, useDndStoreApi } from '../../dnd/DndStoreProvider';
import type { DndStore } from '../../dnd/store';
import { Collection } from '../components/Collection';
import type { DragAndDropOptions } from '../dnd/types';
import { useDragAndDrop } from '../dnd/useDragAndDrop';
import { ListLayout } from '../layout/ListLayout';
import type { Key, SelectionMode } from '../types';

type Fruit = { id: string; name: string };

const fruits: Fruit[] = [
  { id: 'apple', name: 'Apple' },
  { id: 'pear', name: 'Pear' },
  { id: 'plum', name: 'Plum' },
];

const fruitsById = new Map(fruits.map((fruit) => [fruit.id, fruit]));

const drag: NonNullable<DragAndDropOptions['drag']> = {
  type: 'fruit',
  getItem: (key) => fruitsById.get(String(key)),
};

type FruitsProps = {
  id?: string;
  label?: string;
  options: DragAndDropOptions;
  selectionMode?: SelectionMode;
  defaultSelectedKeys?: Key[];
  disabledKeys?: Key[];
  onStore?: (store: StoreApi<DndStore>) => void;
};

function Fruits({
  id = 'fruits',
  label = 'Fruits',
  options,
  selectionMode = 'none',
  defaultSelectedKeys,
  disabledKeys,
  onStore,
}: FruitsProps) {
  const store = useDndStoreApi();
  useEffect(() => onStore?.(store), [store, onStore]);
  const { dragAndDropHooks } = useDragAndDrop(options);
  const layout = useMemo(() => new ListLayout<Fruit>({ gap: 2 }), []);

  return (
    <Collection
      id={id}
      items={fruits}
      keyExtractor={(fruit) => fruit.id}
      textValueExtractor={(fruit) => fruit.name}
      layout={layout}
      animate={false}
      aria-label={label}
      selectionMode={selectionMode}
      defaultSelectedKeys={defaultSelectedKeys}
      disabledKeys={disabledKeys}
      dragAndDropHooks={dragAndDropHooks}
      renderItem={(fruit, itemProps) => (
        <div {...itemProps} aria-label={fruit.name}>
          {fruit.name}
        </div>
      )}
    >
      {(elements) => elements}
    </Collection>
  );
}

function renderFruits(
  options: DragAndDropOptions,
  props: Omit<FruitsProps, 'options' | 'onStore'> = {},
) {
  let dndStore: StoreApi<DndStore> | null = null;
  render(
    <DndStoreProvider>
      <Fruits
        options={options}
        {...props}
        onStore={(store) => {
          dndStore = store;
        }}
      />
    </DndStoreProvider>,
  );
  return () => dndStore!.getState();
}

// Ctrl+D picks up the focused item in a collection whose items can be dragged.
const pickUp = (option: HTMLElement) => {
  act(() => option.focus());
  fireEvent.keyDown(option, { key: 'd', ctrlKey: true });
};

const option = (name: string) => screen.getByRole('option', { name });

/** What the live regions of the drag sources say. */
const announcements = () =>
  [...document.querySelectorAll('[role="status"]')].map(
    (region) => region.textContent,
  );

/** jsdom has no PointerEvent; a MouseEvent carries the coordinates. */
const pointer = (type: string, target: EventTarget, x = 0) => {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: 0,
  });
  Object.assign(event, { pointerId: 1, pointerType: 'mouse' });
  act(() => {
    target.dispatchEvent(event);
  });
};

beforeEach(() => {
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

describe('useDragAndDrop', () => {
  it('makes the items drag sources only when it is given drag', async () => {
    const dropOnly = renderFruits({
      drop: { accepts: ['fruit'], onDrop: () => true },
    });
    const apple = await screen.findByRole('option', { name: 'Apple' });
    pickUp(apple);
    expect(dropOnly().isDragging).toBe(false);
    expect(apple).not.toHaveAttribute('data-dragging');
  });

  it('makes the items drag sources when it is given drag', async () => {
    const draggable = renderFruits({ drag });
    const apple = await screen.findByRole('option', { name: 'Apple' });
    pickUp(apple);
    expect(draggable().isDragging).toBe(true);
    expect(draggable().dragItem?.items).toEqual([fruitsById.get('apple')]);
    expect(apple).toHaveAttribute('data-dragging', 'true');
  });

  it('makes the collection a drop zone only when it is given drop', async () => {
    const dragOnly = renderFruits({ drag });
    await screen.findByRole('option', { name: 'Apple' });
    expect(dragOnly().dropTargets.has('fruits-container')).toBe(false);
  });

  it('makes the collection a drop zone when it is given drop', async () => {
    const droppable = renderFruits({
      drop: {
        accepts: ['fruit'],
        onDrop: () => true,
        announcedName: 'Fruit bowl',
      },
    });
    await screen.findByRole('option', { name: 'Apple' });
    expect(droppable().dropTargets.has('fruits-container')).toBe(true);
    // The drop zone is named by its announced name.
    expect(screen.getByRole('listbox')).toHaveAccessibleName('Fruit bowl');
  });

  it('keeps the collection label on a drop zone given no announced name', async () => {
    const droppable = renderFruits({
      drop: { accepts: ['fruit'], onDrop: () => true },
    });
    await screen.findByRole('option', { name: 'Apple' });
    expect(droppable().dropTargets.has('fruits-container')).toBe(true);
    expect(screen.getByRole('listbox')).toHaveAccessibleName('Fruits');
  });

  it('selects a draggable item once on each press of Enter', async () => {
    renderFruits({ drag }, { selectionMode: 'multiple' });
    const user = userEvent.setup();
    const apple = await screen.findByRole('option', { name: 'Apple' });

    act(() => apple.focus());
    await user.keyboard('{Enter}');
    expect(option('Apple')).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Enter}');
    expect(option('Apple')).toHaveAttribute('aria-selected', 'false');
  });

  it('hands the drop everything the drag carries', async () => {
    const onDrop = vi.fn(() => true);
    render(
      <DndStoreProvider>
        <Fruits options={{ drag }} />
        <Fruits
          id="bowl"
          label="Bowl"
          options={{ drop: { accepts: ['fruit'], onDrop } }}
        />
      </DndStoreProvider>,
    );
    const [apple] = await screen.findAllByRole('option', { name: 'Apple' });
    pickUp(apple!);
    // The arrow keys move between drop targets; the bowl is the only one.
    fireEvent.keyDown(apple!, { key: 'ArrowDown' });
    fireEvent.keyDown(apple!, { key: 'Enter' });

    await waitFor(() =>
      expect(onDrop).toHaveBeenCalledExactlyOnceWith([fruitsById.get('apple')]),
    );
  });
});

describe('dragging several selected items', () => {
  const selected = {
    selectionMode: 'multiple' as const,
    defaultSelectedKeys: ['plum', 'apple'],
  };

  it('carries every selected item, in the order of the collection', async () => {
    const state = renderFruits({ drag }, selected);
    const plum = await screen.findByRole('option', { name: 'Plum' });
    pickUp(plum);

    expect(state().dragItem?.items).toEqual([
      fruitsById.get('apple'),
      fruitsById.get('plum'),
    ]);
    expect(option('Apple')).toHaveAttribute('data-dragging', 'true');
    expect(option('Plum')).toHaveAttribute('data-dragging', 'true');
    expect(option('Pear')).not.toHaveAttribute('data-dragging');
  });

  it('carries only the pressed item when it is not selected', async () => {
    const state = renderFruits({ drag }, selected);
    const pear = await screen.findByRole('option', { name: 'Pear' });
    pickUp(pear);

    expect(state().dragItem?.items).toEqual([fruitsById.get('pear')]);
    expect(option('Apple')).not.toHaveAttribute('data-dragging');
  });

  it('leaves out selected items that are disabled', async () => {
    const state = renderFruits(
      { drag },
      {
        selectionMode: 'multiple',
        defaultSelectedKeys: ['apple', 'pear', 'plum'],
        disabledKeys: ['pear'],
      },
    );
    const apple = await screen.findByRole('option', { name: 'Apple' });
    pickUp(apple);

    expect(state().dragItem?.items).toEqual([
      fruitsById.get('apple'),
      fruitsById.get('plum'),
    ]);
  });

  it('names what it carries for a keyboard user', async () => {
    const getAnnouncedName = vi.fn((keys: readonly Key[]) =>
      keys.length === 1 ? String(keys[0]) : `${keys.length} fruits`,
    );
    renderFruits({ drag: { ...drag, getAnnouncedName } }, selected);
    const plum = await screen.findByRole('option', { name: 'Plum' });
    pickUp(plum);

    expect(getAnnouncedName).toHaveBeenCalledWith(['apple', 'plum']);
    expect(announcements()).toContainEqual(
      expect.stringContaining('2 fruits grabbed'),
    );
  });

  it('names several items by their number by default', async () => {
    renderFruits({ drag }, selected);
    const plum = await screen.findByRole('option', { name: 'Plum' });
    pickUp(plum);

    expect(announcements()).toContainEqual(
      expect.stringContaining('2 items grabbed'),
    );
  });

  // An item renders again only when its own state changes, so a drag must
  // read the selection when it starts, not when the item last rendered.
  it('carries an item selected after the pressed one last rendered', async () => {
    const state = renderFruits(
      { drag },
      { selectionMode: 'multiple', defaultSelectedKeys: ['apple'] },
    );
    const apple = await screen.findByRole('option', { name: 'Apple' });
    fireEvent.click(option('Pear'));
    expect(option('Pear')).toHaveAttribute('aria-selected', 'true');

    pointer('pointerdown', apple);
    pointer('pointermove', document, 40);

    expect(state().dragItem?.items).toEqual([
      fruitsById.get('apple'),
      fruitsById.get('pear'),
    ]);
  });

  it('names everything selected since the pressed item last rendered', async () => {
    const state = renderFruits(
      { drag },
      { selectionMode: 'multiple', defaultSelectedKeys: ['apple'] },
    );
    const apple = await screen.findByRole('option', { name: 'Apple' });
    act(() => apple.focus());
    // Selecting everyone leaves the focused item selected and focused, so it
    // does not render again.
    fireEvent.keyDown(apple, { key: 'a', ctrlKey: true });
    expect(option('Plum')).toHaveAttribute('aria-selected', 'true');

    pickUp(apple);

    expect(state().dragItem?.items).toHaveLength(3);
    expect(announcements()).toContainEqual(
      expect.stringContaining('3 items grabbed'),
    );
  });

  it('shows a pointer drag of several items as a stack with their number', async () => {
    renderFruits({ drag }, selected);
    const plum = await screen.findByRole('option', { name: 'Plum' });

    pointer('pointerdown', plum);
    pointer('pointermove', document, 40);

    const preview = document.querySelector('[data-drag-preview-count]');
    expect(preview).toHaveAttribute('data-drag-preview-count', '2');
    // Each selected item is hidden while the preview stands in for it. The
    // items are found by id: hidden, they are out of the accessibility tree,
    // and the preview's copies carry no ids.
    const item = (key: string) => document.getElementById(`fruits-item-${key}`);
    expect(item('apple')?.style.visibility).toBe('hidden');
    expect(item('plum')?.style.visibility).toBe('hidden');
    expect(item('pear')?.style.visibility).toBe('');
  });
});
