import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DndStoreProvider } from '../DndStoreProvider';
import { useDragSource } from '../useDragSource';

function NativeButtonSource({ onClick }: { onClick: () => void }) {
  const { dragProps } = useDragSource({
    payload: () => ({ type: 'item', items: [{ id: 'pear' }] }),
    announcedName: 'Pear',
  });
  return (
    <button type="button" {...dragProps} onClick={onClick}>
      Pear
    </button>
  );
}

function RoleButtonSource({ onClick }: { onClick: () => void }) {
  const { dragProps } = useDragSource({
    payload: () => ({ type: 'item', items: [{ id: 'plum' }] }),
    announcedName: 'Plum',
  });
  return (
    <div {...dragProps} onClick={onClick}>
      Plum
    </div>
  );
}

describe('useDragSource Enter', () => {
  it('activates a native button once', async () => {
    const onClick = vi.fn();
    render(
      <DndStoreProvider>
        <NativeButtonSource onClick={onClick} />
      </DndStoreProvider>,
    );
    const user = userEvent.setup();

    screen.getByRole('button', { name: 'Pear' }).focus();
    await user.keyboard('{Enter}');

    // The button's own activation is the only click: the drag source does not
    // click it as well.
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('clicks an element given role="button" once', async () => {
    const onClick = vi.fn();
    render(
      <DndStoreProvider>
        <RoleButtonSource onClick={onClick} />
      </DndStoreProvider>,
    );
    const user = userEvent.setup();

    const source = screen.getByRole('button', { name: 'Plum' });
    expect(source.tagName).toBe('DIV');
    source.focus();
    await user.keyboard('{Enter}');

    // A div does nothing on Enter by itself, so this click is the drag
    // source's.
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
