import type { ScrollAxes } from '../ScrollArea';
import {
  DELIBERATE_PRESS_DELAY,
  DRAG_DISTANCE,
  HOLD_DURATION,
} from './constants';
import { NO_SCROLL, runsAlongScrollAxis } from './scrollSharing';

export type GestureDragEndInfo = {
  /** True when the pointer sequence was cancelled rather than released. */
  cancelled: boolean;
};

/** What movement past the drag distance becomes. */
export type GestureDrag = {
  /**
   * The axes along which the regions around the element scroll, which a
   * touch drag shares its gesture with: movement along them scrolls, unless
   * a still press has first freed the drag. `'none'` shares nothing, so a
   * touch drags in every direction at once, as on a canvas.
   */
  scroll: ScrollAxes | 'none';
  /** False when a finger does not drag. A mouse and a pen still do. */
  touch?: boolean;
  /** Called once, when movement crosses the drag distance. */
  onStart: (event: PointerEvent) => void;
  /** Called for every movement of the drag, including the first. */
  onMove: (event: PointerEvent) => void;
  /**
   * Called when the drag ends, released or cancelled. The callbacks that
   * began a drag see it through: a participant that leaves its element
   * mid-drag (a virtualised list unmounting it) still hears it end.
   */
  onEnd: (event: PointerEvent, info: GestureDragEndInfo) => void;
};

/**
 * One hook's part in the gesture recognizer of an element. Every part
 * attached to the same element shares one recognizer, so a pointer sequence
 * on it is classified exactly once: as a tap (the click goes through), a hold
 * or a drag.
 */
export type GestureParticipant = {
  /** Called when a still press has lasted `HOLD_DURATION`. Enables the hold. */
  onHold?: () => void;
  /**
   * Called when the press stops being still: movement past the drag distance,
   * or a scroll underneath it. Releasing the pointer is not an interruption.
   */
  onHoldInterrupted?: () => void;
  /** Makes movement a drag. An element has at most one participant with it. */
  drag?: GestureDrag;
  /**
   * Whether this participant draws the element's hold feedback. A `Node` does,
   * inside its own shape. Without one, the participant that drags draws it.
   */
  drawsHoldFeedback?: boolean;
  /** Called when a press begins a new gesture on the element. */
  onGestureStart?: () => void;
  /**
   * Withdraws this participant: its hold stops counting, and a drag it is
   * running ends as cancelled.
   */
  disabled?: boolean;
};

/** What a participant renders of the gesture under way. */
export type GestureState = {
  /** Whether a deliberate press is under way, and still means something. */
  isHolding: boolean;
  /**
   * Milliseconds the hold feedback takes to fill: the rest of the hold. Zero
   * when the hold has nothing left to do, because the press has already freed
   * a drag along the scroll axis.
   */
  holdFeedbackMs: number;
  /** Whether this participant is the one that draws the hold feedback. */
  showsHoldFeedback: boolean;
};

export const IDLE_GESTURE: GestureState = {
  isHolding: false,
  holdFeedbackMs: 0,
  showsHoldFeedback: false,
};

export type ParticipantHandle = {
  /** The participant's latest options, read when they matter. */
  options: GestureParticipant;
  /** Receives the participant's state each time it changes. */
  publish: (state: GestureState) => void;
};

type LiveDrag = {
  owner: ParticipantHandle;
  callbacks: GestureDrag;
  lastEvent: PointerEvent;
};

type LiveGesture = {
  pointerId: number;
  pointerType: string;
  origin: { x: number; y: number };
  /**
   * The axes a touch drag shares its gesture with, fixed when the finger
   * landed, because the browser's `touch-action` is fixed then too. Null when
   * nothing is shared (a mouse never scrolls by dragging).
   */
  axes: ScrollAxes | null;
  /** Whether the element took pointer capture for a drag. */
  captured: boolean;
  /** Whether the press is still a tap or a hold. */
  still: boolean;
  /** Whether the drag owns the gesture, so the browser must not scroll it. */
  claimed: boolean;
  drag: LiveDrag | null;
  holdFeedbackMs: number | null;
  deliberateTimer: number | null;
  holdTimer: number | null;
  detach: () => void;
};

/**
 * Presses already classified by a recognizer, so that a recognizer on an
 * element around another does not classify the same press a second time.
 */
const classifiedPresses = new WeakSet<Event>();

/**
 * The click a pointer sequence produces belongs to that sequence. Once a
 * gesture is classified as a hold or as movement, that click is swallowed
 * before anything else sees it. While the pointer is down, only a click on
 * the element is the gesture's. Once it is released, the click may land on
 * an element around it (a release away from where the press began), so the
 * next click anywhere is swallowed. A click belonging to the gesture arrives
 * synchronously after the release, so the suppression lapses a macrotask
 * after the gesture ends: whatever activates the element next (a key press,
 * a later tap) is never swallowed.
 */
class ClickSuppression {
  private armed = false;
  /** Where a click is swallowed while the gesture is under way; null once it has ended. */
  private scope: Element | null = null;
  private expiry: number | null = null;
  private readonly element: Element;

  constructor(element: Element) {
    this.element = element;
  }

  private readonly swallow = (event: MouseEvent) => {
    const { target } = event;
    if (
      this.scope &&
      !(target instanceof Node && this.scope.contains(target))
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.disarm();
  };

  arm() {
    this.cancelExpiry();
    this.scope = this.element;
    if (this.armed) return;
    this.armed = true;
    document.addEventListener('click', this.swallow, true);
  }

  /** Lets the suppression lapse once a click belonging to the gesture had its chance. */
  expire() {
    if (!this.armed) return;
    this.cancelExpiry();
    this.scope = null;
    this.expiry = window.setTimeout(() => {
      this.expiry = null;
      this.disarm();
    }, 0);
  }

  disarm() {
    this.cancelExpiry();
    if (!this.armed) return;
    this.armed = false;
    document.removeEventListener('click', this.swallow, true);
  }

  private cancelExpiry() {
    if (this.expiry === null) return;
    window.clearTimeout(this.expiry);
    this.expiry = null;
  }
}

/**
 * The single gesture recognizer of one element. It owns the pointer sequence
 * from press to release: the drag distance, the hold and its feedback, the
 * scroll regions a touch drag shares its gesture with, pointer capture, a
 * second finger, the window losing the pointer, and the click that follows.
 */
class GestureRecognizer {
  private readonly participants = new Set<ParticipantHandle>();
  private gesture: LiveGesture | null = null;
  private readonly suppression: ClickSuppression;
  private published = new Map<ParticipantHandle, GestureState>();
  private readonly element: HTMLElement;
  private readonly onEmpty: () => void;
  /** Stops waiting for the release of a press whose drag Escape cancelled. */
  private stopAwaitingRelease: () => void = () => undefined;

  constructor(element: HTMLElement, onEmpty: () => void) {
    this.element = element;
    this.onEmpty = onEmpty;
    this.suppression = new ClickSuppression(element);
    element.addEventListener('pointerdown', this.handlePointerDown);
    // `touch-action` cannot stop a pan the region allows, but cancelling the
    // gesture's touchmove can, as long as the pan has not begun. The listener
    // has to be registered before the finger lands (a browser decides at
    // touchstart whether a sequence's moves can be cancelled at all) and be
    // non-passive, which React's touch props are not.
    element.addEventListener('touchmove', this.handleTouchMove, {
      passive: false,
    });
  }

  join(handle: ParticipantHandle) {
    this.participants.add(handle);
    this.assertOneDrag();
    this.reconcile();
  }

  leave(handle: ParticipantHandle) {
    this.participants.delete(handle);
    this.published.delete(handle);
    // A drag it began runs on to its release: its payload may already be in
    // flight, as when a virtualised list unmounts a source scrolled out of
    // view mid-drag.
    if (this.participants.size > 0) {
      this.reconcile();
      return;
    }
    if (!this.gesture?.drag) {
      this.release();
      this.suppression.disarm();
    }
    this.detachElement();
  }

  /**
   * Brings a gesture under way up to date with its participants' options. A
   * hold that stopped being applicable stops counting, and a drag whose
   * participant was disabled or gave up dragging ends now, as cancelled.
   */
  reconcile() {
    this.assertOneDrag();
    const gesture = this.gesture;
    if (!gesture) return;

    const { drag } = gesture;
    if (drag && (drag.owner.options.disabled || !drag.owner.options.drag)) {
      gesture.drag = null;
      gesture.still = false;
      drag.callbacks.onEnd(drag.lastEvent, { cancelled: true });
    }

    const active = this.active();
    if (active.length === 0) {
      // Nothing on the element takes part any more: the gesture can no longer
      // become anything, and leaves nothing waiting for a later activation.
      this.release();
      this.suppression.disarm();
      this.publish();
      return;
    }

    if (!active.some((participant) => participant.options.onHold)) {
      this.clearHoldTimer(gesture);
      // A deliberate press that only meant something to the hold is over;
      // one that has also freed a drag still shows that.
      if (gesture.holdFeedbackMs !== null && gesture.holdFeedbackMs > 0) {
        gesture.holdFeedbackMs = gesture.claimed ? 0 : null;
      }
    }
    this.publish();
  }

  private active() {
    return [...this.participants].filter(
      (participant) => !participant.options.disabled,
    );
  }

  private dragOwner(pointerType: string) {
    return this.active().find(
      ({ options: { drag } }) =>
        drag && (pointerType !== 'touch' || drag.touch !== false),
    );
  }

  private assertOneDrag() {
    if (!import.meta.env.DEV) return;
    const draggers = [...this.participants].filter(
      (participant) => participant.options.drag,
    );
    if (draggers.length > 1) {
      throw new Error(
        'An element can have only one drag source: two attached a drag to the same element.',
      );
    }
  }

  private readonly handlePointerDown = (event: PointerEvent) => {
    if (classifiedPresses.has(event)) return;
    classifiedPresses.add(event);

    const live = this.gesture;
    if (live) {
      // A second finger landing mid-gesture belongs to nobody: it must not
      // tear down a hold, end a drag, or discard a suppression the first
      // finger's release still needs. A gesture whose pointer capture went
      // without a release has ended unseen, and gives way.
      if (!live.captured || this.element.hasPointerCapture(live.pointerId)) {
        return;
      }
      this.endGesture(null, true);
    }

    this.stopAwaitingRelease();
    this.suppression.disarm();
    const active = this.active();
    for (const participant of active) participant.options.onGestureStart?.();
    // A fresh gesture either way: it simply cannot become a hold or a drag.
    if (event.button !== 0 || active.length === 0) return;

    const drag = this.dragOwner(event.pointerType)?.options.drag;
    const sharedAxes = drag && drag.scroll !== 'none' ? drag.scroll : NO_SCROLL;
    // Mouse movement never scrolls, so a mouse gesture has no axes to share.
    const axes = event.pointerType === 'mouse' || !drag ? null : sharedAxes;

    const gesture: LiveGesture = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      origin: { x: event.clientX, y: event.clientY },
      axes,
      captured: false,
      still: true,
      claimed: false,
      drag: null,
      holdFeedbackMs: null,
      deliberateTimer: null,
      holdTimer: null,
      detach: () => undefined,
    };
    this.gesture = gesture;

    if (drag) {
      // Capture keeps fast drags delivering their moves here rather than to
      // whatever the pointer happens to be over, and stops the press
      // selecting text on its way.
      try {
        this.element.setPointerCapture(event.pointerId);
        gesture.captured = true;
      } catch {
        // The DOM may not implement pointer capture (jsdom).
      }
      event.preventDefault();
    }

    const handleMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId === gesture.pointerId) {
        this.handleMove(gesture, moveEvent);
      }
    };
    const handleEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== gesture.pointerId) return;
      this.endGesture(endEvent, endEvent.type === 'pointercancel');
    };
    const handleScroll = () => this.handleScroll(gesture);
    // The window lost the pointer without a release (an app switch, or a
    // release outside the browser). Nothing else will end the sequence.
    const handleBlur = () => this.endGesture(null, true);
    // Heard on the window, before anything else: a pointer drag leaves focus
    // wherever it was, and Escape must cancel the drag without also closing a
    // dialog around it. Without a drag, Escape is not the gesture's.
    const handleKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape' || !gesture.drag) return;
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
      this.endGesture(null, true);
      this.swallowClickOfRelease(gesture.pointerId);
    };

    // Listening on the window rather than the element catches releases away
    // from it, and keeps the gesture going after the element has gone.
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('keydown', handleKeyDown, true);
    gesture.detach = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('keydown', handleKeyDown, true);
    };

    const holds = active.some((participant) => participant.options.onHold);
    // A touch on a drag source in a scrolling region is freed to drag along
    // the scroll axis by a still press, as a hold is recognised by one.
    const arms = !!axes && (axes.x || axes.y);
    if (!holds && !arms) return;

    gesture.deliberateTimer = window.setTimeout(() => {
      gesture.deliberateTimer = null;
      if (!gesture.still) return;
      if (arms) gesture.claimed = true;
      // Re-checked rather than trusted from the press: the hold may have
      // stopped being applicable while the finger was down.
      const stillHolds = this.active().some(
        (participant) => participant.options.onHold,
      );
      if (!stillHolds && !arms) return;
      gesture.holdFeedbackMs = stillHolds
        ? HOLD_DURATION - DELIBERATE_PRESS_DELAY
        : 0;
      this.publish();
    }, DELIBERATE_PRESS_DELAY);

    if (!holds) return;
    gesture.holdTimer = window.setTimeout(() => {
      gesture.holdTimer = null;
      if (!gesture.still) return;
      const holders = this.active().filter(
        (participant) => participant.options.onHold,
      );
      if (holders.length === 0) return;
      // A hold is never also a tap.
      this.suppression.arm();
      // Whatever the hold produced is the feedback from here on.
      gesture.holdFeedbackMs = null;
      this.publish();
      for (const participant of holders) participant.options.onHold?.();
    }, HOLD_DURATION);
  };

  private handleMove(gesture: LiveGesture, event: PointerEvent) {
    const { drag } = gesture;
    if (drag) {
      event.preventDefault();
      drag.lastEvent = event;
      drag.callbacks.onMove(event);
      return;
    }

    const dx = event.clientX - gesture.origin.x;
    const dy = event.clientY - gesture.origin.y;
    if (Math.hypot(dx, dy) < DRAG_DISTANCE) return;

    // The press is no longer a tap or a still hold, whatever it becomes. A
    // browser may still synthesize a click on release (a mouse released
    // within the element does), and a gesture classified as movement must
    // not read as a tap.
    if (gesture.still) this.interruptHold(gesture);

    const owner = this.dragOwner(gesture.pointerType);
    const callbacks = owner?.options.drag;
    if (!owner || !callbacks) return;
    event.preventDefault();

    // Movement along an axis the regions around scroll belongs to them until
    // a still press has freed the drag: the browser takes the gesture, and
    // cancels the sequence as it starts scrolling. A later move that runs
    // across the scroll axis can still drag.
    if (
      !gesture.claimed &&
      gesture.axes &&
      runsAlongScrollAxis(gesture.axes, dx, dy)
    ) {
      return;
    }
    gesture.claimed = true;
    gesture.drag = { owner, callbacks, lastEvent: event };
    gesture.holdFeedbackMs = null;
    this.publish();
    callbacks.onStart(event);
    callbacks.onMove(event);
  }

  /**
   * Scrolling under a still press means the press is no longer still: the
   * hold is abandoned, and the click the browser may synthesize on release is
   * swallowed. A drag in flight is unaffected, and a drag source can still
   * drag on later movement.
   */
  private handleScroll(gesture: LiveGesture) {
    if (gesture.drag || !gesture.still) return;
    this.interruptHold(gesture);
  }

  private interruptHold(gesture: LiveGesture) {
    gesture.still = false;
    this.suppression.arm();
    this.clearHoldTimer(gesture);
    if (gesture.deliberateTimer !== null) {
      window.clearTimeout(gesture.deliberateTimer);
      gesture.deliberateTimer = null;
    }
    gesture.holdFeedbackMs = null;
    this.publish();
    for (const participant of this.active()) {
      participant.options.onHoldInterrupted?.();
    }
  }

  private readonly handleTouchMove = (event: TouchEvent) => {
    if (this.gesture?.claimed && event.cancelable) event.preventDefault();
  };

  /**
   * Ends the gesture: released (`event` is the pointerup), cancelled by the
   * browser, or lost to the window. A drag under way hears it end through the
   * callbacks that began it.
   */
  private endGesture(event: PointerEvent | null, cancelled: boolean) {
    const gesture = this.gesture;
    if (!gesture) return;
    if (gesture.captured) {
      try {
        this.element.releasePointerCapture(gesture.pointerId);
      } catch {
        // Capture may already be gone, or the DOM may not implement it.
      }
    }
    const { drag } = gesture;
    gesture.drag = null;
    this.release();
    this.publish();
    drag?.callbacks.onEnd(event ?? drag.lastEvent, { cancelled });
    this.suppression.expire();
    if (this.participants.size === 0) this.detachElement();
  }

  /**
   * The drag is over but the pointer is still down. The click that its release
   * may produce belongs to the cancelled drag, so it stays swallowed until
   * then, however long that takes.
   */
  private swallowClickOfRelease(pointerId: number) {
    this.suppression.arm();
    const settle = () => {
      this.stopAwaitingRelease();
      this.suppression.expire();
    };
    const handleRelease = (event: PointerEvent) => {
      if (event.pointerId === pointerId) settle();
    };
    window.addEventListener('pointerup', handleRelease);
    window.addEventListener('pointercancel', handleRelease);
    window.addEventListener('blur', settle);
    this.stopAwaitingRelease = () => {
      this.stopAwaitingRelease = () => undefined;
      window.removeEventListener('pointerup', handleRelease);
      window.removeEventListener('pointercancel', handleRelease);
      window.removeEventListener('blur', settle);
    };
  }

  private clearHoldTimer(gesture: LiveGesture) {
    if (gesture.holdTimer === null) return;
    window.clearTimeout(gesture.holdTimer);
    gesture.holdTimer = null;
  }

  /** Drops the gesture's timers and listeners, leaving no pointer owning it. */
  private release() {
    const gesture = this.gesture;
    if (!gesture) return;
    this.gesture = null;
    this.clearHoldTimer(gesture);
    if (gesture.deliberateTimer !== null) {
      window.clearTimeout(gesture.deliberateTimer);
    }
    gesture.detach();
  }

  private detachElement() {
    if (this.participants.size > 0 || this.gesture) return;
    this.element.removeEventListener('pointerdown', this.handlePointerDown);
    this.element.removeEventListener('touchmove', this.handleTouchMove);
    this.onEmpty();
  }

  private publish() {
    const gesture = this.gesture;
    const feedbackMs = gesture?.holdFeedbackMs ?? null;
    const holding = feedbackMs !== null;
    const active = this.active();
    const drawer =
      active.find((participant) => participant.options.drawsHoldFeedback) ??
      active.find((participant) => participant.options.drag);
    for (const participant of this.participants) {
      const next: GestureState = holding
        ? {
            isHolding: true,
            holdFeedbackMs: feedbackMs,
            showsHoldFeedback: participant === drawer,
          }
        : IDLE_GESTURE;
      const previous = this.published.get(participant) ?? IDLE_GESTURE;
      if (
        previous.isHolding === next.isHolding &&
        previous.holdFeedbackMs === next.holdFeedbackMs &&
        previous.showsHoldFeedback === next.showsHoldFeedback
      ) {
        continue;
      }
      this.published.set(participant, next);
      participant.publish(next);
    }
  }
}

const recognizers = new WeakMap<HTMLElement, GestureRecognizer>();

export type GestureMembership = {
  /** Tells the recognizer the participant's options changed. */
  update: () => void;
  /** Takes the participant off the element. */
  leave: () => void;
};

/**
 * Attaches a participant to the recognizer of `element`, creating it for the
 * first participant and removing it once the last has left and no gesture is
 * under way.
 */
export function joinGesture(
  element: HTMLElement,
  handle: ParticipantHandle,
): GestureMembership {
  let recognizer = recognizers.get(element);
  if (!recognizer) {
    const created = new GestureRecognizer(element, () => {
      if (recognizers.get(element) === created) recognizers.delete(element);
    });
    recognizers.set(element, created);
    recognizer = created;
  }
  const joined = recognizer;
  joined.join(handle);
  return {
    update: () => joined.reconcile(),
    leave: () => joined.leave(handle),
  };
}
