import { waitFor } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { StarterKit } from '@tiptap/starter-kit';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  vi,
} from 'vitest';

import { revealInserted } from '../richText/revealInserted';

const editors: Editor[] = [];
let scrolled: MockInstance<Element['scrollIntoView']>;

beforeEach(() => {
  scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
});

afterEach(() => {
  scrolled.mockRestore();
  for (const editor of editors.splice(0)) {
    const { element } = editor.options;
    editor.destroy();
    if (element instanceof Element) element.remove();
  }
  document.documentElement.removeAttribute('data-reduced-motion');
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

/** Each element scrolled, with what it was asked. */
const scrolls = () =>
  scrolled.mock.calls.map((call, index) => ({
    element: scrolled.mock.contexts[index],
    options: call[0],
  }));

/** Waits for the next frames, by which a scroll asked for has been made. */
const nextFrames = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

describe('revealInserted', () => {
  it('scrolls the node at the position given to the middle, once, on the next frame', async () => {
    const editor = editorWith('<p>One</p><hr><p>Two</p>');
    const position = editor.state.doc.child(0).nodeSize;
    const rule = editor.view.nodeDOM(position);
    expect(rule).toBeInstanceOf(HTMLHRElement);

    revealInserted(editor, position);
    // Not at once: a block that React draws has its size only by then.
    expect(scrolled).not.toHaveBeenCalled();
    await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
    expect(scrolls()).toEqual([
      {
        element: rule,
        options: { block: 'center', inline: 'nearest', behavior: 'smooth' },
      },
    ]);
  });

  it('scrolls the selected block where no position is given', async () => {
    const editor = editorWith('<p>One</p><hr><p>Two</p>');
    const position = editor.state.doc.child(0).nodeSize;
    editor.view.dispatch(
      editor.state.tr.setSelection(
        NodeSelection.create(editor.state.doc, position),
      ),
    );

    revealInserted(editor);
    await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
    expect(scrolls()[0]?.element).toBe(editor.view.nodeDOM(position));
  });

  it('scrolls the line the caret is in, such as a list item’s', async () => {
    const editor = editorWith('<p>One</p><ul><li><p>Item</p></li></ul>');
    const inItem = editor.state.doc.child(0).nodeSize + 4;
    editor.view.dispatch(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, inItem),
      ),
    );

    revealInserted(editor);
    await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
    const [{ element } = { element: undefined }] = scrolls();
    expect(element).toBeInstanceOf(HTMLParagraphElement);
    expect((element as Element).parentElement?.tagName).toBe('LI');
    expect(element).toHaveTextContent('Item');
  });

  it('scrolls at once where motion is reduced', async () => {
    document.documentElement.setAttribute('data-reduced-motion', 'always');
    const editor = editorWith('<p>One</p><hr>');
    revealInserted(editor, editor.state.doc.child(0).nodeSize);
    await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
    expect(scrolls()[0]?.options).toEqual(
      expect.objectContaining({ behavior: 'auto' }),
    );
  });

  it('aligns an element taller than the window to the top', async () => {
    const editor = editorWith('<p>One</p><hr>');
    const position = editor.state.doc.child(0).nodeSize;
    const rule = editor.view.nodeDOM(position);
    if (!(rule instanceof HTMLElement)) throw new Error('No rule');
    vi.spyOn(rule, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({
        x: 0,
        y: 0,
        width: 100,
        height: window.innerHeight + 1,
      }),
    );

    revealInserted(editor, position);
    await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
    expect(scrolls()[0]?.options).toEqual(
      expect.objectContaining({ block: 'start' }),
    );
  });

  // A file block has no height until its view has read the file and drawn
  // the picture: shown in the middle while empty, its top would end at the
  // middle of the page and the picture below it.
  it('follows an element with no height yet as it grows, until the researcher does something', async () => {
    // Observers still connected, as a browser would call them.
    const observed = new Set<ResizeObserverCallback>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly callback: ResizeObserverCallback;
        constructor(callback: ResizeObserverCallback) {
          this.callback = callback;
        }
        observe() {
          observed.add(this.callback);
        }
        unobserve() {}
        disconnect() {
          observed.delete(this.callback);
        }
      },
    );
    try {
      const editor = editorWith('<p>One</p><hr>');
      const position = editor.state.doc.child(0).nodeSize;
      const block = editor.view.nodeDOM(position);
      if (!(block instanceof HTMLElement)) throw new Error('No block');
      let height = 0;
      vi.spyOn(block, 'getBoundingClientRect').mockImplementation(() =>
        DOMRect.fromRect({ x: 0, y: 0, width: 100, height }),
      );
      const grown = () => {
        for (const callback of observed) {
          callback([], {} as ResizeObserver);
        }
      };

      revealInserted(editor, position);
      await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());

      height = 268;
      grown();
      expect(
        scrolls().map(({ element, options }) => [element, options]),
      ).toEqual([
        [block, expect.objectContaining({ block: 'center' })],
        [block, expect.objectContaining({ block: 'center' })],
      ]);

      height = window.innerHeight + 1;
      grown();
      expect(scrolls()[2]?.options).toEqual(
        expect.objectContaining({ block: 'start' }),
      );

      window.dispatchEvent(new Event('pointerdown'));
      height = window.innerHeight + 50;
      grown();
      expect(scrolled).toHaveBeenCalledTimes(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('scrolls nothing once the editor is destroyed, or the element is gone', async () => {
    const destroyed = editorWith('<p>One</p><hr>');
    revealInserted(destroyed, destroyed.state.doc.child(0).nodeSize);
    destroyed.destroy();

    const removed = editorWith('<p>One</p><hr><p>Two</p>');
    const position = removed.state.doc.child(0).nodeSize;
    revealInserted(removed, position);
    removed.commands.deleteRange({ from: position, to: position + 1 });

    await nextFrames();
    expect(scrolled).not.toHaveBeenCalled();
  });
});
