'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import type { Prettify } from '../utils/prettify';
import { useDndStore, useDndStoreApi } from './DndStoreProvider';
import { useDragFeedback } from './DragFeedbackListener';
import type {
  DragItem,
  DragMetadata,
  DropCallback,
  DropFeedback,
  UseDropTargetReturn,
} from './types';
import { getElementBounds, rafThrottle } from './utils';

type DropTargetOptions = {
  id: string; // Required stable ID for the drop target
  accepts: string[];
  /**
   * Whether the target takes a thing of an accepted type. A drag is taken
   * only when every thing it carries is.
   */
  acceptsFilter?: (item: DragMetadata) => boolean;
  /**
   * Lets a thing that a pointer drag took out of this target be put back into
   * it. While the drag is over the target, the target shows that it will take
   * the drop, and nothing beneath it does. The drop then cancels the drag, so
   * `onDrop` is not called. Without this, a target ignores its own things.
   */
  acceptsReturns?: boolean;
  /**
   * Human-readable name for screen reader announcements, and the drop zone's
   * accessible name. Without it, a keyboard drag announces the target by its
   * position alone.
   */
  announcedName?: string;
  /** Carries out a drop, with everything the drag carries. */
  onDrop?: DropCallback;
  /**
   * What a drop here means, for an enclosing `DragFeedbackListener`, passed
   * to the listener with each drop: see `DropFeedback`.
   */
  dropFeedback?: DropFeedback;
  onDragEnter?: (items: readonly DragMetadata[]) => void;
  onDragLeave?: (items: readonly DragMetadata[]) => void;
  disabled?: boolean;
};

export function useDropTarget(
  options: Prettify<DropTargetOptions>,
): Prettify<UseDropTargetReturn> {
  const {
    id,
    accepts,
    acceptsFilter,
    acceptsReturns = false,
    announcedName,
    onDrop,
    dropFeedback,
    onDragEnter,
    onDragLeave,
    disabled = false,
  } = options;

  // The id of the first render, for as long as this is mounted.
  const [dropId] = useState(id);
  const elementRef = useRef<HTMLElement | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const intersectionObserverRef = useRef<IntersectionObserver | null>(null);
  const lastDragItemRef = useRef<DragItem | null>(null);
  const dropOccurredRef = useRef<boolean>(false);
  const { onDrop: reportDrop } = useDragFeedback();
  // Read as the drop happens, so a new value does not resubscribe the drop
  // handling below.
  const dropFeedbackRef = useRef(dropFeedback);
  // oxlint-disable-next-line react/refs -- read only when a drop happens; nothing that is rendered depends on it
  dropFeedbackRef.current = dropFeedback;

  // Use selective subscriptions for better performance
  const dragItem = useDndStore((state) => state.dragItem);
  const isDragging = useDndStore((state) => state.isDragging);
  const registerDropTarget = useDndStore((state) => state.registerDropTarget);
  const unregisterDropTarget = useDndStore(
    (state) => state.unregisterDropTarget,
  );
  const updateDropTarget = useDndStore((state) => state.updateDropTarget);

  // Use targeted selectors to prevent unnecessary re-renders
  const isOver = useDndStore((state) => {
    const target = state.dropTargets.get(dropId);
    return target?.isOver ?? false;
  });

  const canDrop = useDndStore((state) => {
    const target = state.dropTargets.get(dropId);
    return target?.canDrop ?? false;
  });

  // Memoize the accepts array to ensure stable reference
  const acceptsRef = useRef(accepts);
  // oxlint-disable-next-line react/refs -- read only by the effects that register the target, which must see this render's value
  acceptsRef.current = accepts;

  const acceptsFilterRef = useRef(acceptsFilter);
  // oxlint-disable-next-line react/refs -- read only when the store asks whether an item is accepted; nothing that is rendered depends on it
  acceptsFilterRef.current = acceptsFilter;

  // Stable wrapper that delegates to the ref so the store always calls the latest filter
  const hasAcceptsFilter = Boolean(acceptsFilter);
  const stableAcceptsFilter = useMemo(() => {
    if (!hasAcceptsFilter) return undefined;
    return (item: DragMetadata) => acceptsFilterRef.current?.(item) ?? true;
  }, [hasAcceptsFilter]);

  // Immediate bounds update (no throttling) for drag operations
  const updateBoundsImmediate = useCallback(() => {
    if (elementRef.current && !disabled) {
      const bounds = getElementBounds(elementRef.current);
      updateDropTarget(dropId, bounds);
    }
  }, [disabled, dropId, updateDropTarget]);

  // Throttled bounds update for non-drag operations
  // oxlint-disable-next-line react/refs -- this only wraps the function, which is called on a later frame
  const [updateBoundsThrottled] = useState(() =>
    rafThrottle(() => {
      updateBoundsImmediate();
    }),
  );

  // Smart bounds update that chooses throttled or immediate based on drag state
  // Use a ref to store the callback to avoid re-triggering registration effects
  const updateBoundsRef = useRef(() => {
    if (isDragging) {
      updateBoundsImmediate();
    } else {
      updateBoundsThrottled();
    }
  });

  // Keep the ref updated with latest values
  // oxlint-disable-next-line react/refs -- called only by observers and event listeners, which must not be attached again when it changes
  updateBoundsRef.current = () => {
    if (isDragging) {
      updateBoundsImmediate();
    } else {
      updateBoundsThrottled();
    }
  };

  // Stable callback that uses the ref
  const updateBounds = useCallback(() => {
    updateBoundsRef.current();
  }, []);

  // Track element changes for deferred registration
  const pendingElementRef = useRef<HTMLElement | null>(null);
  const [elementVersion, setElementVersion] = useState(0);

  // Handle element ref - just store the element, don't register synchronously
  const setRef = useCallback((element: HTMLElement | null) => {
    // Clean up previous element
    if (elementRef.current && elementRef.current !== element) {
      resizeObserverRef.current?.disconnect();
      intersectionObserverRef.current?.disconnect();

      // Clean up previous scroll listeners
      const previousElement = elementRef.current as HTMLElement & {
        __dndCleanup?: () => void;
      };
      if (previousElement.__dndCleanup) {
        previousElement.__dndCleanup();
        delete previousElement.__dndCleanup;
      }
    }

    elementRef.current = element;
    pendingElementRef.current = element;

    // Trigger effect to register the drop target (deferred to avoid state update during render)
    if (element !== null) {
      setElementVersion((v) => v + 1);
    }
  }, []);

  // Register drop target in useLayoutEffect to avoid state updates during render
  useLayoutEffect(() => {
    const element = pendingElementRef.current;
    if (!element || disabled) return;

    // Initial registration
    const bounds = getElementBounds(element);
    registerDropTarget({
      id: dropId,
      ...bounds,
      accepts: acceptsRef.current,
      acceptsFilter: stableAcceptsFilter,
      acceptsReturns,
      announcedName,
    });

    // Set up ResizeObserver for size changes
    resizeObserverRef.current = new ResizeObserver(() => {
      updateBounds();
    });
    resizeObserverRef.current.observe(element);

    // Set up IntersectionObserver for visibility changes
    intersectionObserverRef.current = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          updateBounds();
        }
      },
      { threshold: 0.1 },
    );
    intersectionObserverRef.current.observe(element);

    // Listen for scroll events on the document and scrollable parents
    const scrollListeners: {
      element: Element | Document;
      handler: () => void;
      options: AddEventListenerOptions;
    }[] = [];
    const handleScroll = () => updateBounds();
    const handleResize = () => updateBounds();

    // Add document scroll listener
    const documentScrollOptions: AddEventListenerOptions = {
      passive: true,
      capture: true,
    };
    document.addEventListener('scroll', handleScroll, documentScrollOptions);
    scrollListeners.push({
      element: document,
      handler: handleScroll,
      options: documentScrollOptions,
    });

    // Add window resize listener
    const windowResizeOptions: AddEventListenerOptions = {
      passive: true,
    };
    window.addEventListener('resize', handleResize, windowResizeOptions);

    // Find and listen to all scrollable parents
    let parent = element.parentElement;
    while (parent) {
      const style = getComputedStyle(parent);
      const hasScrollableContent =
        style.overflowY === 'auto' ||
        style.overflowY === 'scroll' ||
        style.overflowX === 'auto' ||
        style.overflowX === 'scroll';

      if (hasScrollableContent) {
        const parentScrollOptions: AddEventListenerOptions = {
          passive: true,
          capture: false,
        };
        parent.addEventListener('scroll', handleScroll, parentScrollOptions);
        scrollListeners.push({
          element: parent,
          handler: handleScroll,
          options: parentScrollOptions,
        });
      }
      parent = parent.parentElement;
    }

    // Store cleanup function with proper event listener removal
    (element as HTMLElement & { __dndCleanup?: () => void }).__dndCleanup =
      () => {
        scrollListeners.forEach(
          ({ element: el, handler, options: listenerOptions }) => {
            el.removeEventListener('scroll', handler, listenerOptions);
          },
        );
        window.removeEventListener('resize', handleResize, windowResizeOptions);
      };
  }, [
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `elementVersion` is the re-run trigger: it changes when `setRef` stores a new element in `pendingElementRef`
    elementVersion,
    disabled,
    dropId,
    registerDropTarget,
    updateBounds,
    announcedName,
    stableAcceptsFilter,
    acceptsReturns,
  ]);

  // Handle drag enter/leave callbacks
  const prevIsOverRef = useRef(isOver);
  useEffect(() => {
    const prevIsOver = prevIsOverRef.current;
    prevIsOverRef.current = isOver;

    if (isOver && !prevIsOver && onDragEnter && dragItem) {
      onDragEnter(dragItem.items);
    } else if (
      !isOver &&
      prevIsOver &&
      onDragLeave &&
      lastDragItemRef.current &&
      !dropOccurredRef.current // Don't announce leave if a drop just occurred
    ) {
      onDragLeave(lastDragItemRef.current.items);
    }
  }, [isOver, onDragEnter, onDragLeave, dragItem]);

  // Track drag item for callbacks
  useEffect(() => {
    if (dragItem) {
      lastDragItemRef.current = dragItem;
    } else {
      lastDragItemRef.current = null;
    }
  }, [dragItem]);

  // Handle drop and position updates during drag - optimized subscription
  const storeApi = useDndStoreApi();
  useEffect(() => {
    const unsubscribe = storeApi.subscribe(
      (state) => state.isDragging,
      (dragging, wasDragging) => {
        // Drag just started - update bounds immediately
        if (dragging && !wasDragging) {
          updateBoundsImmediate();
          dropOccurredRef.current = false; // Reset drop flag for new drag
        }

        // Drag just ended
        if (!dragging && wasDragging) {
          const state = storeApi.getState();
          const wasOver = state.activeDropTargetId === dropId;
          const draggedItem = lastDragItemRef.current;

          if (wasOver && draggedItem && canDrop) {
            dropOccurredRef.current = true;

            // Call user's onDrop callback, through the feedback listener,
            // which carries it out as part of the drop it reports and is
            // told whether it took the drop.
            const feedback = dropFeedbackRef.current;
            const { items } = draggedItem;
            reportDrop(
              typeof feedback === 'function' ? feedback(items) : feedback,
              () => onDrop?.(items),
            );
          }
        }
      },
    );

    return unsubscribe;
  }, [canDrop, dropId, onDrop, reportDrop, updateBoundsImmediate, storeApi]);

  // Clean up on unmount or when disabled
  useEffect(() => {
    return () => {
      unregisterDropTarget(dropId);
      resizeObserverRef.current?.disconnect();
      intersectionObserverRef.current?.disconnect();
      updateBoundsThrottled.cancel();

      // Clean up scroll listeners
      const element: (HTMLElement & { __dndCleanup?: () => void }) | null =
        elementRef.current;
      if (element?.__dndCleanup) {
        element.__dndCleanup();
        delete element.__dndCleanup;
      }
    };
  }, [dropId, unregisterDropTarget, updateBoundsThrottled]);

  // Update registration when disabled state changes
  useEffect(() => {
    if (disabled) {
      unregisterDropTarget(dropId);
    } else if (elementRef.current) {
      const bounds = getElementBounds(elementRef.current);
      registerDropTarget({
        id: dropId,
        ...bounds,
        accepts: acceptsRef.current,
        acceptsFilter: stableAcceptsFilter,
        acceptsReturns,
        announcedName,
      });
    }
  }, [
    disabled,
    registerDropTarget,
    unregisterDropTarget,
    dropId,
    announcedName,
    stableAcceptsFilter,
    acceptsReturns,
  ]);

  // Memoize the return object to prevent unnecessary re-renders
  return useMemo(() => {
    // Whether the drag came from this zone, and the zone does not take it back
    const isSourceZone =
      !acceptsReturns && dragItem && dropId && dragItem._sourceZone === dropId;

    return {
      dropProps: {
        'ref': setRef,
        // Absent rather than undefined without a name, so that spreading the
        // props never removes a label that the element already has.
        ...(announcedName !== undefined && { 'aria-label': announcedName }),
        'data-zone-id': dropId,
        // Only make drop zones focusable when keyboard dragging is active
        'tabIndex': isDragging ? 0 : -1,
      } as const,
      // Source zone should not show any drag styling
      isOver: isSourceZone ? false : isOver,
      willAccept: isSourceZone ? false : canDrop,
      isDragging: isSourceZone ? false : isDragging,
    };
  }, [
    dropId,
    setRef,
    canDrop,
    isDragging,
    isOver,
    dragItem,
    announcedName,
    acceptsReturns,
  ]);
}
