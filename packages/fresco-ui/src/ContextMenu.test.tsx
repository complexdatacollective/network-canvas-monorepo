import { DirectionProvider } from '@base-ui/react/direction-provider';
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
  openContextMenuAt,
} from './ContextMenu';
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from './DropdownMenu';

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.removeAttribute('dir');
});

const readRightToLeft = () => {
  document.documentElement.dir = 'rtl';
};

const LONG_PRESS = 500;

function Cards({
  onOpenChange,
  onEdit,
  disabled,
}: {
  onOpenChange?: (open: boolean) => void;
  onEdit?: () => void;
  disabled?: boolean;
}) {
  return (
    <>
      <button type="button">before</button>
      <ContextMenu
        disabled={disabled}
        onOpenChange={(open) => onOpenChange?.(open)}
      >
        <ContextMenuTrigger data-testid="area">
          <button type="button">
            <span>Welcome</span>
          </button>
          <button type="button">Consent</button>
          <p>Empty space</p>
        </ContextMenuTrigger>
        <ContextMenuContent aria-label="Stage actions">
          <DropdownMenuItem onClick={onEdit}>Edit stage</DropdownMenuItem>
          <DropdownMenuItem>Duplicate</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Insert</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Before</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </ContextMenuContent>
      </ContextMenu>
    </>
  );
}

const card = (name: string) => screen.getByRole('button', { name });
const menu = () => screen.findByRole('menu', { name: 'Stage actions' });
const menuCloses = () =>
  waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

const placeAt = (element: Element, rect: DOMRect) => {
  element.getBoundingClientRect = () => rect;
};

/** The place that the `contextmenu` event sent to `element` names. */
const placeSent = (element: Element, open: () => void) => {
  const seen: { x: number; y: number }[] = [];
  const listener = (event: Event) => {
    if (event instanceof MouseEvent) {
      seen.push({ x: event.clientX, y: event.clientY });
    }
  };
  element.addEventListener('contextmenu', listener);
  act(open);
  element.removeEventListener('contextmenu', listener);
  return seen;
};

describe('ContextMenu', () => {
  it('opens a named menu on right click in place of the browser menu', async () => {
    const onOpenChange = vi.fn();
    render(<Cards onOpenChange={onOpenChange} />);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    const event = createEvent.contextMenu(card('Welcome'), {
      clientX: 120,
      clientY: 80,
    });
    fireEvent(card('Welcome'), event);

    expect(await menu()).toBeInTheDocument();
    expect(event.defaultPrevented).toBe(true);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('leaves the browser menu alone while disabled', () => {
    render(<Cards disabled />);
    const event = createEvent.contextMenu(card('Welcome'));
    fireEvent(card('Welcome'), event);
    expect(event.defaultPrevented).toBe(false);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('gives focus back to the element that was pressed', async () => {
    const user = userEvent.setup();
    render(<Cards />);
    card('before').focus();

    // The press lands on the text inside the card.
    fireEvent.contextMenu(screen.getByText('Welcome'));
    await menu();
    await user.keyboard('{Escape}');
    await menuCloses();
    await waitFor(() => expect(card('Welcome')).toHaveFocus());

    // And the next press is remembered in place of the first.
    fireEvent.contextMenu(card('Consent'));
    await menu();
    await user.keyboard('{Escape}');
    await menuCloses();
    await waitFor(() => expect(card('Consent')).toHaveFocus());
  });

  it('gives focus back to the element that a long press opened it from', async () => {
    const user = userEvent.setup();
    render(<Cards />);
    card('before').focus();
    // Base UI opens its popups on animation frames, which have to go on.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

    // A long press sends no `contextmenu` event on some browsers.
    fireEvent.touchStart(screen.getByText('Welcome'), {
      touches: [{ clientX: 10, clientY: 10 }],
    });
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS);
    });
    vi.useRealTimers();

    expect(await menu()).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await menuCloses();
    await waitFor(() => expect(card('Welcome')).toHaveFocus());
  });

  it('gives focus back to what had it when the press was on nothing that takes focus', async () => {
    const user = userEvent.setup();
    render(<Cards />);
    card('before').focus();
    fireEvent.contextMenu(screen.getByText('Empty space'));
    await menu();
    await user.keyboard('{Escape}');
    await menuCloses();
    await waitFor(() => expect(card('before')).toHaveFocus());
  });

  it('leaves focus with a field that choosing an item has opened', async () => {
    const user = userEvent.setup();
    function Editor() {
      const [editing, setEditing] = useState(false);
      return (
        <>
          <Cards onEdit={() => setEditing(true)} />
          {editing && (
            <input aria-label="Name" ref={(input) => input?.focus()} />
          )}
        </>
      );
    }
    render(<Editor />);
    fireEvent.contextMenu(card('Welcome'));
    await menu();
    await user.click(screen.getByRole('menuitem', { name: 'Edit stage' }));
    await menuCloses();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  });

  it('gives focus back after an item of a submenu is chosen', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<Cards />);
    card('before').focus();
    fireEvent.contextMenu(card('Welcome'));
    await menu();
    await user.click(screen.getByRole('menuitem', { name: 'Insert' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Before' }));
    await menuCloses();
    await waitFor(() => expect(card('Welcome')).toHaveFocus());
  });

  it('moves between the items with the arrow keys and by typing', async () => {
    const user = userEvent.setup();
    render(<Cards />);
    fireEvent.contextMenu(card('Welcome'));
    const popup = await menu();
    await waitFor(() =>
      expect(popup.contains(document.activeElement)).toBe(true),
    );

    await user.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(
        screen.getByRole('menuitem', { name: 'Edit stage' }),
      ).toHaveFocus(),
    );
    await user.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Duplicate' })).toHaveFocus(),
    );
    await user.keyboard('i');
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Insert' })).toHaveFocus(),
    );
  });

  it('opens a submenu with the arrow that points away from the start', async () => {
    const user = userEvent.setup();
    readRightToLeft();
    render(
      <DirectionProvider direction="rtl">
        <Cards />
      </DirectionProvider>,
    );
    fireEvent.contextMenu(card('Welcome'));
    const popup = await menu();
    await waitFor(() =>
      expect(popup.contains(document.activeElement)).toBe(true),
    );
    await user.keyboard('i');
    await waitFor(() =>
      expect(screen.getByRole('menuitem', { name: 'Insert' })).toHaveFocus(),
    );
    await user.keyboard('{ArrowLeft}');
    expect(
      await screen.findByRole('menuitem', { name: 'Before' }),
    ).toBeInTheDocument();
  });
});

describe('openContextMenuAt', () => {
  const RECT = new DOMRect(100, 40, 200, 60);

  it('opens the menu from the keyboard and gives focus back', async () => {
    const user = userEvent.setup();
    render(<Cards />);
    card('Consent').focus();
    act(() => openContextMenuAt(card('Consent')));
    expect(await menu()).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await menuCloses();
    await waitFor(() => expect(card('Consent')).toHaveFocus());
  });

  it('places the menu below the start of the element', () => {
    render(<Cards />);
    placeAt(card('Welcome'), RECT);
    expect(
      placeSent(card('Welcome'), () => openContextMenuAt(card('Welcome'))),
    ).toEqual([{ x: 124, y: 104 }]);
  });

  it('measures the start from the right in a right-to-left page', () => {
    readRightToLeft();
    render(<Cards />);
    placeAt(card('Welcome'), RECT);
    card('Welcome').style.direction = 'rtl';
    expect(
      placeSent(card('Welcome'), () => openContextMenuAt(card('Welcome'))),
    ).toEqual([{ x: 276, y: 104 }]);
  });

  it('places the menu in the middle of the element when asked', () => {
    render(<Cards />);
    placeAt(card('Welcome'), RECT);
    expect(
      placeSent(card('Welcome'), () =>
        openContextMenuAt(card('Welcome'), 'middle'),
      ),
    ).toEqual([{ x: 200, y: 70 }]);
  });
});
