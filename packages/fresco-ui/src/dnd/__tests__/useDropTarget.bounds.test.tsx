import { act, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DndStoreProvider, useDndStore } from '../DndStoreProvider';
import { useDropTarget } from '../useDropTarget';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function Target({ disabled }: { disabled: boolean }) {
  const { dropProps } = useDropTarget({
    id: 'bin',
    accepts: ['person'],
    announcedName: 'Bin',
    disabled,
  });
  return <div data-testid="target" {...dropProps} />;
}

/** The position that the store has for the target. */
function StoredPosition() {
  const position = useDndStore((state) => {
    const target = state.dropTargets.get('bin');
    return target ? `${target.x},${target.y}` : 'not registered';
  });
  return <output>{position}</output>;
}

const tree = (disabled: boolean) => (
  <DndStoreProvider>
    <Target disabled={disabled} />
    <StoredPosition />
  </DndStoreProvider>
);

const storedPosition = () => screen.getByRole('status').textContent;

/** jsdom lays nothing out, so the target's position has to be declared. */
const placeTargetAt = (x: number, y: number) => {
  screen.getByTestId('target').getBoundingClientRect = () =>
    DOMRect.fromRect({ x, y, width: 100, height: 100 });
};

const nextFrame = () =>
  act(() => {
    vi.advanceTimersToNextFrame();
  });

describe('the stored position of a drop target while nothing is dragged', () => {
  it.each([
    { firstRender: 'enabled', disabledAtFirst: false },
    { firstRender: 'disabled', disabledAtFirst: true },
  ])(
    'follows scrolling and resizing when the first render was $firstRender',
    ({ disabledAtFirst }) => {
      const { rerender } = render(tree(disabledAtFirst));
      placeTargetAt(0, 500);
      rerender(tree(false));
      nextFrame();

      placeTargetAt(0, 200);
      document.dispatchEvent(new Event('scroll'));
      nextFrame();
      expect(storedPosition()).toBe('0,200');

      placeTargetAt(50, 200);
      window.dispatchEvent(new Event('resize'));
      nextFrame();
      expect(storedPosition()).toBe('50,200');
    },
  );

  it('follows scrolling in StrictMode, which cancels a pending update', () => {
    render(<StrictMode>{tree(false)}</StrictMode>);
    placeTargetAt(0, 200);
    document.dispatchEvent(new Event('scroll'));
    nextFrame();
    expect(storedPosition()).toBe('0,200');
  });

  it('is absent once the target is disabled, whatever scrolls', () => {
    const { rerender } = render(tree(false));
    expect(storedPosition()).toBe('0,0');

    rerender(tree(true));
    document.dispatchEvent(new Event('scroll'));
    nextFrame();
    expect(storedPosition()).toBe('not registered');
  });
});
