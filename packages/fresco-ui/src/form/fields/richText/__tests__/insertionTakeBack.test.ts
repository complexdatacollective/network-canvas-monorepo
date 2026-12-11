import { Editor } from '@tiptap/core';
import { redoDepth, undoDepth } from '@tiptap/pm/history';
import { StarterKit } from '@tiptap/starter-kit';
import { afterEach, describe, expect, it } from 'vitest';

import { recordInsertion, takeBackInsertion } from '../insertionTakeBack';

const editors: Editor[] = [];

afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
});

// Edits further apart than the history's grouping delay are undone one at a
// time.
const separately = { time: 0 };
const nextTime = () => {
  separately.time += 1000;
  return separately.time;
};

const editorWith = (html: string) => {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [StarterKit],
    content: html,
  });
  editors.push(editor);
  return editor;
};

const type = (editor: Editor, at: number, text: string) => {
  const tr = editor.state.tr.insertText(text, at);
  tr.time = nextTime();
  editor.view.dispatch(tr);
};

// Puts a paragraph in after the first one, as an insertion to take back.
const putIn = (editor: Editor, text: string) => {
  const before = editor.state;
  const at = before.doc.child(0).nodeSize;
  const paragraph = before.schema.nodes.paragraph?.create(
    null,
    before.schema.text(text),
  );
  if (paragraph === undefined) throw new Error('No paragraph in the schema');
  const tr = before.tr.insert(at, paragraph);
  tr.time = nextTime();
  editor.view.dispatch(tr);
  recordInsertion(editor, before, at);
  return at;
};

describe('takeBackInsertion', () => {
  it('returns the document and its history to what they were before the insertion', () => {
    const editor = editorWith('<p>One</p>');
    type(editor, 4, ' two');
    const doc = editor.state.doc;
    const depth = undoDepth(editor.state);
    const at = putIn(editor, 'Put in');
    // A change inside what was put in goes with it.
    type(editor, at + 1, 'Just ');

    expect(takeBackInsertion(editor, at)).toBe(true);
    expect(editor.state.doc.eq(doc)).toBe(true);
    expect(undoDepth(editor.state)).toBe(depth);
    expect(redoDepth(editor.state)).toBe(0);

    // Undo steps back through the edit made before it.
    editor.commands.undo();
    expect(editor.state.doc.textContent).toBe('One');
  });

  it('changes nothing once anything outside what was put in has changed', () => {
    const editor = editorWith('<p>One</p><p>Three</p>');
    const at = putIn(editor, 'Put in');
    // After it, so that it stays where it was put.
    type(editor, editor.state.doc.content.size - 1, ' more');
    const doc = editor.state.doc;
    const depth = undoDepth(editor.state);

    expect(takeBackInsertion(editor, at)).toBe(false);
    expect(editor.state.doc.eq(doc)).toBe(true);
    expect(undoDepth(editor.state)).toBe(depth);
  });

  it('takes back only the element that was put in last', () => {
    const editor = editorWith('<p>One</p><p>Two</p>');
    putIn(editor, 'Put in');

    expect(takeBackInsertion(editor, 0)).toBe(false);
    expect(editor.state.doc.childCount).toBe(3);
  });
});
