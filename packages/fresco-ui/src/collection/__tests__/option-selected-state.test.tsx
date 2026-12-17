import { render, screen } from '@testing-library/react';
import { useMemo } from 'react';
import { describe, expect, it } from 'vitest';

import { Collection } from '../components/Collection';
import { ListLayout } from '../layout/ListLayout';
import type { SelectionMode } from '../types';

type Item = { id: string; name: string };

const items: Item[] = [
  { id: '1', name: 'Apple' },
  { id: '2', name: 'Banana' },
];

function Harness({ selectionMode }: { selectionMode: SelectionMode }) {
  const layout = useMemo(() => new ListLayout<Item>({ gap: 2 }), []);
  return (
    <Collection
      items={items}
      keyExtractor={(item) => item.id}
      textValueExtractor={(item) => item.name}
      layout={layout}
      selectionMode={selectionMode}
      defaultSelectedKeys={selectionMode === 'none' ? undefined : ['1']}
      aria-label="Fruit"
      renderItem={(item, itemProps) => <div {...itemProps}>{item.name}</div>}
    >
      {(CollectionElements) => CollectionElements}
    </Collection>
  );
}

describe('The selected state of an option', () => {
  // A screen reader says "not selected" only for an option that states it.
  it.each(['single', 'multiple'] as const)(
    'is stated for every option in %s selection, whether it is selected or not',
    (selectionMode) => {
      render(<Harness selectionMode={selectionMode} />);

      expect(screen.getByRole('option', { name: 'Apple' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByRole('option', { name: 'Banana' })).toHaveAttribute(
        'aria-selected',
        'false',
      );
    },
  );

  it('is not stated in a collection with no selection', () => {
    render(<Harness selectionMode="none" />);

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    for (const option of options) {
      expect(option).not.toHaveAttribute('aria-selected');
    }
  });
});
