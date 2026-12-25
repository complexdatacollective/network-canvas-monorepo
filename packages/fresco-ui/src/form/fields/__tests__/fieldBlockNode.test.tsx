import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { JSONContent } from '@tiptap/react';
import { describe, expect, it, vi } from 'vitest';

import { inlineValuesFor } from '../../../testing/inlineValues';
import {
  copyAll,
  doc,
  field,
  json,
  paragraph,
  paste,
  press,
  renderSections,
  text,
  value,
} from './sectionEditor';
import { menuOffers } from './toolbarMenus';

/** Puts the caret `offset` characters into the label or hint of a field. */
const caretIn = (
  editor: Awaited<ReturnType<ReturnType<typeof renderSections>['editor']>>,
  part: 'fieldLabel' | 'fieldHint',
  offset = 0,
  which = 0,
) => {
  const starts: number[] = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === part) starts.push(position + 1);
  });
  const start = starts[which];
  if (start === undefined) throw new Error(`no ${part}`);
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, start + offset),
      ),
    );
  });
};

const blockAt = (
  editor: Awaited<ReturnType<ReturnType<typeof renderSections>['editor']>>,
) => {
  const found: number[] = [];
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === 'fieldBlock') found.push(position);
  });
  return found;
};

describe('a field block', () => {
  it('draws its label and hint as text in the consumer’s view, with placeholders when empty', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', '', 'In years')),
    });
    const textbox = await view.textbox();

    const label = textbox.querySelector('[data-field-label]');
    const hint = textbox.querySelector('[data-field-hint]');
    expect(label).toHaveAttribute('data-placeholder', 'Type the question');
    expect(hint).not.toHaveAttribute('data-placeholder');
    expect(hint).toHaveTextContent('In years');
    // The label and hint are inside the view the consumer draws.
    const frame = textbox.querySelector('[data-field-id="f1"]');
    expect(frame?.querySelector('[data-testid="field-f1"]')).toContainElement(
      label as HTMLElement,
    );
  });

  it('shows an empty hint’s placeholder only while its field is being written, and otherwise gives it no room', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
    });
    const editor = await view.editor();
    const textbox = await view.textbox();
    const hint = () => textbox.querySelector('[data-field-hint]');
    // A caret nobody placed (the field has never had focus) writes nothing.
    caretIn(editor, 'fieldLabel', 2);
    expect(hint()).not.toHaveAttribute('data-placeholder');
    expect(hint()).toHaveAttribute('data-collapsed');

    act(() => {
      editor.view.focus();
      editor.commands.setTextSelection(2);
    });
    expect(hint()).not.toHaveAttribute('data-placeholder');
    expect(hint()).toHaveAttribute('data-collapsed');

    caretIn(editor, 'fieldLabel', 2);
    expect(hint()).toHaveAttribute('data-placeholder', 'Add a hint (optional)');
    expect(hint()).not.toHaveAttribute('data-collapsed');

    act(() => {
      editor.commands.setNodeSelection(blockAt(editor)[0] ?? 0);
    });
    expect(hint()).toHaveAttribute('data-placeholder', 'Add a hint (optional)');
  });

  it('draws a field with no attribute as indeterminate', async () => {
    const view = renderSections({ value: doc(field('f1', '')) });
    const textbox = await view.textbox();

    expect(textbox.querySelector('[data-field-id="f1"]')).toHaveAttribute(
      'data-indeterminate',
    );
  });

  it('moves from the label to the hint, and from the hint to a paragraph after the field, on Enter', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?', 'In years')),
    });
    const editor = await view.editor();

    caretIn(editor, 'fieldLabel', 3);
    press(editor, 'Enter');
    expect(editor.state.selection.$from.parent.type.name).toBe('fieldHint');
    expect(editor.state.selection.$from.parentOffset).toBe(0);
    // The label keeps all its words: Enter does not split it.
    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?', 'In years')),
    );

    press(editor, 'Enter');
    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?', 'In years'), paragraph()),
    );
    expect(editor.state.selection.$from.parent.type.name).toBe('paragraph');
  });

  it('keeps the label and hint to one line each', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?', 'In years')),
    });
    const editor = await view.editor();

    caretIn(editor, 'fieldLabel', 3);
    press(editor, 'Enter', { shift: true });
    press(editor, 'Enter', { mod: true });
    caretIn(editor, 'fieldHint', 2);
    press(editor, 'Enter', { shift: true });

    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?', 'In years')),
    );
  });

  it('flattens text pasted into its label to one line', async () => {
    const view = renderSections({ value: doc(field('f1', 'age')) });
    const editor = await view.editor();

    caretIn(editor, 'fieldLabel');
    paste(
      editor,
      '<h1>How <a href="https://example.com">old</a></h1><ul><li><p>are you?</p></li></ul>',
    );

    expect(json(editor)).toEqual(doc(field('f1', 'age', 'How old are you?')));
  });

  it('flattens words pasted into its label with a line break in them', async () => {
    const view = renderSections({ value: doc(field('f1', 'age')) });
    const editor = await view.editor();
    const lineSeparator = String.fromCodePoint(0x2028);

    // No paragraph around the words, so they are read as words the label
    // can hold, with the line break inside them.
    caretIn(editor, 'fieldLabel');
    paste(editor, `<span>How${lineSeparator}old are you?</span>`);

    expect(json(editor)).toEqual(doc(field('f1', 'age', 'How old are you?')));
  });

  it('moves from the start of the hint to the end of the label on Backspace', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?', 'In years')),
    });
    const editor = await view.editor();

    caretIn(editor, 'fieldHint');
    press(editor, 'Backspace');

    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe('fieldLabel');
    expect($from.parentOffset).toBe('How old?'.length);
    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?', 'In years')),
    );
  });

  it('moves from the end of the label to the start of the hint on Delete, and leaves the hint as it is', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?', 'In years.')),
    });
    const editor = await view.editor();

    caretIn(editor, 'fieldLabel', 'How old?'.length);
    press(editor, 'Delete');

    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe('fieldHint');
    expect($from.parentOffset).toBe(0);

    // A second Delete is the browser's, a letter at most (jsdom deletes
    // none): the hint is never taken whole.
    press(editor, 'Delete');
    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?', 'In years.')),
    );
    expect(editor.state.selection.$from.parent.type.name).toBe('fieldHint');
  });

  it('never selects its label or hint as a whole', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?', 'In years.')),
    });
    const editor = await view.editor();

    const parts: string[] = [];
    editor.state.doc.descendants((node, position) => {
      if (NodeSelection.isSelectable(node)) parts.push(node.type.name);
      return position >= 0;
    });
    expect(parts).toEqual(['fieldBlock']);
  });

  it('opens a value selected in its label on Enter, rather than moving to the hint', async () => {
    const onActivate = vi.fn();
    const view = renderSections({
      value: doc({
        type: 'fieldBlock',
        attrs: {
          fieldId: 'f1',
          variable: 'age',
          showValidationHints: false,
          inline: false,
          component: '',
        },
        content: [
          { type: 'fieldLabel', content: [text('Hi '), value('name')] },
          { type: 'fieldHint' },
        ],
      }),
      inlineValues: inlineValuesFor({ name: 'Name' }, { onActivate }),
    });
    const editor = await view.editor();

    // The value sits after "Hi ", one in from the start of the label.
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, 2 + 'Hi '.length),
        ),
      );
    });
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    press(editor, 'Enter');

    expect(onActivate).toHaveBeenCalledWith(
      'name',
      expect.any(HTMLElement),
      // How its data is read and changed, for a value with settings of its own.
      expect.objectContaining({
        data: expect.any(Function),
        update: expect.any(Function),
      }),
    );
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.$from.parent.type.name).toBe('fieldLabel');
  });

  it('selects an empty field on Backspace, and removes it on a second Backspace', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Intro')), field('f1', 'age')),
    });
    const editor = await view.editor();

    caretIn(editor, 'fieldLabel');
    press(editor, 'Backspace');
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(json(editor)).toEqual(
      doc(paragraph(text('Intro')), field('f1', 'age')),
    );

    press(editor, 'Backspace');
    expect(json(editor)).toEqual(doc(paragraph(text('Intro'))));
  });

  it('leaves a label with words in it alone on Backspace at its start', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
    });
    const editor = await view.editor();

    caretIn(editor, 'fieldLabel');
    press(editor, 'Backspace');

    expect(json(editor)).toEqual(
      doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
    );
    expect(editor.state.selection.$from.parent.type.name).toBe('fieldLabel');
  });

  it('selects the field on Escape, and activates it on Enter', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?')),
    });
    const editor = await view.editor();

    caretIn(editor, 'fieldLabel', 2);
    // The selected field shows its tab only while the editor has focus.
    act(() => {
      editor.view.dom.focus();
    });
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    let reachedOutside = false;
    const outside = () => {
      reachedOutside = true;
    };
    document.addEventListener('keydown', outside);
    act(() => {
      editor.view.dom.dispatchEvent(escape);
    });
    document.removeEventListener('keydown', outside);

    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(0);
    // Spent on the field: a dialog around the editor is not told.
    expect(reachedOutside).toBe(false);

    // Enter on a selected field presses its tab's action: its settings.
    await screen.findByRole('button', { name: 'Field settings' });
    press(editor, 'Enter');
    expect(view.onActivate).toHaveBeenCalledWith('f1');
    // Enter on a selected field changes nothing.
    expect(json(editor)).toEqual(doc(field('f1', 'age', 'How old?')));
  });

  it('puts in a new, indeterminate field at the caret on Mod-Shift-F, and says so', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Intro')), paragraph()),
    });
    const editor = await view.editor();

    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    });
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    try {
      press(editor, 'f', { mod: true, shift: true });

      // In place of the empty line, and the text ends with a line to type in.
      expect(json(editor)).toEqual(
        doc(paragraph(text('Intro')), field('new-1', ''), paragraph()),
      );
      expect(editor.state.selection.$from.parent.type.name).toBe('fieldLabel');
      expect(view.onInsert).toHaveBeenCalledWith({
        fieldId: 'new-1',
        origin: 'keyboard',
      });
      // The new block itself is scrolled to the middle of the page, not the
      // question the caret is in.
      await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
      const [element] = scrolled.mock.contexts;
      expect(element).toBe(
        editor.view.nodeDOM(editor.state.doc.child(0).nodeSize),
      );
      expect(
        element instanceof Element &&
          element.querySelector('[data-field-id="new-1"]') !== null,
      ).toBe(true);
      expect(scrolled.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({ block: 'center' }),
      );
    } finally {
      scrolled.mockRestore();
    }
  });

  it('puts the caret back where it was when a field it has just put in is removed before it is written in', async () => {
    for (const insertWith of ['toolbar', 'keyboard'] as const) {
      const view = renderSections({
        value: doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
      });
      const editor = await view.editor();
      act(() => {
        editor.commands.focus();
        // Inside the line: the field goes below the line, and taking the field
        // back puts the caret where it was.
        editor.commands.setTextSelection(1 + 'In'.length);
      });
      if (insertWith === 'toolbar') {
        act(() => {
          view.commands().insertFieldBlock({ fieldId: 'new-1', variable: '' });
        });
      } else {
        press(editor, 'f', { mod: true, shift: true });
      }
      expect(blockAt(editor)).toHaveLength(2);

      fireEvent.click(await screen.findByTestId('remove-new-1'));

      expect(json(editor)).toEqual(
        doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
      );
      expect(editor.state.selection.$from.parent.textContent).toBe('Intro');
      expect(editor.state.selection.$from.parentOffset).toBe('In'.length);
      cleanup();
    }
  });

  it('takes back a field removed unwritten by Undo, which leaves the words typed just before it, and which Redo can reverse', async () => {
    for (const insertWith of ['toolbar', 'keyboard'] as const) {
      const view = renderSections({
        value: doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
      });
      const editor = await view.editor();
      // Words typed, then at once a field where they end: one step in the
      // history, were the field not a step of its own.
      act(() => {
        editor.commands.focus();
        editor.commands.setTextSelection(1 + 'In'.length);
        editor.commands.insertContent('side, in');
      });
      if (insertWith === 'toolbar') {
        act(() => {
          view.commands().insertFieldBlock({ fieldId: 'new-1', variable: '' });
        });
      } else {
        press(editor, 'f', { mod: true, shift: true });
      }
      expect(blockAt(editor)).toHaveLength(2);

      fireEvent.click(await screen.findByTestId('remove-new-1'));
      expect(json(editor)).toEqual(
        doc(paragraph(text('Inside, intro')), field('f1', 'age', 'How old?')),
      );

      // Undo takes back the words, and does not bring back the field.
      act(() => {
        editor.commands.undo();
      });
      expect(json(editor)).toEqual(
        doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
      );
      // Redo brings back the words, then the field, as after any Undo.
      act(() => {
        editor.commands.redo();
      });
      expect(blockAt(editor)).toHaveLength(1);
      act(() => {
        editor.commands.redo();
      });
      expect(blockAt(editor)).toHaveLength(2);
      cleanup();
    }
  });

  it('puts in a field below the line of the words selected, which stay, and selects them again when the field is removed unwritten', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Intro words')), field('f1', 'age')),
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      editor.commands.setTextSelection({
        from: 1 + 'Intro '.length,
        to: 1 + 'Intro words'.length,
      });
    });
    press(editor, 'f', { mod: true, shift: true });

    expect(json(editor).content?.slice(0, 2)).toEqual([
      paragraph(text('Intro words')),
      expect.objectContaining({ type: 'fieldBlock' }),
    ]);

    fireEvent.click(await screen.findByTestId('remove-new-1'));

    expect(json(editor)).toEqual(
      doc(paragraph(text('Intro words')), field('f1', 'age')),
    );
    const { from, to } = editor.state.selection;
    expect(editor.state.doc.textBetween(from, to)).toBe('words');
  });

  it('puts the caret at the end of the line before a field that it removes', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('Intro')),
        field('f1', 'age', 'How old?'),
        field('f2', 'name', 'Your name?'),
      ),
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.setNodeSelection(blockAt(editor)[0] ?? 0);
    });

    fireEvent.click(await screen.findByTestId('remove-f1'));

    expect(editor.state.selection.$from.parent.textContent).toBe('Intro');
    expect(editor.state.selection.$from.parentOffset).toBe('Intro'.length);
  });

  it('puts no field in a list, where a field cannot stand, and does not put one anywhere else', async () => {
    const form = doc(
      {
        type: 'bulletList',
        content: [{ type: 'listItem', content: [paragraph(text('One'))] }],
      },
      paragraph(text('After')),
    );
    const view = renderSections({ value: form });
    const editor = await view.editor();

    act(() => {
      editor.commands.setTextSelection(4);
    });
    expect(view.insert().canInsertFieldBlocks).toBe(false);
    expect(view.insert().canInsertConditionalSections).toBe(false);
    press(editor, 'f', { mod: true, shift: true });
    let element: HTMLElement | null = null;
    act(() => {
      element = view
        .commands()
        .insertFieldBlock({ fieldId: 'f9', variable: '' });
    });

    expect(element).toBe(null);
    expect(view.onInsert).not.toHaveBeenCalled();
    expect(json(editor)).toEqual(form);
  });

  it('gives a pasted copy of a field the document already has a new id and no attribute', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?'), paragraph()),
    });
    const editor = await view.editor();

    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
      editor.commands.insertContent([
        field('f1', 'age', 'How old?'),
        field('f2', 'age', 'Your age'),
        field('f3', 'height', 'How tall?'),
      ]);
    });

    expect(
      (json(editor).content ?? [])
        .filter((node) => node.type === 'fieldBlock')
        .map((node) => node.attrs),
    ).toEqual([
      {
        fieldId: 'f1',
        variable: 'age',
        showValidationHints: false,
        inline: false,
        component: '',
      },
      {
        fieldId: 'new-1',
        variable: '',
        showValidationHints: false,
        inline: false,
        component: '',
      },
      {
        fieldId: 'new-2',
        variable: '',
        showValidationHints: false,
        inline: false,
        component: '',
      },
      {
        fieldId: 'f3',
        variable: 'height',
        showValidationHints: false,
        inline: false,
        component: '',
      },
    ]);
  });

  // A node dropped whole arrives selected, as a field copied by a drag does.
  it('keeps a copy that arrives selected as the selection when it gives the copy a new id', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?'), paragraph(text('Outro'))),
    });
    const editor = await view.editor();
    const original = editor.state.doc.nodeAt(blockAt(editor)[0] ?? 0);
    if (original === null) throw new Error('no field');

    act(() => {
      const at = editor.state.doc.content.size;
      const tr = editor.state.tr.insert(at, original);
      editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
    });

    const [, copy] = blockAt(editor);
    expect(editor.state.doc.nodeAt(copy ?? 0)?.attrs).toMatchObject({
      variable: '',
    });
    expect(editor.state.doc.nodeAt(copy ?? 0)?.attrs.fieldId).not.toBe('f1');
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(copy);
  });

  it('keeps the input control chosen for a field without an attribute, in its HTML and through a copy and paste', async () => {
    const chosen = {
      ...field('f1', '', 'How old?'),
      attrs: {
        fieldId: 'f1',
        variable: '',
        showValidationHints: false,
        inline: false,
        component: 'Number',
      },
    };
    const view = renderSections({ value: doc(chosen) });
    const editor = await view.editor();
    const textbox = await view.textbox();

    expect(json(editor)).toEqual(doc(chosen));
    expect(textbox.querySelector('[data-field-id="f1"]')).toBeTruthy();
    const html = copyAll(editor);
    expect(html).toContain('data-component="Number"');
    cleanup();

    const other = renderSections({ value: doc(paragraph(text('Intro'))) });
    const target = await other.editor();
    act(() => {
      target.commands.focus('end');
    });
    paste(target, html);

    expect(
      (json(target).content ?? [])
        .filter((node) => node.type === 'fieldBlock')
        .map((node) => node.attrs),
    ).toEqual([
      {
        fieldId: 'f1',
        variable: '',
        showValidationHints: false,
        inline: false,
        component: 'Number',
      },
    ]);
  });

  it('defaults a field’s input control to none when its HTML has none', async () => {
    const view = renderSections({ value: doc(paragraph(text('Intro'))) });
    const editor = await view.editor();
    act(() => {
      editor.commands.focus('end');
    });
    paste(
      editor,
      '<div data-field-block="" data-field-id="f9" data-variable=""><div data-field-label="">Age?</div><div data-field-hint=""></div></div>',
    );

    const attrs = (json(editor).content ?? []).find(
      (node) => node.type === 'fieldBlock',
    )?.attrs;
    expect(attrs?.component ?? '').toBe('');
    expect(attrs?.inline).toBe(false);
  });

  it('keeps a field’s question beside its answer, in its HTML and through a copy and paste', async () => {
    const inline = {
      ...field('f1', 'age', 'How old?'),
      attrs: {
        fieldId: 'f1',
        variable: 'age',
        showValidationHints: false,
        inline: true,
        component: '',
      },
    };
    const view = renderSections({ value: doc(inline) });
    const editor = await view.editor();

    expect(json(editor)).toEqual(doc(inline));
    const html = copyAll(editor);
    expect(html).toContain('data-inline="true"');
    cleanup();

    const other = renderSections({ value: doc(paragraph(text('Intro'))) });
    const target = await other.editor();
    act(() => {
      target.commands.focus('end');
    });
    paste(target, html);

    expect(
      (json(target).content ?? []).find((node) => node.type === 'fieldBlock')
        ?.attrs,
    ).toMatchObject({ fieldId: 'f1', variable: 'age', inline: true });
  });

  it('does not take back a field put in at the caret once an input control is chosen for it', async () => {
    const view = renderSections({ value: doc(paragraph(text('Intro'))) });
    const editor = await view.editor();
    act(() => {
      editor.commands.focus();
      editor.commands.setTextSelection(1 + 'In'.length);
    });
    act(() => {
      view.commands().insertFieldBlock({ fieldId: 'new-1', variable: '' });
    });
    const [position] = blockAt(editor);
    if (position === undefined) throw new Error('no field');
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setNodeAttribute(position, 'component', 'Number'),
      );
    });

    fireEvent.click(await screen.findByTestId('remove-new-1'));

    // Removed as a field that was worked on: it is not taken back, so the line
    // that came in below it stays.
    expect(blockAt(editor)).toHaveLength(0);
    expect(json(editor)).not.toEqual(doc(paragraph(text('Intro'))));
  });

  it('keeps a field’s id when it is moved', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
    });
    const editor = await view.editor();

    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, blockAt(editor)[0] ?? 0),
        ),
      );
    });
    press(editor, 'ArrowUp', { mod: true, shift: true });

    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?'), paragraph(text('Intro'))),
    );
  });

  it('brings back a removed field, with its label, in one undo', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('Intro')),
        field('f1', 'age', 'How old?', 'In years'),
      ),
    });
    const editor = await view.editor();

    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, blockAt(editor)[0] ?? 0),
        ),
      );
    });
    press(editor, 'Backspace');
    expect(json(editor)).toEqual(doc(paragraph(text('Intro'))));

    act(() => {
      editor.commands.undo();
    });
    expect(json(editor)).toEqual(
      doc(paragraph(text('Intro')), field('f1', 'age', 'How old?', 'In years')),
    );
  });

  it('starts a paragraph below a selected field when text is typed over it', async () => {
    const view = renderSections({
      value: doc(field('f1', 'age', 'How old?')),
    });
    const editor = await view.editor();

    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)),
      );
    });
    act(() => {
      editor.view.someProp('handleTextInput', (handle) =>
        handle(editor.view, 0, 0, 'N', () => editor.state.tr),
      );
    });

    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?'), paragraph(text('N'))),
    );
  });

  it('tells its view when it is the selection', async () => {
    const view = renderSections({
      value: doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
    });
    const textbox = await view.textbox();
    const editor = await view.editor();
    const fieldView = () => textbox.querySelector('[data-testid="field-f1"]');
    expect(fieldView()).toHaveAttribute('data-view-selected', 'false');

    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, blockAt(editor)[0] ?? 0),
        ),
      );
    });

    await waitFor(() =>
      expect(fieldView()).toHaveAttribute('data-view-selected', 'true'),
    );
    expect(textbox.querySelector('[data-field-id="f1"]')).toHaveAttribute(
      'data-selected',
    );
  });

  // A host can send back the document the editor shows without the
  // attributes that have their default values (here a field with no input
  // control). It is the same document, and the field that the researcher
  // selected, whose settings may be open, stays selected.
  it('stays selected when the host sends back the same document without the default attributes', async () => {
    const shown = doc(
      paragraph(text('Intro!')),
      field('f1', 'age', 'How old?'),
      paragraph(text('Outro')),
    );
    const view = renderSections({
      value: doc(
        paragraph(text('Intro')),
        field('f1', 'age', 'How old?'),
        paragraph(text('Outro')),
      ),
    });
    const textbox = await view.textbox();
    const editor = await view.editor();
    // An edit, which the same document coming back does not take out of
    // the history.
    act(() => {
      editor.view.dispatch(editor.state.tr.insertText('!', 1 + 'Intro'.length));
    });
    const position = blockAt(editor)[0] ?? 0;
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, position),
        ),
      );
    });
    const frame = () => textbox.querySelector('[data-field-id="f1"]');
    await waitFor(() => expect(frame()).toHaveAttribute('data-selected'));

    const { component: _default, ...attrs } = field('f1', 'age', 'How old?')
      .attrs as Record<string, unknown>;
    view.change({
      value: doc(
        paragraph(text('Intro!')),
        { ...field('f1', 'age', 'How old?'), attrs },
        paragraph(text('Outro')),
      ),
    });

    await waitFor(() => expect(editor.getJSON()).toEqual(shown));
    expect(editor.can().undo()).toBe(true);
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(position);
    expect(frame()).toHaveAttribute('data-selected');
  });

  // Only what the host changed is replaced, so a selection that the change
  // does not reach stays where it is.
  it('stays selected when the host changes the text around it', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('Intro')),
        field('f1', 'age', 'How old?'),
        paragraph(text('Outro')),
      ),
    });
    const textbox = await view.textbox();
    const editor = await view.editor();
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, blockAt(editor)[0] ?? 0),
        ),
      );
    });

    view.change({
      value: doc(
        paragraph(text('A longer introduction')),
        field('f1', 'age', 'How old?'),
        paragraph(text('Outro, changed')),
      ),
    });

    await waitFor(() =>
      expect(editor.state.doc.textContent).toContain('Outro, changed'),
    );
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(blockAt(editor)[0]);
    expect(textbox.querySelector('[data-field-id="f1"]')).toHaveAttribute(
      'data-selected',
    );
  });

  // A field's settings change its attributes through its view's `update`
  // (its attribute, Show validation hints, whether the question is beside
  // the answer, the input control of a field
  // without an attribute), with the field selected while they are open.
  it('stays selected when its view changes its attributes', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('Intro')),
        field('f1', 'age', 'How old?'),
        paragraph(text('Outro')),
      ),
      fieldBlocks: {
        View: ({ attributes, content, update }) => (
          <div data-testid={`field-${attributes.fieldId}`}>
            <button
              type="button"
              contentEditable={false}
              onClick={() => update({ showValidationHints: true })}
            >
              Show validation hints
            </button>
            <button
              type="button"
              contentEditable={false}
              onClick={() => update({ inline: true })}
            >
              Show the question beside the answer
            </button>
            <button
              type="button"
              contentEditable={false}
              onClick={() => update({ variable: 'height' })}
            >
              Choose height
            </button>
            {content}
          </div>
        ),
      },
    });
    const textbox = await view.textbox();
    const editor = await view.editor();
    const position = blockAt(editor)[0] ?? 0;
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          NodeSelection.create(editor.state.doc, position),
        ),
      );
    });
    const frame = () => textbox.querySelector('[data-field-id="f1"]');
    await waitFor(() => expect(frame()).toHaveAttribute('data-selected'));

    for (const name of [
      'Show validation hints',
      'Show the question beside the answer',
      'Choose height',
    ]) {
      fireEvent.click(screen.getByRole('button', { name }));
      expect(editor.state.selection).toBeInstanceOf(NodeSelection);
      expect(editor.state.selection.from).toBe(position);
    }
    expect(editor.state.doc.nodeAt(position)?.attrs).toMatchObject({
      showValidationHints: true,
      inline: true,
      variable: 'height',
    });
    await waitFor(() => expect(frame()).toHaveAttribute('data-selected'));
  });

  it('is put in by the insert tools with the caret in its label, and gives back its frame', async () => {
    const view = renderSections({ value: doc(paragraph(text('Intro'))) });
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(3);
    });

    let element: HTMLElement | null = null;
    act(() => {
      element = view
        .commands()
        .insertFieldBlock({ fieldId: 'f9', variable: 'age' });
    });

    expect(element).toBeInstanceOf(HTMLElement);
    // The caret was inside the line: the field goes below the whole line, with
    // a line to type in after it.
    expect(json(editor)).toEqual(
      doc(paragraph(text('Intro')), field('f9', 'age'), paragraph()),
    );
    expect(editor.state.selection.$from.parent.type.name).toBe('fieldLabel');
  });

  it('cannot be put in a field that holds none', async () => {
    const view = renderSections({
      fieldBlocks: null,
      conditionalSections: null,
    });
    const editor = await view.editor();

    expect(view.insert().canInsertFieldBlocks).toBe(false);
    expect(
      view.commands().insertFieldBlock({ fieldId: 'f', variable: '' }),
    ).toBe(null);
    press(editor, 'f', { mod: true, shift: true });
    expect(json(editor)).toEqual(doc(paragraph(text('Hello'))));
  });
});

describe('the toolbar and keys in a field’s question and hint', () => {
  const FORM = doc(paragraph(text('Intro')), field('f1', 'age', 'How old?'));
  const renderForm = () =>
    renderSections({
      value: FORM,
      toolbarOptions: {
        headings: true,
        lists: true,
        thematicBreak: true,
        links: true,
      },
    });
  const control = (name: string | RegExp) =>
    within(screen.getByRole('toolbar')).getByRole('button', { name });
  const BLOCK_CONTROLS = [/^Text style:/, 'List', 'Add link'];
  const offersRule = (user: UserEvent) =>
    menuOffers(user, 'Insert', /^Horizontal line/);

  it('offers no control that changes a line in a question or hint, and every control in a paragraph', async () => {
    const user = userEvent.setup();
    const view = renderForm();
    const editor = await view.editor();

    for (const part of ['fieldLabel', 'fieldHint'] as const) {
      caretIn(editor, part);
      for (const name of BLOCK_CONTROLS) {
        expect(control(name)).toHaveAttribute('aria-disabled', 'true');
      }
      // A rule goes below the field.
      expect(await offersRule(user)).toBe(true);
      expect(control('Bold')).not.toHaveAttribute('aria-disabled', 'true');
      expect(control('Italic')).not.toHaveAttribute('aria-disabled', 'true');
    }

    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 3)),
      );
    });
    for (const name of [...BLOCK_CONTROLS, 'Bold', 'Italic']) {
      expect(control(name)).not.toHaveAttribute('aria-disabled', 'true');
    }
    expect(await offersRule(user)).toBe(true);
  });

  it('offers a rule after a selected field, but not text style, a list or a link, and adds no step to the history for them', async () => {
    const view = renderForm();
    const editor = await view.editor();
    const [position] = blockAt(editor);
    act(() => {
      editor.commands.setNodeSelection(position ?? 0);
    });
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);

    for (const name of BLOCK_CONTROLS) {
      expect(control(name)).toHaveAttribute('aria-disabled', 'true');
    }
    expect(await offersRule(userEvent.setup())).toBe(true);

    const before = editor.state.doc;
    act(() => {
      editor.commands.toggleBulletList();
      editor.commands.toggleOrderedList();
      editor.commands.toggleHeading({ level: 1 });
      editor.commands.setParagraph();
    });
    fireEvent.keyDown(editor.view.dom, {
      key: '1',
      ctrlKey: true,
      altKey: true,
    });
    press(editor, '8', { mod: true, shift: true });
    press(editor, '7', { mod: true, shift: true });
    expect(editor.state.doc).toBe(before);
    expect(editor.can().undo()).toBe(false);

    // Bold and Italic act on the words of its question and hint.
    expect(control('Bold')).not.toHaveAttribute('aria-disabled', 'true');
    act(() => {
      editor.commands.toggleBold();
    });
    expect(editor.state.doc.child(1).child(0).firstChild?.marks).toEqual([
      editor.schema.marks.bold?.create(),
    ]);

    // A rule goes in after the field.
    act(() => {
      editor.commands.setNodeSelection(position ?? 0);
      editor.commands.setHorizontalRule();
    });
    expect(editor.state.doc.child(2).type.name).toBe('horizontalRule');
  });

  it('makes a selected line a heading or a list', async () => {
    const view = renderForm();
    const editor = await view.editor();
    act(() => {
      editor.commands.setNodeSelection(0);
    });
    expect(control(/^Text style:/)).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    const user = userEvent.setup();
    for (const kind of [/^Bullet list/, /^Numbered list/]) {
      expect(await menuOffers(user, 'List', kind)).toBe(true);
    }
    act(() => {
      editor.commands.toggleBulletList();
    });
    expect(editor.state.doc.child(0).type.name).toBe('bulletList');
  });

  it('opens with the caret nobody placed at the end of the text, where every control is available, in a form that ends in a field', async () => {
    for (const form of [
      FORM,
      doc(field('f1', 'age', 'How old?'), field('f2', 'name', 'Your name?')),
    ]) {
      const view = renderSections({
        value: form,
        versions: { onActivate: () => undefined, settings: [] },
        toolbarOptions: {
          headings: true,
          lists: true,
          thematicBreak: true,
          links: true,
        },
      });
      const editor = await view.editor();
      const { selection, doc: opened } = editor.state;
      expect(selection.from).toBe(opened.content.size);
      expect(selection.$from.parent.type.name).toBe('doc');
      for (const name of [...BLOCK_CONTROLS, 'Bold', 'Italic']) {
        expect(control(name)).not.toHaveAttribute('aria-disabled', 'true');
      }
      expect(view.insert().canInsertVersions).toBe(true);
      expect(await offersRule(userEvent.setup())).toBe(true);
      cleanup();
    }
  });

  it('puts what the toolbar adds before the text is clicked at the end of the text', async () => {
    const atEnd = async (
      act_: (
        view: ReturnType<typeof renderSections>,
        editor: Awaited<
          ReturnType<ReturnType<typeof renderSections>['editor']>
        >,
      ) => void,
    ) => {
      const view = renderSections({
        value: FORM,
        versions: { onActivate: () => undefined, settings: [] },
        toolbarOptions: { headings: true, lists: true },
      });
      const editor = await view.editor();
      act(() => act_(view, editor));
      const result = json(editor).content ?? [];
      cleanup();
      return result;
    };

    // A field, after the last field, with a line below it.
    const withField = await atEnd((view) => {
      view.commands().insertFieldBlock({ fieldId: 'new-1', variable: '' });
    });
    expect(withField.map((node) => node.type)).toEqual([
      'paragraph',
      'fieldBlock',
      'fieldBlock',
      'paragraph',
    ]);
    expect(withField[2]?.attrs?.fieldId).toBe('new-1');

    // A heading, a list, and conditional text, each on a new line at the end.
    const withHeading = await atEnd((_view, editor) => {
      editor.commands.toggleHeading({ level: 2 });
    });
    expect(withHeading.map((node) => node.type)).toEqual([
      'paragraph',
      'fieldBlock',
      'heading',
    ]);
    const withList = await atEnd((_view, editor) => {
      editor.commands.toggleBulletList();
    });
    expect(withList.map((node) => node.type)).toEqual([
      'paragraph',
      'fieldBlock',
      'bulletList',
    ]);
    const withLogic = await atEnd((view) => {
      view.commands().insertVersions({
        meta: { kind: 'test' },
        versions: [
          { key: 'a', label: 'A' },
          { key: 'b', label: 'B' },
        ],
      });
    });
    expect(withLogic.map((node) => node.type)).toEqual([
      'paragraph',
      'fieldBlock',
      'paragraph',
    ]);
    expect(withLogic[2]?.content?.[0]?.type).toBe('versions');

    // Bold, then typing: bold words on a new line at the end.
    const withBold = await atEnd((_view, editor) => {
      editor.commands.toggleBold();
      editor.view.dispatch(editor.state.tr.insertText('Hi'));
    });
    expect(withBold[2]).toEqual(
      paragraph({ ...text('Hi'), marks: [{ type: 'bold' }] }),
    );
  });

  it('puts the caret nobody placed at the end of a document the host replaces', async () => {
    const view = renderForm();
    const editor = await view.editor();
    view.change({
      value: doc(
        paragraph(text('Intro')),
        field('f1', 'age', 'How old?'),
        field('f2', 'name', 'Your name?'),
      ),
    });
    await waitFor(() => expect(blockAt(editor)).toHaveLength(2));
    expect(editor.state.selection.from).toBe(editor.state.doc.content.size);
    for (const name of BLOCK_CONTROLS) {
      expect(control(name)).not.toHaveAttribute('aria-disabled', 'true');
    }
  });

  it('makes no heading, list or rule from a key or typed text in a question, and no step in the history', async () => {
    const view = renderForm();
    const editor = await view.editor();
    caretIn(editor, 'fieldLabel', 'How old?'.length);

    // Heading 1, Bullet list and Numbered list.
    fireEvent.keyDown(editor.view.dom, {
      key: '1',
      ctrlKey: true,
      altKey: true,
    });
    press(editor, '8', { mod: true, shift: true });
    press(editor, '7', { mod: true, shift: true });
    act(() => {
      editor.commands.setHorizontalRule();
    });
    // `---` typed at the start of an empty question.
    act(() => {
      editor.commands.setContent(
        doc(paragraph(text('Intro')), field('f1', 'age')),
      );
    });
    caretIn(editor, 'fieldLabel');
    for (const character of '---') {
      act(() => {
        const { from, to } = editor.state.selection;
        const handled = editor.view.someProp('handleTextInput', (handle) =>
          handle(editor.view, from, to, character, () =>
            editor.state.tr.insertText(character, from, to),
          ),
        );
        if (handled !== true) {
          editor.view.dispatch(editor.state.tr.insertText(character, from, to));
        }
      });
    }

    expect(json(editor)).toEqual(
      doc(paragraph(text('Intro')), {
        ...field('f1', 'age'),
        content: [
          { type: 'fieldLabel', content: [text('---')] },
          { type: 'fieldHint' },
        ],
      }),
    );
    act(() => {
      editor.commands.setContent(FORM);
    });
    caretIn(editor, 'fieldLabel', 2);
    const before = editor.state.doc;
    fireEvent.keyDown(editor.view.dom, {
      key: '1',
      ctrlKey: true,
      altKey: true,
    });
    press(editor, '8', { mod: true, shift: true });
    expect(editor.state.doc).toBe(before);
  });
});

describe('a field block with no text', () => {
  const noText = { fieldBlocks: { text: 'none' } } as const;
  /** A field block as a field with no text holds it. */
  const atom = (fieldId: string, variable: string): JSONContent => ({
    type: 'fieldBlock',
    attrs: {
      fieldId,
      variable,
      showValidationHints: false,
      inline: false,
      component: '',
    },
  });

  it('is one unit without a label or hint, and its view is given no text', async () => {
    const document = doc(paragraph(text('Intro')), atom('f1', 'age'));
    const view = renderSections({ ...noText, value: document });
    const textbox = await view.textbox();

    expect(json(await view.editor())).toEqual(document);
    expect(textbox.querySelector('[data-field-label]')).toBe(null);
    expect(textbox.querySelector('[data-field-text]')).toBe(null);
    expect(screen.getByTestId('field-f1')).toHaveAttribute(
      'data-view-empty',
      'true',
    );
  });

  it('opens a document whose fields contain their text without the text', async () => {
    const view = renderSections({
      ...noText,
      value: doc(paragraph(text('Intro')), field('f1', 'age', 'How old?')),
    });

    expect(json(await view.editor())).toEqual(
      doc(paragraph(text('Intro')), atom('f1', 'age')),
    );
  });

  it('is put in without text, by the insert tools and by Mod-Shift-F', async () => {
    const view = renderSections({
      ...noText,
      value: doc(paragraph(text('Intro'))),
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(3);
    });
    act(() => {
      view.commands().insertFieldBlock({ fieldId: 'f9', variable: 'age' });
    });
    expect(json(editor)).toEqual(
      doc(paragraph(text('Intro')), atom('f9', 'age'), paragraph()),
    );

    act(() => {
      editor.commands.focus('end');
    });
    press(editor, 'f', { mod: true, shift: true });
    expect(view.onInsert).toHaveBeenCalledWith(
      expect.objectContaining({ fieldId: 'new-1', origin: 'keyboard' }),
    );
    expect(
      (json(editor).content ?? []).filter((node) => node.type === 'fieldBlock'),
    ).toEqual([atom('f9', 'age'), atom('new-1', '')]);
  });

  it('has no place for the caret inside it', async () => {
    const view = renderSections({
      ...noText,
      value: doc(
        paragraph(text('Intro')),
        atom('f1', 'age'),
        paragraph(text('Outro')),
      ),
    });
    const editor = await view.editor();

    // ProseMirror moves the caret over an atom, and has no position in it.
    expect(editor.schema.nodes.fieldBlock?.isAtom).toBe(true);
    const parents = new Set<string>();
    for (
      let position = 0;
      position <= editor.state.doc.content.size;
      position += 1
    ) {
      parents.add(editor.state.doc.resolve(position).parent.type.name);
    }
    expect([...parents].toSorted()).toEqual(['doc', 'paragraph']);
  });

  it('arrives without its text when pasted from a field whose blocks contain it, and the other way round', async () => {
    const withText = renderSections({
      value: doc(
        paragraph(text('Intro')),
        field('f1', 'age', 'How old?', 'In years'),
      ),
    });
    const copiedWithText = copyAll(await withText.editor());
    cleanup();

    const withoutText = renderSections({
      ...noText,
      value: doc(paragraph()),
    });
    const target = await withoutText.editor();
    paste(target, copiedWithText);
    expect(json(target)).toEqual(
      doc(paragraph(text('Intro')), atom('f1', 'age')),
    );
    const copiedWithoutText = copyAll(target);
    cleanup();

    const back = renderSections({ value: doc(paragraph()) });
    const into = await back.editor();
    paste(into, copiedWithoutText);
    // The field keeps its identity; with no text of its own from the host,
    // its label and hint arrive empty.
    expect(json(into)).toEqual(
      doc(paragraph(text('Intro')), field('f1', 'age')),
    );
  });

  it('takes its field’s own text from the host when it arrives in a field whose blocks contain text', async () => {
    const textOf = (fieldId: string) =>
      fieldId === 'f1'
        ? field('f1', 'age', '¿Cuántos años?').content
        : undefined;
    const view = renderSections({
      fieldBlocks: { textOf },
      value: doc(field('f2', 'town', 'Where?'), paragraph()),
    });
    const editor = await view.editor();

    act(() => {
      editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    });
    const block = (fieldId: string, variable: string, inside = '') =>
      `<div data-field-block="" data-field-id="${fieldId}" data-variable="${variable}">${inside}</div>`;
    paste(
      editor,
      [
        block('f1', 'age'),
        // Already in the document: a new field, which has no text to take.
        block('f2', 'town'),
        // A field with text of its own keeps it.
        block(
          'f3',
          'height',
          '<div data-field-label="">How tall?</div><div data-field-hint=""></div>',
        ),
      ].join(''),
    );

    expect(
      (json(editor).content ?? []).filter((node) => node.type === 'fieldBlock'),
    ).toEqual([
      field('f2', 'town', 'Where?'),
      field('f1', 'age', '¿Cuántos años?'),
      field('new-1', ''),
      field('f3', 'height', 'How tall?'),
    ]);
    // One edit: Undo takes the pasted fields and their text out together.
    act(() => {
      editor.commands.undo();
    });
    expect(json(editor)).toEqual(
      doc(field('f2', 'town', 'Where?'), paragraph()),
    );
  });
});
