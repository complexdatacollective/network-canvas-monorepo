import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { NodeSelection } from '@tiptap/pm/state';
import type { JSONContent } from '@tiptap/react';
import { describe, expect, it, vi } from 'vitest';

import { inlineValuesFor } from '../../../testing/inlineValues';
import type {
  InlineValueLeaving,
  InlineValueMenuRequest,
  RichTextInlineValueSlots,
} from '../richText/inlineValueNode';
import {
  doc,
  field,
  json,
  paragraph,
  paste,
  press,
  renderSections,
  text,
} from './sectionEditor';

/**
 * A value with two slots, as a consumer such as a function's pill gives
 * them: `word`, typed into an input, and `pick`, chosen from a menu.
 */
type Greeting = Readonly<{ word: string; pick?: string }>;

const asGreeting = (data: unknown): Greeting => {
  if (typeof data !== 'object' || data === null) return { word: '' };
  const word = 'word' in data && typeof data.word === 'string' ? data.word : '';
  const pick = 'pick' in data && typeof data.pick === 'string' ? data.pick : '';
  return pick === '' ? { word } : { word, pick };
};

const greeting = (data: Greeting): JSONContent => ({
  type: 'inlineValue',
  attrs: { id: 'greet', data },
});

const line = (...content: JSONContent[]) => doc(paragraph(...content));

/** The consumer of the slots, with what it is told. */
const slotsFor = (
  leaving: (data: Greeting) => InlineValueLeaving = (data) =>
    data.word === ''
      ? { outcome: 'takeBack', announcement: 'Greet was removed.' }
      : { outcome: 'keep' },
) => {
  const menus: InlineValueMenuRequest[] = [];
  const focus = vi.fn();
  const slots: RichTextInlineValueSlots = {
    frame: () => ['span', { 'data-greeting': '' }, 0],
    parts: () => ['Greet (', { slot: 'word' }, ', ', { slot: 'pick' }, ')'],
    slots: (_id, data) => {
      const { word, pick } = asGreeting(data);
      return [
        {
          key: 'word',
          label: 'Word, Greet',
          entry: { kind: 'text', value: word, placeholder: 'word' },
          menu: false,
          ...(word === '' && { problem: 'Enter a word.' }),
        },
        {
          key: 'pick',
          label: 'Pick, Greet',
          entry: {
            kind: 'chip',
            display: pick === undefined ? null : ['span', {}, pick],
            placeholder: 'pick',
          },
          menu: true,
          menuLabel: 'Choose a value for Pick, Greet',
        },
      ];
    },
    typed: (_id, data, key, typed) =>
      key === 'word' ? { ...asGreeting(data), word: typed } : data,
    cleared: (_id, data, key) =>
      key === 'pick' ? { word: asGreeting(data).word } : data,
    openMenu: (request) => menus.push(request),
    leaving: (_id, data) => leaving(asGreeting(data)),
    onFocusChange: focus,
    description: 'Press Enter to edit its parameters.',
  };
  return { slots, menus, focus };
};

const render = (
  value: JSONContent,
  consumer: ReturnType<typeof slotsFor> = slotsFor(),
) => {
  // A value's settings, as a function's pill opens its popover.
  const activated = vi.fn();
  const view = renderSections({
    value,
    inlineValues: inlineValuesFor(
      { greet: 'Greet' },
      { slots: consumer.slots, onActivate: activated },
    ),
  });
  return { ...view, ...consumer, activated };
};

const wordInput = () =>
  screen.getByRole<HTMLInputElement>('textbox', { name: 'Word, Greet' });
const pickChip = () => screen.getByRole('button', { name: 'Pick, Greet' });

/** Types `typed` into the focused input, as one input event. */
const typeInto = (input: HTMLInputElement, typed: string) => {
  input.value = typed;
  fireEvent.input(input);
};

describe('a value with slots', () => {
  it('draws each slot in its place, named for a screen reader', async () => {
    const view = render(line(text('Hi '), greeting({ word: 'there' })));
    const textbox = await view.textbox();
    expect(textbox).toHaveTextContent('Hi Greet (, pick)');
    expect(wordInput()).toHaveValue('there');
    expect(pickChip()).toHaveAttribute('aria-haspopup', 'listbox');
    expect(
      screen.getByRole('button', { name: 'Choose a value for Pick, Greet' }),
    ).toBeInTheDocument();
    // Out of the page's Tab order: Tab in the text leaves the editor.
    expect(wordInput().tabIndex).toBe(-1);
  });

  it('describes what is wrong with a slot, for a screen reader', async () => {
    const view = render(line(greeting({ word: '' })));
    await view.textbox();
    expect(wordInput()).toHaveAttribute('aria-invalid', 'true');
    expect(wordInput()).toHaveAccessibleDescription('Enter a word.');
  });

  it('changes the value’s data as a slot is typed in, undone with the text', async () => {
    const view = render(line(greeting({ word: '' })));
    const editor = await view.editor();
    const input = wordInput();
    act(() => input.focus());
    // While a slot has the keyboard, the value is the selection.
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(view.focus).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'greet', key: 'word' }),
    );

    act(() => typeInto(input, 'h'));
    act(() => typeInto(input, 'hi'));
    expect(json(editor)).toEqual(line(greeting({ word: 'hi' })));

    // The editor's undo, not the input's: the typing goes in one step.
    act(() => {
      fireEvent.keyDown(input, { key: 'z', ctrlKey: true });
    });
    expect(json(editor)).toEqual(line(greeting({ word: '' })));
    expect(input).toHaveFocus();
  });

  it('ignores what an input method writes until it is done', async () => {
    const view = render(line(greeting({ word: '' })));
    const editor = await view.editor();
    const input = wordInput();
    act(() => input.focus());
    act(() => {
      fireEvent.compositionStart(input);
      typeInto(input, 'ni');
    });
    expect(json(editor)).toEqual(line(greeting({ word: '' })));
    act(() => {
      input.value = '你';
      fireEvent.compositionEnd(input);
    });
    expect(json(editor)).toEqual(line(greeting({ word: '你' })));
  });

  it('moves between its slots with Tab, and past the last one out of the value', async () => {
    const view = render(line(text('Hi '), greeting({ word: 'there' })));
    const editor = await view.editor();
    const input = wordInput();
    act(() => input.focus());
    act(() => {
      fireEvent.keyDown(input, { key: 'Tab' });
    });
    expect(pickChip()).toHaveFocus();
    act(() => {
      fireEvent.keyDown(pickChip(), { key: 'Tab' });
    });
    // The caret is after the value, in the text.
    expect(editor.state.selection.from).toBe(5);
    expect(editor.state.selection.empty).toBe(true);
    expect(view.focus).toHaveBeenLastCalledWith(null);
  });

  it('opens a chip’s menu with Alt+Down Arrow, and takes the value chosen there as one change', async () => {
    const view = render(line(greeting({ word: 'there' })));
    const editor = await view.editor();
    act(() => pickChip().focus());
    act(() => {
      fireEvent.keyDown(pickChip(), { key: 'ArrowDown', altKey: true });
    });
    const [request] = view.menus;
    expect(request).toEqual(
      expect.objectContaining({ id: 'greet', key: 'pick', typed: '' }),
    );
    expect(pickChip()).toHaveAttribute('aria-expanded', 'true');

    act(() => request?.choose({ word: 'there', pick: 'friend' }));
    expect(json(editor)).toEqual(
      line(greeting({ word: 'there', pick: 'friend' })),
    );
    expect(pickChip()).toHaveTextContent('friend');
    expect(pickChip()).toHaveFocus();
  });

  it('clears a chip with Backspace', async () => {
    const view = render(line(greeting({ word: 'there', pick: 'friend' })));
    const editor = await view.editor();
    act(() => pickChip().focus());
    act(() => {
      fireEvent.keyDown(pickChip(), { key: 'Backspace' });
    });
    expect(json(editor)).toEqual(line(greeting({ word: 'there' })));
  });

  it('is entered with Enter while selected, at its first slot', async () => {
    const view = render(line(text('Hi '), greeting({ word: 'there' })));
    const editor = await view.editor();
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 4)),
      );
    });
    press(editor, 'Enter');
    expect(wordInput()).toHaveFocus();
    expect(json(editor)).toEqual(
      line(text('Hi '), greeting({ word: 'there' })),
    );
  });

  it('is taken back when it is left incomplete just after it was put in, and says so', async () => {
    const view = render(line(text('Hi ')));
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(4);
      view
        .commands()
        .insertInlineValue('greet', { data: { word: '' }, enterSlot: true });
    });
    await waitFor(() => expect(wordInput()).toHaveFocus());

    act(() => {
      fireEvent.keyDown(wordInput(), { key: 'Escape' });
    });
    expect(json(editor)).toEqual(line(text('Hi ')));
    // As if it had never been put in: Undo does not bring it back.
    expect(editor.can().undo()).toBe(false);
    expect(await screen.findByText('Greet was removed.')).toHaveAttribute(
      'lang',
      'en',
    );
  });

  it('is taken back apart from the words typed just before it, which Undo then takes back', async () => {
    const view = render(line(text('Hi')));
    const editor = await view.editor();
    // Typed, and the value put in at once after it: one step of the undo
    // history, were the value not put in as a step of its own.
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText(' you ', 3));
    });
    act(() => {
      view
        .commands()
        .insertInlineValue('greet', { data: { word: '' }, enterSlot: true });
    });
    await waitFor(() => expect(wordInput()).toHaveFocus());

    act(() => {
      fireEvent.keyDown(wordInput(), { key: 'Escape' });
    });
    expect(json(editor)).toEqual(line(text('Hi you ')));
    // Taken back by Undo, not removed as an ordinary change.
    expect(editor.can().redo()).toBe(true);

    act(() => {
      editor.commands.undo();
    });
    expect(json(editor)).toEqual(line(text('Hi')));
  });

  it('goes back to its last data when the consumer says so, as one change that Undo reverses', async () => {
    const view = render(
      line(greeting({ word: 'there' })),
      slotsFor((data) =>
        data.word === ''
          ? {
              outcome: 'revert',
              data: { word: 'there' },
              announcement: 'Greet was put back.',
            }
          : { outcome: 'keep' },
      ),
    );
    const editor = await view.editor();
    const input = wordInput();
    act(() => input.focus());
    act(() => typeInto(input, ''));
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(json(editor)).toEqual(line(greeting({ word: 'there' })));
    expect(await screen.findByText('Greet was put back.')).toBeInTheDocument();
  });

  it('carries its data when copied and pasted', async () => {
    const view = render(line(greeting({ word: 'there', pick: 'friend' })));
    const editor = await view.editor();
    const copied = editor.view.serializeForClipboard(
      editor.state.doc.slice(0, editor.state.doc.content.size),
    );
    const html = copied.dom.innerHTML;
    expect(html).toContain('data-inline-value-data');

    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    });
    paste(editor, html, copied.text);
    const pasted: unknown[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === 'inlineValue') pasted.push(node.attrs.data);
    });
    expect(pasted).toEqual([
      { word: 'there', pick: 'friend' },
      { word: 'there', pick: 'friend' },
    ]);
  });

  it('leaves the keys of an input method to it while it composes', async () => {
    const view = render(line(text('Hi '), greeting({ word: '' })));
    await view.editor();
    const input = wordInput();
    act(() => input.focus());
    act(() => {
      fireEvent.compositionStart(input);
      typeInto(input, 'ni');
    });
    for (const key of ['Enter', 'Escape', 'Tab', 'ArrowRight']) {
      act(() => {
        fireEvent.keyDown(input, { key, isComposing: true, keyCode: 229 });
      });
      expect(input).toHaveFocus();
    }
  });

  it('starts a new undo step when another slot takes the keyboard', async () => {
    const view = render(line(greeting({ word: 'there', pick: 'friend' })));
    const editor = await view.editor();
    const input = wordInput();
    act(() => input.focus());
    act(() => typeInto(input, 'theres'));
    act(() => {
      fireEvent.keyDown(input, { key: 'Tab' });
    });
    expect(pickChip()).toHaveFocus();
    act(() => {
      fireEvent.keyDown(pickChip(), { key: 'Backspace' });
    });
    expect(json(editor)).toEqual(line(greeting({ word: 'theres' })));

    act(() => {
      fireEvent.keyDown(pickChip(), { key: 'z', ctrlKey: true });
    });
    expect(json(editor)).toEqual(
      line(greeting({ word: 'theres', pick: 'friend' })),
    );
  });

  it('is decided by its consumer when Undo brings back data from part-way through its editing', async () => {
    const view = render(
      line(greeting({ word: 'there' })),
      slotsFor((data) =>
        data.word === ''
          ? {
              outcome: 'revert',
              data: { word: 'there' },
              announcement: 'Greet was put back.',
            }
          : { outcome: 'keep' },
      ),
    );
    const editor = await view.editor();
    act(() => wordInput().focus());
    act(() => typeInto(wordInput(), ''));
    // To the other slot and back: each move starts a new undo step.
    act(() => {
      fireEvent.keyDown(wordInput(), { key: 'Tab' });
    });
    act(() => {
      fireEvent.keyDown(pickChip(), { key: 'Tab', shiftKey: true });
    });
    act(() => typeInto(wordInput(), 'hi'));
    act(() => {
      fireEvent.keyDown(wordInput(), { key: 'Escape' });
    });
    expect(json(editor)).toEqual(line(greeting({ word: 'hi' })));

    // Undo restores the empty word, which the consumer does not accept
    // from a value that no slot is being edited in.
    act(() => press(editor, 'z', { mod: true }));
    expect(json(editor)).toEqual(line(greeting({ word: 'there' })));
    expect(await screen.findByText('Greet was put back.')).toBeInTheDocument();
  });

  it('opens its settings with Shift+Enter in a slot, without leaving it', async () => {
    // A value just put in, still incomplete: leaving it would take it back.
    const view = render(line(text('Hi ')));
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(4);
      view
        .commands()
        .insertInlineValue('greet', { data: { word: '' }, enterSlot: true });
    });
    await waitFor(() => expect(wordInput()).toHaveFocus());

    act(() => {
      fireEvent.keyDown(wordInput(), { key: 'Enter', shiftKey: true });
    });
    expect(view.activated).toHaveBeenCalledWith(
      'greet',
      expect.any(HTMLElement),
      expect.objectContaining({ leave: expect.any(Function) }),
    );
    // Shift+Enter does not leave the value, which would take it back.
    expect(json(editor)).toEqual(line(text('Hi '), greeting({ word: '' })));

    // The settings take the keyboard; the value stays for them to decide.
    // (The host is given the text first, which the editor shows again once
    // it loses the keyboard.)
    view.change({ value: json(editor) });
    const settings = document.createElement('button');
    document.body.append(settings);
    act(() => settings.focus());
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(json(editor)).toEqual(line(text('Hi '), greeting({ word: '' })));
    settings.remove();
  });

  it('opens its settings with Shift+Enter while selected in a field’s question', async () => {
    const question = field('age', 'age', 'How old');
    const view = render(
      doc({
        ...question,
        content: [
          {
            type: 'fieldLabel',
            content: [text('How old '), greeting({ word: 'there' })],
          },
          { type: 'fieldHint' },
        ],
      }),
    );
    const editor = await view.editor();
    let at = -1;
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === 'inlineValue') at = position;
    });
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, at),
        ),
      );
    });
    press(editor, 'Enter', { shift: true });
    expect(view.activated).toHaveBeenCalledTimes(1);
    expect(editor.state.doc.nodeAt(at)?.type.name).toBe('inlineValue');
  });

  it('leaves the keys that move the caret or delete with a modifier to the input', async () => {
    const view = render(line(greeting({ word: 'there' })));
    await view.editor();
    const input = wordInput();
    act(() => input.focus());
    for (const key of ['ArrowLeft', 'ArrowRight', 'Backspace', 'Home']) {
      expect(fireEvent.keyDown(input, { key, metaKey: true })).toBe(true);
      expect(fireEvent.keyDown(input, { key, ctrlKey: true })).toBe(true);
    }
    // A formatting key does nothing.
    expect(fireEvent.keyDown(input, { key: 'b', ctrlKey: true })).toBe(false);
    expect(input).toHaveFocus();
  });

  it('says whether a text box’s menu is open on its button alone', async () => {
    const consumer = slotsFor();
    const view = render(line(greeting({ word: 'there' })), {
      ...consumer,
      slots: {
        ...consumer.slots,
        slots: (id, data) =>
          consumer.slots
            .slots(id, data)
            .map((slot) =>
              slot.key === 'word'
                ? { ...slot, menu: true, menuLabel: 'Choose a word' }
                : slot,
            ),
      },
    });
    await view.editor();
    const input = wordInput();
    expect(input).toHaveAttribute('aria-haspopup', 'listbox');
    // `aria-expanded` is not allowed on a text box.
    expect(input).not.toHaveAttribute('aria-expanded');
    act(() => input.focus());
    act(() => {
      fireEvent.keyDown(input, { key: 'ArrowDown', altKey: true });
    });
    expect(input).not.toHaveAttribute('aria-expanded');
    expect(
      screen.getByRole('button', { name: 'Choose a word' }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps its data in a one-line field', async () => {
    const view = renderSections({
      value: line(text('Hi '), greeting({ word: 'there', pick: 'friend' })),
      singleLine: true,
      fieldBlocks: null,
      conditionalSections: null,
      inlineValues: inlineValuesFor(
        { greet: 'Greet' },
        { slots: slotsFor().slots },
      ),
    });
    const editor = await view.editor();
    expect(json(editor)).toEqual(
      line(text('Hi '), greeting({ word: 'there', pick: 'friend' })),
    );
    expect(wordInput()).toHaveValue('there');
  });
});
