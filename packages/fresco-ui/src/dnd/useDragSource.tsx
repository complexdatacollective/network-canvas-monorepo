'use client';

import type React from 'react';
import {
  createElement,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { PAGE_AXES, touchActionFor } from '../gesture/scrollSharing';
import { usePointerGesture } from '../gesture/usePointerGesture';
import { useScrollAxes } from '../ScrollArea';
import type { Prettify } from '../utils/prettify';
import { useDndStore, useDndStoreApi } from './DndStoreProvider';
import { useDragFeedback } from './DragFeedbackListener';
import { DragPreviewStack } from './DragPreviewStack';
import { getSourceDragState } from './store';
import type { DragMode, DragPayload } from './types';
import {
  getDropTargetDescription,
  getKeyboardDragAnnouncement,
  useAccessibilityAnnouncements,
} from './useAccessibilityAnnouncements';
import { findSourceZone, rafThrottle } from './utils';

/** How a pointer drag ended, for a host that moves the element itself. */
type DragSourceEndResult = {
  /** True when the pointer sequence was cancelled rather than released. */
  cancelled: boolean;
  /** True when a drop target took the drag. */
  droppedOnTarget: boolean;
};

/**
 * What a keyboard drag says at each step, in the language of the page. A name
 * is undefined when neither the drag nor the drop target has one.
 */
type DragAnnouncements = {
  /** The drag has started. Say which keys move, drop and cancel. */
  pickedUp?: (name: string | undefined) => string;
  /** The drag has moved to a drop target, the `position`th of `total`. */
  overTarget?: (target: {
    position: number;
    total: number;
    name: string | undefined;
  }) => string;
  /** The drag ended without a drop. A drop is announced by its target's host. */
  cancelled?: (name: string | undefined) => string;
};

type DragSourceOptions = {
  /**
   * What a drag from here carries, read when the drag starts. Without it the
   * element can still be dragged by pointer, for a host that moves it itself
   * (`sourceMoves`), but nothing is offered to drop targets and there is no
   * keyboard drag.
   */
  payload?: () => DragPayload;
  /**
   * This source's id in a payload's `sourceIds`. A drag that carries it,
   * from here or from another source (several things selected together),
   * shows it as dragged. Defaults to an id of its own.
   */
  id?: string;
  /** The name announced while a keyboard drag carries what is dragged. */
  announcedName?: string;
  /** Replaces the English that a keyboard drag announces. */
  announcements?: DragAnnouncements;
  /**
   * What follows the pointer. Defaults to a copy of the element. A drag that
   * carries several things shows it on a stack, with their number.
   */
  preview?: ReactNode;
  /**
   * The host moves the element itself while it is dragged, as a canvas moves
   * its nodes: no preview is drawn, and the element is never hidden.
   */
  sourceMoves?: boolean;
  /**
   * Whether a touch drag shares its gesture with the scroll regions around
   * the element: movement along an axis they scroll scrolls them, unless a
   * still press has first freed the drag. Defaults to true. A canvas, where
   * nothing scrolls, passes false: the element takes `touch-action: none` and
   * a touch drags in every direction at once.
   */
  scrollAware?: boolean;
  /**
   * Whether a finger drags the element. Defaults to true. A canvas that a
   * finger pans, wherever it lands, passes false. A mouse and a pen still
   * drag, so the host has to offer another way to do the same by touch.
   */
  touch?: boolean;
  /** Disabling the source ends a drag from it that is under way. */
  disabled?: boolean;
  /** Every movement of a pointer drag, including the one that started it. */
  onDragMove?: (event: PointerEvent) => void;
  /** The end of a pointer drag. */
  onDragEnd?: (result: DragSourceEndResult) => void;
};

/**
 * Elements that act on Enter by themselves: buttons and links are activated
 * (a click), and form fields and disclosure summaries have their own Enter
 * behaviour.
 */
const HANDLES_ENTER_ITSELF =
  'button, a[href], area[href], input, select, textarea, summary';

type UseDragSourceReturn = {
  dragProps: {
    'ref': (element: HTMLElement | null) => void;
    'onKeyDown': (e: React.KeyboardEvent) => void;
    'style'?: React.CSSProperties;
    'aria-label'?: string;
    'role'?: string;
    'tabIndex'?: number;
    /**
     * Present while a drag carries this source, by pointer or keyboard,
     * whether it started here or at another source dragged with it.
     */
    'data-dragging'?: true;
    /**
     * Present while a deliberate press shows its feedback here: a press that
     * is about to reveal something, or has freed the drag to move along a
     * scrolling region. Absent on an element whose own component draws that
     * feedback, such as a `Node`.
     */
    'data-holding'?: true;
  };
  /** Whether a drag that started here is under way. */
  isDragging: boolean;
  dragMode: DragMode | 'none';
};

/**
 * Makes an element a drag source: by pointer, through the element's one
 * gesture recognizer (joined through `dragProps.ref`, so a `Node` that the
 * props are spread onto classifies each press once), and by keyboard (Ctrl+D
 * or Alt+Space to pick up, arrow keys between drop targets, Enter or Space to
 * drop). Escape cancels a drag of either kind. It is the one thing that drives
 * a drag in the DnD store.
 */
export function useDragSource(
  options: Prettify<DragSourceOptions>,
): Prettify<UseDragSourceReturn> {
  const {
    payload,
    id,
    announcedName,
    announcements,
    preview,
    sourceMoves = false,
    scrollAware = true,
    touch = true,
    disabled = false,
    onDragMove,
    onDragEnd,
  } = options;
  const ownId = useId();
  const sourceId = id ?? ownId;
  // Read when they are needed (a drag starting, an announcement) rather than
  // captured by the handlers: hosts rebuild payloads and previews on every
  // render, and handlers depending on them would make `dragProps` new on
  // every render too. Updated in a layout effect, before anything can start a
  // drag.
  const latestRef = useRef({
    payload,
    sourceId,
    announcedName,
    announcements,
    preview,
    sourceMoves,
    onDragMove,
    onDragEnd,
  });
  useLayoutEffect(() => {
    latestRef.current = {
      payload,
      sourceId,
      announcedName,
      announcements,
      preview,
      sourceMoves,
      onDragMove,
      onDragEnd,
    };
  });

  const elementRef = useRef<HTMLElement | null>(null);
  const { announce } = useAccessibilityAnnouncements();
  /** Announces what the host says for a step, or else the English. */
  const announceStep = useCallback(
    (own: string | undefined, english: string) => {
      if (own === undefined) announce(english);
      else announce(own, elementRef.current ?? undefined);
    },
    [announce],
  );
  const { onDragStart: reportDragStart } = useDragFeedback();
  const storeApi = useDndStoreApi();

  const [dragMode, setDragMode] = useState<DragMode | 'none'>('none');
  const dragModeRef = useRef<DragMode | 'none'>('none');
  const setMode = useCallback((mode: DragMode | 'none') => {
    dragModeRef.current = mode;
    setDragMode(mode);
  }, []);
  const [currentDropTargetIndex, setCurrentDropTargetIndex] = useState(-1);
  // Whether the drag under way was offered to drop targets through the store.
  const inStoreRef = useRef(false);
  // The name of what the drag under way carries, fixed when it starts.
  const draggedNameRef = useRef<string | undefined>(undefined);

  const [updatePosition] = useState(() =>
    rafThrottle((x: number, y: number) =>
      storeApi.getState().updateDragPosition(x, y),
    ),
  );
  useEffect(() => () => updatePosition.cancel(), [updatePosition]);

  const sourceDragState = useDndStore((state) =>
    getSourceDragState(state, sourceId),
  );

  const createPreview = useCallback(
    (element: HTMLElement, count: number): ReactNode => {
      const own = latestRef.current.preview;
      const single = own === undefined ? clonePreview(element) : own;
      if (count <= 1) return single;
      return <DragPreviewStack count={count}>{single}</DragPreviewStack>;
    },
    [],
  );

  /** Offers what the drag carries to the drop targets, through the store. */
  const startInStore = useCallback(
    (
      element: HTMLElement,
      position: { x: number; y: number },
      mode: DragMode,
    ) => {
      const latest = latestRef.current;
      const carried = latest.payload?.();
      if (!carried || carried.items.length === 0) return false;
      draggedNameRef.current = carried.announcedName ?? latest.announcedName;
      const rect = element.getBoundingClientRect();
      storeApi.getState().startDrag(
        {
          id: latest.sourceId,
          type: carried.type,
          items: carried.items,
          sourceIds: carried.sourceIds ?? [latest.sourceId],
          mode,
          _sourceZone: findSourceZone(element),
        },
        { ...position, width: rect.width, height: rect.height },
        latest.sourceMoves
          ? null
          : createPreview(element, carried.items.length),
      );
      inStoreRef.current = true;
      return true;
    },
    [storeApi, createPreview],
  );

  /** Ends the drag in the store, returning the target it was dropped on. */
  const endInStore = useCallback(
    (drop: boolean) => {
      if (!inStoreRef.current) return null;
      inStoreRef.current = false;
      updatePosition.cancel();
      return storeApi.getState().endDrag(drop);
    },
    [storeApi, updatePosition],
  );

  // The recognizer calls these through the participant it was given when the
  // drag began, so they are stable and read everything else through refs.
  const gestureDrag = useMemo(
    () => ({
      onStart: (event: PointerEvent) => {
        const element = elementRef.current;
        if (!element) return;
        setMode('pointer');
        reportDragStart();
        startInStore(
          element,
          { x: event.clientX, y: event.clientY },
          'pointer',
        );
      },
      onMove: (event: PointerEvent) => {
        if (inStoreRef.current) updatePosition(event.clientX, event.clientY);
        latestRef.current.onDragMove?.(event);
      },
      onEnd: (_event: PointerEvent, info: { cancelled: boolean }) => {
        const droppedOn = endInStore(!info.cancelled);
        setMode('none');
        latestRef.current.onDragEnd?.({
          cancelled: info.cancelled,
          droppedOnTarget: droppedOn !== null,
        });
      },
    }),
    [setMode, reportDragStart, startInStore, updatePosition, endInStore],
  );

  const scrollAxes = useScrollAxes() ?? PAGE_AXES;
  const { ref: gestureRef, showsHoldFeedback } = usePointerGesture({
    drag: {
      scroll: scrollAware ? scrollAxes : 'none',
      touch,
      ...gestureDrag,
    },
    disabled,
  });

  const finishKeyboardDrag = useCallback(
    (drop: boolean) => {
      const droppedOn = endInStore(drop);
      setMode('none');
      setCurrentDropTargetIndex(-1);
      // A successful drop is announced by the host of the target.
      if (droppedOn === null) {
        const name = draggedNameRef.current;
        announceStep(
          latestRef.current.announcements?.cancelled?.(name),
          `Drop cancelled, ${name ?? 'Item'} returned to original position`,
        );
      }
    },
    [announceStep, endInStore, setMode],
  );

  const startKeyboardDrag = useCallback(
    (element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      const started = startInStore(
        element,
        { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        'keyboard',
      );
      if (!started) return;
      setMode('keyboard');
      reportDragStart();
      const name = draggedNameRef.current;
      announceStep(
        latestRef.current.announcements?.pickedUp?.(name),
        `${name ?? 'Item'} grabbed, use arrow keys to navigate to drop targets, press Escape to cancel`,
      );
    },
    [startInStore, setMode, reportDragStart, announceStep],
  );

  const setDragRef = useCallback(
    (element: HTMLElement | null) => {
      elementRef.current = element;
      gestureRef(element);
    },
    [gestureRef],
  );

  const isDragging = dragMode !== 'none';

  const navigateDropTargets = useCallback(
    (direction: 'next' | 'prev') => {
      // Read at each key press, not when the drag started, because a target
      // can appear during the drag, as a drawer that is shown only while a
      // drag that it accepts is under way.
      const compatibleTargets = storeApi.getState().getCompatibleTargets();
      if (compatibleTargets.length === 0) return;

      const nextIndex =
        direction === 'next'
          ? (currentDropTargetIndex + 1) % compatibleTargets.length
          : (currentDropTargetIndex - 1 + compatibleTargets.length) %
            compatibleTargets.length;

      setCurrentDropTargetIndex(nextIndex);
      const target = compatibleTargets[nextIndex];
      if (target) {
        const state = storeApi.getState();
        state.updateDragPosition(
          target.x + target.width / 2,
          target.y + target.height / 2,
        );
        // Keyboard nav knows the target by index; pin activeDropTargetId
        // explicitly so the drop doesn't depend on elementsFromPoint
        // seeing the bin at the stored center — which is racy in WebKit
        // right after Ctrl+D (drag overlay mount) before layout stabilises.
        state.setActiveDropTarget(target.id);
        const description = getDropTargetDescription(
          nextIndex,
          compatibleTargets.length,
          target.announcedName,
        );
        announceStep(
          latestRef.current.announcements?.overTarget?.({
            position: nextIndex + 1,
            total: compatibleTargets.length,
            name: target.announcedName,
          }),
          getKeyboardDragAnnouncement('navigate', description),
        );
      }
    },
    [currentDropTargetIndex, storeApi, announceStep],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (disabled) return;

      // During keyboard drag mode, handle navigation and stop propagation
      // to prevent selection handlers from firing
      if (dragModeRef.current === 'keyboard') {
        e.preventDefault();
        e.stopPropagation();
        switch (e.key) {
          case 'ArrowDown':
          case 'ArrowRight':
            return navigateDropTargets('next');
          case 'ArrowUp':
          case 'ArrowLeft':
            return navigateDropTargets('prev');
          case 'Enter':
          case ' ':
            return finishKeyboardDrag(true);
          case 'Escape':
            return finishKeyboardDrag(false);
        }
        return;
      }

      // Initiate keyboard drag with Ctrl+D or Alt+Space
      // This avoids conflicts with Space/Enter used for selection
      const isCtrlD = e.ctrlKey && e.key.toLowerCase() === 'd';
      const isAltSpace = e.altKey && e.key === ' ';

      if ((isCtrlD || isAltSpace) && latestRef.current.payload) {
        e.preventDefault();
        e.stopPropagation();
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the handler is attached to the draggable HTMLElement; React types currentTarget as Element
        startKeyboardDrag(e.currentTarget as HTMLElement);
      } else if (e.key === 'Enter') {
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the handler is attached to the draggable HTMLElement; React types currentTarget as Element
        const element = e.currentTarget as HTMLElement;
        // Enter activates a drag source once. An element given
        // `role="button"` does nothing on Enter by itself, so it is clicked
        // here, and the key is marked as used (`preventDefault`) so that a
        // handler that checks `defaultPrevented`, such as a collection
        // item's, does not act on it again. A native control acts on Enter by
        // itself, so it is left to do so: clicking it here as well would
        // activate it twice.
        if (!element.matches(HANDLES_ENTER_ITSELF)) {
          e.preventDefault();
          element.click();
        }
      }
    },
    [disabled, navigateDropTargets, finishKeyboardDrag, startKeyboardDrag],
  );

  // A source shows as dragged while a drag carries it, whether the drag
  // started here or at another source dragged with it. During a pointer drag
  // it is hidden, because the preview stands in for it, and stays hidden
  // while a drop takes it away (`'landing'`).
  const shownAsDragged =
    sourceDragState === 'pointer' ||
    sourceDragState === 'keyboard' ||
    isDragging;
  const hidden =
    !sourceMoves &&
    (sourceDragState === 'pointer' || sourceDragState === 'landing');

  return useMemo(
    () => ({
      dragProps: {
        'ref': setDragRef,
        'onKeyDown': handleKeyDown,
        'role': 'button',
        'tabIndex': disabled ? -1 : 0,
        'aria-label': announcedName,
        'data-dragging': shownAsDragged || undefined,
        'data-holding': showsHoldFeedback || undefined,
        'style': {
          cursor: disabled ? 'not-allowed' : isDragging ? 'grabbing' : 'grab',
          touchAction: scrollAware ? touchActionFor(scrollAxes) : 'none',
          // Feedback that a deliberate press has freed the drag, where the
          // finger hides most of the element. A filter keeps the element
          // transform-free.
          filter: showsHoldFeedback ? 'brightness(1.25)' : undefined,
          visibility: hidden ? 'hidden' : undefined,
          userSelect: 'none',
        },
      },
      isDragging,
      dragMode,
    }),
    [
      setDragRef,
      handleKeyDown,
      disabled,
      announcedName,
      shownAsDragged,
      showsHoldFeedback,
      isDragging,
      scrollAware,
      scrollAxes,
      hidden,
      dragMode,
    ],
  );
}

/** A copy of the element, at its exact size, showing as dragged. */
function clonePreview(element: HTMLElement): ReactNode {
  const rect = element.getBoundingClientRect();
  const computedStyle = window.getComputedStyle(element);

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- cloneNode returns Node; deep-cloning an HTMLElement yields an HTMLElement
  const clonedElement = element.cloneNode(true) as HTMLElement;
  clonedElement.style.pointerEvents = 'none';
  clonedElement.style.visibility = '';

  // Ensure the preview shows the dragging state
  clonedElement.setAttribute('data-dragging', 'true');
  clonedElement.removeAttribute('data-holding');
  clonedElement.style.filter = '';

  // Apply the exact computed dimensions to ensure visual consistency
  clonedElement.style.width = `${rect.width}px`;
  clonedElement.style.height = `${rect.height}px`;
  clonedElement.style.minWidth = `${rect.width}px`;
  clonedElement.style.minHeight = `${rect.height}px`;
  clonedElement.style.maxWidth = `${rect.width}px`;
  clonedElement.style.maxHeight = `${rect.height}px`;

  // Preserve box-sizing to ensure dimensions are applied correctly
  clonedElement.style.boxSizing = computedStyle.boxSizing;

  clonedElement.removeAttribute('id');
  clonedElement.querySelectorAll('[id]').forEach((el) => {
    el.removeAttribute('id');
  });

  return createElement('div', {
    dangerouslySetInnerHTML: { __html: clonedElement.outerHTML },
  });
}
