import type {
  DragMetadata,
  DropFeedback,
  DropOutcome,
} from '@codaco/fresco-ui/dnd/types';
import type { NcNode } from '@codaco/shared-consts';

import type { DropSound } from '../sounds/InteractionSounds';

/** What makes the people that a component shows drag sources. */
export type DragSourceProp = {
  /** The drag type of the people, which drop targets accept or refuse. */
  type: string;
};

/** What makes a component a drop target for people. */
export type DropTargetProp = {
  /** The drag types that it takes. */
  accepts: string[];
  /**
   * Its name as a drop target, announced while a person is dragged from the
   * keyboard.
   */
  announcedName: string;
  /**
   * Carries out a drop of everyone the drag carries, and says whether it took
   * the drop (see `DropOutcome`).
   */
  onDrop: (nodes: readonly NcNode[]) => DropOutcome;
  /**
   * Whether it takes a person of an accepted type. A drag is taken only when
   * every person it carries is.
   */
  acceptsFilter?: (node: NcNode) => boolean;
  /**
   * The sound of a drop, by what `onDrop` does with the people (see
   * `DropSound`), or a function that chooses it for each drop from the people
   * dropped, for a target whose drops do different things for different
   * people.
   */
  dropSound?: DropSound | ((nodes: readonly NcNode[]) => DropSound);
};

/** A person carried by a drag: every drag source in an interview carries nodes. */
export const readDraggedNode = (item: DragMetadata): NcNode =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- every drag source in an interview carries nodes; fresco-ui types what a drag carries as records
  item as NcNode;

/** Everyone a drag carries, in the order of their source. */
export const readDraggedNodes = (
  items: readonly DragMetadata[],
): readonly NcNode[] => items.map(readDraggedNode);

/** The options of a fresco-ui drop target that takes people. */
export const toDropTargetOptions = ({
  accepts,
  announcedName,
  onDrop,
  acceptsFilter,
  dropSound,
}: DropTargetProp) => ({
  accepts,
  announcedName,
  onDrop: (items: readonly DragMetadata[]) => onDrop(readDraggedNodes(items)),
  acceptsFilter: acceptsFilter
    ? (item: DragMetadata) => acceptsFilter(readDraggedNode(item))
    : undefined,
  dropFeedback: (typeof dropSound === 'function'
    ? (items: readonly DragMetadata[]) => dropSound(readDraggedNodes(items))
    : dropSound) satisfies DropFeedback | undefined,
});
