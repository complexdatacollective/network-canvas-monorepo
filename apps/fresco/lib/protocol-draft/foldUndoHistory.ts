import { isEqual } from 'es-toolkit';

import type { DraftOperation } from '~/lib/protocol-draft/types';

type HistoryEvent = Readonly<{ sequence: bigint; operation: DraftOperation }>;

const replacing = new Set<DraftOperation>(['open', 'replace', 'discard']);

/**
 * The events that can be undone and redone, the next one last. Both lists name
 * the event that made the change, never the event that undid or redid it.
 */
export function foldUndoHistory(events: readonly HistoryEvent[]): {
  undo: bigint[];
  redo: bigint[];
} {
  let undo: bigint[] = [];
  let redo: bigint[] = [];
  for (const { sequence, operation } of events) {
    switch (operation) {
      case 'undo':
        redo.push(...undo.splice(-1));
        break;
      case 'redo':
        undo.push(...redo.splice(-1));
        break;
      case 'publish':
        break;
      case 'open':
      case 'replace':
      case 'discard':
        undo = [];
        redo = [];
        break;
      case 'submit':
      case 'create':
      case 'delete':
      case 'deleteVariable':
      case 'deleteEntityType':
      case 'setEdgeTypeDirection':
      case 'apply':
        undo.push(sequence);
        redo = [];
    }
  }
  return { undo, redo };
}

/**
 * Whether undo and redo have led back to the content that the draft had at
 * `sequence`: the same changes are in effect as then.
 */
export const isBackAt = (
  events: readonly HistoryEvent[],
  sequence: bigint,
): boolean =>
  !events.some(
    (event) => event.sequence > sequence && replacing.has(event.operation),
  ) &&
  isEqual(
    foldUndoHistory(events).undo,
    foldUndoHistory(events.filter((event) => event.sequence <= sequence)).undo,
  );
