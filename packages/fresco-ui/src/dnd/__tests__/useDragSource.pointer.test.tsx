import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { type ReactNode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELIBERATE_PRESS_DELAY } from '../../gesture/constants';
import { ScrollArea } from '../../ScrollArea';
import { DndStoreProvider, useDndStore } from '../DndStoreProvider';
import type { DragPayload } from '../types';
import { useDragSource } from '../useDragSource';
import { useDropTarget } from '../useDropTarget';

const OVERFLOW_PROPERTIES = [
  'scrollWidth',
  'clientWidth',
  'scrollHeight',
  'clientHeight',
] as const;

beforeEach(() => {
  // jsdom lays nothing out, so overflow has to be declared: an element's
  // `data-overflow` names the axes its content overflows ("x", "y", "xy").
  for (const property of OVERFLOW_PROPERTIES) {
    Object.defineProperty(HTMLElement.prototype, property, {
      configurable: true,
      get(this: HTMLElement) {
        const overflow = this.dataset.overflow ?? '';
        if (property === 'scrollWidth' && overflow.includes('x')) return 900;
        if (property === 'scrollHeight' && overflow.includes('y')) return 900;
        return 100;
      },
    });
  }
  // jsdom implements no pointer capture; this one remembers what it was
  // given.
  const captured = new WeakMap<Element, Set<number>>();
  const captureOf = (element: Element) => {
    const set = captured.get(element) ?? new Set<number>();
    captured.set(element, set);
    return set;
  };
  HTMLElement.prototype.setPointerCapture = function (pointerId: number) {
    captureOf(this).add(pointerId);
  };
  HTMLElement.prototype.releasePointerCapture = function (pointerId: number) {
    captureOf(this).delete(pointerId);
  };
  HTMLElement.prototype.hasPointerCapture = function (pointerId: number) {
    return captureOf(this).has(pointerId);
  };
  // Nor hit testing: no drop target is ever under the pointer.
  document.elementsFromPoint = () => [];
});

afterEach(async () => {
  // A drag left live by a test outlives its unmounted source by design;
  // losing the window ends it, so its listeners do not reach the next test.
  act(() => {
    window.dispatchEvent(new Event('blur'));
  });
  cleanup();
  vi.useRealTimers();
  // A release swallows the click it produces until the next task.
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (const property of OVERFLOW_PROPERTIES) {
    Reflect.deleteProperty(HTMLElement.prototype, property);
  }
});

const ada: DragPayload = { type: 'person', items: [{ id: 'ada' }] };

function Source() {
  const { dragProps } = useDragSource({
    payload: () => ada,
    announcedName: 'Ada',
  });
  return <div data-testid="source" {...dragProps} />;
}

function DragState() {
  const isDragging = useDndStore((state) => state.isDragging);
  return (
    <output data-testid="state">{isDragging ? 'dragging' : 'idle'}</output>
  );
}

const renderWith = (children: ReactNode) =>
  render(
    <DndStoreProvider>
      {children}
      <DragState />
    </DndStoreProvider>,
  );

/** A source in a region scrolling along `overflow`, or outside any region. */
const renderIn = (
  orientation: 'horizontal' | 'vertical' | 'none',
  overflow = '',
) =>
  renderWith(
    orientation === 'none' ? (
      <Source />
    ) : (
      <ScrollArea
        orientation={orientation}
        data-overflow={overflow}
        data-testid="region"
      >
        <Source />
      </ScrollArea>
    ),
  );

// The drag preview is a clone of the source, test id included, so a test
// keeps hold of the original rather than querying for it mid-drag.
const source = () => screen.getAllByTestId('source')[0]!;
const dragState = () => screen.getByTestId('state').textContent;
const touchActionSettles = (value: string) =>
  waitFor(() => expect(source().style.touchAction).toBe(value));

/** jsdom has no PointerEvent; a MouseEvent carries the coordinates. */
const pointer = (
  type: string,
  target: EventTarget,
  { x = 0, y = 0, pointerType = 'touch', pointerId = 1 } = {},
) => {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
  });
  Object.assign(event, { pointerId, pointerType });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
};

const touchMove = () => {
  const event = new Event('touchmove', { bubbles: true, cancelable: true });
  source().dispatchEvent(event);
  return event;
};

describe('dragging a drag source by pointer', () => {
  describe('touch-action', () => {
    it('leaves the browser only the pans the region can perform', async () => {
      const { unmount } = renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');
      unmount();

      renderIn('vertical', 'y');
      await touchActionSettles('pan-y');
    });

    it('leaves the browser nothing once the region has nothing to scroll', async () => {
      const { rerender } = renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');

      // The last people leave the bin: everything left fits.
      rerender(
        <DndStoreProvider>
          <ScrollArea orientation="horizontal" remeasureKey="fits">
            <Source />
          </ScrollArea>
          <DragState />
        </DndStoreProvider>,
      );
      await touchActionSettles('none');
    });

    it('ignores vertical overflow a horizontal region clips', async () => {
      // Overflowing both ways, a horizontal region still only pans sideways.
      const { rerender } = renderIn('horizontal', 'xy');
      await touchActionSettles('pan-x');
      const region = screen.getByTestId('region');
      expect(region).toHaveAttribute('tabindex', '0');

      // Overflowing only the axis it clips, it has nothing to scroll — and
      // nothing to reach by keyboard either.
      rerender(
        <DndStoreProvider>
          <ScrollArea
            orientation="horizontal"
            data-overflow="y"
            data-testid="region"
            remeasureKey="y"
          >
            <Source />
          </ScrollArea>
          <DragState />
        </DndStoreProvider>,
      );
      await waitFor(() => expect(region).toHaveAttribute('tabindex', '-1'));
      expect(source().style.touchAction).toBe('none');
    });

    it('combines nested regions', async () => {
      renderWith(
        <ScrollArea data-overflow="y">
          <ScrollArea orientation="horizontal">
            <Source />
          </ScrollArea>
        </ScrollArea>,
      );
      // The inner bin fits, but swiping up and down still scrolls the outer.
      await touchActionSettles('pan-y');
    });

    it('leaves the page its vertical scrolling outside any region', () => {
      renderIn('none');
      expect(source().style.touchAction).toBe('pan-y');
    });
  });

  describe('a touch gesture', () => {
    it('scrolls along the scroll axis and drags across it', async () => {
      renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 20, y: 2 });
      expect(dragState()).toBe('idle');
      expect(touchMove().defaultPrevented).toBe(false);

      // The same gesture turning upward is no longer the region's to scroll.
      pointer('pointermove', document, { x: 20, y: -40 });
      expect(dragState()).toBe('dragging');
      expect(touchMove().defaultPrevented).toBe(true);
    });

    it('drags across a vertical region immediately', async () => {
      renderIn('vertical', 'y');
      await touchActionSettles('pan-y');

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 30, y: 0 });
      expect(dragState()).toBe('dragging');
    });

    it('scrolls only within 30° of the scroll axis', async () => {
      renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');

      pointer('pointerdown', source());
      // 25° from horizontal: a sideways swipe.
      pointer('pointermove', document, { x: -30, y: -14 });
      expect(dragState()).toBe('idle');
      // 35° from horizontal: aimed diagonally out of the bin.
      pointer('pointermove', document, { x: -30, y: -21 });
      expect(dragState()).toBe('dragging');
    });

    it('drags along the scroll axis once a still press has been held', async () => {
      renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');
      vi.useFakeTimers();

      pointer('pointerdown', source());
      expect(touchMove().defaultPrevented).toBe(false);
      act(() => {
        vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY);
      });

      expect(source()).toHaveAttribute('data-holding');
      expect(source().style.filter).not.toBe('');
      expect(touchMove().defaultPrevented).toBe(true);
      pointer('pointermove', document, { x: 20, y: 0 });
      expect(dragState()).toBe('dragging');
    });

    it('does not arm a press that moves before the hold completes', async () => {
      renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');
      vi.useFakeTimers();

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 20, y: 0 });
      act(() => {
        vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY);
      });

      expect(source()).not.toHaveAttribute('data-holding');
      expect(touchMove().defaultPrevented).toBe(false);
    });

    it('lets go of a gesture the browser takes before it drags', async () => {
      renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 20, y: 0 });
      pointer('pointercancel', document, { x: 20, y: 0 });
      // The gesture is over: later movement belongs to nothing.
      pointer('pointermove', document, { x: 20, y: -60 });
      expect(dragState()).toBe('idle');
    });

    it('ignores a second finger', async () => {
      renderIn('horizontal', 'x');
      await touchActionSettles('pan-x');

      pointer('pointerdown', source());
      pointer('pointermove', document, { y: -40, pointerId: 2 });
      expect(dragState()).toBe('idle');

      pointer('pointermove', document, { y: -40 });
      expect(dragState()).toBe('dragging');
      pointer('pointerup', document, { y: -40, pointerId: 2 });
      expect(dragState()).toBe('dragging');
      pointer('pointerup', document, { y: -40 });
      expect(dragState()).toBe('idle');
    });
  });

  describe('a gesture interrupted from outside its pointer sequence', () => {
    const startDrag = () => {
      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40, y: 0 });
      expect(dragState()).toBe('dragging');
      expect(source().style.visibility).toBe('hidden');
    };

    it('ends when the window loses the pointer', () => {
      renderIn('none');
      startDrag();
      act(() => {
        window.dispatchEvent(new Event('blur'));
      });
      expect(dragState()).toBe('idle');
      expect(source().style.visibility).toBe('');
    });

    it('ends when the source is disabled', () => {
      function Toggle() {
        const [disabled, setDisabled] = useState(false);
        const { dragProps } = useDragSource({
          payload: () => ada,
          announcedName: 'Ada',
          disabled,
        });
        return (
          <>
            <div data-testid="source" {...dragProps} />
            <button type="button" onClick={() => setDisabled(true)}>
              disable
            </button>
          </>
        );
      }
      renderWith(<Toggle />);
      startDrag();
      act(() => {
        screen.getByRole('button', { name: 'disable' }).click();
      });
      expect(dragState()).toBe('idle');
      expect(source().style.visibility).toBe('');
    });

    it('lets go of a press whose source unmounts before it drags', async () => {
      function Removable() {
        const [shown, setShown] = useState(true);
        return (
          <>
            {shown && <Source />}
            <button type="button" onClick={() => setShown(false)}>
              remove
            </button>
          </>
        );
      }
      const addListener = vi.spyOn(window, 'addEventListener');
      const removeListener = vi.spyOn(window, 'removeEventListener');
      renderWith(<Removable />);
      pointer('pointerdown', source());
      // The source leaves its element once the commit is over.
      await act(async () => {
        screen.getByRole('button', { name: 'remove' }).click();
      });

      const attached = addListener.mock.calls
        .filter(([type]) => type === 'pointermove')
        .map(([, listener]) => listener);
      const detached = removeListener.mock.calls
        .filter(([type]) => type === 'pointermove')
        .map(([, listener]) => listener);
      expect(attached).toHaveLength(1);
      expect(detached).toContain(attached[0]);
      pointer('pointermove', document, { x: 40, y: 0 });
      expect(dragState()).toBe('idle');
    });
  });

  describe('Escape during a pointer drag', () => {
    const escape = (type = 'keydown') => {
      const event = new KeyboardEvent(type, {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.body.dispatchEvent(event);
      });
      return event;
    };

    function Host({
      onDragEnd,
      onClick,
    }: {
      onDragEnd: (result: unknown) => void;
      onClick?: () => void;
    }) {
      const { dragProps } = useDragSource({
        payload: () => ada,
        announcedName: 'Ada',
        onDragEnd,
      });
      return <div data-testid="source" {...dragProps} onClick={onClick} />;
    }

    it('cancels the drag, once', () => {
      const onDragEnd = vi.fn();
      renderWith(<Host onDragEnd={onDragEnd} />);
      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40 });
      expect(dragState()).toBe('dragging');

      escape();

      expect(dragState()).toBe('idle');
      expect(source().style.visibility).toBe('');
      expect(onDragEnd.mock.calls).toEqual([
        [{ cancelled: true, droppedOnTarget: false }],
      ]);

      // The pointer is still down: moving and releasing it do nothing more.
      pointer('pointermove', document, { x: 80 });
      expect(dragState()).toBe('idle');
      pointer('pointerup', document, { x: 80 });
      expect(onDragEnd).toHaveBeenCalledTimes(1);
    });

    it('is used up by the drag, so that nothing around it closes', () => {
      const closes = vi.fn();
      const listener = (event: KeyboardEvent) => closes(event.key);
      document.addEventListener('keydown', listener);
      renderWith(<Host onDragEnd={vi.fn()} />);

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40 });
      expect(escape().defaultPrevented).toBe(true);
      expect(closes).not.toHaveBeenCalled();

      // With no drag under way, Escape belongs to whatever wants it, whether
      // or not the pointer is still down.
      expect(escape().defaultPrevented).toBe(false);
      pointer('pointerup', document, { x: 40 });
      expect(escape().defaultPrevented).toBe(false);
      expect(closes).toHaveBeenCalledTimes(2);
      document.removeEventListener('keydown', listener);
    });

    it('leaves a press that is not a drag to end by itself', () => {
      const onClick = vi.fn();
      renderWith(<Host onDragEnd={vi.fn()} onClick={onClick} />);
      pointer('pointerdown', source());
      expect(escape().defaultPrevented).toBe(false);
      pointer('pointerup', source());
      act(() => source().click());
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('swallows the click of the cancelled press, and not the next one', async () => {
      const onClick = vi.fn();
      renderWith(<Host onDragEnd={vi.fn()} onClick={onClick} />);
      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40 });
      escape();
      // The button is let go of some time after the key.
      await new Promise((resolve) => setTimeout(resolve, 20));
      pointer('pointerup', source(), { x: 40 });
      act(() => source().click());
      expect(onClick).not.toHaveBeenCalled();

      pointer('pointerdown', source());
      pointer('pointerup', source());
      act(() => source().click());
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('does not swallow a click made after the cancelled press ended without one', async () => {
      const onClick = vi.fn();
      renderWith(<Host onDragEnd={vi.fn()} onClick={onClick} />);
      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40 });
      escape();
      pointer('pointerup', document, { x: 40 });
      await new Promise((resolve) => setTimeout(resolve, 0));

      act(() => source().click());
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps its ref when the host rebuilds the payload every render', () => {
    const seen = new Set<unknown>();
    function Host({ tick }: { tick: number }) {
      const { dragProps } = useDragSource({
        payload: () => ({ type: 'person', items: [{ id: 'ada', tick }] }),
        announcedName: 'Ada',
      });
      seen.add(dragProps.ref);
      return <div data-testid="source" {...dragProps} />;
    }
    const { rerender } = renderWith(<Host tick={0} />);
    rerender(
      <DndStoreProvider>
        <Host tick={1} />
        <DragState />
      </DndStoreProvider>,
    );
    expect(seen.size).toBe(1);
  });

  it('drags a mouse along the scroll axis immediately', async () => {
    renderIn('horizontal', 'x');
    await touchActionSettles('pan-x');

    pointer('pointerdown', source(), { pointerType: 'mouse' });
    pointer('pointermove', document, { x: 20, y: 0, pointerType: 'mouse' });
    expect(dragState()).toBe('dragging');
  });

  describe('over a drop target', () => {
    function Target({ onDrop }: { onDrop: (items: unknown) => void }) {
      const { dropProps, isOver } = useDropTarget({
        id: 'target',
        accepts: ['person'],
        announcedName: 'Target',
        onDrop,
      });
      return (
        <div
          data-testid="target"
          data-over={isOver || undefined}
          {...dropProps}
        />
      );
    }

    const dragOverTarget = async () => {
      const onDrop = vi.fn();
      renderWith(
        <>
          <Source />
          <Target onDrop={onDrop} />
        </>,
      );
      const target = screen.getByTestId('target');
      document.elementsFromPoint = () => [target];

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40, y: 0 });
      expect(dragState()).toBe('dragging');
      // Hit testing follows the pointer a frame behind.
      pointer('pointermove', document, { x: 50, y: 0 });
      await waitFor(() => expect(target).toHaveAttribute('data-over', 'true'));
      return onDrop;
    };

    it('drops where the pointer is released', async () => {
      const onDrop = await dragOverTarget();
      pointer('pointerup', document, { x: 50, y: 0 });
      expect(onDrop).toHaveBeenCalledExactlyOnceWith([{ id: 'ada' }]);
    });

    it('keeps the source hidden while the drop takes it away', async () => {
      await dragOverTarget();
      pointer('pointerup', document, { x: 50, y: 0 });
      // A drop that left the source where it was shows it again.
      expect(source().style.visibility).toBe('hidden');
      await waitFor(() => expect(source().style.visibility).toBe(''));
    });

    it('does not drop when the browser cancels the gesture', async () => {
      const onDrop = await dragOverTarget();
      pointer('pointercancel', document, { x: 50, y: 0 });
      expect(dragState()).toBe('idle');
      expect(onDrop).not.toHaveBeenCalled();
      expect(source().style.visibility).toBe('');
    });
  });

  describe('a drag that carries other sources', () => {
    function Pair() {
      const first = useDragSource({
        id: 'first',
        payload: () => ({
          type: 'person',
          items: [{ id: 'ada' }, { id: 'bo' }],
          sourceIds: ['first', 'second'],
        }),
      });
      const second = useDragSource({
        id: 'second',
        payload: () => ({ type: 'person', items: [{ id: 'bo' }] }),
      });
      return (
        <>
          <div data-testid="source" {...first.dragProps} />
          <div data-testid="second" {...second.dragProps} />
        </>
      );
    }

    it('shows each of them as dragged, and hides it', () => {
      renderWith(<Pair />);
      const second = screen.getAllByTestId('second')[0]!;

      pointer('pointerdown', source(), { pointerType: 'mouse' });
      pointer('pointermove', document, { x: 40, pointerType: 'mouse' });

      expect(second).toHaveAttribute('data-dragging', 'true');
      expect(second.style.visibility).toBe('hidden');
      // The preview counts what the drag carries.
      expect(
        document.querySelector('[data-drag-preview-count]'),
      ).toHaveAttribute('data-drag-preview-count', '2');

      pointer('pointercancel', document, { x: 40, pointerType: 'mouse' });
      expect(second).not.toHaveAttribute('data-dragging');
      expect(second.style.visibility).toBe('');
    });
  });

  describe('a source its host moves itself', () => {
    function Moved({
      onDragMove,
      onDragEnd,
      withPayload = true,
      touch,
    }: {
      onDragMove?: (event: PointerEvent) => void;
      onDragEnd?: (result: {
        cancelled: boolean;
        droppedOnTarget: boolean;
      }) => void;
      withPayload?: boolean;
      touch?: boolean;
    }) {
      const { dragProps } = useDragSource({
        payload: withPayload ? () => ada : undefined,
        sourceMoves: true,
        scrollAware: false,
        touch,
        onDragMove,
        onDragEnd,
      });
      return <div data-testid="source" {...dragProps} />;
    }

    it('shares nothing with the browser, and drags a touch in any direction at once', () => {
      renderWith(
        <ScrollArea data-overflow="y">
          <Moved />
        </ScrollArea>,
      );
      expect(source().style.touchAction).toBe('none');

      pointer('pointerdown', source());
      pointer('pointermove', document, { y: -40 });
      expect(dragState()).toBe('dragging');
      expect(touchMove().defaultPrevented).toBe(true);
    });

    it.each([
      ['touch', 0],
      ['pen', 1],
      ['mouse', 1],
    ])('without touch, drags for a %s %i times', (pointerType, times) => {
      const onDragMove = vi.fn();
      renderWith(<Moved touch={false} onDragMove={onDragMove} />);

      const press = pointer('pointerdown', source(), { pointerType });
      pointer('pointermove', document, { y: -40, pointerType });
      pointer('pointerup', document, { y: -40, pointerType });

      expect(onDragMove).toHaveBeenCalledTimes(times);
      expect(press.defaultPrevented).toBe(times > 0);
    });

    it('is neither copied nor hidden while it is dragged', () => {
      renderWith(<Moved />);

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40 });

      expect(dragState()).toBe('dragging');
      expect(screen.getAllByTestId('source')).toHaveLength(1);
      expect(source().style.visibility).toBe('');
      expect(source()).toHaveAttribute('data-dragging', 'true');
    });

    it('tells the host about every movement and how the drag ended', () => {
      const onDragMove = vi.fn();
      const onDragEnd = vi.fn();
      renderWith(<Moved onDragMove={onDragMove} onDragEnd={onDragEnd} />);

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40 });
      pointer('pointermove', document, { x: 60 });
      expect(onDragMove).toHaveBeenCalledTimes(2);

      pointer('pointerup', document, { x: 60 });
      expect(onDragEnd).toHaveBeenCalledExactlyOnceWith({
        cancelled: false,
        droppedOnTarget: false,
      });
    });

    it('moves without offering anything to drop targets when it has no payload', () => {
      const onDragMove = vi.fn();
      renderWith(<Moved withPayload={false} onDragMove={onDragMove} />);

      pointer('pointerdown', source());
      pointer('pointermove', document, { x: 40 });

      expect(onDragMove).toHaveBeenCalledOnce();
      expect(dragState()).toBe('idle');
      expect(source()).toHaveAttribute('data-dragging', 'true');
    });
  });
});
