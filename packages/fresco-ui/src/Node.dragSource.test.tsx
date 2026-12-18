import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  installLabelMetrics,
  uninstallLabelMetrics,
} from './__tests__/labelMetrics';
import { DndStoreProvider, useDndStore } from './dnd/DndStoreProvider';
import { useDragSource } from './dnd/useDragSource';
import { DELIBERATE_PRESS_DELAY, HOLD_DURATION } from './gesture/constants';
import Node from './Node';

/** Longer than the smallest rung of the `md` ladder can hold. */
const CLIPPED_LABEL =
  'Alexandria Montgomery-Fitzgerald von Habsburg III of Great Britain and Ireland';

function DraggableNode({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  const { dragProps } = useDragSource({
    payload: () => ({ type: 'person', items: [{ id: 'ada' }] }),
    announcedName: label,
  });
  return <Node label={label} onClick={onClick} {...dragProps} />;
}

function DragState() {
  const isDragging = useDndStore((state) => state.isDragging);
  return (
    <output data-testid="state">{isDragging ? 'dragging' : 'idle'}</output>
  );
}

const renderNode = async (label = CLIPPED_LABEL) => {
  const onClick = vi.fn();
  render(
    <DndStoreProvider>
      <DraggableNode label={label} onClick={onClick} />
      <DragState />
    </DndStoreProvider>,
  );
  await act(async () => {});
  return onClick;
};

// The drag preview is a copy of the node, so a test keeps hold of the
// original rather than querying for it mid-drag.
const node = () => screen.getAllByRole('button')[0]!;
const holdIndicator = () => node().querySelector('[data-node-holding]');
const dragState = () => screen.getByTestId('state').textContent;

const press = (pointerType = 'touch') =>
  fireEvent.pointerDown(node(), {
    button: 0,
    clientX: 0,
    clientY: 0,
    pointerId: 1,
    pointerType,
  });

beforeEach(() => {
  installLabelMetrics();
  vi.useFakeTimers();
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn(() => true);
  document.elementsFromPoint = () => [];
});

afterEach(() => {
  fireEvent.blur(window);
  act(() => void vi.runOnlyPendingTimers());
  vi.useRealTimers();
  uninstallLabelMetrics();
});

describe('a Node that is a drag source', () => {
  it('shows one hold feedback, inside its shape', async () => {
    await renderNode();

    press();
    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY));

    expect(holdIndicator()).toBeInTheDocument();
    // The drag source draws none of its own on the node.
    expect(node().style.filter).toBe('');
    expect(node()).not.toHaveAttribute('data-holding');
  });

  it('drags on movement, and swallows the click that follows', async () => {
    const onClick = await renderNode();
    // Hidden while the preview stands in for it, the node leaves the
    // accessibility tree, so the test keeps hold of it.
    const element = node();

    press('mouse');
    fireEvent.pointerMove(window, {
      clientX: 40,
      clientY: 0,
      pointerId: 1,
      pointerType: 'mouse',
    });
    expect(dragState()).toBe('dragging');
    expect(element.querySelector('[data-node-holding]')).toBeNull();

    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(element);
    expect(dragState()).toBe('idle');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('still taps', async () => {
    const onClick = await renderNode();

    press();
    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(node());

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('reveals a clipped label on a hold, and is not tapped by it', async () => {
    const onClick = await renderNode();

    press();
    act(() => void vi.advanceTimersByTime(HOLD_DURATION));
    expect(
      document.querySelector('[data-base-ui-portal] [role="tooltip"]'),
    ).toHaveTextContent(CLIPPED_LABEL);

    fireEvent.pointerUp(window, { pointerId: 1 });
    fireEvent.click(node());
    expect(onClick).not.toHaveBeenCalled();
    expect(dragState()).toBe('idle');
  });

  it('can be picked up from the keyboard', async () => {
    await renderNode('Ash');

    act(() => node().focus());
    fireEvent.keyDown(node(), { key: 'd', ctrlKey: true });

    expect(dragState()).toBe('dragging');
    expect(node()).toHaveAttribute('data-dragging', 'true');
  });
});
