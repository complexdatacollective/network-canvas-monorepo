import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMemo, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Collection } from '../components/Collection';
import { ListLayout } from '../layout/ListLayout';
import type { Key } from '../types';

type Item = { id: string; name: string };

const items: Item[] = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Beta' },
  { id: 'c', name: 'Gamma' },
  { id: 'd', name: 'Delta' },
];

type Apply = 'at once' | 'after a promise' | 'uncontrolled';

/**
 * A multiple-selection list. Controlled, it applies each proposed selection
 * either at once or after a promise resolves, as a store that saves the
 * change asynchronously does.
 */
function Harness({ apply }: { apply: Apply }) {
  const layout = useMemo(() => new ListLayout<Item>({ gap: 2 }), []);
  const [selectedKeys, setSelectedKeys] = useState<Set<Key>>(new Set());
  const onSelectionChange = (keys: Set<Key>) => {
    if (apply === 'after a promise') {
      void Promise.resolve().then(() => setSelectedKeys(keys));
    } else {
      setSelectedKeys(keys);
    }
  };
  return (
    <Collection
      items={items}
      keyExtractor={(item) => item.id}
      textValueExtractor={(item) => item.name}
      layout={layout}
      selectionMode="multiple"
      {...(apply === 'uncontrolled' ? {} : { selectedKeys, onSelectionChange })}
      aria-label="Letters"
      renderItem={(item, itemProps) => <div {...itemProps}>{item.name}</div>}
    >
      {(CollectionElements) => CollectionElements}
    </Collection>
  );
}

const selectedNames = () =>
  screen
    .getAllByRole('option')
    .filter((option) => option.getAttribute('aria-selected') === 'true')
    .map((option) => option.textContent);

describe('A range selected with Shift', () => {
  it.each(['uncontrolled', 'at once', 'after a promise'] as const)(
    'contracts when the range is reversed, with the selection applied %s',
    async (apply) => {
      const user = userEvent.setup();
      render(<Harness apply={apply} />);
      act(() => screen.getByRole('option', { name: 'Alpha' }).focus());

      await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
      await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
      expect(selectedNames()).toEqual(['Alpha', 'Beta', 'Gamma']);

      await user.keyboard('{Shift>}{ArrowUp}{/Shift}');
      expect(selectedNames()).toEqual(['Alpha', 'Beta']);
    },
  );

  it.each(['uncontrolled', 'at once', 'after a promise'] as const)(
    'extends from where it began when Shift is held for each tap, with the selection applied %s',
    async (apply) => {
      const user = userEvent.setup();
      render(<Harness apply={apply} />);

      await user.click(screen.getByRole('option', { name: 'Beta' }));
      await user.keyboard('{Shift>}');
      await user.click(screen.getByRole('option', { name: 'Delta' }));
      expect(selectedNames()).toEqual(['Beta', 'Gamma', 'Delta']);

      await user.click(screen.getByRole('option', { name: 'Alpha' }));
      await user.keyboard('{/Shift}');
      expect(selectedNames()).toEqual(['Alpha', 'Beta']);
    },
  );
});
