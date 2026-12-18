import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Node from './Node';

describe('A disabled node', () => {
  it('can be pointed at, so its cursor shows, but hands no pointer event on', () => {
    const handlers = {
      onPointerDown: vi.fn(),
      onPointerUp: vi.fn(),
      onPointerEnter: vi.fn(),
      onPointerOver: vi.fn(),
      onPointerMove: vi.fn(),
      onPointerOut: vi.fn(),
      onClick: vi.fn(),
    };
    render(<Node label="Ash" disabled {...handlers} />);
    const button = screen.getByRole('button');

    expect(button).not.toHaveClass('pointer-events-none');
    expect(button.style.cursor).toBe('not-allowed');

    fireEvent.pointerEnter(button);
    fireEvent.pointerOver(button);
    fireEvent.pointerMove(button);
    fireEvent.pointerDown(button);
    fireEvent.pointerUp(button);
    fireEvent.pointerOut(button);
    fireEvent.click(button);

    for (const handler of Object.values(handlers)) {
      expect(handler).not.toHaveBeenCalled();
    }
  });

  it('hands pointer events on while it is enabled', () => {
    const onPointerEnter = vi.fn();
    const onPointerDown = vi.fn();
    render(
      <Node
        label="Ash"
        onPointerEnter={onPointerEnter}
        onPointerDown={onPointerDown}
      />,
    );
    const button = screen.getByRole('button');
    fireEvent.pointerEnter(button);
    fireEvent.pointerDown(button);
    expect(onPointerEnter).toHaveBeenCalledTimes(1);
    expect(onPointerDown).toHaveBeenCalledTimes(1);
  });
});
