'use client';

import { useCallback, useMemo, useRef, useState } from 'react';

import { useDndStore } from '../../dnd/dnd';
import { useDragSource } from '../../dnd/useDragSource';
import { useDropTarget } from '../../dnd/useDropTarget';
import { useOptionalSelectionManager } from '../contexts';
import type { Key } from '../types';
import { DropIndicator } from './DropIndicator';
import type {
  DragAndDropHooks,
  DragAndDropOptions,
  DropPosition,
  DroppableCollectionResult,
  DropTarget,
  ReorderEvent,
} from './types';

const isKey = (value: unknown): value is Key =>
  typeof value === 'string' || typeof value === 'number';

const isKeySet = (value: unknown): value is Set<Key> =>
  value instanceof Set && [...value].every(isKey);

// Drag metadata is an open record that any drag source can fill; only a Set of
// keys is a set of dragged items.
const readDraggedKeys = (
  metadata: Record<string, unknown> | undefined,
): Set<Key> | undefined => {
  const keys = metadata?.keys;
  return isKeySet(keys) ? keys : undefined;
};

/**
 * Creates drag and drop hooks for a Collection component.
 * Returns hooks that can be injected via the dragAndDropHooks prop.
 *
 * The items are drag sources only when `getItems` is given, and the
 * collection is a drop zone only when `onDrop` is given.
 *
 * @example
 * ```tsx
 * const { dragAndDropHooks } = useDragAndDrop({
 *   getItems: (keys) => [{ type: 'item', keys }],
 *   onReorder: (e) => console.log('Reorder:', e),
 * });
 *
 * <Collection
 *   items={items}
 *   dragAndDropHooks={dragAndDropHooks}
 *   // ... other props
 * />
 * ```
 */
export function useDragAndDrop<T>(options: DragAndDropOptions<T>): {
  dragAndDropHooks: DragAndDropHooks;
} {
  const {
    getItems,
    onReorder,
    onDrop,
    dropFeedback,
    acceptTypes,
    acceptsFilter,
    allowedDropPositions = ['before', 'after'],
    getItemMetadata,
    renderPreview,
    announcedName,
    getItemAnnouncedName,
  } = options;

  // Get the item type(s) from the getItems function for drop target acceptance
  const itemTypesRef = useRef<string[]>(['collection-item']);
  // Update types on first render based on getItems
  if (
    getItems &&
    itemTypesRef.current.length === 1 &&
    itemTypesRef.current[0] === 'collection-item'
  ) {
    const sampleItems = getItems(new Set(['__sample__']));
    if (sampleItems.length > 0 && sampleItems[0]?.type) {
      itemTypesRef.current = [sampleItems[0].type, 'collection-item'];
    }
  }

  // Whether the collection takes drops. Hooks are only handed to the
  // collection for what it can do, so a change of this gives it new hooks and
  // the collection remounts its content (see `dragAndDropHooksInUse`).
  const isDropZone = onDrop !== undefined;

  // Track drop target state
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);

  // Refs to avoid stale closures
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const dropFeedbackRef = useRef(dropFeedback);
  dropFeedbackRef.current = dropFeedback;

  // Handle drop completion
  const handleDrop = useCallback(
    (target: DropTarget, draggedKeys: Set<Key>) => {
      if (onReorderRef.current) {
        const event: ReorderEvent = {
          keys: draggedKeys,
          target,
        };
        onReorderRef.current(event);
      }
      setDropTarget(null);
    },
    [],
  );

  const dragAndDropHooks = useMemo<DragAndDropHooks>(
    () => ({
      ...(isDropZone && {
        useDroppableCollectionState: (
          collectionId: string,
        ): DroppableCollectionResult => {
          // Determine accept types (from options or derived from getItems)
          const accepts = acceptTypes ?? itemTypesRef.current;

          // eslint-disable-next-line react-hooks/rules-of-hooks
          const { dropProps, isOver, willAccept, isDragging } = useDropTarget({
            id: `${collectionId}-container`,
            accepts,
            acceptsFilter,
            announcedName,
            dropFeedback: dropFeedbackRef.current,
            onDrop: (metadata) => {
              if (!metadata || !onDropRef.current) return false;

              const type =
                typeof metadata.type === 'string' ? metadata.type : 'unknown';
              return onDropRef.current({ type, metadata });
            },
          });

          return {
            state: { isOver, willAccept, isDragging },
            dropProps,
          };
        },
      }),

      ...(getItems && {
        useDraggableItemProps: (key: Key) => {
          const selectionManager = useOptionalSelectionManager();

          // Check if item is disabled - disabled items should not be draggable
          const isDisabled = selectionManager?.isDisabled(key) ?? false;

          // If the item being dragged is selected AND selection contains more
          // than one key, include all selected keys in the drag operation.
          // We only materialise the Set of selected keys when the bulk-drag
          // path is actually taken — allocating a Set per item per render was
          // a measurable cost for large collections.
          const isSelected = selectionManager?.isSelected(key) ?? false;
          const selectionSize = selectionManager?.selectionSize ?? 0;
          const useBulkDrag = isSelected && selectionSize > 1;
          const dragKeys: Set<Key> = useBulkDrag
            ? new Set(selectionManager!.rawSelectedKeys)
            : new Set([key]);

          const items = getItems(dragKeys);
          const firstItem = items[0];

          const metadata = {
            key,
            keys: dragKeys,
            ...(getItemMetadata ? getItemMetadata(key) : {}),
          };

          const dragType = firstItem?.type ?? 'collection-item';

          const preview = renderPreview
            ? renderPreview(key, metadata)
            : undefined;

          const { dragProps } = useDragSource({
            type: dragType,
            metadata,
            preview,
            announcedName:
              dragKeys.size > 1
                ? `${dragKeys.size} items`
                : (getItemAnnouncedName?.(key) ?? `Item ${key}`),
            disabled: isDisabled,
          });

          // `dragProps` carries `data-dragging` while the item is being dragged.
          return dragProps;
        },
      }),

      useDroppableItemProps: (key: Key, collectionId: string) => {
        const dragItem = useDndStore((state) => state.dragItem);
        // Use refs instead of state to avoid stale closures in callbacks

        const hoverPositionRef = useRef<DropPosition | null>(null);

        const [hoverPositionState, setHoverPositionState] =
          useState<DropPosition | null>(null);

        const elementRef = useRef<HTMLElement | null>(null);

        // Calculate drop position based on cursor position

        const calculateDropPosition = useCallback(
          (e: PointerEvent | MouseEvent): DropPosition => {
            const element = elementRef.current;
            if (!element) return 'after';

            const rect = element.getBoundingClientRect();
            const midY = rect.top + rect.height / 2;

            // Check if dropping in upper half or lower half
            if (e.clientY < midY) {
              return allowedDropPositions.includes('before')
                ? 'before'
                : 'after';
            }
            return allowedDropPositions.includes('after') ? 'after' : 'before';
          },
          [],
        );

        // Handle drop on this item - use ref to get latest position

        const handleItemDrop = useCallback(
          (metadata?: Record<string, unknown>) => {
            if (!metadata) return;

            const draggedKeys = readDraggedKeys(metadata);
            const draggedKey = isKey(metadata.key) ? metadata.key : undefined;

            if (!draggedKeys && !draggedKey) return;

            const keys = draggedKeys ?? new Set([draggedKey!]);

            // Don't allow dropping on self
            if (keys.has(key)) return;

            // Use ref to get the latest position value (not stale closure)
            const position = hoverPositionRef.current ?? 'after';

            handleDrop({ key, position }, keys);
            hoverPositionRef.current = null;
            setHoverPositionState(null);
          },
          [key],
        );

        const { dropProps, isOver, willAccept } = useDropTarget({
          id: `${collectionId}-item-${key}`,
          accepts: itemTypesRef.current,
          announcedName,
          onDrop: handleItemDrop,
          onDragEnter: () => {
            setDropTarget({ key, position: 'after' });
          },
          onDragLeave: () => {
            hoverPositionRef.current = null;
            setHoverPositionState(null);
            if (dropTarget?.key === key) {
              setDropTarget(null);
            }
          },
        });

        // Track pointer movement to update drop position

        const handlePointerMove = useCallback(
          (e: React.PointerEvent) => {
            if (!isOver || !willAccept) return;

            const position = calculateDropPosition(e.nativeEvent);
            // Update both ref (for callbacks) and state (for rendering)
            hoverPositionRef.current = position;
            setHoverPositionState(position);
            setDropTarget({ key, position });
          },
          [isOver, willAccept, calculateDropPosition, key],
        );

        // Memoize the ref callback to avoid triggering useEffect re-runs in CollectionItem

        const combinedRef = useCallback(
          (el: HTMLElement | null) => {
            elementRef.current = el;
            // Call the original ref from dropProps
            if (typeof dropProps.ref === 'function') {
              dropProps.ref(el);
            }
          },
          [dropProps],
        );

        // Check if this is the dragged item itself
        const isDraggedItem =
          dragItem?.metadata?.key === key ||
          readDraggedKeys(dragItem?.metadata)?.has(key);

        return {
          ...dropProps,
          ref: combinedRef,
          onPointerMove: handlePointerMove,
          isOver: isDraggedItem ? false : isOver,
          willAccept: isDraggedItem ? false : willAccept,
          dropPosition:
            isOver && willAccept && !isDraggedItem ? hoverPositionState : null,
        };
      },

      renderDropIndicator: (target: { key: Key; position: string }) => {
        return (
          <DropIndicator
            key={`${target.key}-${target.position}`}
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the hook's public signature types position as string, but callers pass the DropPosition values the collection itself produces
            target={target as DropTarget}
          />
        );
      },

      getDropTarget: () => dropTarget,
    }),
    [
      isDropZone,
      getItems,
      getItemMetadata,
      getItemAnnouncedName,
      renderPreview,
      handleDrop,
      dropTarget,
      allowedDropPositions,
      acceptTypes,
      acceptsFilter,
      announcedName,
    ],
  );

  return { dragAndDropHooks };
}
