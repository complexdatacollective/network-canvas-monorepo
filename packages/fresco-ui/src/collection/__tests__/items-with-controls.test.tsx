import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Collection } from '../components/Collection';
import { ListLayout } from '../layout/ListLayout';

const items = [
  { id: '1', name: 'Apple' },
  { id: '2', name: 'Banana' },
];

const renderCollection = ({
  animate = false,
  onSelectionChange = vi.fn(),
  shown = items,
} = {}) => {
  render(
    <Collection
      aria-label="Fruit"
      items={shown}
      keyExtractor={({ id }) => id}
      textValueExtractor={({ name }) => name}
      layout={new ListLayout<(typeof items)[number]>({ gap: 2 })}
      selectionMode="single"
      onSelectionChange={onSelectionChange}
      itemsContainControls
      animate={animate}
      renderItem={({ name }, itemProps) => (
        <div {...itemProps}>
          <span>{name}</span>
          <button type="button" aria-label={`Actions for ${name}`} />
        </div>
      )}
    >
      {(elements) => elements}
    </Collection>,
  );
  return onSelectionChange;
};

describe('a collection whose items contain controls', () => {
  it.each([false, true])(
    'is a grid with one cell in each row (animate: %s)',
    (animate) => {
      renderCollection({ animate });

      expect(screen.queryByRole('listbox')).toBeNull();
      expect(screen.queryByRole('option')).toBeNull();
      const rows = within(
        screen.getByRole('grid', { name: 'Fruit' }),
      ).getAllByRole('row');
      expect(rows).toHaveLength(items.length);
      for (const [index, { name }] of items.entries()) {
        const cell = within(rows[index]!).getByRole('gridcell');
        expect(cell).toHaveAttribute('aria-selected', 'false');
        expect(
          within(cell).getByRole('button', { name: `Actions for ${name}` }),
        ).toBeInTheDocument();
      }
    },
  );

  it('keeps the arrow keys, typing to find an item and selection', async () => {
    const user = userEvent.setup();
    const onSelectionChange = renderCollection();
    const [apple, banana] = screen.getAllByRole('gridcell');

    await user.tab();
    expect(apple).toHaveFocus();
    expect(screen.getByRole('grid')).toHaveAttribute(
      'aria-activedescendant',
      apple?.id,
    );
    await user.keyboard('{ArrowDown}');
    expect(banana).toHaveFocus();
    await user.keyboard('a');
    expect(apple).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onSelectionChange).toHaveBeenCalledWith(new Set(['1']));
    expect(apple).toHaveAttribute('aria-selected', 'true');
  });

  it('describes an empty grid with its empty state', () => {
    renderCollection({ shown: [] });
    expect(screen.getByRole('grid')).toHaveAccessibleDescription(
      'No items to display.',
    );
  });
});
