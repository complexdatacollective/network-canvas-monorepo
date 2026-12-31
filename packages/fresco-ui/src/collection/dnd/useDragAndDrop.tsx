'use client';

import { useMemo, useRef } from 'react';

import type { DragMetadata } from '../../dnd/types';
import { useDragSource } from '../../dnd/useDragSource';
import { useDropTarget } from '../../dnd/useDropTarget';
import {
  useCollectionId,
  useCollectionStoreApi,
  useOptionalSelectionManager,
} from '../contexts';
import type { Key } from '../types';
import type {
  DragAndDropHooks,
  DragAndDropOptions,
  DroppableCollectionResult,
} from './types';

const defaultAnnouncedName = (keys: readonly Key[]) =>
  keys.length === 1 ? `Item ${keys[0]}` : `${keys.length} items`;

/**
 * Creates drag and drop hooks for a Collection component.
 * Returns hooks that can be injected via the dragAndDropHooks prop.
 *
 * The items are drag sources only when `drag` is given, and the collection is
 * a drop target only when `drop` is given. Dragging a selected item while
 * others are selected drags all of them.
 *
 * @example
 * ```tsx
 * const { dragAndDropHooks } = useDragAndDrop({
 *   drag: { type: 'person', getItem: (key) => peopleById.get(key) },
 *   drop: { accepts: ['person'], onDrop: (items) => addPeople(items) },
 * });
 *
 * <Collection
 *   items={items}
 *   dragAndDropHooks={dragAndDropHooks}
 *   // ... other props
 * />
 * ```
 */
export function useDragAndDrop(options: DragAndDropOptions): {
  dragAndDropHooks: DragAndDropHooks;
} {
  // The hooks below read the options as each item and the container render,
  // so they stay the same functions for as long as the collection has the
  // same capabilities. Updated while rendering, before the collection's
  // items render with them.
  const optionsRef = useRef(options);
  // oxlint-disable-next-line react/refs -- the hooks below must read this render's options, and they stay the same functions only by reading them from a ref
  optionsRef.current = options;

  // Hooks are only handed to the collection for what it can do, so a change
  // of capability gives it new hooks and the collection remounts its content
  // (see `dragAndDropHooksInUse`).
  const isDraggable = options.drag !== undefined;
  const isDropZone = options.drop !== undefined;

  const dragAndDropHooks = useMemo<DragAndDropHooks>(
    () => ({
      ...(isDropZone && {
        useDroppableCollectionState: (
          collectionId: string,
        ): DroppableCollectionResult => {
          const drop = optionsRef.current.drop;
          // oxlint-disable-next-line react/hooks -- the enclosing function is itself a hook, which Collection calls as it renders
          const { dropProps, isOver, willAccept, isDragging } = useDropTarget({
            id: `${collectionId}-container`,
            accepts: drop?.accepts ?? [],
            acceptsFilter: drop?.acceptsFilter,
            announcedName: drop?.announcedName,
            dropFeedback: drop?.dropFeedback,
            onDrop: (items) => optionsRef.current.drop?.onDrop(items) ?? false,
          });

          return {
            state: { isOver, willAccept, isDragging },
            dropProps,
          };
        },
      }),

      ...(isDraggable && {
        useDraggableItemProps: (key: Key) => {
          // oxlint-disable-next-line react/hooks -- the enclosing function is itself a hook, which CollectionItem calls as it renders
          const selectionManager = useOptionalSelectionManager();
          // oxlint-disable-next-line react/hooks -- as above
          const collectionStore = useCollectionStoreApi();
          // oxlint-disable-next-line react/hooks -- as above
          const collectionId = useCollectionId() ?? 'collection';
          const drag = optionsRef.current.drag;

          // Disabled items cannot be dragged.
          const isDisabled = selectionManager?.isDisabled(key) ?? false;

          // A selected item dragged while others are selected carries all of
          // them, in the collection's order. Read when the drag starts: an
          // item renders again only when its own state changes, not when
          // another item is selected.
          const draggedKeys = (): Key[] => {
            if (
              !selectionManager?.isSelected(key) ||
              selectionManager.selectionSize <= 1
            ) {
              return [key];
            }
            const selected = selectionManager.rawSelectedKeys;
            return collectionStore
              .getState()
              .orderedKeys.filter(
                (candidate) =>
                  selected.has(candidate) &&
                  !selectionManager.isDisabled(candidate),
              );
          };
          const nameOf = (keys: readonly Key[]) =>
            optionsRef.current.drag?.getAnnouncedName?.(keys) ??
            defaultAnnouncedName(keys);

          // Only a collection with its own preview looks the item up here.
          const pressedItem = drag?.renderPreview
            ? drag.getItem(key)
            : undefined;

          // oxlint-disable-next-line react/hooks -- as above
          const { dragProps } = useDragSource({
            id: itemSourceId(collectionId, key),
            payload: () => {
              const keys = draggedKeys();
              const current = optionsRef.current.drag;
              const carried = keys.flatMap((dragged) => {
                const item = current?.getItem(dragged);
                return item ? [{ key: dragged, item }] : [];
              });
              return {
                type: current?.type ?? '',
                items: carried.map(({ item }): DragMetadata => item),
                sourceIds: carried.map(({ key: dragged }) =>
                  itemSourceId(collectionId, dragged),
                ),
                announcedName: nameOf(
                  carried.map(({ key: dragged }) => dragged),
                ),
              };
            },
            announcedName: nameOf([key]),
            preview:
              drag?.renderPreview && pressedItem
                ? drag.renderPreview(key, pressedItem)
                : undefined,
            disabled: isDisabled,
          });

          // `dragProps` carries `data-dragging` while the item is dragged.
          return dragProps;
        },
      }),
    }),
    [isDraggable, isDropZone],
  );

  return { dragAndDropHooks };
}

/** The id of an item's drag source, by which a drag of several marks each. */
const itemSourceId = (collectionId: string, key: Key) =>
  `${collectionId}-item-${key}`;
