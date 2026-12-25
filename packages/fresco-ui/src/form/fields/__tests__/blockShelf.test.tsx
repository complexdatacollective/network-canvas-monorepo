import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { describe, expect, it } from 'vitest';

import { withAnimationsEnabled } from '@codaco/vitest-config/modern/with-animations-enabled';

import Surface from '../../../layout/Surface';
import { BlockShelf, BlockShelfRoot } from '../richText/blockShelf';
import { ConditionalSectionSettingsRow } from '../richText/conditionalSectionSettings';

/** A shelf that a button outside it opens and closes. */
const Shelf = ({
  initiallyOpen = false,
  onOpenChange,
}: {
  initiallyOpen?: boolean;
  /** Told each change of the shelf's state that it asks for. */
  onOpenChange?: (open: boolean) => void;
}) => {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <BlockShelfRoot
      open={open}
      onOpenChange={(next) => {
        onOpenChange?.(next);
        setOpen(next);
      }}
    >
      <button type="button" onClick={() => setOpen((shown) => !shown)}>
        Toggle
      </button>
      <BlockShelf name="Video settings">
        <div>
          <input aria-label="Description" />
          {/* A select whose list is open over the page. */}
          <button
            type="button"
            role="combobox"
            aria-label="Logic"
            aria-expanded="true"
            aria-controls="list-over-the-page"
          />
          {/* A search box whose list is part of the shelf. */}
          <input
            role="combobox"
            aria-label="Search"
            aria-expanded="true"
            aria-controls="list-in-the-shelf"
          />
          <div role="listbox" id="list-in-the-shelf" aria-label="Results" />
        </div>
      </BlockShelf>
    </BlockShelfRoot>
  );
};

describe('BlockShelf', () => {
  // Its rows would otherwise be drawn over the text below it, which moves as
  // the shelf grows and shrinks.
  it('clips what it contains below it, also while it shrinks closed', async () => {
    await withAnimationsEnabled(async () => {
      render(<Shelf />);
      act(() => screen.getByRole('button', { name: 'Toggle' }).click());
      const shelf = await screen.findByRole('group', {
        name: 'Video settings',
      });
      expect(shelf.style.overflowY).toBe('clip');

      act(() => screen.getByRole('button', { name: 'Toggle' }).click());
      // Still drawn as it shrinks, and clipped from its first frame.
      expect(shelf.isConnected).toBe(true);
      expect(shelf.style.overflowY).toBe('clip');
      await waitFor(() => expect(shelf.isConnected).toBe(false));
    });
  });

  // The list closes first by itself; the keyboard can still be on its
  // select while it opens.
  it('stays open on Escape from a control whose list is open over the page', () => {
    const changes: boolean[] = [];
    render(
      <>
        <Shelf initiallyOpen onOpenChange={(open) => changes.push(open)} />
        <div role="listbox" id="list-over-the-page" aria-label="Options" />
      </>,
    );
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Logic' }), {
      key: 'Escape',
    });
    expect(changes).toEqual([]);

    // A list that is part of the shelf closes with it.
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Search' }), {
      key: 'Escape',
    });
    expect(changes).toEqual([false]);
  });

  // An option being edited in the shelf cancels its edit with Escape.
  it('stays open on Escape that something inside it keeps for itself', () => {
    const changes: boolean[] = [];
    render(
      <BlockShelfRoot open onOpenChange={(open) => changes.push(open)}>
        <BlockShelf name="Field settings">
          <div
            role="presentation"
            onKeyDown={(event) => event.stopPropagation()}
          >
            <input aria-label="Option" />
          </div>
          <input aria-label="Description" />
        </BlockShelf>
      </BlockShelfRoot>,
    );

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Option' }), {
      key: 'Escape',
    });
    expect(changes).toEqual([]);

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Description' }), {
      key: 'Escape',
    });
    expect(changes).toEqual([false]);
  });
});

// A section in the settings of a block is told apart from the settings by its
// surface, which is the next one after theirs.
describe("the surface of a block's settings", () => {
  const section = (
    <Surface noContainer data-testid="section">
      Validation
    </Surface>
  );

  it.each([
    ['on the page', (settings: ReactNode) => settings],
    [
      'in a form that is on other surfaces',
      (settings: ReactNode) => (
        <Surface>
          <Surface>{settings}</Surface>
        </Surface>
      ),
    ],
  ])('gives a section in a shelf the next surface, %s', (_, within) => {
    render(
      within(
        <BlockShelfRoot open onOpenChange={() => undefined}>
          <BlockShelf name="Field settings">{section}</BlockShelf>
        </BlockShelfRoot>,
      ),
    );
    expect(screen.getByRole('group', { name: 'Field settings' })).toHaveClass(
      'bg-surface-1',
    );
    expect(screen.getByTestId('section')).toHaveClass('bg-surface-2');
  });

  it('gives a section in the settings of a conditional section the next surface', () => {
    render(
      <ConditionalSectionSettingsRow place="start" name="Section settings">
        {section}
      </ConditionalSectionSettingsRow>,
    );
    expect(screen.getByRole('group', { name: 'Section settings' })).toHaveClass(
      'bg-surface-1',
    );
    expect(screen.getByTestId('section')).toHaveClass('bg-surface-2');
  });
});
