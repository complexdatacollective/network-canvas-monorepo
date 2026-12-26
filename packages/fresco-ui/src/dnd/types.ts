// Core types for drag and drop

/** One thing a drag carries: an entity, such as a person. */
export type DragMetadata = Record<string, unknown>;

/**
 * What a drag carries: its type, which drop targets accept or refuse, and the
 * things being dragged. A drag of one thing and a drag of several selected
 * things have the same shape.
 */
export type DragPayload = {
  type: string;
  /** The things dragged, in the order their source shows them. At least one. */
  items: readonly DragMetadata[];
  /**
   * The drag sources (`useDragSource`'s `id`) whose things the drag carries.
   * Each of them shows as dragged while the drag is in flight. Defaults to
   * the source that started the drag.
   */
  sourceIds?: readonly string[];
  /**
   * The name announced while a keyboard drag carries these things. Defaults
   * to the source's `announcedName`. A source whose drags carry different
   * things at different times names them here, when the drag starts.
   */
  announcedName?: string;
};

/** How a drag is being made. */
export type DragMode = 'pointer' | 'keyboard';

export type DragItem = {
  /** The drag source that started the drag. */
  id: string;
  type: string;
  items: readonly DragMetadata[];
  sourceIds: readonly string[];
  mode: DragMode;
  _sourceZone: string | null;
};

export type DropTarget = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  accepts: string[];
  /**
   * Whether the target takes a thing of an accepted type. A drag is taken
   * only when every thing it carries is.
   */
  acceptsFilter?: (item: DragMetadata) => boolean;
  /**
   * Whether a thing that a pointer drag took out of the target can be put
   * back into it: see `useDropTarget`.
   */
  acceptsReturns?: boolean;
  announcedName?: string;
};

export type UseDropTargetReturn = {
  dropProps: {
    'ref': (element: HTMLElement | null) => void;
    'aria-label'?: string;
    'data-zone-id'?: string;
    'style'?: React.CSSProperties;
    'tabIndex'?: number;
  };
  isOver: boolean;
  willAccept: boolean;
  isDragging: boolean;
};

/**
 * What a drop handler returns: whether it took the drop. `false`, or a promise
 * that resolves to `false`, says it refused it (the change the drop would make
 * was not made); anything else, or a promise of anything else, says it took
 * it, at the moment the promise resolves.
 */
export type DropOutcome =
  // oxlint-disable-next-line typescript/no-invalid-void-type -- a handler that returns nothing takes every drop
  boolean | void | Promise<boolean | void>;

/** Carries out a drop of everything the drag carries. */
export type DropCallback = (items: readonly DragMetadata[]) => DropOutcome;

/**
 * What a drop on a target means, for an enclosing `DragFeedbackListener`: a
 * name its owner gives meaning to, or a function that names it for each drop
 * from the things dropped, for a target whose drops mean different things
 * depending on what is dropped. Undefined declares none.
 */
export type DropFeedback =
  | string
  | ((items: readonly DragMetadata[]) => string | undefined);

export type DropTargetState = DropTarget & {
  canDrop: boolean;
  isOver: boolean;
};

export type HitDetector = (
  x: number,
  y: number,
  dropTargets: Map<string, DropTargetState>,
) => string | null;
