import { type Selection, TextSelection } from '@tiptap/pm/state';
import { type EditorView } from '@tiptap/pm/view';

/**
 * The selection that `view` shows now, while it has the keyboard: where a
 * press in its text has just put the caret, or what the page selected a
 * moment ago. The browser changes the page's selection before the editor
 * reads it, so it is read from the page. Where the page still shows the
 * editor's own selection, that selection is the one shown: the page can draw
 * a selected element (a field, a conditional section, a value) only as a range round
 * it, which read back as text would select the element's text in its place.
 * Null while the keyboard is somewhere else.
 */
export const shownSelection = (view: EditorView): Selection | null => {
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
