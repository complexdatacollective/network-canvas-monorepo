import { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { StarterKit } from '@tiptap/starter-kit';
import { afterEach, describe, expect, it } from 'vitest';

import {
  asOwnUndoStep,
  dispatchRemoval,
  elementRemovedSince,
  recordInsertion,
  removalMark,
  takeBackInsertion,
} from '../richText/insertionTakeBack';

const editors: Editor[] = [];

afterEach(() => {
  for (const editor of editors.splice(0)) {
    const { element } = editor.options;
    editor.destroy();
    if (element instanceof Element) element.remove();
  }
});

const editorWith = (html: string) => {
  const element = document.createElement('div');
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: [StarterKit],
    content: html,
  });
  editors.push(editor);
  return editor;
};

// The toolbar's Undo and Redo read the mark as a press begins, and do
// nothing more where the press removed an element as it closed that
// element's list or settings. Every such removal is dispatched through
// `dispatchRemoval`, whether it takes the element back as if it had never
// been put in or removes it as an ordinary change.
describe('the removal mark', () => {
  it('moves when an element is removed as an ordinary change', () => {
    const editor = editorWith('<p>First</p><p>Second</p>');
    const mark = removalMark(editor);
    const second = editor.state.doc.child(0).nodeSize;
    const tr = editor.state.tr.delete(
      second,
      second + editor.state.doc.child(1).nodeSize,
    );

    dispatchRemoval(editor, tr, TextSelection.create(tr.doc, 1), {
      focus: false,
    });

    expect(editor.getText()).toBe('First');
    expect(elementRemovedSince(editor, mark)).toBe(true);
  });

  it('moves when an element is taken back as if it had never been put in', () => {
    const editor = editorWith('<p>First</p>');
    const before = editor.state;
    const at = before.doc.child(0).nodeSize;
    editor.commands.command(
      asOwnUndoStep(({ tr }) => {
        const { schema } = editor;
        const paragraph = schema.nodes.paragraph?.create(
          null,
          schema.text('Second'),
        );
        if (paragraph === undefined) return false;
        tr.insert(at, paragraph);
        return true;
      }),
    );
    recordInsertion(editor, before, at);
    const mark = removalMark(editor);

    expect(takeBackInsertion(editor, at, { focus: false })).toBe(true);

    expect(editor.getText()).toBe('First');
    expect(elementRemovedSince(editor, mark)).toBe(true);
  });

  it('stays where it was for a change that removes nothing', () => {
    const editor = editorWith('<p>First</p>');
    const mark = removalMark(editor);

    editor.view.dispatch(editor.state.tr.insertText(' words', 6));

    expect(editor.getText()).toBe('First words');
    expect(elementRemovedSince(editor, mark)).toBe(false);
  });
});

// Where an element is removed because the keyboard has gone somewhere else,
// the selection that the page shows stays, moved past the removal.
describe('the selection kept as the keyboard goes elsewhere', () => {
  // Removes the last paragraph, as the element whose list has closed.
  const removeLast = (editor: Editor) => {
    const { doc } = editor.state;
    const last = doc.lastChild;
    if (last === null) throw new Error('An empty document');
    const tr = editor.state.tr.delete(
      doc.content.size - last.nodeSize,
      doc.content.size,
    );
    dispatchRemoval(editor, tr, TextSelection.create(tr.doc, 1), {
      focus: false,
    });
  };

  it('keeps an element that a press selected, not its text', () => {
    const editor = editorWith(
      '<blockquote><p>Quoted words</p></blockquote><p>Last</p>',
    );
    editor.view.focus();
    editor.view.dispatch(
      editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
    );

    removeLast(editor);

    expect(editor.state.doc.textContent).toBe('Quoted words');
    const { selection } = editor.state;
    expect(selection).toBeInstanceOf(NodeSelection);
    expect(selection.from).toBe(0);
  });

  it('keeps a caret that the page shows before the editor reads it', () => {
    const editor = editorWith('<p>First words</p><p>Last</p>');
    editor.view.focus();
    editor.view.dispatch(
      editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1)),
    );
    const text = editor.view.dom.querySelector('p')?.firstChild;
    if (!text) throw new Error('No text in the first paragraph');
    document.getSelection()?.collapse(text, 5);

    removeLast(editor);

    const { selection } = editor.state;
    expect(selection).toBeInstanceOf(TextSelection);
    expect(selection.from).toBe(6);
    expect(selection.empty).toBe(true);
  });
});
