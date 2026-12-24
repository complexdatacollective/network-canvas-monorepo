import type { DraftOperation } from '~/lib/protocol-draft/types';

/**
 * The events that can be undone and redone, the next one last. Both lists name
 * the event that made the change, never the event that undid or redid it.
 */
export function foldUndoHistory(
  events: readonly Readonly<{ sequence: bigint; operation: DraftOperation }>[],
): { undo: bigint[]; redo: bigint[] } {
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
