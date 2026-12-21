import { Dialog } from '@base-ui/react/dialog';
import { useTable } from '@tanstack/react-table';
import { render, screen } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DataTableFloatingBar } from './DataTable/DataTableFloatingBar';
import { dataTableFeatures } from './DataTable/features';
import { type DataTableColumnDef } from './DataTable/types';
import ScaleValuePopover from './form/fields/scale/ScaleValuePopover';
import { ModalBackdrop } from './Modal/ModalBackdrop';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from './Popover';

// The unit setup disables animations, as `AnimationProvider` does in an
// automated browser. Motion then moves an element to its final values on the
// next animation frame, so each test reads the first commit, before that frame:
// what a play function or an accessibility check would read the moment the
// overlay opens.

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
  return <DataTableFloatingBar table={table} data-testid="floating-bar" />;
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

afterEach(() => {
  MotionGlobalConfig.skipAnimations = true;
});

describe('an overlay, with animations disabled, is drawn settled on the frame it opens', () => {
  it('a popover', () => {
    render(<OpenPopover />);
    expect(
      screen.getByRole('dialog', { name: 'Filter sessions' }).style.opacity,
    ).not.toBe('0');
  });

  it('a modal backdrop', () => {
    render(
      <Dialog.Root open>
        <Dialog.Portal>
          <ModalBackdrop />
        </Dialog.Portal>
      </Dialog.Root>,
    );
    const backdrop = document.querySelector<HTMLElement>(
      '[data-modal-backdrop]',
    );
    expect(backdrop).not.toBeNull();
    expect(backdrop?.style.opacity).not.toBe('0');
  });

  it('a scale value bubble', () => {
    render(
      <ScaleValuePopover visible anchor={document.body}>
        5
      </ScaleValuePopover>,
    );
    expect(screen.getByTestId('scale-value-popover').style.opacity).not.toBe(
      '0',
    );
  });

  it('a table’s floating bar', () => {
    render(<SelectedRow />);
    expect(screen.getByTestId('floating-bar').style.opacity).not.toBe('0');
  });
});

describe('an overlay, with animations enabled', () => {
  /** Reduced motion keeps the fade, so the fix must turn on only when animations are off. */
  it('still starts transparent and fades in', () => {
    MotionGlobalConfig.skipAnimations = false;
    render(<OpenPopover />);
    expect(
      screen.getByRole('dialog', { name: 'Filter sessions' }).style.opacity,
    ).toBe('0');
  });
});
