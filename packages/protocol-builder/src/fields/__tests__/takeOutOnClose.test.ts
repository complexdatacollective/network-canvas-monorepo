import { afterEach, describe, expect, it, vi } from 'vitest';

import { takeOutNow, takeOutOnClose } from '../takeOutOnClose.ts';

/**
 * A popup with its search box focused, the text of the form below it, and a
 * button outside both (Undo, say).
 */
const page = () => {
  document.body.innerHTML = `
    <div role="dialog" id="popup"><input id="search" /></div>
    <div contenteditable="true" id="text"><p id="line">Which region do you live in?</p></div>
    <button id="undo">Undo</button>
  `;
  const byId = (id: string) => {
    const element = document.getElementById(id);
    if (element === null) throw new Error(`No #${id} on the page.`);
    return element;
  };
  byId('search').focus();
  return {
    popup: byId('popup'),
    text: byId('text'),
    line: byId('line'),
    undo: byId('undo'),
  };
};

type Removal = Readonly<{ focus: boolean }>;

/**
 * A touch press on `target`, as Chromium sends it: Base UI closes the popup
 * at the compatibility `mousedown` (`close`), whose default action then moves
 * focus (`land`), followed by the `click` of the same press.
 */
const touchPress = (
  target: Element,
  close: (event: Event) => void,
  land: () => void,
) => {
  target.addEventListener('mousedown', close, { once: true });
  target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  land();
  target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
};

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('takeOutOnClose', () => {
  it('takes out after a touch press has moved the keyboard, keeping it there', () => {
    const { popup, text, line } = page();
    const removals: Removal[] = [];
    // Where the keyboard was each time the removal ran.
    const focusedAtRemoval: (Element | null)[] = [];
    touchPress(
      line,
      (event) =>
        takeOutOnClose(
          'outside-press',
          event,
          popup,
        )((focus) => {
          removals.push(focus);
          focusedAtRemoval.push(document.activeElement);
        }),
      () => text.focus(),
    );
    expect(removals).toEqual([{ focus: false }]);
    expect(focusedAtRemoval).toEqual([text]);
  });

  it('takes out before the press is acted on, as for a mouse press', () => {
    const { popup, undo } = page();
    const order: string[] = [];
    undo.addEventListener('click', () => order.push('undo'));
    touchPress(
      undo,
      (event) =>
        takeOutOnClose(
          'outside-press',
          event,
          popup,
        )(() => order.push('taken out')),
      () => undo.focus(),
    );
    expect(order).toEqual(['taken out', 'undo']);
  });

  it('waits for the end of the task for a press that makes no click', () => {
    vi.useFakeTimers();
    const { popup, line } = page();
    const removals: Removal[] = [];
    const touchMove = new Event('touchmove', { bubbles: true });
    line.addEventListener('touchmove', (event) =>
      takeOutOnClose(
        'outside-press',
        event,
        popup,
      )((focus) => removals.push(focus)),
    );
    line.dispatchEvent(touchMove);
    expect(removals).toEqual([]);
    vi.runAllTimers();
    // The keyboard is still in the popup: it goes back into the text.
    expect(removals).toEqual([{ focus: true }]);
  });

  it('takes out at once for a mouse press, which closes at its click', () => {
    const { popup, text, line } = page();
    const removals: Removal[] = [];
    text.focus();
    const click = new MouseEvent('click', { bubbles: true });
    line.addEventListener('click', (event) =>
      takeOutOnClose(
        'outside-press',
        event,
        popup,
      )((focus) => removals.push(focus)),
    );
    line.dispatchEvent(click);
    expect(removals).toEqual([{ focus: false }]);
  });

  it('keeps the keyboard where focus moved out of the popup', () => {
    const { popup, text } = page();
    const removals: Removal[] = [];
    takeOutOnClose(
      'focus-out',
      new FocusEvent('focusout', { relatedTarget: text }),
      popup,
    )((focus) => removals.push(focus));
    takeOutOnClose(
      'escape-key',
      new KeyboardEvent('keydown', { key: 'Escape' }),
      popup,
    )((focus) => removals.push(focus));
    takeOutNow((focus) => removals.push(focus));
    expect(removals).toEqual([
      { focus: false },
      { focus: true },
      { focus: true },
    ]);
  });
});
