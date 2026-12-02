import { type Editor } from '@tiptap/core';
import { type Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  type EditorState,
  type Plugin,
  Selection,
  type Transaction,
} from '@tiptap/pm/state';

/**
 * The editor's undo history. prosemirror-history keys its plugin "history$"
 * and does not export the key; tiptap's own `unregisterPlugin('history')`
 * finds it by the same name. An editor that keeps no history of its own (a
 * version's, whose edits are the field's) has none.
 */
const historyPluginOf = (state: EditorState): Plugin | undefined =>
  state.plugins.find(
    (plugin) =>
      'key' in plugin &&
      typeof plugin.key === 'string' &&
      plugin.key.startsWith('history$'),
  );

/** The last element put in an editor, and the editor as it was before. */
type Insertion = Readonly<{
  history: Plugin;
  /** The document, the selection and the history before it was put in. */
  before: Readonly<{
    doc: ProseMirrorNode;
    selection: Selection;
    historyState: unknown;
  }>;
  /** The document just after it was put in. */
  after: ProseMirrorNode;
  /** Where it went, and what it was as it went in. */
  position: number;
  node: ProseMirrorNode;
}>;

const lastInsertions = new WeakMap<Editor, Insertion>();

/**
 * Notes that the element at `position` has just been put in `editor`, which
 * was `before`, so that it can be taken back (`takeBackInsertion`).
 */
export const recordInsertion = (
  editor: Editor,
  before: EditorState,
  position: number,
) => {
  const history = historyPluginOf(before);
  const node = editor.state.doc.nodeAt(position);
  if (history === undefined || node === null) {
    lastInsertions.delete(editor);
    return;
  }
  lastInsertions.set(editor, {
    history,
    before: {
      doc: before.doc,
      selection: before.selection,
      historyState: history.getState(before),
    },
    after: editor.state.doc,
    position,
    node,
  });
};

/**
 * The transaction that takes the element at `position` back out of `editor`
 * as if it had never been put in, or null when that cannot be done: when it
 * is not the last element put in, or when anything outside it has changed
 * since. Only the element itself may have changed (its settings, say), and
 * those changes go with it. The document, the selection and the undo
 * history return to what they were before it was put in, so Undo does not
 * bring it back and Redo has nothing to redo.
 */
const takeBackTransaction = (
  editor: Editor,
  position: number,
): Transaction | null => {
  const insertion = lastInsertions.get(editor);
  const { state } = editor;
  const node = state.doc.nodeAt(position);
  if (
    insertion === undefined ||
    node === null ||
    position !== insertion.position ||
    historyPluginOf(state) !== insertion.history
  ) {
    return null;
  }
  const outsideUnchanged = state.tr
    .replaceWith(position, position + node.nodeSize, insertion.node)
    .doc.eq(insertion.after);
  if (!outsideUnchanged) return null;
  const { before } = insertion;
  const tr = state.tr;
  // Only the part of the document that differs is replaced.
  const start = state.doc.content.findDiffStart(before.doc.content);
  if (start !== null) {
    const ends = state.doc.content.findDiffEnd(before.doc.content);
    if (ends === null) return null;
    let { a: endNow, b: endBefore } = ends;
    const overlap = start - Math.min(endNow, endBefore);
    if (overlap > 0) {
      endNow += overlap;
      endBefore += overlap;
    }
    tr.replace(start, endNow, before.doc.slice(start, endBefore));
  }
  if (!tr.doc.eq(before.doc)) return null;
  tr.setSelection(Selection.fromJSON(tr.doc, before.selection.toJSON()));
  // The history as it was, in place of one that records this change.
  tr.setMeta(insertion.history, {
    redo: false,
    historyState: before.historyState,
  });
  return tr;
};

/**
 * Takes the element at `position` back out of `editor`, as if it had never
 * been put in (see `takeBackTransaction`), with the keyboard back in the
 * text unless `focus` is false. Gives back whether it could; when it could
 * not, nothing has changed.
 */
export const takeBackInsertion = (
  editor: Editor,
  position: number,
  { focus = true }: Readonly<{ focus?: boolean }> = {},
) => {
  const tr = takeBackTransaction(editor, position);
  lastInsertions.delete(editor);
  if (tr === null) return false;
  editor.view.dispatch(tr.scrollIntoView());
  // Unless the keyboard has gone somewhere else, which it is left in.
  if (focus) editor.view.focus();
  return true;
};
