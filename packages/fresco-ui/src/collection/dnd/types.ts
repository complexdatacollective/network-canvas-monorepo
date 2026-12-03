import type React from 'react';

import type { DragMetadata, DropCallback, DropFeedback } from '../../dnd/types';

/**
 * Unique identifier for items in a collection.
 * Duplicated here to avoid circular dependency with ../types.ts
 */
type Key = string | number;

/**
 * Drop state for collection container styling.
 */
export type DroppableCollectionState = {
  /** Whether a drag item is currently over the collection container */
  isOver: boolean;
  /** Whether the current drag item would be accepted by this collection */
  willAccept: boolean;
  /** Whether any drag is in progress */
  isDragging: boolean;
};

/**
 * Full result from useDroppableCollectionState including props for the container.
 */
export type DroppableCollectionResult = {
  /** State values for styling */
  state: DroppableCollectionState;
  /** Props to spread onto the container element */
  dropProps: Record<string, unknown>;
};

/**
 * Props returned by useDraggableItemProps hook. The item element's gesture
 * recognizer is joined through `ref`, so the props carry no pointer handler.
 * Use the data-dragging attribute for styling a dragged item.
 */
type DraggableItemProps = {
  'ref': (el: HTMLElement | null) => void;
  'onKeyDown': (e: React.KeyboardEvent) => void;
  'role'?: string;
  'tabIndex'?: number;
  'aria-label'?: string;
  'style'?: React.CSSProperties;
  'data-dragging'?: true;
  'data-holding'?: true;
};

/**
 * Hooks injected into Collection to enable drag and drop.
 * This pattern keeps DnD logic external and optional.
 */
export type DragAndDropHooks = {
  /** Hook called for each item to get draggable props */
  useDraggableItemProps?: (key: Key) => DraggableItemProps;
  /** Hook called to get droppable state and props for the collection container */
  useDroppableCollectionState?: (
    collectionId: string,
  ) => DroppableCollectionResult;
};

/** What makes a collection's items drag sources. */
type CollectionDragOptions = {
  /** The drag type of the items. */
  type: string;
  /**
   * The thing a drag carries for an item. A drag of a selected item while
   * others are selected carries every selected item, in the collection's
   * order. An item it returns nothing for is left out.
   */
  getItem: (key: Key) => DragMetadata | undefined;
  /**
   * The name announced while the items with these keys are dragged from the
   * keyboard, such as the label an item shows. Without it, or when it returns
   * `undefined`, one item is announced as `Item <key>` and several as
   * `<n> items`.
   */
  getAnnouncedName?: (keys: readonly Key[]) => string | undefined;
  /**
   * The preview of a dragged item, called with the pressed item's key and
   * what the drag carries for it. Without it the preview is a copy of the
   * item. A drag of several items shows it on a stack, with their number.
   */
  renderPreview?: (key: Key, item: DragMetadata) => React.ReactNode;
};

/** What makes the collection a drop target. */
type CollectionDropOptions = {
  /** The drag types that the collection takes. */
  accepts: string[];
  /**
   * Carries out a drop, with everything the drag carries, and says whether it
   * took the drop, as a drop target's `onDrop` does.
   */
  onDrop: DropCallback;
  /**
   * Whether the collection takes a thing of an accepted type. A drag is taken
   * only when every thing it carries is.
   */
  acceptsFilter?: (item: DragMetadata) => boolean;
  /**
   * Name of the collection as a drop target. It is announced while things
   * are dragged from the keyboard, and becomes the accessible name of the
   * drop zone.
   */
  announcedName?: string;
  /**
   * What a drop on the collection means, for an enclosing
   * `DragFeedbackListener` (see `DropFeedback`).
   */
  dropFeedback?: DropFeedback;
};

/**
 * Configuration for drag and drop in a collection. Each capability exists
 * exactly when its option is given: `drag` makes the items drag sources, and
 * `drop` makes the collection a drop target.
 */
export type DragAndDropOptions = {
  drag?: CollectionDragOptions;
  drop?: CollectionDropOptions;
};
