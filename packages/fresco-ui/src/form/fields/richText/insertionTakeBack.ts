import { type Command, type Editor } from '@tiptap/core';
import { closeHistory, undoDepth, undoNoScroll } from '@tiptap/pm/history';
import { type Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  type EditorState,
  type Selection,
  type Transaction,
} from '@tiptap/pm/state';
import { type EditorView } from '@tiptap/pm/view';

import { shownSelection } from './shownSelection';

/**
 * `insert`, a command that puts in an element that can be taken back
 * (`takeBackInsertion`), as a step of its own in the undo history: Undo
 * takes back the element and nothing typed before it, however soon it
 * followed.
 */
export const asOwnUndoStep =
  (insert: Command): Command =>
  (props) => {
    if (!insert(props)) return false;
    if (props.dispatch !== undefined) closeHistory(props.tr);
    return true;
  };

/** The last element put in an editor, and the editor as it was before. */
type Insertion = Readonly<{
  /** The document before it was put in. */
  before: ProseMirrorNode;
  /**
   * Whether it went in as a step of its own in the undo history, not merged
   * with the change made just before it.
   */
  ownStep: boolean;
  /** The document just after it was put in. */
  after: ProseMirrorNode;
  /** Where it went, and what it was as it went in. */
  position: number;
  node: ProseMirrorNode;
}>;

const lastInsertions = new WeakMap<Editor, Insertion>();

/**
 * Notes that the element at `position` has just been put in `editor`, which
 * was `before`, so that it can be taken back (`takeBackInsertion`). It can be
 * only where it went in as a step of its own in the editor's undo history
 * (`asOwnUndoStep`). An editor that keeps no history of its own (a
 * version's, whose edits are the field's) takes none back: an element put
 * in there is removed as an ordinary change.
 */
export const recordInsertion = (
  editor: Editor,
  before: EditorState,
  position: number,
) => {
  const node = editor.state.doc.nodeAt(position);
  if (node === null) {
    lastInsertions.delete(editor);
    return;
  }
  lastInsertions.set(editor, {
    before: before.doc,
    // A step of its own adds one to the history, or drops the oldest steps
    // where the history is full; a merged one leaves the count as it was.
    ownStep: undoDepth(editor.state) !== undoDepth(before),
    after: editor.state.doc,
    position,
    node,
  });
};

/**
 * How many steps Undo must take to take the element at `position` back out
 * of `state` as if it had never been put in, or null when that cannot be
 * done: when it is not the last element put in, or when anything outside it
 * has changed since. Only the element itself may have changed (its
 * settings, say), and Undo takes those changes back with it.
 */
const undoStepsToTakeBack = (
  state: EditorState,
  insertion: Insertion,
  position: number,
): number | null => {
  const node = state.doc.nodeAt(position);
  if (node === null || position !== insertion.position) return null;
  const outsideUnchanged = state.tr
    .replaceWith(position, position + node.nodeSize, insertion.node)
    .doc.eq(insertion.after);
  if (!outsideUnchanged) return null;
  if (!insertion.ownStep) return null;
  // The steps taken since it went in, found by trying them one at a time
  // until they bring back exactly the document from before. They are not
  // counted from the history's depth, which drops its oldest steps when it
  // is full. Every step taken since it went in leaves it in the text, so the
  // first that brings back the document from before is the one that put it
  // in.
  let trial = state;
  for (let steps = 1; steps <= undoDepth(state); steps += 1) {
    const undone = undoNoScroll(trial, (tr) => {
      trial = trial.apply(tr);
    });
    if (!undone) return null;
    if (trial.doc.eq(insertion.before)) return steps;
  }
  return null;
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
 * Changes each time an element is taken out of an editor's text, whether it
 * is taken back as if it had never been put in (`takeBackInsertion`) or
 * removed as an ordinary change (`dispatchRemoval`). A control can then tell whether the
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
 * dispatched here or taken back by `takeBackInsertion`, which places the
 * selection in the same way, and each one moves the editor's `removalMark`.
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
 * been put in, by Undo (see `undoStepsToTakeBack`): the document and the
 * selection return to what they were before it went in, and Undo does not
 * bring it back, though Redo can, as after any Undo. The keyboard goes back
 * into the text, unless `focus` is false (`dispatchRemoval`). Gives back
 * whether it could; when it could not, nothing has changed.
 */
export const takeBackInsertion = (
  editor: Editor,
  position: number,
  { focus = true }: RemovalFocus = {},
) => {
  const insertion = lastInsertions.get(editor);
  lastInsertions.delete(editor);
  if (insertion === undefined) return false;
  const steps = undoStepsToTakeBack(editor.state, insertion, position);
  if (steps === null) return false;
  removalMarks.set(editor, {});
  const { view } = editor;
  // Read before the first step changes the text (`keptSelection`); null
  // where the keyboard goes back into the text, or has gone out of it.
  let kept = focus ? null : shownSelection(view);
  for (let left = steps; left > 0; left -= 1) {
    const undone: Transaction[] = [];
    undoNoScroll(view.state, (tr) => undone.push(tr));
    const [tr] = undone;
    if (tr === undefined) break;
    if (kept !== null) tr.setSelection(kept.map(tr.doc, tr.mapping));
    else if (focus && left === 1) tr.scrollIntoView();
    view.dispatch(tr);
    if (kept !== null) kept = view.state.selection;
  }
  if (focus) view.focus();
  return true;
};
