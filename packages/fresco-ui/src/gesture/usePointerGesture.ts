'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import {
  type GestureMembership,
  type GestureParticipant,
  type GestureState,
  IDLE_GESTURE,
  joinGesture,
  type ParticipantHandle,
} from './recognizer';

type UsePointerGestureResult = GestureState & {
  /** Attach to the element: joins the element's one gesture recognizer. */
  ref: (element: HTMLElement | null) => void;
};

/**
 * Takes part in the gesture recognizer of an element. Every hook attached to
 * the same element through `ref` shares one recognizer, so a `Node` and the
 * drag source spread onto it never run two: the node contributes its hold,
 * the drag source its drag, and each press is classified once.
 *
 * Options are read when they matter rather than captured at the press: a hold
 * may stop being applicable, or a drag source be disabled, while the finger
 * is down.
 */
export function usePointerGesture(
  participant: GestureParticipant,
): UsePointerGestureResult {
  const [state, setState] = useState<GestureState>(IDLE_GESTURE);
  const handleRef = useRef<ParticipantHandle>({
    options: participant,
    publish: setState,
  });
  const membershipRef = useRef<{
    element: HTMLElement;
    membership: GestureMembership;
  } | null>(null);
  const pendingLeaveRef = useRef(false);

  // Every commit brings the options up to date before any pointer event can
  // read them.
  useLayoutEffect(() => {
    handleRef.current.options = participant;
    membershipRef.current?.membership.update();
  });

  const ref = useCallback((element: HTMLElement | null) => {
    const handle = handleRef.current;
    const current = membershipRef.current;

    if (element) {
      // A ref merged with others is detached and attached again whenever the
      // merged callback changes. Re-attached to the same element in the same
      // commit, the participant keeps its place, and its gesture.
      if (current?.element === element) {
        pendingLeaveRef.current = false;
        return;
      }
      current?.membership.leave();
      pendingLeaveRef.current = false;
      membershipRef.current = {
        element,
        membership: joinGesture(element, handle),
      };
      return;
    }

    if (!current) return;
    pendingLeaveRef.current = true;
    queueMicrotask(() => {
      if (!pendingLeaveRef.current || membershipRef.current !== current) {
        return;
      }
      pendingLeaveRef.current = false;
      membershipRef.current = null;
      current.membership.leave();
      setState(IDLE_GESTURE);
    });
  }, []);

  return { ...state, ref };
}
