import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

import { SegmentedToolbar } from '../../SegmentedToolbar/SegmentedToolbar';
import { CanvasViewport, focusNeighbourInDirection } from '../CanvasViewport';
import { useCanvasZoomButtons } from '../useCanvasZoomButtons';
import { type PanZoom, type PanZoomOptions, usePanZoom } from '../usePanZoom';

// jsdom has no pointer capture, which a pan takes hold of the pointer with.
beforeAll(() => {
  Object.assign(HTMLElement.prototype, {
    setPointerCapture: () => undefined,
    hasPointerCapture: () => false,
  });
});
afterAll(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'setPointerCapture');
  Reflect.deleteProperty(HTMLElement.prototype, 'hasPointerCapture');
});

const VIEWPORT = { width: 1000, height: 800 };
const BOXES = [
  { left: 0, top: 0, right: 200, bottom: 100 },
  { left: 0, top: 300, right: 200, bottom: 400 },
];
const LABELS = {
  zoomOut: { name: 'Zoom out' },
  zoomIn: { name: 'Zoom in' },
  showWhole: { name: 'Show everything' },
};

type Options = Omit<PanZoomOptions, 'viewportRef' | 'contentRef'>;

const setup = (initial: Options = {}, onCardClick = vi.fn()) => {
  let panZoom: PanZoom | undefined;
  const Canvas = (options: Options) => {
    const viewportRef = useRef<HTMLElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const pan = usePanZoom({
      viewportRef,
      contentRef,
      keepBoxes: () => BOXES,
      ...options,
    });
    panZoom = pan;
    const buttons = useCanvasZoomButtons({
      panZoom: pan,
      limits: options.limits,
      onShowWhole: () => {
        const drawing = contentRef.current?.firstElementChild;
        if (drawing instanceof HTMLElement) {
          pan.fitToView(drawing, { top: 0, right: 0, bottom: 0, left: 0 });
        }
      },
      labels: LABELS,
      testIdPrefix: 'map',
    });
    return (
      <>
        <CanvasViewport
          viewportRef={viewportRef}
          contentRef={contentRef}
          panZoom={pan}
          label="Stages"
          testId="map"
        >
          <div data-testid="drawing">
            <button type="button" onClick={onCardClick}>
              Card
            </button>
          </div>
        </CanvasViewport>
        <SegmentedToolbar aria-label="Zoom">{buttons}</SegmentedToolbar>
      </>
    );
  };
  const { rerender } = render(<Canvas {...initial} />);
  const viewport = screen.getByRole('region', { name: 'Stages' });
  Object.defineProperties(viewport, {
    clientWidth: { value: VIEWPORT.width },
    clientHeight: { value: VIEWPORT.height },
  });
  const view = () => {
    if (!panZoom) throw new Error('The canvas has not rendered');
    return panZoom;
  };
  return {
    viewport,
    onCardClick,
    card: screen.getByRole('button', { name: 'Card' }),
    panZoom: view,
    at: () => ({ x: view().x.get(), y: view().y.get() }),
    rerender: (options: Options) => rerender(<Canvas {...options} />),
  };
};

/** Presses on an element, moves by the given distance in steps, and lets go,
 * which a browser follows with a click. */
const drag = (
  element: HTMLElement,
  dx: number,
  dy: number,
  { steps = 5, pointerType = 'mouse' } = {},
) => {
  const at = (step: number) => ({
    pointerId: 1,
    pointerType,
    isPrimary: true,
    clientX: 100 + (dx * step) / steps,
    clientY: 100 + (dy * step) / steps,
  });
  fireEvent.pointerDown(element, { ...at(0), buttons: 1 });
  for (let step = 1; step <= steps; step += 1) {
    fireEvent.pointerMove(element, { ...at(step), buttons: 1 });
  }
  fireEvent.pointerUp(element, { ...at(steps), buttons: 0 });
  fireEvent.click(element, { ...at(steps), detail: 1 });
};

const wheel = (element: HTMLElement, deltaY: number) =>
  fireEvent.wheel(element, { deltaY, clientX: 10, clientY: 10 });

const pinch = (element: HTMLElement, from: number, to: number) => {
  const finger = (pointerId: number, clientX: number) => ({
    pointerId,
    pointerType: 'touch',
    isPrimary: pointerId === 1,
    clientX,
    clientY: 100,
    buttons: 1,
  });
  fireEvent.pointerDown(element, finger(1, 100));
  fireEvent.pointerDown(element, finger(2, 100 + from));
  for (let step = 1; step <= 10; step += 1) {
    fireEvent.pointerMove(
      element,
      finger(2, 100 + from + ((to - from) * step) / 10),
    );
  }
  fireEvent.pointerUp(element, { ...finger(2, 100 + to), buttons: 0 });
  fireEvent.pointerUp(element, { ...finger(1, 100), buttons: 0 });
};

describe('a canvas that can take the focus', () => {
  const Canvas = ({ isFocusable }: { isFocusable?: boolean }) => {
    const viewportRef = useRef<HTMLElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);
    const panZoom = usePanZoom({ viewportRef, contentRef });
    return (
      <CanvasViewport
        viewportRef={viewportRef}
        contentRef={contentRef}
        panZoom={panZoom}
        label="Stages"
        isFocusable={isFocusable}
      >
        <div data-testid="drawing" />
      </CanvasViewport>
    );
  };

  test('takes the focus from a press, and is not a stop for the Tab key', async () => {
    render(<Canvas isFocusable />);
    const region = screen.getByRole('region', { name: 'Stages' });
    await userEvent.tab();
    expect(region).not.toHaveFocus();
    await userEvent.click(screen.getByTestId('drawing'));
    expect(region).toHaveFocus();
  });

  test('takes the focus only when it is asked to', async () => {
    render(<Canvas />);
    await userEvent.click(screen.getByTestId('drawing'));
    expect(screen.getByRole('region', { name: 'Stages' })).not.toHaveFocus();
  });
});

describe('limits', () => {
  const limits = { min: 0.8 };

  test('clamp the wheel', () => {
    const { viewport, panZoom } = setup({ limits });
    for (let turn = 0; turn < 20; turn += 1) wheel(viewport, -500);
    expect(panZoom().scale.get()).toBe(2.5);
    for (let turn = 0; turn < 20; turn += 1) wheel(viewport, 500);
    expect(panZoom().scale.get()).toBe(0.8);
  });

  test('clamp a pinch', () => {
    const { viewport, panZoom } = setup({ limits });
    pinch(viewport, 100, 900);
    expect(panZoom().scale.get()).toBeCloseTo(2.5);
    pinch(viewport, 900, 50);
    expect(panZoom().scale.get()).toBeCloseTo(0.8);
  });

  test('clamp the buttons, which are disabled at either end', () => {
    const { panZoom } = setup({ limits });
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' });
    for (let step = 0; step < 3; step += 1) fireEvent.click(zoomIn);
    expect(panZoom().scale.get()).toBe(2.5);
    expect(zoomIn).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(zoomOut);
    expect(panZoom().scale.get()).toBeCloseTo(1.768, 3);
    expect(zoomIn).not.toHaveAttribute('aria-disabled', 'true');
    for (let step = 0; step < 3; step += 1) fireEvent.click(zoomOut);
    expect(panZoom().scale.get()).toBe(0.8);
    expect(zoomOut).toHaveAttribute('aria-disabled', 'true');
  });

  test('clamp a fit, which never enlarges the drawing', () => {
    const { panZoom } = setup({ limits });
    const fit = screen.getByRole('button', { name: 'Show everything' });
    const fitDrawing = (width: number, height: number) => {
      Object.defineProperties(screen.getByTestId('drawing'), {
        offsetWidth: { value: width, configurable: true },
        offsetHeight: { value: height, configurable: true },
      });
      fireEvent.click(fit);
      return panZoom().scale.get();
    };
    expect(fitDrawing(400, 300)).toBe(1);
    expect(fitDrawing(4000, 3000)).toBe(0.8);
  });

  test('that change are followed without giving the view a new identity', () => {
    const { viewport, panZoom, rerender } = setup();
    const before = panZoom();
    for (let turn = 0; turn < 20; turn += 1) wheel(viewport, 500);
    expect(before.scale.get()).toBe(0.3);
    expect(screen.getByTestId('map-zoom-out')).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    rerender({ limits: { min: 0.1 } });
    expect(panZoom()).toBe(before);
    expect(screen.getByTestId('map-zoom-out')).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    for (let turn = 0; turn < 20; turn += 1) wheel(viewport, 500);
    expect(before.scale.get()).toBe(0.1);
  });
});

describe('a press that moves', () => {
  test('pans, and does not activate what it started on', () => {
    const { card, at, onCardClick } = setup();
    drag(card, 60, 40);
    expect(at().x).toBeGreaterThan(40);
    expect(at().y).toBeGreaterThan(25);
    expect(onCardClick).not.toHaveBeenCalled();
    drag(card, 0, 0);
    expect(onCardClick).toHaveBeenCalledOnce();
  });

  test('a little neither pans nor activates what it started on', () => {
    const { card, at, onCardClick } = setup();
    drag(card, 4, 0, { steps: 1 });
    expect(at()).toEqual({ x: 0, y: 0 });
    expect(onCardClick).not.toHaveBeenCalled();
  });

  test('neither pans nor loses its click where startsPan refuses it', () => {
    const { card, viewport, at, onCardClick } = setup({
      startsPan: (target) =>
        !(target instanceof Element && target.closest('button')),
    });
    drag(card, 60, 40);
    expect(at()).toEqual({ x: 0, y: 0 });
    expect(onCardClick).toHaveBeenCalledOnce();
    drag(viewport, 60, 40);
    expect(at().x).toBeGreaterThan(40);
  });

  test('can refuse a mouse where a finger pans', () => {
    const { card, at, onCardClick } = setup({
      startsPan: (_target, pointerType) => pointerType === 'touch',
    });
    drag(card, 60, 40);
    expect(at()).toEqual({ x: 0, y: 0 });
    expect(onCardClick).toHaveBeenCalledOnce();
    drag(card, 60, 40, { pointerType: 'touch' });
    expect(at().x).toBeGreaterThan(40);
    expect(onCardClick).toHaveBeenCalledOnce();
  });
});

describe('panBy', () => {
  test('moves the view by the distance', () => {
    const { panZoom, at } = setup();
    act(() => panZoom().panBy(-12, 7));
    expect(at()).toEqual({ x: -12, y: 7 });
  });

  test.each([
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
  ])('cannot lose every kept box, towards %i, %i', (across, down) => {
    const { panZoom, at } = setup();
    act(() => {
      for (let step = 0; step < 500; step += 1) {
        panZoom().panBy(across * 20, down * 20);
      }
    });
    const { x, y } = at();
    const shown = BOXES.map((box) =>
      Math.min(
        Math.min(x + box.right, VIEWPORT.width) - Math.max(x + box.left, 0),
        Math.min(y + box.bottom, VIEWPORT.height) - Math.max(y + box.top, 0),
      ),
    );
    expect(Math.max(...shown)).toBeGreaterThanOrEqual(100);
  });
});

describe('setView', () => {
  test('goes to a view, within the limits, and returns where it went', () => {
    const { panZoom } = setup();
    let went: unknown;
    act(() => {
      went = panZoom().setView({ x: 30, y: 40, scale: 9 }, { animated: false });
    });
    expect(went).toEqual({ x: 30, y: 40, scale: 2.5 });
    expect(panZoom().headed()).toEqual({ x: 30, y: 40, scale: 2.5 });
  });
});

describe('onUserMove', () => {
  test('is called for a drag, the wheel, a pinch, a button and panBy', () => {
    const onUserMove = vi.fn();
    const { viewport, panZoom } = setup({ onUserMove });
    const calledBy = (move: () => void) => {
      onUserMove.mockClear();
      move();
      return onUserMove.mock.calls.length > 0;
    };
    expect(calledBy(() => drag(viewport, 40, 40))).toBe(true);
    expect(calledBy(() => wheel(viewport, 100))).toBe(true);
    expect(calledBy(() => pinch(viewport, 100, 200))).toBe(true);
    expect(
      calledBy(() => fireEvent.click(screen.getByTestId('map-zoom-in'))),
    ).toBe(true);
    expect(calledBy(() => act(() => panZoom().panBy(1, 1)))).toBe(true);
  });

  test('is not called for a move that the page makes, or a click', () => {
    const onUserMove = vi.fn();
    const { card, panZoom } = setup({ onUserMove });
    act(() => {
      panZoom().centreOn(card);
      panZoom().setView({ x: 5, y: 5, scale: 1 }, { animated: false });
    });
    drag(card, 0, 0);
    fireEvent.click(screen.getByTestId('map-zoom-fit'));
    expect(onUserMove).not.toHaveBeenCalled();
  });
});

describe('focusNeighbourInDirection', () => {
  const Row = ({ onResult }: { onResult: (handled: boolean) => void }) => {
    const items = useRef(new Map<string, HTMLElement>());
    return ['a', 'b', 'c'].map((id, index) => (
      <button
        key={id}
        type="button"
        disabled={id === 'b'}
        ref={(element) => {
          if (!element) return;
          Object.defineProperty(element, 'offsetLeft', { value: index * 100 });
          items.current.set(id, element);
        }}
        onKeyDown={(event) =>
          onResult(focusNeighbourInDirection(items.current, id, event))
        }
      >
        {id}
      </button>
    ));
  };

  test('moves focus past a disabled item, and says whether the key was its own', () => {
    const onResult = vi.fn();
    render(<Row onResult={onResult} />);
    const [a, , c] = screen.getAllByRole('button');
    if (!a || !c) throw new Error('The row has not rendered');
    a.focus();
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(c).toHaveFocus();
    expect(onResult).toHaveBeenLastCalledWith(true);
    fireEvent.keyDown(c, { key: 'Home' });
    expect(onResult).toHaveBeenLastCalledWith(false);
    expect(c).toHaveFocus();
  });
});
