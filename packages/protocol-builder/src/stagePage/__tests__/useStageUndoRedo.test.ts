import { afterEach, describe, expect, it } from 'vitest';

import { historyStepOf, isKeyTakenElsewhere } from '../useStageUndoRedo.ts';

const press = (init: KeyboardEventInit, target: Element = document.body) => {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
};

const show = (html: string) => {
  document.body.innerHTML = html;
};

afterEach(() => show(''));

describe('historyStepOf', () => {
  it.each([
    [{ key: 'z', metaKey: true }, 'undo'],
    [{ key: 'Z', ctrlKey: true, shiftKey: true }, 'redo'],
    [{ key: 'y', ctrlKey: true }, 'redo'],
    [{ key: 'y', ctrlKey: true, shiftKey: true }, null],
    [{ key: 'z', ctrlKey: true, altKey: true }, null],
    [{ key: 'z', ctrlKey: true, isComposing: true }, null],
    [{ key: 'z' }, null],
    [{ key: 'a', ctrlKey: true }, null],
  ] as const)('reads %o as %s', (init, step) => {
    expect(historyStepOf(press(init))).toBe(step);
  });
});

describe('isKeyTakenElsewhere', () => {
  const undo = { key: 'z', ctrlKey: true };

  it('leaves the key to the stage when nothing else wants it', () => {
    show('<div role="dialog" hidden></div><button>Add</button>');
    expect(isKeyTakenElsewhere(press(undo))).toBe(false);
  });

  it('is taken by a text field and by an open dialog', () => {
    show('<input type="text">');
    const field = document.querySelector('input');
    if (field === null) throw new Error('No field');
    let taken: boolean | undefined;
    document.addEventListener(
      'keydown',
      (event) => {
        taken = isKeyTakenElsewhere(event);
      },
      { once: true },
    );
    press(undo, field);
    expect(taken).toBe(true);

    show('<div role="dialog"></div>');
    expect(isKeyTakenElsewhere(press(undo))).toBe(true);
  });

  it('is not taken by a dialog that the caller says is beside the stage', () => {
    show('<div role="alertdialog" data-beside></div>');
    expect(isKeyTakenElsewhere(press(undo), '[data-beside]')).toBe(false);
    expect(isKeyTakenElsewhere(press(undo))).toBe(true);
  });
});
