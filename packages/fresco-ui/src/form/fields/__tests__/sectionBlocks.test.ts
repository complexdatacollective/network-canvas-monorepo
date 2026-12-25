import { act } from '@testing-library/react';
import type { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';

import { showBlockDrag } from '../richText/blockDrag';
import { moveBlockTo } from '../richText/sectionBlocks';
import {
  sectionCase,
  doc,
  field,
  json,
  conditionalSection,
  paragraph,
  press,
  renderSections,
  text,
} from './sectionEditor';

const IF = { kind: 'conditions' };

/** Selects the field block with `fieldId`, whole. */
const selectField = (editor: Editor, fieldId: string) => {
  let at: number | undefined;
  editor.state.doc.descendants((node, position) => {
    if (node.type.name === 'fieldBlock' && node.attrs.fieldId === fieldId) {
      at = position;
    }
  });
  if (at === undefined) throw new Error(`no field ${fieldId}`);
  const position = at;
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(
        NodeSelection.create(editor.state.doc, position),
      ),
    );
  });
};

const up = (editor: Editor) =>
  press(editor, 'ArrowUp', { mod: true, shift: true });
const down = (editor: Editor) =>
  press(editor, 'ArrowDown', { mod: true, shift: true });

const selectedFieldId = (editor: Editor): unknown => {
  const { selection } = editor.state;
  return selection instanceof NodeSelection
    ? selection.node.attrs.fieldId
    : selection.$from.node(selection.$from.depth - 1).attrs.fieldId;
};

describe('moving a section from the keyboard', () => {
  it('moves a selected field past the blocks beside it, and keeps it selected', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('One')),
        field('f1', 'age', 'How old?'),
        paragraph(text('Two')),
      ),
    });
    const editor = await view.editor();
    selectField(editor, 'f1');

    down(editor);
    expect(json(editor)).toEqual(
      doc(
        paragraph(text('One')),
        paragraph(text('Two')),
        field('f1', 'age', 'How old?'),
      ),
    );
    expect(selectedFieldId(editor)).toBe('f1');

    // Nothing below the last block: it stays.
    down(editor);
    expect(json(editor)).toEqual(
      doc(
        paragraph(text('One')),
        paragraph(text('Two')),
        field('f1', 'age', 'How old?'),
      ),
    );

    up(editor);
    up(editor);
    expect(json(editor)).toEqual(
      doc(
        field('f1', 'age', 'How old?'),
        paragraph(text('One')),
        paragraph(text('Two')),
      ),
    );
  });

  it('moves the field the caret is in, keeping the caret where it was in the text', async () => {
    const view = renderSections({
      value: doc(paragraph(text('One')), field('f1', 'age', 'How old?')),
    });
    const editor = await view.editor();
    // Three letters into the label.
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(
          TextSelection.create(editor.state.doc, 10),
        ),
      );
    });

    up(editor);

    expect(json(editor)).toEqual(
      doc(field('f1', 'age', 'How old?'), paragraph(text('One'))),
    );
    const { $from } = editor.state.selection;
    expect($from.parent.type.name).toBe('fieldLabel');
    expect($from.parentOffset).toBe(3);
  });

  it('moves a field into a conditional section’s cases, through them, and out again', async () => {
    const view = renderSections({
      value: doc(
        field('f1', 'age', 'How old?'),
        conditionalSection(
          IF,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise'),
        ),
        paragraph(text('After')),
      ),
    });
    const editor = await view.editor();
    selectField(editor, 'f1');

    // Into the first case, at its start.
    down(editor);
    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          IF,
          sectionCase(
            'if',
            field('f1', 'age', 'How old?'),
            paragraph(text('Shown if')),
          ),
          sectionCase('otherwise'),
        ),
        paragraph(text('After')),
      ),
    );

    down(editor);
    down(editor);
    // Into the next case, which contained only an empty line: the field
    // takes the place of the line.
    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          IF,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise', field('f1', 'age', 'How old?')),
        ),
        paragraph(text('After')),
      ),
    );

    down(editor);
    // Out of the last case, which is left an empty line.
    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          IF,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise', paragraph()),
        ),
        field('f1', 'age', 'How old?'),
        paragraph(text('After')),
      ),
    );
    expect(selectedFieldId(editor)).toBe('f1');

    // And back in, in place of the empty line again.
    up(editor);
    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          IF,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise', field('f1', 'age', 'How old?')),
        ),
        paragraph(text('After')),
      ),
    );
  });

  it('moves a whole conditional section, with what it holds', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('One')),
        conditionalSection(
          IF,
          sectionCase('if', field('f1', 'age', 'How old?')),
        ),
      ),
    });
    const editor = await view.editor();
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 5)),
      );
    });

    up(editor);

    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          IF,
          sectionCase('if', field('f1', 'age', 'How old?')),
        ),
        paragraph(text('One')),
      ),
    );
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  it('moves in one undoable edit', async () => {
    const view = renderSections({
      value: doc(paragraph(text('One')), field('f1', 'age', 'How old?')),
    });
    const editor = await view.editor();
    selectField(editor, 'f1');

    up(editor);
    act(() => {
      editor.commands.undo();
    });

    expect(json(editor)).toEqual(
      doc(paragraph(text('One')), field('f1', 'age', 'How old?')),
    );
  });
});

const bulletList = (...items: string[]) => ({
  type: 'bulletList',
  content: items.map((item) => ({
    type: 'listItem',
    content: [paragraph(text(item))],
  })),
});

const caretAt = (editor: Editor, position: number) => {
  act(() => {
    editor.view.dispatch(
      editor.state.tr.setSelection(
        TextSelection.create(editor.state.doc, position),
      ),
    );
  });
};

describe('moving any block from the keyboard', () => {
  it('moves the paragraph the caret is in, keeping the caret in it', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('One')),
        paragraph(text('Two')),
        field('f1', 'age', 'How old?'),
      ),
    });
    const editor = await view.editor();
    // Two letters into "Two".
    caretAt(editor, 8);

    down(editor);
    expect(json(editor)).toEqual(
      doc(
        paragraph(text('One')),
        field('f1', 'age', 'How old?'),
        paragraph(text('Two')),
      ),
    );
    const { $from } = editor.state.selection;
    expect($from.parent.textContent).toBe('Two');
    expect($from.parentOffset).toBe(2);
  });

  it('moves a whole list as one block, from the caret in any of its items', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('Intro')),
        bulletList('Apples', 'Pears'),
        paragraph(text('After')),
      ),
    });
    const editor = await view.editor();
    // In "Pears", the list's second item.
    let pears = 0;
    editor.state.doc.descendants((node, position) => {
      if (node.isText && node.text === 'Pears') pears = position;
    });
    caretAt(editor, pears + 1);

    up(editor);
    expect(json(editor)).toEqual(
      doc(
        bulletList('Apples', 'Pears'),
        paragraph(text('Intro')),
        paragraph(text('After')),
      ),
    );
    // The item did not leave its list.
    expect(editor.state.selection.$from.parent.textContent).toBe('Pears');
  });

  it('moves a selected paragraph and keeps it selected', async () => {
    const view = renderSections({
      value: doc(paragraph(text('One')), paragraph(text('Two'))),
    });
    const editor = await view.editor();
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 5)),
      );
    });

    up(editor);
    expect(json(editor)).toEqual(
      doc(paragraph(text('Two')), paragraph(text('One'))),
    );
    const { selection } = editor.state;
    expect(selection).toBeInstanceOf(NodeSelection);
    expect(selection.from).toBe(0);
  });
});

describe('announcing a block moved from the keyboard', () => {
  /** What the polite live region outside the editor says now. */
  const said = () =>
    [...document.body.querySelectorAll('[role="status"][aria-live="polite"]')]
      .map((region) => region.textContent ?? '')
      .filter((words) => words !== '');

  it('says what moved and where it is now, in English', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('One')),
        paragraph(text('Two')),
        field('f1', 'age', 'How old?'),
      ),
    });
    const editor = await view.editor();
    caretAt(editor, 6);

    down(editor);
    expect(said()).toEqual(['Paragraph moved down, position 3 of 3.']);
    const region = document.body.querySelector('[role="status"]');
    expect(region?.getAttribute('lang')).toBe('en');
    // Outside the frames, which are hidden from assistive technology.
    expect(region?.closest('[aria-hidden]')).toBeNull();

    selectField(editor, 'f1');
    up(editor);
    expect(said()).toEqual(['Field moved up, position 1 of 3.']);
  });

  it('says a block at the top or the bottom cannot move further, and changes nothing', async () => {
    const view = renderSections({
      value: doc(paragraph(text('One')), paragraph(text('Two'))),
    });
    const editor = await view.editor();
    const before = json(editor);
    caretAt(editor, 2);

    up(editor);
    expect(said()).toEqual(['The paragraph is already at the top.']);
    expect(json(editor)).toEqual(before);

    caretAt(editor, 7);
    down(editor);
    expect(said()).toEqual(['The paragraph is already at the bottom.']);
    expect(json(editor)).toEqual(before);
  });

  it('names the keys that select, move and put in blocks on the editor', async () => {
    const view = renderSections({ value: doc(paragraph(text('One'))) });
    const editor = await view.editor();
    // Mod is Control in jsdom, as `navigator.platform` is empty.
    expect(editor.view.dom.getAttribute('aria-keyshortcuts')).toBe(
      'Escape Control+Shift+ArrowUp Control+Shift+ArrowDown Control+Shift+F',
    );
  });

  it('names no key for a field where the document has no fields', async () => {
    const view = renderSections({
      fieldBlocks: null,
      value: doc(paragraph(text('One'))),
    });
    const editor = await view.editor();
    expect(editor.view.dom.getAttribute('aria-keyshortcuts')).toBe(
      'Escape Control+Shift+ArrowUp Control+Shift+ArrowDown',
    );
  });

  it('describes the keys in words, in English, after what the caller describes', async () => {
    const caller = document.createElement('p');
    caller.id = 'content-hint';
    caller.textContent = 'Write the form.';
    document.body.append(caller);
    try {
      const view = renderSections({
        'aria-describedby': 'content-hint',
        'value': doc(paragraph(text('One'))),
      });
      const textbox = await view.textbox();
      expect(textbox).toHaveAccessibleDescription(
        'Write the form. Press Escape to select the block that you are in. ' +
          'If the block has settings, press Tab to reach them, or Enter to open them. ' +
          'Press Control+Shift+Up Arrow or Control+Shift+Down Arrow to move the block. ' +
          'Press Control+Shift+F to add a field.',
      );
      const ids = textbox.getAttribute('aria-describedby')?.split(' ') ?? [];
      const description = document.getElementById(ids[1] ?? '');
      expect(description?.getAttribute('lang')).toBe('en');
      // Outside the frames, which are hidden from assistive technology.
      expect(description?.closest('[aria-hidden]')).toBeNull();
    } finally {
      caller.remove();
    }
  });

  it('describes no key for a field where the document has no fields', async () => {
    const view = renderSections({
      fieldBlocks: null,
      value: doc(paragraph(text('One'))),
    });
    expect(await view.textbox()).toHaveAccessibleDescription(
      'Press Escape to select the block that you are in. ' +
        'If the block has settings, press Tab to reach them, or Enter to open them. ' +
        'Press Control+Shift+Up Arrow or Control+Shift+Down Arrow to move the block.',
    );
  });

  it('describes no keys where the blocks cannot be changed', async () => {
    const view = renderSections({
      readOnly: true,
      value: doc(paragraph(text('One'))),
    });
    const textbox = await view.textbox();
    expect(textbox).not.toHaveAttribute('aria-describedby');
    // Nor does it name keys that would do nothing there.
    expect(textbox).toHaveAttribute('contenteditable', 'false');
    expect(textbox).not.toHaveAttribute('aria-keyshortcuts');
  });

  it('names and describes the keys only while the blocks can be changed', async () => {
    const view = renderSections({ value: doc(paragraph(text('One'))) });
    const textbox = await view.textbox();
    expect(textbox).toHaveAttribute('aria-keyshortcuts');
    expect(textbox).toHaveAttribute('aria-describedby');

    act(() => view.change({ disabled: true }));
    expect(textbox).not.toHaveAttribute('aria-keyshortcuts');
    expect(textbox).not.toHaveAttribute('aria-describedby');

    act(() => view.change({ disabled: false }));
    expect(textbox).toHaveAttribute(
      'aria-keyshortcuts',
      'Escape Control+Shift+ArrowUp Control+Shift+ArrowDown Control+Shift+F',
    );
    expect(textbox).toHaveAttribute('aria-describedby');
  });
});

describe('dragging a block by its handle', () => {
  it('shows where the block would go without changing the document', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('One')),
        field('f1', 'age', 'How old?'),
        paragraph(text('Two')),
      ),
    });
    const editor = await view.editor();
    const before = json(editor);
    const changes = view.onChange.mock.calls.length;

    // The field (at 5) would go after "Two" (which ends at the end of the
    // document).
    act(() => {
      showBlockDrag(editor.view, {
        from: 5,
        to: editor.state.doc.content.size,
      });
    });

    const dragged = editor.view.dom.querySelector('[data-block-dragged]');
    expect(dragged).not.toBeNull();
    expect(dragged?.getAttribute('style')).toContain('display: none');
    const preview = editor.view.dom.querySelector('[data-block-drop-preview]');
    expect(preview).not.toBeNull();
    // The copy stands after the last paragraph, and is nothing to reach.
    expect(editor.view.dom.lastElementChild).toBe(preview);
    expect(preview?.getAttribute('aria-hidden')).toBe('true');
    expect(preview?.querySelector('[id]')).toBeNull();
    expect(json(editor)).toEqual(before);
    expect(view.onChange.mock.calls.length).toBe(changes);

    act(() => showBlockDrag(editor.view, null));
    expect(editor.view.dom.querySelector('[data-block-dragged]')).toBeNull();
    expect(
      editor.view.dom.querySelector('[data-block-drop-preview]'),
    ).toBeNull();
  });

  it('moves the block where it is dropped as one edit, into a case too', async () => {
    const view = renderSections({
      value: doc(
        paragraph(text('One')),
        field('f1', 'age', 'How old?'),
        conditionalSection(IF, sectionCase('if', paragraph(text('Inside')))),
        paragraph(text('Two')),
      ),
    });
    const editor = await view.editor();
    const before = json(editor);
    const fieldAt = 5;
    const fieldSize = editor.state.doc.nodeAt(fieldAt)?.nodeSize ?? 0;
    const logicAt = fieldAt + fieldSize;
    // The start of the case: inside the conditional section, inside the case.
    const caseStart = logicAt + 2;

    act(() => {
      showBlockDrag(editor.view, { from: fieldAt, to: caseStart });
      expect(moveBlockTo(editor.view, fieldAt, caseStart)).toBe(true);
    });

    expect(json(editor)).toEqual(
      doc(
        paragraph(text('One')),
        conditionalSection(
          IF,
          sectionCase(
            'if',
            field('f1', 'age', 'How old?'),
            paragraph(text('Inside')),
          ),
        ),
        paragraph(text('Two')),
      ),
    );
    expect(selectedFieldId(editor)).toBe('f1');
    // The drag is over: nothing is hidden or shown any more.
    expect(editor.view.dom.querySelector('[data-block-dragged]')).toBeNull();

    // One Undo puts it back.
    act(() => {
      editor.commands.undo();
    });
    expect(json(editor)).toEqual(before);
  });

  // Dropped below the empty line or above it: the line goes either way.
  it.each([
    { where: 'above', offset: 0 },
    { where: 'below', offset: 2 },
  ])(
    'takes the place of the empty line of a case that shows nothing, dropped $where it',
    async ({ offset }) => {
      const before = doc(
        paragraph(text('One')),
        conditionalSection(IF, sectionCase('if')),
        field('f1', 'age', 'How old?'),
      );
      const view = renderSections({ value: before });
      const editor = await view.editor();
      let fieldAt = -1;
      let line = -1;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === 'fieldBlock') fieldAt = position;
        if (node.type.name === 'conditionalSectionCase') line = position + 1;
      });

      act(() => {
        expect(moveBlockTo(editor.view, fieldAt, line + offset)).toBe(true);
      });

      expect(json(editor)).toEqual(
        doc(
          paragraph(text('One')),
          conditionalSection(
            IF,
            sectionCase('if', field('f1', 'age', 'How old?')),
          ),
        ),
      );
      expect(selectedFieldId(editor)).toBe('f1');

      act(() => {
        editor.commands.undo();
      });
      expect(json(editor)).toEqual(before);
    },
  );
});

describe('Backspace on an empty first line', () => {
  /** Puts the caret in the first empty paragraph of the document. */
  const caretInEmptyLine = (editor: Editor) => {
    let at: number | undefined;
    editor.state.doc.descendants((node, position) => {
      if (
        at === undefined &&
        node.type.name === 'paragraph' &&
        node.content.size === 0
      ) {
        at = position + 1;
      }
    });
    if (at === undefined) throw new Error('no empty line');
    const position = at;
    act(() => {
      editor.commands.setTextSelection(position);
    });
  };

  it('removes the line above a field in a case, and selects the field', async () => {
    const view = renderSections({
      value: doc(
        conditionalSection(
          IF,
          sectionCase('if', paragraph(), field('f1', 'age', 'How old?')),
        ),
      ),
    });
    const editor = await view.editor();
    caretInEmptyLine(editor);

    press(editor, 'Backspace');

    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          IF,
          sectionCase('if', field('f1', 'age', 'How old?')),
        ),
      ),
    );
    expect(selectedFieldId(editor)).toBe('f1');
  });

  it('leaves the line of a case that shows nothing', async () => {
    const value = doc(
      paragraph(text('One')),
      conditionalSection(IF, sectionCase('if')),
    );
    const view = renderSections({ value });
    const editor = await view.editor();
    caretInEmptyLine(editor);

    press(editor, 'Backspace');

    expect(json(editor)).toEqual(value);
  });
});
