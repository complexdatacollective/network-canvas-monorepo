import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { useMergeRefs } from 'react-best-merge-refs';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import { DELIBERATE_PRESS_DELAY, HOLD_DURATION } from '../constants';
import {
  type GestureDrag,
  type GestureParticipant,
  joinGesture,
} from '../recognizer';
import { usePointerGesture } from '../usePointerGesture';

type DragCallbacks = Omit<GestureDrag, 'scroll'>;

type ProbeProps = {
  onLongPress?: () => void;
  onHoldInterrupted?: () => void;
  drag?: Partial<DragCallbacks>;
  onClick?: () => void;
  holdEnabled?: boolean;
  dragEnabled?: boolean;
  disabled?: boolean;
};

/**
 * A press target with one participant: a hold when `holdEnabled`, a drag when
 * `dragEnabled`. Its `data-dragging` follows the drag's own callbacks.
 */
function Probe({
  onLongPress,
  onHoldInterrupted,
  drag,
  onClick,
  holdEnabled = true,
  dragEnabled = false,
  disabled = false,
}: ProbeProps) {
  const [dragging, setDragging] = useState(false);
  const { ref, isHolding } = usePointerGesture({
    onHold: holdEnabled ? (onLongPress ?? (() => undefined)) : undefined,
    onHoldInterrupted,
    drag: dragEnabled
      ? {
          scroll: 'none',
          onStart: (event) => {
            setDragging(true);
            drag?.onStart?.(event);
          },
          onMove: (event) => drag?.onMove?.(event),
          onEnd: (event, info) => {
            setDragging(false);
            drag?.onEnd?.(event, info);
          },
        }
      : undefined,
    disabled,
  });

  return (
    <button
      ref={ref}
      type="button"
      data-holding={isHolding}
      data-dragging={dragging}
      onClick={onClick}
    >
      hold me
    </button>
  );
}

const target = () => screen.getAllByRole('button')[0]!;

const press = (clientX = 0, clientY = 0, pointerId = 1, element = target()) =>
  fireEvent.pointerDown(element, { button: 0, clientX, clientY, pointerId });

const move = (clientX: number, clientY: number, pointerId = 1) =>
  fireEvent.pointerMove(window, { clientX, clientY, pointerId });

const release = (pointerId = 1) => fireEvent.pointerUp(window, { pointerId });

const hold = () => act(() => void vi.advanceTimersByTime(HOLD_DURATION));

/** Lets the click suppression of an ended gesture lapse. */
const lapse = () => act(() => void vi.advanceTimersByTime(1));

const isHolding = () => target().getAttribute('data-holding') === 'true';
const isDragging = () => target().getAttribute('data-dragging') === 'true';

// jsdom implements no pointer capture; this one remembers what it was given.
const captured = new WeakMap<Element, Set<number>>();
const captureOf = (element: Element) => {
  const set = captured.get(element) ?? new Set<number>();
  captured.set(element, set);
  return set;
};

beforeEach(() => {
  vi.useFakeTimers();
  HTMLElement.prototype.setPointerCapture = function (pointerId: number) {
    captureOf(this).add(pointerId);
  };
  HTMLElement.prototype.releasePointerCapture = function (pointerId: number) {
    captureOf(this).delete(pointerId);
  };
  HTMLElement.prototype.hasPointerCapture = function (pointerId: number) {
    return captureOf(this).has(pointerId);
  };
});

afterEach(() => {
  // A gesture left live by a test outlives its element by design; losing
  // the window ends it, so its listeners do not reach the next test.
  fireEvent.blur(window);
  act(() => void vi.runOnlyPendingTimers());
  vi.useRealTimers();
});

describe('a hold', () => {
  it('fires once the pointer has been held for the full duration', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    press();
    act(() => void vi.advanceTimersByTime(HOLD_DURATION - 1));
    expect(onLongPress).not.toHaveBeenCalled();

    act(() => void vi.advanceTimersByTime(1));
    expect(onLongPress).toHaveBeenCalledOnce();
  });

  it('does not fire when the pointer is released first', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    press();
    release();
    hold();

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('keeps the hold through movement within the drag distance', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    press(100, 100);
    move(103, 100);
    hold();

    expect(onLongPress).toHaveBeenCalledOnce();
  });

  it('abandons the hold once movement could become a drag', () => {
    const onLongPress = vi.fn();
    const onHoldInterrupted = vi.fn();
    render(
      <Probe onLongPress={onLongPress} onHoldInterrupted={onHoldInterrupted} />,
    );

    press(100, 100);
    move(106, 100);
    hold();

    expect(onLongPress).not.toHaveBeenCalled();
    expect(onHoldInterrupted).toHaveBeenCalledOnce();
  });

  it('abandons the hold on pointer cancellation', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    press();
    fireEvent.pointerCancel(window, { pointerId: 1 });
    hold();

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('abandons the hold when the page scrolls under it', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    press();
    fireEvent.scroll(document);
    hold();

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('never lets a press interrupted by scrolling also tap', () => {
    const onClick = vi.fn();
    render(<Probe onClick={onClick} />);

    // A wheel or second finger scrolls while the pointer rests on the
    // element; the release under the pointer still synthesizes a native
    // click, but the gesture was classified as a scroll, not a tap.
    press();
    fireEvent.scroll(document);
    release();
    fireEvent.click(target());

    expect(onClick).not.toHaveBeenCalled();
  });

  it('swallows the click that follows a hold, exactly once', () => {
    const onClick = vi.fn();
    render(<Probe onClick={onClick} />);

    press();
    hold();
    release();
    fireEvent.click(target());
    expect(onClick).not.toHaveBeenCalled();

    fireEvent.click(target());
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('leaves an ordinary tap alone', () => {
    const onClick = vi.fn();
    render(<Probe onClick={onClick} />);

    press();
    act(() => void vi.advanceTimersByTime(100));
    release();
    fireEvent.click(target());

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('never fires when holds are not enabled', () => {
    const onLongPress = vi.fn();
    const onClick = vi.fn();
    render(
      <Probe onLongPress={onLongPress} onClick={onClick} holdEnabled={false} />,
    );

    press();
    hold();
    release();
    fireEvent.click(target());

    expect(onLongPress).not.toHaveBeenCalled();
    // A long press that means nothing is still a tap.
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('ignores non-primary buttons', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    fireEvent.pointerDown(target(), { button: 2, clientX: 0, clientY: 0 });
    hold();

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('reports a hold in progress once the press looks deliberate', () => {
    render(<Probe />);

    press();
    expect(isHolding()).toBe(false);

    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY));
    expect(isHolding()).toBe(true);
  });

  it('stops reporting a hold once it fires', () => {
    render(<Probe />);

    press();
    hold();

    expect(isHolding()).toBe(false);
  });

  it('stops reporting a hold the moment it is abandoned', () => {
    render(<Probe />);

    press(100, 100);
    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY));
    expect(isHolding()).toBe(true);

    move(140, 100);
    expect(isHolding()).toBe(false);
  });

  it('never reports a hold for an ordinary tap', () => {
    render(<Probe />);

    press();
    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY - 1));
    release();
    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY));

    expect(isHolding()).toBe(false);
  });

  it('abandons an in-flight hold that stops being applicable', () => {
    const onLongPress = vi.fn();
    const { rerender } = render(
      <Probe onLongPress={onLongPress} holdEnabled />,
    );

    press();
    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY));
    expect(isHolding()).toBe(true);

    rerender(<Probe onLongPress={onLongPress} holdEnabled={false} />);
    expect(isHolding()).toBe(false);

    hold();
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('does not fire after unmount', async () => {
    const onLongPress = vi.fn();
    const { unmount } = render(<Probe onLongPress={onLongPress} />);

    press();
    unmount();
    // The participant leaves its element once the commit is over.
    await act(async () => {});
    hold();

    expect(onLongPress).not.toHaveBeenCalled();
  });
});

describe('more than one pointer', () => {
  it('ignores a second pointer moving or lifting elsewhere', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    press(100, 100, 1);

    // A second finger wanders and lifts while the first stays put.
    move(400, 400, 2);
    release(2);
    hold();

    expect(onLongPress).toHaveBeenCalledOnce();
  });

  it('still abandons the hold for the pointer that started it', () => {
    const onLongPress = vi.fn();
    render(<Probe onLongPress={onLongPress} />);

    press(100, 100, 7);
    release(7);
    hold();

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('keeps a fired hold intact when a second finger lands on the element', () => {
    const onClick = vi.fn();
    render(<Probe onClick={onClick} />);

    press(0, 0, 1);
    hold();
    expect(isHolding()).toBe(false);

    // If the hold were torn down here, the first finger's release would
    // activate the element despite the hold.
    press(0, 0, 2);

    release(1);
    fireEvent.click(target());

    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps a drag going when a second finger lands on the element', () => {
    const onEnd = vi.fn();
    render(<Probe dragEnabled drag={{ onEnd }} />);

    press(100, 100, 1);
    move(140, 100);
    press(140, 100, 2);
    expect(onEnd).not.toHaveBeenCalled();
    expect(isDragging()).toBe(true);

    release(1);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: false,
    });
  });

  it('gives way to a new press when the drag lost its pointer unseen', () => {
    const onEnd = vi.fn();
    const onStart = vi.fn();
    render(<Probe dragEnabled drag={{ onEnd, onStart }} />);

    press(100, 100, 1);
    move(140, 100);
    // The capture went without a release reaching the window.
    target().releasePointerCapture(1);
    press(100, 100, 2);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: true,
    });
    move(140, 100, 2);
    expect(onStart).toHaveBeenCalledTimes(2);
  });
});

describe('the click a gesture produces', () => {
  it('does not carry a suppression into a later gesture', () => {
    const onClick = vi.fn();
    render(<Probe onClick={onClick} />);

    // Held until it fires, then moved within the same gesture: no drag is
    // wired, so the movement belongs to nobody.
    press(100, 100);
    hold();
    move(200, 100);
    release();

    // The next ordinary tap must not be swallowed by the leftover.
    press(100, 100);
    release();
    fireEvent.click(target());

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('expires a suppression when the gesture is cancelled outright', () => {
    const onClick = vi.fn();
    render(<Probe onClick={onClick} />);

    press();
    hold();
    // A cancelled sequence produces no click at all, so the suppression has
    // nothing of its own to swallow.
    fireEvent.pointerCancel(window, { pointerId: 1 });
    lapse();

    // Whatever activates the element next, such as a key press arriving as a
    // click, must get through.
    fireEvent.click(target());
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('expires a suppression when the gesture ends away from the element', () => {
    const onClick = vi.fn();
    render(<Probe onClick={onClick} />);

    press(100, 100);
    hold();
    move(300, 100);
    release();
    lapse();

    fireEvent.click(target());
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('lets a click elsewhere through while the gesture is under way', () => {
    const onOther = vi.fn();
    const onClick = vi.fn();
    render(
      <>
        <Probe onClick={onClick} />
        <button type="button" onClick={onOther}>
          other
        </button>
      </>,
    );

    press();
    hold();
    // Another finger, or a key press, activates something else.
    fireEvent.click(screen.getByRole('button', { name: 'other' }));
    expect(onOther).toHaveBeenCalledOnce();

    // The gesture's own click is still swallowed.
    release();
    fireEvent.click(target());
    expect(onClick).not.toHaveBeenCalled();
  });

  it('swallows the click wherever it lands, before anything else sees it', () => {
    const onOuterClick = vi.fn();
    const onClick = vi.fn();
    render(
      // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a test listener for clicks that bubble
      <div onClickCapture={onOuterClick}>
        <Probe onClick={onClick} />
      </div>,
    );

    press();
    hold();
    release();
    // Pointer capture can deliver the click to an ancestor.
    fireEvent.click(target().parentElement!);

    expect(onOuterClick).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('a drag', () => {
  const dragProbe = (overrides: Partial<ProbeProps> = {}) => {
    const onStart = vi.fn();
    const onMove = vi.fn();
    const onEnd = vi.fn();
    const onClick = vi.fn();
    const utils = render(
      <Probe
        dragEnabled
        drag={{ onStart, onMove, onEnd }}
        onClick={onClick}
        {...overrides}
      />,
    );
    return { onStart, onMove, onEnd, onClick, ...utils };
  };

  it('classifies movement past the drag distance as a drag, exactly once', () => {
    const { onStart, onMove } = dragProbe();

    press(100, 100);
    move(103, 100);
    expect(onStart).not.toHaveBeenCalled();

    move(140, 100);
    expect(onStart).toHaveBeenCalledOnce();
    expect(onMove).toHaveBeenCalledOnce();
    expect(isDragging()).toBe(true);

    move(160, 100);
    expect(onStart).toHaveBeenCalledOnce();
    expect(onMove).toHaveBeenCalledTimes(2);
  });

  it('ends on release, and reports cancellation distinctly', () => {
    const { onEnd } = dragProbe();

    press(100, 100);
    move(140, 100);
    release();
    expect(onEnd).toHaveBeenCalledOnce();
    expect(onEnd.mock.calls[0]![1]).toEqual({ cancelled: false });
    expect(isDragging()).toBe(false);

    press(100, 100);
    move(140, 100);
    fireEvent.pointerCancel(window, { pointerId: 1 });
    expect(onEnd).toHaveBeenCalledTimes(2);
    expect(onEnd.mock.calls[1]![1]).toEqual({ cancelled: true });
  });

  it('listens for Escape only until it has ended', () => {
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    const keyListeners = (calls: typeof added.mock.calls) =>
      calls.filter(([type]) => type === 'keydown');
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    onTestFinished(() => {
      document.removeEventListener('keydown', heard);
      added.mockRestore();
      removed.mockRestore();
    });
    const { onEnd } = dragProbe();

    press(100, 100);
    move(140, 100);
    expect(keyListeners(added.mock.calls)).toHaveLength(1);
    release();
    expect(onEnd).toHaveBeenCalledOnce();

    expect(keyListeners(removed.mock.calls)).toEqual(
      keyListeners(added.mock.calls),
    );
    // `fireEvent` answers false when the event was prevented.
    expect(fireEvent.keyDown(target(), { key: 'Escape' })).toBe(true);
    expect(heard).toHaveBeenCalledOnce();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('is never also a tap', () => {
    const { onClick } = dragProbe();

    press(100, 100);
    move(140, 100);
    release();
    // Pointer capture still delivers the click to the element after a drag.
    fireEvent.click(target());

    expect(onClick).not.toHaveBeenCalled();
  });

  it('takes pointer capture for the press, and lets it go at the end', () => {
    dragProbe();

    press(100, 100);
    expect(target().hasPointerCapture(1)).toBe(true);
    move(140, 100);
    release();
    expect(target().hasPointerCapture(1)).toBe(false);
  });

  it('withdraws a hold already under way', () => {
    const onHoldInterrupted = vi.fn();
    dragProbe({ onHoldInterrupted });

    press(100, 100);
    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY));
    expect(isHolding()).toBe(true);

    move(140, 100);
    expect(isHolding()).toBe(false);
    expect(onHoldInterrupted).toHaveBeenCalledOnce();
    expect(isDragging()).toBe(true);
  });

  it('ignores a second finger for the whole drag', () => {
    const { onMove, onEnd } = dragProbe();

    press(100, 100, 1);
    move(140, 100);
    const movesAfterStart = onMove.mock.calls.length;

    move(500, 500, 2);
    release(2);
    expect(onMove).toHaveBeenCalledTimes(movesAfterStart);
    expect(onEnd).not.toHaveBeenCalled();

    release(1);
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('runs on to its release when its element unmounts mid-drag', async () => {
    const { onEnd, onMove, unmount } = dragProbe();

    press(100, 100);
    move(140, 100);

    // A virtualised list unmounts a source scrolled out of view: what the
    // drag carries is already in flight.
    unmount();
    await act(async () => {});
    expect(onEnd).not.toHaveBeenCalled();

    move(180, 100);
    expect(onMove).toHaveBeenCalledTimes(2);
    release();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: false,
    });

    // And then lets go of the element entirely.
    move(220, 100);
    expect(onMove).toHaveBeenCalledTimes(2);
  });

  it('ends as cancelled when the participant becomes disabled mid-drag', () => {
    const { onEnd, rerender, onStart } = dragProbe();

    press(100, 100);
    move(140, 100);

    rerender(<Probe dragEnabled disabled drag={{ onEnd, onStart }} />);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: true,
    });
    expect(isDragging()).toBe(false);

    // The interruption consumed the drag: releasing afterwards ends nothing.
    release();
    expect(onEnd).toHaveBeenCalledOnce();
  });

  it('ends as cancelled when the participant withdraws its drag', () => {
    const { onEnd, onClick, rerender } = dragProbe();

    press(100, 100);
    move(140, 100);

    // Repositioning toggled off mid-drag: the callbacks that began the drag
    // own its clean-up and must see it end.
    rerender(<Probe dragEnabled={false} onClick={onClick} />);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: true,
    });
    expect(isDragging()).toBe(false);

    // The release neither ends it again nor turns into a tap.
    release();
    expect(onEnd).toHaveBeenCalledOnce();
    fireEvent.click(target());
    expect(onClick).not.toHaveBeenCalled();
  });

  it('settles through the callbacks that began it, not later ones', () => {
    const original = vi.fn();
    const replacement = vi.fn();
    const { rerender } = render(
      <Probe dragEnabled drag={{ onEnd: original }} />,
    );

    press(100, 100);
    move(140, 100);

    rerender(<Probe dragEnabled drag={{ onEnd: replacement }} />);
    release();

    // Each render of the probe forwards to the callbacks it was given then,
    // so the drag must keep those it began with.
    expect(original).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: false,
    });
    expect(replacement).not.toHaveBeenCalled();
  });

  it('does not report an orderly release as a second, cancelled end', async () => {
    const { onEnd, unmount } = dragProbe();

    press(100, 100);
    move(140, 100);
    release();
    unmount();
    await act(async () => {});

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: false,
    });
  });

  it('is not classified when drags are not enabled', () => {
    const onStart = vi.fn();
    const onClick = vi.fn();
    render(<Probe drag={{ onStart }} onClick={onClick} />);

    press(100, 100);
    move(140, 100);
    release();
    fireEvent.click(target());

    expect(onStart).not.toHaveBeenCalled();
    // No drag was classified, but the gesture stopped being a tap the moment
    // it moved: the click a release still synthesizes must not activate an
    // element the participant was only trying to hold.
    expect(onClick).not.toHaveBeenCalled();
  });

  it('still passes a tap through when movement stays under the drag distance', () => {
    const onClick = vi.fn();
    render(<Probe dragEnabled onClick={onClick} />);

    press(100, 100);
    move(103, 100);
    release();
    fireEvent.click(target());

    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('losing the pointer to the window', () => {
  it('ends a live drag as cancelled when the window blurs', () => {
    const onEnd = vi.fn();
    render(<Probe dragEnabled drag={{ onEnd }} />);

    press(100, 100);
    move(140, 100);
    // The participant switches apps mid-drag: no pointerup or pointercancel
    // will ever arrive for this sequence.
    fireEvent.blur(window);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
      cancelled: true,
    });
  });

  it('releases the pointer when the window blurs mid-hold', () => {
    const onLongPress = vi.fn();
    const onClick = vi.fn();
    render(<Probe onLongPress={onLongPress} onClick={onClick} />);

    press(100, 100);
    fireEvent.blur(window);

    // The abandoned sequence neither fires its hold nor keeps the pointer:
    // the next press is a fresh gesture that can tap normally.
    act(() => void vi.advanceTimersByTime(HOLD_DURATION + 1));
    expect(onLongPress).not.toHaveBeenCalled();

    press(100, 100);
    release();
    fireEvent.click(target());
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('one recognizer per element', () => {
  /**
   * Two hooks on one element, as a `Node` and the drag source spread onto it
   * are: one holds and draws the hold feedback, the other drags.
   */
  function Shared({
    onHold,
    onClick,
    drag,
  }: {
    onHold: () => void;
    onClick: () => void;
    drag: DragCallbacks;
  }) {
    const holder = usePointerGesture({ onHold, drawsHoldFeedback: true });
    const dragger = usePointerGesture({ drag: { scroll: 'none', ...drag } });
    const ref = useMergeRefs({ holder: holder.ref, dragger: dragger.ref });
    return (
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        data-holder-feedback={holder.showsHoldFeedback}
        data-dragger-feedback={dragger.showsHoldFeedback}
      >
        shared
      </button>
    );
  }

  const renderShared = () => {
    const onHold = vi.fn();
    const onClick = vi.fn();
    const drag = { onStart: vi.fn(), onMove: vi.fn(), onEnd: vi.fn() };
    render(<Shared onHold={onHold} onClick={onClick} drag={drag} />);
    return { onHold, onClick, drag };
  };

  it('classifies a still press once, as the hold', () => {
    const { onHold, onClick, drag } = renderShared();

    press();
    hold();
    release();
    fireEvent.click(target());

    expect(onHold).toHaveBeenCalledOnce();
    expect(drag.onStart).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('classifies a moving press once, as the drag', () => {
    const { onHold, onClick, drag } = renderShared();

    press(100, 100);
    move(140, 100);
    hold();
    release();
    fireEvent.click(target());

    expect(drag.onStart).toHaveBeenCalledOnce();
    expect(drag.onEnd).toHaveBeenCalledOnce();
    expect(onHold).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('lets only the participant that draws the feedback show it', () => {
    renderShared();

    press();
    act(() => void vi.advanceTimersByTime(DELIBERATE_PRESS_DELAY));

    expect(target()).toHaveAttribute('data-holder-feedback', 'true');
    expect(target()).toHaveAttribute('data-dragger-feedback', 'false');
  });

  it('leaves a press to the innermost recognizer under it', () => {
    function Nested({
      onOuterHold,
      onInnerHold,
    }: {
      onOuterHold: () => void;
      onInnerHold: () => void;
    }) {
      const { ref: outerRef } = usePointerGesture({ onHold: onOuterHold });
      const { ref: innerRef } = usePointerGesture({ onHold: onInnerHold });
      return (
        <div ref={outerRef} data-testid="outer">
          <button ref={innerRef} type="button">
            inner
          </button>
        </div>
      );
    }
    const onOuterHold = vi.fn();
    const onInnerHold = vi.fn();
    render(<Nested onOuterHold={onOuterHold} onInnerHold={onInnerHold} />);

    press();
    hold();

    expect(onInnerHold).toHaveBeenCalledOnce();
    expect(onOuterHold).not.toHaveBeenCalled();
  });

  it('refuses a second drag on the same element', () => {
    const element = document.createElement('div');
    const drag: GestureDrag = {
      scroll: 'none',
      onStart: () => undefined,
      onMove: () => undefined,
      onEnd: () => undefined,
    };
    const participant = (options: GestureParticipant) => ({
      options,
      publish: () => undefined,
    });

    const first = joinGesture(element, participant({ drag }));
    expect(() => joinGesture(element, participant({ drag }))).toThrow(
      /only one drag source/,
    );
    first.leave();
  });
});
