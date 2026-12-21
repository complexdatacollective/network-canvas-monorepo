import type { Editor } from '@tiptap/core';
import { NodeSelection, type Transaction } from '@tiptap/pm/state';

/**
 * Makes `change` to the node at `position` in `tr`, and keeps the node
 * selected if it was selected before.
 *
 * ProseMirror maps a node selection through a step that rewrites the node
 * (`setNodeMarkup`, or a replacement of the whole node) as if the node had
 * been deleted, and puts the selection at the nearest place it can: in the
 * first line of text inside the node, or beside an inline node. The node
 * would lose its selection whenever one of its attributes changed, as a
 * field does when its attribute is chosen in its settings. Every change
 * that rewrites a node in place goes through here.
 */
export const keepingNodeSelected = (
  tr: Transaction,
  position: number,
  change: (tr: Transaction) => void,
): Transaction => {
  const wasSelected =
    tr.selection instanceof NodeSelection && tr.selection.from === position;
  change(tr);
  if (wasSelected && tr.doc.nodeAt(position) !== null) {
    tr.setSelection(NodeSelection.create(tr.doc, position));
  }
  return tr;
};

/**
 * Changes attributes of the node at `position` (`changes` over the ones it
 * has), keeping it selected if it was (`keepingNodeSelected`). Node views use
 * this in place of TipTap's `updateAttributes`, which does not keep it
 * selected.
 */
export const updateNodeAttributes = (
  editor: Editor,
  position: number | undefined,
  changes: Readonly<Record<string, unknown>>,
) => {
  if (position === undefined) return;
  const node = editor.state.doc.nodeAt(position);
  if (node === null) return;
  editor.view.dispatch(
    keepingNodeSelected(editor.state.tr, position, (tr) =>
      tr.setNodeMarkup(position, undefined, { ...node.attrs, ...changes }),
    ),
  );
};
