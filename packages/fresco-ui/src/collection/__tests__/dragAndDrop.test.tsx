import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useMemo } from 'react';
import { describe, expect, it } from 'vitest';
import type { StoreApi } from 'zustand';

import { DndStoreProvider, useDndStoreApi } from '../../dnd/DndStoreProvider';
import type { DndStore } from '../../dnd/store';
import { Collection } from '../components/Collection';
import type { DragAndDropOptions } from '../dnd/types';
import { useDragAndDrop } from '../dnd/useDragAndDrop';
import { ListLayout } from '../layout/ListLayout';
import type { SelectionMode } from '../types';

type Fruit = { id: string; name: string };

const fruits: Fruit[] = [
  { id: 'apple', name: 'Apple' },
  { id: 'pear', name: 'Pear' },
];

const getItems: NonNullable<DragAndDropOptions['getItems']> = (keys) => [
  { type: 'fruit', keys },
];

function Fruits({
  options,
  selectionMode = 'none',
  onStore,
}: {
  options: DragAndDropOptions;
  selectionMode?: SelectionMode;
  onStore: (store: StoreApi<DndStore>) => void;
}) {
  const store = useDndStoreApi();
  useEffect(() => onStore(store), [store, onStore]);
  const { dragAndDropHooks } = useDragAndDrop(options);
  const layout = useMemo(() => new ListLayout<Fruit>({ gap: 2 }), []);

  return (
    <Collection
      id="fruits"
      items={fruits}
      keyExtractor={(fruit) => fruit.id}
      textValueExtractor={(fruit) => fruit.name}
      layout={layout}
      animate={false}
      aria-label="Fruits"
      selectionMode={selectionMode}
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
  selectionMode?: SelectionMode,
) {
  let dndStore: StoreApi<DndStore> | null = null;
  render(
    <DndStoreProvider>
      <Fruits
        options={options}
        selectionMode={selectionMode}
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

describe('useDragAndDrop', () => {
  it('makes the items drag sources only when it is given getItems', async () => {
    const dropOnly = renderFruits({
      onDrop: () => true,
      acceptTypes: ['fruit'],
    });
    const apple = await screen.findByRole('option', { name: 'Apple' });
    pickUp(apple);
    expect(dropOnly().isDragging).toBe(false);
    expect(apple).not.toHaveAttribute('data-dragging');
  });

  it('makes the items drag sources when it is given getItems', async () => {
    const draggable = renderFruits({ getItems });
    const apple = await screen.findByRole('option', { name: 'Apple' });
    pickUp(apple);
    expect(draggable().isDragging).toBe(true);
    expect(apple).toHaveAttribute('data-dragging', 'true');
  });

  it('makes the collection a drop zone only when it is given onDrop', async () => {
    const dragOnly = renderFruits({ getItems });
    await screen.findByRole('option', { name: 'Apple' });
    expect(dragOnly().dropTargets.has('fruits-container')).toBe(false);
  });

  it('makes the collection a drop zone when it is given onDrop', async () => {
    const droppable = renderFruits({
      onDrop: () => true,
      acceptTypes: ['fruit'],
      announcedName: 'Fruit bowl',
    });
    await screen.findByRole('option', { name: 'Apple' });
    expect(droppable().dropTargets.has('fruits-container')).toBe(true);
    // The drop zone is named by its announced name.
    expect(screen.getByRole('listbox')).toHaveAccessibleName('Fruit bowl');
  });

  it('keeps the collection label on a drop zone given no announced name', async () => {
    const droppable = renderFruits({
      onDrop: () => true,
      acceptTypes: ['fruit'],
    });
    await screen.findByRole('option', { name: 'Apple' });
    expect(droppable().dropTargets.has('fruits-container')).toBe(true);
    expect(screen.getByRole('listbox')).toHaveAccessibleName('Fruits');
  });

  it('selects a draggable item once on each press of Enter', async () => {
    renderFruits({ getItems }, 'multiple');
    const user = userEvent.setup();
    const apple = await screen.findByRole('option', { name: 'Apple' });

    act(() => apple.focus());
    await user.keyboard('{Enter}');
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.keyboard('{Enter}');
    expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });
});
