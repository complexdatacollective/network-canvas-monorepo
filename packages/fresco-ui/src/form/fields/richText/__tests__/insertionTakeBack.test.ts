import { type Command, Editor } from '@tiptap/core';
import { redoDepth, undoDepth } from '@tiptap/pm/history';
import { TextSelection } from '@tiptap/pm/state';
import { StarterKit } from '@tiptap/starter-kit';
import { afterEach, describe, expect, it } from 'vitest';

import {
  asOwnUndoStep,
  recordInsertion,
  takeBackInsertion,
} from '../insertionTakeBack';

const editors: Editor[] = [];

afterEach(() => {
  for (const editor of editors.splice(0)) {
    const { element } = editor.options;
    editor.destroy();
    if (element instanceof Element) element.remove();
  }
});

// Edits further apart than the history's grouping delay are undone one at a
// time; edits made at the same moment, next to each other, are undone
// together unless one of them is a step of its own.
const clock = { time: 100_000 };
const later = () => {
  clock.time += 1000;
  return clock.time;
};

const editorWith = (
  html: string,
  { history = true }: Readonly<{ history?: boolean }> = {},
) => {
  const element = document.createElement('div');
  document.body.append(element);
  const editor = new Editor({
    element,
    extensions: [StarterKit.configure(history ? {} : { undoRedo: false })],
    content: html,
  });
  editors.push(editor);
  return editor;
};

const type = (
  editor: Editor,
  at: number,
  text: string,
  time: number = later(),
) => {
  const tr = editor.state.tr.insertText(text, at);
  tr.time = time;
  editor.view.dispatch(tr);
};

// Puts a paragraph in after the first one, as an insertion to take back: as
// a step of its own, as everything that can be taken back is put in, unless
// `ownStep` is false. Gives back where it went.
const putIn = (
  editor: Editor,
  text: string,
  {
    ownStep = true,
    time = later(),
  }: Readonly<{ ownStep?: boolean; time?: number }> = {},
) => {
  const before = editor.state;
  const at = before.doc.child(0).nodeSize;
  const insert: Command = ({ tr }) => {
    const { schema } = tr.doc.type;
    const paragraph = schema.nodes.paragraph?.create(null, schema.text(text));
    if (paragraph === undefined) return false;
    tr.insert(at, paragraph);
    tr.time = time;
    return true;
  };
  editor.commands.command(ownStep ? asOwnUndoStep(insert) : insert);
  recordInsertion(editor, before, at);
  return at;
};

const texts = (editor: Editor) => {
  const lines: string[] = [];
  editor.state.doc.forEach((line) => lines.push(line.textContent));
  return lines;
};

describe('takeBackInsertion', () => {
  it('takes the element back by Undo, so that Undo does not bring it back and Redo does', () => {
    const editor = editorWith('<p>One</p>');
    type(editor, 4, ' two');
    const doc = editor.state.doc;
    const depth = undoDepth(editor.state);
    const at = putIn(editor, 'Put in');

    expect(takeBackInsertion(editor, at)).toBe(true);
    expect(editor.state.doc.eq(doc)).toBe(true);
    expect(undoDepth(editor.state)).toBe(depth);

    // Undo steps back through the edit made before it.
    editor.commands.undo();
    expect(texts(editor)).toEqual(['One']);
    // Redo brings back that edit, and then the element, as after any Undo.
    editor.commands.redo();
    editor.commands.redo();
    expect(texts(editor)).toEqual(['One two', 'Put in']);
    expect(redoDepth(editor.state)).toBe(0);
  });

  it('takes back with it every change made in it since, however many steps they took', () => {
    const editor = editorWith('<p>One</p>');
    const doc = editor.state.doc;
    const at = putIn(editor, 'Put in');
    // Changes inside what was put in, each a step of its own.
    type(editor, at + 1, 'Just ');
    type(editor, at + 1, 'Not ');
    expect(texts(editor)).toEqual(['One', 'Not Just Put in']);
    expect(undoDepth(editor.state)).toBe(3);

    expect(takeBackInsertion(editor, at)).toBe(true);
    expect(editor.state.doc.eq(doc)).toBe(true);
    expect(undoDepth(editor.state)).toBe(0);
  });

  // The history keeps 100 steps; once it holds 21 more, it drops the oldest
  // back to 100.
  const fullHistory = (editor: Editor) => {
    for (let step = 0; step < 120; step += 1) type(editor, 1, 'x');
    expect(undoDepth(editor.state)).toBe(120);
  };

  it('takes the element back when putting it in drops the oldest steps from a full history', () => {
    const editor = editorWith('<p>One</p>');
    fullHistory(editor);
    const doc = editor.state.doc;
    const at = putIn(editor, 'Put in');
    expect(undoDepth(editor.state)).toBe(100);

    expect(takeBackInsertion(editor, at)).toBe(true);
    expect(editor.state.doc.eq(doc)).toBe(true);
  });

  it('takes the element back when a change in it drops the oldest steps from a full history', () => {
    const editor = editorWith('<p>One</p>');
    for (let step = 0; step < 119; step += 1) type(editor, 1, 'x');
    const doc = editor.state.doc;
    const at = putIn(editor, 'Put in');
    expect(undoDepth(editor.state)).toBe(120);
    type(editor, at + 1, 'Just ');
    type(editor, at + 1, 'Not ');
    expect(undoDepth(editor.state)).toBe(101);

    expect(takeBackInsertion(editor, at)).toBe(true);
    expect(editor.state.doc.eq(doc)).toBe(true);
  });

  it('puts an element in as a step of its own, apart from the change made just before it', () => {
    const editor = editorWith('<p>One</p>');
    // At the same moment and in the same place: one step, were the element
    // not a step of its own.
    putIn(editor, 'Earlier', { ownStep: false, time: 5000 });
    const at = putIn(editor, 'Put in', { time: 5000 });
    expect(undoDepth(editor.state)).toBe(2);

    expect(takeBackInsertion(editor, at)).toBe(true);
    expect(texts(editor)).toEqual(['One', 'Earlier']);
  });

  it('changes nothing for an element that went in with the change made just before it', () => {
    const editor = editorWith('<p>One</p>');
    putIn(editor, 'Earlier', { ownStep: false, time: 7000 });
    const at = putIn(editor, 'Put in', { ownStep: false, time: 7000 });
    expect(undoDepth(editor.state)).toBe(1);
    // A change in it since, as a step of its own.
    type(editor, at + 1, 'Just ', 9000);
    expect(undoDepth(editor.state)).toBe(2);
    const doc = editor.state.doc;
    const depth = undoDepth(editor.state);

    expect(takeBackInsertion(editor, at)).toBe(false);
    expect(editor.state.doc.eq(doc)).toBe(true);
    expect(undoDepth(editor.state)).toBe(depth);
  });

  it('changes nothing for an element that went in with the change made just before it, where earlier steps left the same document', () => {
    const editor = editorWith('<p>One</p>');
    putIn(editor, 'Earlier', { ownStep: false, time: 11_000 });
    const earlier = editor.state.doc.child(1).nodeSize;
    editor.view.dispatch(
      editor.state.tr.delete(5, 5 + earlier).setTime(13_000),
    );
    // The same line again, and the element at once with it.
    putIn(editor, 'Earlier', { ownStep: false, time: 15_000 });
    const at = putIn(editor, 'Put in', { ownStep: false, time: 15_000 });
    expect(undoDepth(editor.state)).toBe(3);
    const doc = editor.state.doc;

    expect(takeBackInsertion(editor, at)).toBe(false);
    expect(editor.state.doc.eq(doc)).toBe(true);
    expect(undoDepth(editor.state)).toBe(3);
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

  it('takes nothing back in an editor that keeps no history of its own', () => {
    const editor = editorWith('<p>One</p>', { history: false });
    const at = putIn(editor, 'Put in');

    expect(takeBackInsertion(editor, at)).toBe(false);
    expect(texts(editor)).toEqual(['One', 'Put in']);
  });

  it('puts the caret back where it was, with the keyboard', () => {
    const editor = editorWith('<p>One two</p>');
    editor.commands.setTextSelection(4);
    const at = putIn(editor, 'Put in');
    type(editor, at + 1, 'Just ');
    editor.commands.setTextSelection(at + 3);
    expect(editor.view.hasFocus()).toBe(false);

    expect(takeBackInsertion(editor, at)).toBe(true);
    const { selection } = editor.state;
    expect(selection.from).toBe(4);
    expect(selection.empty).toBe(true);
    expect(editor.view.hasFocus()).toBe(true);
  });

  it('keeps the caret that a press in the text put there when the keyboard has gone elsewhere', () => {
    const editor = editorWith('<p>One two</p>');
    editor.commands.setTextSelection(4);
    const at = putIn(editor, 'Put in');
    type(editor, at + 1, 'Just ');
    editor.view.focus();
    editor.view.dispatch(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, at + 3),
      ),
    );
    // A press in the first line, which the editor has not read yet.
    const words = editor.view.dom.querySelector('p')?.firstChild;
    if (!words) throw new Error('No words in the first line');
    document.getSelection()?.collapse(words, 6);

    expect(takeBackInsertion(editor, at, { focus: false })).toBe(true);
    expect(texts(editor)).toEqual(['One two']);
    const { selection } = editor.state;
    expect(selection.from).toBe(7);
    expect(selection.empty).toBe(true);
  });
});
