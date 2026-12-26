import { act, fireEvent, render, screen } from '@testing-library/react';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import DialogProvider from '../../../dialogs/DialogProvider';

const reorderHarness = vi.hoisted(() => ({
  values: [] as unknown[],
  reorder: undefined as ((values: unknown[]) => void) | undefined,
}));

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  const { forwardRef, useEffect } = await import('react');

  type GroupProps = {
    children: ReactNode;
    className?: string;
    onReorder: (values: unknown[]) => void;
    role?: string;
    style?: CSSProperties;
    values: unknown[];
  };
  type ItemProps = {
    children: ReactNode;
    className?: string;
    onDragEnd?: () => void;
    onDragStart?: () => void;
    style?: CSSProperties;
    value: unknown;
  };

  const Group = ({
    children,
    className,
    onReorder,
    role,
    style,
    values,
  }: GroupProps) => {
    useEffect(() => {
      reorderHarness.reorder = onReorder;
      reorderHarness.values = values;
    });
    return (
      <ul className={className} role={role} style={style}>
        {children}
      </ul>
    );
  };

  const Item = forwardRef<HTMLLIElement, ItemProps>(
    ({ children, className, onDragEnd, onDragStart, style, value }, ref) => {
      const itemId =
        value && typeof value === 'object' && 'id' in value
          ? String(value.id)
          : undefined;
      return (
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a stand-in for motion's Reorder.Item, which takes these drag callbacks; the real item's controls carry its semantics.
        <li
          ref={ref}
          className={className}
          data-item-id={itemId}
          style={style}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
        >
          {children}
        </li>
      );
    },
  );
  Item.displayName = 'MockReorderItem';

  return {
    ...actual,
    Reorder: { ...actual.Reorder, Group, Item },
    useDragControls: () => ({ start: vi.fn() }),
  };
});

import ArrayField, { type ArrayFieldItemProps } from './ArrayField';

type Item = {
  id: string;
  label: string;
};

const PointerItem = ({ item }: ArrayFieldItemProps<Item>) => (
  <span>{item.label}</span>
);

describe('ArrayField pointer reordering', () => {
  it('lifts a dragged row out of a block, and leaves what is between the rows', () => {
    const { container } = render(
      <DialogProvider>
        <ArrayField<Item>
          value={['one', 'two', 'three'].map((id) => ({ id, label: id }))}
          sortable
          density="compact"
          joined
          separator="and"
          getId={(item) => item.id}
          itemComponent={PointerItem}
        />
      </DialogProvider>,
    );
    const drawn = () =>
      Array.from(
        container.querySelectorAll('ul > li'),
        ({ textContent }) => textContent,
      );
    const lifted = () =>
      screen
        .getAllByRole('listitem')
        .filter((row) => row.classList.contains('shadow-lg'))
        .map(({ textContent }) => textContent);
    expect(lifted()).toEqual([]);

    fireEvent.dragStart(document.querySelector('[data-item-id="one"]')!);
    expect(lifted()).toEqual(['one']);
    const [one, two, three] = reorderHarness.values;
    act(() => reorderHarness.reorder?.([two, one, three]));
    expect(lifted()).toEqual(['one']);
    expect(drawn()).toEqual(['two', 'and', 'one', 'and', 'three']);

    fireEvent.dragEnd(document.querySelector('[data-item-id="one"]')!);
    expect(lifted()).toEqual([]);
    expect(drawn()).toEqual(['two', 'and', 'one', 'and', 'three']);
  });

  it('previews repeated pointer moves locally and commits one final move', () => {
    const onOperation = vi.fn();
    render(
      <DialogProvider>
        <ArrayField<Item>
          value={[
            { id: 'one', label: 'one' },
            { id: 'two', label: 'two' },
            { id: 'three', label: 'three' },
          ]}
          sortable
          getId={(item) => item.id}
          itemTemplate={() => ({ id: 'new', label: 'new' })}
          itemComponent={PointerItem}
          confirmDelete={false}
          onOperation={onOperation}
        />
      </DialogProvider>,
    );

    const firstItem = document.querySelector('[data-item-id="one"]');
    expect(firstItem).toBeInstanceOf(HTMLElement);
    fireEvent.dragStart(firstItem!);

    const [one, two, three] = reorderHarness.values;
    act(() => reorderHarness.reorder?.([two, one, three]));
    act(() => reorderHarness.reorder?.([two, three, one]));

    expect(onOperation).not.toHaveBeenCalled();
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(['two', 'three', 'one']);

    const movedItem = document.querySelector('[data-item-id="one"]');
    fireEvent.dragEnd(movedItem!);

    expect(onOperation).toHaveBeenCalledOnce();
    // The moved row travels with the operation, because `from` and `to` are
    // not read off the same list: `from` was taken when the pointer went down,
    // and the value can change before it comes up.
    expect(onOperation).toHaveBeenCalledWith({
      type: 'move',
      from: 0,
      to: 2,
      item: { id: 'one', label: 'one' },
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Moved item 1 to position 3 of 3.',
    );
  });

  it('keeps committed indices stable during a preview and updates them on commit', () => {
    const seen = new Map<string, { index: number; committedIndex?: number }>();
    const RecordingItem = ({
      item,
      index,
      committedIndex,
    }: ArrayFieldItemProps<Item>) => {
      const { label } = item;
      if (label !== undefined) {
        seen.set(label, { index, committedIndex });
      }
      return <span>{label}</span>;
    };

    const Controlled = () => {
      const [value, setValue] = useState<Item[]>([
        { id: 'one', label: 'one' },
        { id: 'two', label: 'two' },
        { id: 'three', label: 'three' },
      ]);

      return (
        <ArrayField<Item>
          value={value}
          sortable
          getId={(item) => item.id}
          itemTemplate={() => ({ id: 'new', label: 'new' })}
          itemComponent={RecordingItem}
          confirmDelete={false}
          onOperation={(operation) => {
            if (operation.type !== 'move') return;
            setValue((prev) => {
              const next = [...prev];
              const [moved] = next.splice(operation.from, 1);
              next.splice(operation.to, 0, moved!);
              return next;
            });
          }}
        />
      );
    };

    render(
      <DialogProvider>
        <Controlled />
      </DialogProvider>,
    );

    // At rest, the live and committed indices agree.
    expect(seen.get('one')).toEqual({ index: 0, committedIndex: 0 });
    expect(seen.get('three')).toEqual({ index: 2, committedIndex: 2 });

    const firstItem = document.querySelector('[data-item-id="one"]');
    fireEvent.dragStart(firstItem!);

    const [one, two, three] = reorderHarness.values;
    act(() => reorderHarness.reorder?.([two, three, one]));

    // Mid-preview: the moved item shows a new live position but its committed
    // index is unchanged, so an adapter binds field paths to the right item.
    expect(seen.get('one')).toEqual({ index: 2, committedIndex: 0 });
    expect(seen.get('two')).toEqual({ index: 0, committedIndex: 1 });

    const movedItem = document.querySelector('[data-item-id="one"]');
    fireEvent.dragEnd(movedItem!);

    // Once the parent commits the reorder, committed indices catch up.
    expect(seen.get('one')).toEqual({ index: 2, committedIndex: 2 });
    expect(seen.get('two')).toEqual({ index: 0, committedIndex: 0 });
  });
});
