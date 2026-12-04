import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from './DropdownMenu';

describe('DropdownMenuItem', () => {
  // The wrapper destructures its own props before spreading the rest onto
  // Base UI's item, so this is the seam that keeps `disabled` from being lost.
  it('passes disabled through to the menu item', async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger render={<button>open</button>} />
        <DropdownMenuContent>
          <DropdownMenuItem disabled>Add sibling</DropdownMenuItem>
          <DropdownMenuItem>Add child</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await userEvent.click(screen.getByText('open'));

    expect(
      await screen.findByRole('menuitem', { name: 'Add sibling' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByRole('menuitem', { name: 'Add child' }),
    ).not.toHaveAttribute('aria-disabled');
  });
});

describe('DropdownMenuRadioItem', () => {
  const sides = (onValueChange?: (value: string) => void) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<button>open</button>} />
      <DropdownMenuContent>
        <DropdownMenuRadioGroup value="bottom" onValueChange={onValueChange}>
          <DropdownMenuRadioItem value="top">Top</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="bottom">Bottom</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  it('starts a menu opened from the keyboard on the checked item', async () => {
    const user = userEvent.setup();
    const chosen: string[] = [];
    render(sides((value) => chosen.push(value)));
    screen.getByText('open').focus();

    await user.keyboard('{Enter}');

    const bottom = await screen.findByRole('menuitemradio', { name: 'Bottom' });
    await waitFor(() => expect(bottom).toHaveFocus());
    expect(bottom).toHaveAttribute('data-highlighted');
    // Enter keeps the choice in use.
    await user.keyboard('{Enter}');
    expect(chosen).not.toContain('top');
  });

  it('highlights nothing when opened with the pointer', async () => {
    const user = userEvent.setup();
    render(sides());

    await user.click(screen.getByText('open'));

    await screen.findByRole('menuitemradio', { name: 'Bottom' });
    expect(
      screen
        .getAllByRole('menuitemradio')
        .filter((item) => item.hasAttribute('data-highlighted')),
    ).toEqual([]);
  });

  it('marks only the checked item’s tick as shown', async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger render={<button>open</button>} />
        <DropdownMenuContent>
          <DropdownMenuRadioGroup value="bottom">
            <DropdownMenuRadioItem value="top">Top</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="bottom">Bottom</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await userEvent.click(screen.getByText('open'));

    const indicator = async (name: string) => {
      const item = await screen.findByRole('menuitemradio', { name });
      const tick = item.querySelector('svg');
      return tick?.parentElement;
    };
    // Both ticks stay mounted to reserve their space; the unchecked one is
    // hidden through its data attribute.
    const top = await indicator('Top');
    const bottom = await indicator('Bottom');
    expect(top).toHaveAttribute('data-unchecked');
    expect(top).toHaveClass('data-unchecked:invisible');
    expect(bottom).toHaveAttribute('data-checked');
    expect(bottom).not.toHaveAttribute('data-unchecked');
  });

  it('shows a custom icon on every item, checked or not', async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger render={<button>open</button>} />
        <DropdownMenuContent>
          <DropdownMenuRadioGroup value="asc">
            <DropdownMenuRadioItem value="asc" icon={<svg />}>
              Ascending
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="desc" icon={<svg />}>
              Descending
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await userEvent.click(screen.getByText('open'));

    const item = await screen.findByRole('menuitemradio', {
      name: 'Descending',
    });
    const indicator = item.querySelector('svg')?.parentElement;
    expect(indicator).toHaveAttribute('data-unchecked');
    expect(indicator).not.toHaveClass('data-unchecked:invisible');
  });
});
