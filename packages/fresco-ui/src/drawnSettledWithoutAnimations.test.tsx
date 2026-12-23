import { Dialog } from '@base-ui/react/dialog';
import { useTable } from '@tanstack/react-table';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import { AnimationProvider } from './AnimationProvider';
import { Collection } from './collection/components/Collection';
import { ListLayout } from './collection/layout/ListLayout';
import { DataTableFloatingBar } from './DataTable/DataTableFloatingBar';
import { dataTableFeatures } from './DataTable/features';
import { type DataTableColumnDef } from './DataTable/types';
import { BlockShelf, BlockShelfRoot } from './form/fields/richText/blockShelf';
import ScaleValuePopover from './form/fields/scale/ScaleValuePopover';
import ToggleButtonGroupField from './form/fields/ToggleButtonGroup';
import { ModalBackdrop } from './Modal/ModalBackdrop';
import NavDrawer from './navigation/NavDrawer';
import SiteNavigation from './navigation/SiteNavigation';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from './Popover';
import {
  SegmentedToolbar,
  ToolbarButton,
} from './SegmentedToolbar/SegmentedToolbar';

// The unit setup disables animations, as `AnimationProvider` does in an
// automated browser. Motion then moves an element to its final values on the
// next animation frame, so each test reads the first commit, before that frame:
// what a play function or an accessibility check would read the moment the
// element appears.

/**
 * Elements in `root`, itself included, that Motion has drawn at a starting
 * value that hides them: transparent, collapsed to no height, shrunk, or moved
 * off the screen.
 */
function undrawn(root: HTMLElement = document.body): string[] {
  return [root, ...root.querySelectorAll<HTMLElement>('[style]')]
    .filter(
      ({ style }) =>
        style.opacity === '0' ||
        style.height === '0px' ||
        style.filter.includes('opacity(0%)') ||
        style.transform.includes('-100%') ||
        /scale\(0(\.\d+)?\)/.test(style.transform),
    )
    .map((element) => element.getAttribute('style') ?? '');
}

type Row = { name: string };
const columns: DataTableColumnDef<Row>[] = [
  { id: 'name', accessorKey: 'name' },
];

function SelectedRow() {
  const table = useTable({
    features: dataTableFeatures,
    data: [{ name: 'Ada' }],
    columns,
    initialState: { rowSelection: { '0': true } },
  });
  return <DataTableFloatingBar table={table} />;
}

function OpenPopover() {
  return (
    <Popover defaultOpen>
      <PopoverTrigger>Open filters</PopoverTrigger>
      <PopoverContent>
        <PopoverTitle>Filter sessions</PopoverTitle>
      </PopoverContent>
    </Popover>
  );
}

function Shelf() {
  const [open, setOpen] = useState(false);
  return (
    <BlockShelfRoot open={open} onOpenChange={setOpen}>
      <button type="button" onClick={() => setOpen(true)}>
        Open settings
      </button>
      <BlockShelf name="Video settings">
        <input aria-label="Description" />
      </BlockShelf>
    </BlockShelfRoot>
  );
}

function Toggles() {
  const [value, setValue] = useState<(string | number)[]>([]);
  return (
    <ToggleButtonGroupField
      name="options"
      options={[{ value: 'a', label: 'Option A' }]}
      value={value}
      onChange={(next) => setValue(next ?? [])}
    />
  );
}

type Fruit = { id: string; name: string };
const fruitLayout = new ListLayout<Fruit>({ gap: 2 });

function FruitList({ items }: { items: Fruit[] }) {
  return (
    <Collection
      items={items}
      keyExtractor={(item) => item.id}
      textValueExtractor={(item) => item.name}
      layout={fruitLayout}
      aria-label="Fruit"
      animate
      animationKey="fruit"
      renderItem={(item, itemProps) => <div {...itemProps}>{item.name}</div>}
    >
      {(collectionElements) => collectionElements}
    </Collection>
  );
}

describe('with animations disabled, an element is drawn whole on the frame it appears', () => {
  // Base UI's positioner, round the popup, stays transparent until it has
  // measured the popup's anchor, so popups are checked from the popup down.
  it('a popover', () => {
    render(<OpenPopover />);
    expect(
      undrawn(screen.getByRole('dialog', { name: 'Filter sessions' })),
    ).toEqual([]);
  });

  it('a modal backdrop', () => {
    render(
      <Dialog.Root open>
        <Dialog.Portal>
          <ModalBackdrop />
        </Dialog.Portal>
      </Dialog.Root>,
    );
    expect(document.querySelector('[data-modal-backdrop]')).not.toBeNull();
    expect(undrawn()).toEqual([]);
  });

  it('a scale value bubble', () => {
    render(
      <ScaleValuePopover visible anchor={document.body}>
        5
      </ScaleValuePopover>,
    );
    expect(screen.getByTestId('scale-value-popover')).toBeInTheDocument();
    expect(undrawn()).toEqual([]);
  });

  it('a table’s floating bar', () => {
    render(<SelectedRow />);
    expect(screen.getByText('1 row selected')).toBeInTheDocument();
    expect(undrawn()).toEqual([]);
  });

  /** It is also at its full height at once: none of its rows are cut off. */
  it('a block’s settings shelf', () => {
    render(<Shelf />);
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    const shelf = screen.getByRole('group', { name: 'Video settings' });
    expect(undrawn()).toEqual([]);
    expect(shelf.style.height).toBe('auto');
  });

  it('the fill of a toggle button that is turned on', () => {
    render(<Toggles />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Option A' }));
    expect(screen.getByRole('checkbox', { name: 'Option A' })).toBeChecked();
    expect(undrawn()).toEqual([]);
  });

  it('an item added to a collection', () => {
    const apple = { id: 'a', name: 'Apple' };
    const { rerender } = render(<FruitList items={[apple]} />);
    rerender(<FruitList items={[apple, { id: 'b', name: 'Banana' }]} />);
    expect(screen.getByText('Banana')).toBeInTheDocument();
    expect(undrawn()).toEqual([]);
  });

  it('the software menu of the site navigation', () => {
    render(<SiteNavigation locale="en-US" site="website" />);
    fireEvent.click(screen.getByRole('button', { name: 'Software' }));
    const menu = screen
      .getByRole('link', { name: 'Architect Classic' })
      .closest('ul');
    if (menu === null) throw new Error('No software menu');
    expect(undrawn(menu)).toEqual([]);
  });

  it('the compact menu of the site navigation', () => {
    render(<SiteNavigation locale="en-US" site="documentation" />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Open site navigation' }),
    );
    expect(
      screen.getAllByRole('navigation', { name: 'Primary navigation' }),
    ).toHaveLength(2);
    expect(undrawn()).toEqual([]);
  });

  it('a navigation drawer', () => {
    render(
      <NavDrawer
        open
        onOpenChange={() => undefined}
        location="/"
        label="Study"
        closeLabel="Close"
      >
        <p>Destinations</p>
      </NavDrawer>,
    );
    // The drawer starts off the screen at its closed offset, not transparent.
    const drawer = screen.getByRole('dialog', { name: 'Study' });
    expect(drawer.style.transform).not.toContain('nav-drawer-closed-offset');
    expect(drawer.style.opacity).toBe('1');
    expect(undrawn()).toEqual([]);
  });

  it('a segment added to a toolbar', () => {
    const { rerender } = render(
      <SegmentedToolbar aria-label="Editing">
        <ToolbarButton>Undo</ToolbarButton>
      </SegmentedToolbar>,
    );
    rerender(
      <SegmentedToolbar aria-label="Editing">
        <ToolbarButton>Undo</ToolbarButton>
        <ToolbarButton>Redo</ToolbarButton>
      </SegmentedToolbar>,
    );
    expect(screen.getByRole('button', { name: 'Redo' })).toBeInTheDocument();
    expect(undrawn()).toEqual([]);
  });
});

describe('with animations enabled', () => {
  /** Reduced motion keeps the fade, so the fix applies only when animations are off. */
  it('a popover still starts transparent and fades in', () =>
    withAnimationsEnabled(() => {
      render(<OpenPopover />);
      expect(
        screen.getByRole('dialog', { name: 'Filter sessions' }).style.opacity,
      ).toBe('0');
    }));

  /**
   * Turning animations off is not the same as asking for reduced motion: a
   * person who asks for less motion keeps the fade, which moves nothing.
   */
  it('a popover still fades in for a person who asks for reduced motion', () =>
    withAnimationsEnabled(() => {
      render(
        <AnimationProvider reducedMotion="always">
          <OpenPopover />
        </AnimationProvider>,
      );
      expect(
        screen.getByRole('dialog', { name: 'Filter sessions' }).style.opacity,
      ).toBe('0');
    }));
});
