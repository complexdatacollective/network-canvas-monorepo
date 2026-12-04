import { type Editor } from '@tiptap/core';
import { type Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  type EditorState,
  type Plugin,
  Selection,
  TextSelection,
  type Transaction,
} from '@tiptap/pm/state';
import { type EditorView } from '@tiptap/pm/view';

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
 * those changes go with it. The document and the undo history return to
 * what they were before it was put in, so Undo does not bring it back and
 * Redo has nothing to redo; `selection` is the selection from then.
 */
const takeBackTransaction = (
  editor: Editor,
  position: number,
): Readonly<{ tr: Transaction; selection: Selection }> | null => {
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
  // The history as it was, in place of one that records this change.
  tr.setMeta(insertion.history, {
    redo: false,
    historyState: before.historyState,
  });
  return {
    tr,
    selection: Selection.fromJSON(tr.doc, before.selection.toJSON()),
  };
};

/**
 * Where the keyboard goes as an element is taken out of the text: back into
 * the text, unless `focus` is false. It is false where the element is taken
 * out because the keyboard has gone to something else on the page (the
 * researcher pressed another control, or moved focus to it), which the
 * keyboard is left in.
 */
export type RemovalFocus = Readonly<{ focus?: boolean }>;

/**
 * The selection that `view` shows now, while it has the keyboard: where a
 * press in its text has just put the caret. The browser draws that caret as
 * the press goes down, before the editor reads it, so it is read from the
 * page. Where the page still shows the editor's own selection, that
 * selection is the one shown: the page can draw a selected element (a
 * field, a logic block, a value) only as a range round it, which read back
 * as text would select the element's text in its place. Null while the
 * keyboard is somewhere else.
 */
const shownSelection = (view: EditorView): Selection | null => {
  if (!view.hasFocus()) return null;
  const { state } = view;
  const shown = view.dom.ownerDocument.getSelection();
  const anchor = shown?.anchorNode;
  const head = shown?.focusNode;
  if (
    shown === null ||
    shown === undefined ||
    anchor === null ||
    anchor === undefined ||
    head === null ||
    head === undefined ||
    !view.dom.contains(anchor) ||
    !view.dom.contains(head)
  ) {
    return state.selection;
  }
  try {
    const anchorPosition = view.posAtDOM(anchor, shown.anchorOffset);
    const headPosition = view.posAtDOM(head, shown.focusOffset);
    const { selection } = state;
    if (
      Math.min(anchorPosition, headPosition) === selection.from &&
      Math.max(anchorPosition, headPosition) === selection.to
    ) {
      return selection;
    }
    return TextSelection.between(
      state.doc.resolve(anchorPosition),
      state.doc.resolve(headPosition),
    );
  } catch {
    // A point the editor has no position for.
    return state.selection;
  }
};

/**
 * The selection that a change (`tr`) made as the keyboard leaves something
 * in `view`'s text for somewhere else keeps: where a press in the text has
 * just put the caret, moved past the change. Null when the keyboard has
 * gone out of the text, where the change may place the selection itself.
 */
export const keptSelection = (
  view: EditorView,
  tr: Transaction,
): Selection | null => {
  const shown = shownSelection(view);
  return shown === null ? null : shown.map(tr.doc, tr.mapping);
};

/**
 * Changes each time an element is taken out of an editor's text
 * (`dispatchRemoval`), whether it is taken back as if it had never been put
 * in or removed as an ordinary change. A control can then tell whether the
 * press that acts on it removed one as it began (`elementRemovedSince`):
 * the press closed the list or settings of an element that is removed when
 * they close.
 */
const removalMarks = new WeakMap<Editor, object>();

/** What `elementRemovedSince` compares with, read as a press begins. */
export const removalMark = (editor: Editor): object | undefined =>
  removalMarks.get(editor);

/**
 * Whether an element has been taken out of `editor`'s text since `mark` was
 * read (`removalMark`).
 */
export const elementRemovedSince = (
  editor: Editor,
  mark: object | undefined,
): boolean => removalMarks.get(editor) !== mark;

/**
 * Dispatches `tr`, which takes an element out of `editor`'s text, with the
 * selection where `RemovalFocus` puts it. When the keyboard is to go back
 * into the text, the selection is `placed` (in `tr`'s document), the page
 * scrolls to it and the text takes the keyboard. When the keyboard has gone
 * somewhere else, nothing the researcher did there is undone: the selection
 * that a press in the text put there stays (moved past the change), and the
 * page does not scroll. Every removal that a `RemovalFocus` governs is
 * dispatched here, and each one moves the editor's `removalMark`.
 */
export const dispatchRemoval = (
  editor: Editor,
  tr: Transaction,
  placed: Selection,
  { focus = true }: RemovalFocus = {},
) => {
  removalMarks.set(editor, {});
  if (focus) {
    editor.view.dispatch(tr.setSelection(placed).scrollIntoView());
    editor.view.focus();
    return;
  }
  editor.view.dispatch(
    tr.setSelection(keptSelection(editor.view, tr) ?? placed),
  );
};

/**
 * Takes the element at `position` back out of `editor`, as if it had never
 * been put in (see `takeBackTransaction`). The selection goes back to where
 * it was, with the keyboard, unless `focus` is false (`dispatchRemoval`).
 * Gives back whether it could; when it could not, nothing has changed.
 */
export const takeBackInsertion = (
  editor: Editor,
  position: number,
  focus: RemovalFocus = {},
) => {
  const taken = takeBackTransaction(editor, position);
  lastInsertions.delete(editor);
  if (taken === null) return false;
  dispatchRemoval(editor, taken.tr, taken.selection, focus);
  return true;
};
