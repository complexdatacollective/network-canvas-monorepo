import { act, render } from '@testing-library/react';
import { Editor } from '@tiptap/core';
import { StarterKit } from '@tiptap/starter-kit';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type CaretAt,
  placeListAtCaret,
  placeOverCaret,
  useFollowCaret,
} from '../followCaret';

const editors: Editor[] = [];

afterEach(() => {
  for (const editor of editors.splice(0)) editor.destroy();
  vi.restoreAllMocks();
});

const editorWith = (html: string) => {
  const editor = new Editor({
    element: document.createElement('div'),
    extensions: [StarterKit],
    content: html,
  });
  editors.push(editor);
  return editor;
};

/** The caret is drawn at `top` in the window, a line 20 pixels tall. */
const caretDrawnAt = (editor: Editor, place: { left: number; top: number }) =>
  vi.spyOn(editor.view, 'coordsAtPos').mockImplementation(() => ({
    left: place.left,
    right: place.left,
    top: place.top,
    bottom: place.top + 20,
  }));

function Anchor({ caret }: Readonly<{ caret: CaretAt | null }>) {
  const ref = useRef<HTMLSpanElement>(null);
  useFollowCaret(ref, caret, placeOverCaret);
  return <span ref={ref} data-testid="anchor" />;
}

/** A list of the given size, drawn beside the caret. */
function List({
  caret,
  height,
}: Readonly<{ caret: CaretAt | null; height: number }>) {
  const ref = useRef<HTMLDivElement>(null);
  useFollowCaret(ref, caret, (element, rect) => {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 200, height }),
    );
    placeListAtCaret(element, rect);
  });
  return <div ref={ref} data-testid="list" />;
}

describe('something drawn beside the caret', () => {
  it('is drawn where the caret is, and moves with it as the text scrolls', () => {
    const editor = editorWith('<p>Hello there</p>');
    const caret = { left: 40, top: 500 };
    const coords = caretDrawnAt(editor, caret);
    const { getByTestId } = render(<Anchor caret={{ editor, position: 3 }} />);
    const anchor = getByTestId('anchor');
    expect(anchor.style.top).toBe('500px');
    expect(anchor.style.left).toBe('40px');
    expect(anchor.style.height).toBe('20px');

    // The text scrolls up 300 pixels: the caret is drawn higher.
    coords.mockImplementation(() => ({
      left: 40,
      right: 40,
      top: 200,
      bottom: 220,
    }));
    act(() => {
      document.body.dispatchEvent(new Event('scroll'));
    });
    expect(anchor.style.top).toBe('200px');
  });

  it('stops following the caret once it is no longer drawn beside it', () => {
    const editor = editorWith('<p>Hello there</p>');
    const coords = caretDrawnAt(editor, { left: 40, top: 500 });
    const { rerender } = render(<Anchor caret={{ editor, position: 3 }} />);
    rerender(<Anchor caret={null} />);
    const calls = coords.mock.calls.length;
    act(() => {
      document.body.dispatchEvent(new Event('scroll'));
    });
    expect(coords.mock.calls.length).toBe(calls);
  });
});

describe('a list drawn at the caret', () => {
  it('is drawn under the caret where the window has room for it', () => {
    window.innerHeight = 900;
    const editor = editorWith('<p>Hello there</p>');
    caretDrawnAt(editor, { left: 40, top: 200 });
    const { getByTestId } = render(
      <List caret={{ editor, position: 3 }} height={300} />,
    );
    // 4 pixels under the bottom of the caret's line.
    expect(getByTestId('list').style.top).toBe('224px');
  });

  it('is drawn above the caret where the window has no room for it below', () => {
    window.innerHeight = 900;
    const editor = editorWith('<p>Hello there</p>');
    caretDrawnAt(editor, { left: 40, top: 760 });
    const { getByTestId } = render(
      <List caret={{ editor, position: 3 }} height={300} />,
    );
    // Its bottom 4 pixels above the top of the caret's line.
    expect(getByTestId('list').style.top).toBe(`${760 - 4 - 300}px`);
  });
});
