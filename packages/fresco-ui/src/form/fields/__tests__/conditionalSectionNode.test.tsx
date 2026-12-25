import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/core';
import { GapCursor } from '@tiptap/pm/gapcursor';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { describe, expect, it, vi } from 'vitest';

import { setConditionalSection } from '../richText/conditionalSectionNode';
import { ConditionalSectionSettingsRow } from '../richText/conditionalSectionSettings';
import RichTextEditorField from '../RichTextEditor';
import {
  sectionCase,
  doc,
  field,
  json,
  conditionalSection,
  paragraph,
  renderSections,
  text,
} from './sectionEditor';

const IF_ELSE = { kind: 'conditions' };

/** Where `words` start in the text of `editor`. */
const positionOf = (editor: Editor, words: string): number => {
  const found: number[] = [];
  editor.state.doc.descendants((node, position) => {
    const at = node.text?.indexOf(words) ?? -1;
    if (at !== -1) found.push(position + at);
  });
  const [first] = found;
  if (first === undefined) throw new Error(`No “${words}” in the text`);
  return first;
};

describe('a conditional section', () => {
  it('is put in by the insert tools with its cases empty, selected', async () => {
    const view = renderSections({ value: doc(paragraph(text('Intro'))) });
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(3);
    });

    let element: HTMLElement | null = null;
    act(() => {
      element = view.commands().insertConditionalSection(IF_ELSE, [
        { key: 'if', meta: { condition: 'c1' } },
        { key: 'otherwise', meta: null },
      ]);
    });

    expect(element).toBeInstanceOf(HTMLElement);
    // The caret was inside the line: the block goes below the whole line, with
    // a line to type in after it.
    expect(json(editor)).toEqual(
      doc(
        paragraph(text('Intro')),
        conditionalSection(
          IF_ELSE,
          {
            type: 'conditionalSectionCase',
            attrs: { key: 'if', meta: { condition: 'c1' } },
            content: [paragraph()],
          },
          sectionCase('otherwise'),
        ),
        paragraph(),
      ),
    );
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
  });

  it('is scrolled to the middle of the page as it is put in: the block itself', async () => {
    const view = renderSections({ value: doc(paragraph(text('Intro'))) });
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(3);
    });
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    try {
      act(() => {
        view.commands().insertConditionalSection(IF_ELSE, [
          { key: 'if', meta: { condition: 'c1' } },
          { key: 'otherwise', meta: null },
        ]);
      });
      await waitFor(() => expect(scrolled).toHaveBeenCalledOnce());
      expect(scrolled.mock.contexts[0]).toBe(
        editor.view.nodeDOM(editor.state.selection.from),
      );
      expect(scrolled.mock.calls[0]?.[0]).toEqual(
        expect.objectContaining({ block: 'center' }),
      );
    } finally {
      scrolled.mockRestore();
    }
  });

  it('is taken back by Undo, which leaves the words typed just before it, and which Redo can reverse', async () => {
    const view = renderSections({ value: doc(paragraph(text('Intro'))) });
    const editor = await view.editor();
    // Words typed, then at once a block where they end: one step in the
    // history, were the block not a step of its own.
    act(() => {
      editor.commands.focus();
      editor.commands.setTextSelection(1 + 'In'.length);
      editor.commands.insertContent('side, in');
      view.commands().insertConditionalSection(IF_ELSE, [
        { key: 'if', meta: { condition: 'c1' } },
        { key: 'otherwise', meta: null },
      ]);
    });
    const takeBack = await screen.findByTestId('take-back-logic');

    act(() => {
      takeBack.click();
    });
    expect(json(editor)).toEqual(doc(paragraph(text('Inside, intro'))));

    // Undo takes back the words, and does not bring back the block.
    act(() => {
      editor.commands.undo();
    });
    expect(json(editor)).toEqual(doc(paragraph(text('Intro'))));
    // Redo brings back the words, then the block, as after any Undo.
    act(() => {
      editor.commands.redo();
    });
    expect(json(editor)).toEqual(doc(paragraph(text('Inside, intro'))));
    act(() => {
      editor.commands.redo();
    });
    expect(await screen.findAllByTestId('logic')).toHaveLength(1);
  });

  it('draws its cases with the consumer’s labels, and says what an empty case shows', async () => {
    const view = renderSections({
      value: doc(
        conditionalSection(
          IF_ELSE,
          sectionCase('if', paragraph(text('Your work'))),
          sectionCase('otherwise'),
        ),
      ),
    });
    const textbox = await view.textbox();

    const labels = [
      ...textbox.querySelectorAll('[data-testid="case-label"]'),
    ].map((label) => label.textContent);
    expect(labels).toEqual(['if', 'otherwise']);
    const empty = textbox.querySelector(
      '[data-section-case-view][data-key="otherwise"]',
    );
    expect(empty).toHaveAttribute('data-empty');
    expect(empty?.querySelector('p')).toHaveAttribute(
      'data-placeholder',
      'Nothing is shown.',
    );
    expect(
      textbox
        .querySelector('[data-section-case-view][data-key="if"] p')
        ?.hasAttribute('data-placeholder'),
    ).toBe(false);
  });

  it('holds any blocks in its cases, fields and other conditional sections included', async () => {
    const nested = doc(
      conditionalSection(
        IF_ELSE,
        sectionCase(
          'if',
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [text('Your work')],
          },
          field('f1', 'employer', 'Who is your employer?'),
          conditionalSection(
            { kind: 'answers' },
            sectionCase('missing'),
            sectionCase('other', field('f2', 'hours', 'How many hours?')),
          ),
        ),
        sectionCase('otherwise', paragraph(text('Thank you.'))),
      ),
    );
    const view = renderSections({ value: nested });
    const editor = await view.editor();

    expect(json(editor)).toEqual(nested);
  });

  it('changes its cases in one undoable edit, keeping the content of those it keeps', async () => {
    const view = renderSections({
      value: doc(
        conditionalSection(
          IF_ELSE,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise', paragraph(text('Shown otherwise'))),
        ),
      ),
    });
    const editor = await view.editor();

    act(() => {
      setConditionalSection(editor, 0, { kind: 'answers' }, [
        { key: 'missing', meta: null },
        { key: 'if', meta: { renamed: true } },
      ]);
    });
    expect(json(editor)).toEqual(
      doc(
        conditionalSection({ kind: 'answers' }, sectionCase('missing'), {
          type: 'conditionalSectionCase',
          attrs: { key: 'if', meta: { renamed: true } },
          content: [paragraph(text('Shown if'))],
        }),
      ),
    );

    act(() => {
      editor.commands.undo();
    });
    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          IF_ELSE,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise', paragraph(text('Shown otherwise'))),
        ),
      ),
    );
  });

  it('gives a case the content of the case that it is changed from, once', async () => {
    const view = renderSections({
      value: doc(
        conditionalSection(
          IF_ELSE,
          sectionCase(
            'if',
            field('f1', 'employer'),
            paragraph(text('Shown if')),
          ),
          sectionCase('otherwise', paragraph(text('Shown otherwise'))),
        ),
      ),
    });
    const editor = await view.editor();

    act(() => {
      setConditionalSection(editor, 0, { kind: 'number' }, [
        { key: 'one', meta: null, from: 'if' },
        // Named a second time: it starts empty, so a field stays in the
        // document once.
        { key: 'few', meta: null, from: 'if' },
        { key: 'other', meta: null, from: 'otherwise' },
        { key: 'missing', meta: null },
      ]);
    });
    expect(json(editor)).toEqual(
      doc(
        conditionalSection(
          { kind: 'number' },
          sectionCase(
            'one',
            field('f1', 'employer'),
            paragraph(text('Shown if')),
          ),
          sectionCase('few'),
          sectionCase('other', paragraph(text('Shown otherwise'))),
          sectionCase('missing'),
        ),
      ),
    );
  });

  it('keeps the caret in the content that it is in as its cases change, and selects the block when that goes', async () => {
    const view = renderSections({
      value: doc(
        conditionalSection(
          IF_ELSE,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise', paragraph(text('Shown otherwise'))),
        ),
      ),
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection({
        from: positionOf(editor, 'otherwise'),
        to: positionOf(editor, 'otherwise') + 'other'.length,
      });
    });

    act(() => {
      setConditionalSection(editor, 0, { kind: 'number' }, [
        { key: 'one', meta: null, from: 'otherwise' },
        { key: 'other', meta: null, from: 'if' },
      ]);
    });
    const { from, to } = editor.state.selection;
    expect(editor.state.doc.textBetween(from, to)).toBe('other');
    expect(from).toBe(positionOf(editor, 'otherwise'));

    act(() => {
      setConditionalSection(editor, 0, { kind: 'number' }, [
        { key: 'other', meta: null },
      ]);
    });
    expect(editor.state.selection).toBeInstanceOf(NodeSelection);
    expect(editor.state.selection.from).toBe(0);
  });

  it('cannot stand inside a list item, a heading or a paragraph', async () => {
    const view = renderSections();
    const editor = await view.editor();
    const { nodes } = editor.schema;
    const blockType = nodes.conditionalSection;
    const fieldType = nodes.fieldBlock;
    if (blockType === undefined || fieldType === undefined) {
      throw new Error('no sections');
    }

    for (const container of ['listItem', 'heading', 'paragraph']) {
      const match = nodes[container]?.contentMatch;
      expect(match?.matchType(blockType) ?? null, container).toBe(null);
      expect(match?.matchType(fieldType) ?? null, container).toBe(null);
    }
    expect(nodes.logicCase?.contentMatch.matchType(fieldType)).not.toBe(null);
    expect(
      editor.schema.topNodeType.contentMatch.matchType(blockType),
    ).not.toBe(null);
  });
});

describe('the cases of a conditional section that show something', () => {
  it('are read from the document as it is now', async () => {
    const view = renderSections({
      value: doc(
        conditionalSection(
          IF_ELSE,
          sectionCase('if', paragraph(text('Shown if'))),
          sectionCase('otherwise'),
          sectionCase('missing', field('in', 'a')),
        ),
      ),
    });
    const editor = await view.editor();
    const withContent = () =>
      JSON.parse(
        screen.getByTestId('logic').dataset.casesWithContent ?? 'null',
      ) as unknown;

    await waitFor(() => expect(withContent()).toEqual(['if', 'missing']));

    act(() => {
      setConditionalSection(editor, 0, IF_ELSE, [
        { key: 'otherwise', meta: null },
        { key: 'missing', meta: null },
      ]);
    });
    await waitFor(() => expect(withContent()).toEqual(['missing']));
  });
});

describe('the fields that a conditional section sees', () => {
  it('are told apart by whether they are inside the block, in another case of a block around it, or elsewhere', async () => {
    const inner = conditionalSection(
      { kind: 'inner' },
      sectionCase('if', field('in1', 'a')),
      sectionCase(
        'otherwise',
        paragraph(),
        conditionalSection(
          { kind: 'deepest' },
          sectionCase('if', field('in2', 'b')),
        ),
      ),
    );
    renderSections({
      value: doc(
        field('before', 'c'),
        conditionalSection(
          { kind: 'outer' },
          sectionCase('if', paragraph(text('Shown')), inner),
          sectionCase('otherwise', field('other', 'd')),
        ),
        field('after', 'e'),
      ),
    });

    await waitFor(() => {
      expect(screen.getAllByTestId('logic')).toHaveLength(3);
    });
    const scopeOf = (kind: string) => {
      const view = screen
        .getAllByTestId('logic')
        .find((element) => element.dataset.meta === JSON.stringify({ kind }));
      return JSON.parse(view?.dataset.fieldScope ?? 'null') as unknown;
    };
    expect(scopeOf('outer')).toEqual({
      inside: ['in1', 'in2', 'other'],
      otherCases: [],
      outside: ['before', 'after'],
    });
    expect(scopeOf('inner')).toEqual({
      inside: ['in1', 'in2'],
      otherCases: ['other'],
      outside: ['before', 'after'],
    });
    // The nearest block's other case first, then the outer block's.
    expect(scopeOf('deepest')).toEqual({
      inside: ['in2'],
      otherCases: ['in1', 'other'],
      outside: ['before', 'after'],
    });
  });
});

describe('the settings of a conditional section', () => {
  const NESTED = doc(
    paragraph(text('Before')),
    conditionalSection(
      { kind: 'outer' },
      sectionCase(
        'if',
        paragraph(text('In outer')),
        conditionalSection(
          { kind: 'inner' },
          sectionCase('a', field('f1', 'employer', 'Employer?')),
          sectionCase('b', paragraph(text('In inner'))),
        ),
      ),
      sectionCase('otherwise'),
    ),
    paragraph(text('After')),
  );

  /** The logic of the block that shows its settings, which only one may. */
  const shownBy = () => {
    const shown = screen
      .queryAllByRole('group', { name: 'Section settings' })
      .map(
        (row) =>
          row.closest<HTMLElement>('[data-testid="logic"]')?.dataset.meta ??
          null,
      );
    expect(shown.length).toBeLessThanOrEqual(1);
    return shown[0] === undefined || shown[0] === null
      ? null
      : (JSON.parse(shown[0]) as { kind: string }).kind;
  };

  /** Whether the key reached what the editor stands in. */
  const pressEscape = (target: Element): boolean => {
    let reached = false;
    const heard = () => {
      reached = true;
    };
    document.body.addEventListener('keydown', heard);
    fireEvent.keyDown(target, { key: 'Escape', keyCode: 27 });
    document.body.removeEventListener('keydown', heard);
    return reached;
  };

  const selectionOf = (editor: Editor) => {
    const { selection } = editor.state;
    return selection instanceof NodeSelection
      ? ((selection.node.attrs.meta as { kind?: string } | null)?.kind ??
          selection.node.type.name)
      : null;
  };

  it('are shown by the innermost block that the selection is in or on, while the editor is worked in', async () => {
    const view = renderSections({ value: NESTED });
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(positionOf(editor, 'In inner'));
    });
    // The caret is in it, but nobody is working in the text.
    expect(shownBy()).toBe(null);

    act(() => editor.view.focus());
    await waitFor(() => expect(shownBy()).toBe('inner'));
    act(() => {
      editor.commands.setTextSelection(positionOf(editor, 'In outer'));
    });
    await waitFor(() => expect(shownBy()).toBe('outer'));
    act(() => {
      editor.commands.setTextSelection(positionOf(editor, 'After'));
    });
    await waitFor(() => expect(shownBy()).toBe(null));
  });

  it('go one level outwards with each Escape, which is spent in the block and not outside it', async () => {
    const view = renderSections({ value: NESTED });
    const editor = await view.editor();
    act(() => {
      editor.view.focus();
      editor.commands.setTextSelection(positionOf(editor, 'Employer?'));
    });
    await waitFor(() => expect(shownBy()).toBe('inner'));
    const dom = editor.view.dom;

    expect(pressEscape(dom)).toBe(false);
    expect(selectionOf(editor)).toBe('fieldBlock');
    expect(pressEscape(dom)).toBe(false);
    expect(selectionOf(editor)).toBe('inner');
    // Past the inner block, in the case of the outer one.
    expect(pressEscape(dom)).toBe(false);
    expect(editor.state.selection).toBeInstanceOf(GapCursor);
    await waitFor(() => expect(shownBy()).toBe('outer'));
    // From text in a case: its own block first.
    act(() => {
      editor.commands.setTextSelection(positionOf(editor, 'In outer'));
    });
    expect(pressEscape(dom)).toBe(false);
    expect(selectionOf(editor)).toBe('paragraph');
    expect(pressEscape(dom)).toBe(false);
    expect(selectionOf(editor)).toBe('outer');
    expect(shownBy()).toBe('outer');
    expect(pressEscape(dom)).toBe(false);
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.selection.from).toBe(positionOf(editor, 'After'));
    await waitFor(() => expect(shownBy()).toBe(null));

    // Outside a conditional section, the key goes on to what the editor stands in.
    expect(pressEscape(dom)).toBe(true);
    expect(selectionOf(editor)).toBe('paragraph');
  });

  it('take the keyboard with Tab or Enter on the selected block, and Escape gives it back to the text', async () => {
    const view = renderSections({ value: NESTED });
    const editor = await view.editor();
    const before = json(editor);
    for (const [key, keyCode] of [
      ['Tab', 9],
      ['Enter', 13],
    ] as const) {
      act(() => {
        editor.view.focus();
        editor.commands.setTextSelection(positionOf(editor, 'In outer'));
      });
      pressEscape(editor.view.dom);
      pressEscape(editor.view.dom);
      expect(selectionOf(editor)).toBe('outer');
      const first = await screen.findByRole('button', {
        name: 'Cases depend on',
      });
      fireEvent.keyDown(editor.view.dom, { key, keyCode });
      expect(first).toHaveFocus();
      expect(pressEscape(first)).toBe(false);
      expect(editor.view.dom).toHaveFocus();
      expect(selectionOf(editor)).toBe('outer');
      expect(shownBy()).toBe('outer');
    }
    expect(json(editor)).toEqual(before);
  });

  it('close with Escape from a rich text field in them, which prevents the default of the key', async () => {
    const view = renderSections({
      value: NESTED,
      conditionalSections: {
        CaseSettings: ({ sectionCase: { key } }) => (
          <ConditionalSectionSettingsRow place="case" name="Case settings">
            <RichTextEditorField
              id={`words-${key}`}
              name={`words-${key}`}
              aria-label={`Words of ${key}`}
              singleLine
            />
          </ConditionalSectionSettingsRow>
        ),
      },
    });
    const editor = await view.editor();
    act(() => {
      editor.view.focus();
      editor.commands.setTextSelection(positionOf(editor, 'In inner'));
    });
    const [words] = await screen.findAllByRole('textbox', {
      name: /^Words of/,
    });
    if (words === undefined) throw new Error('no field in the settings');
    act(() => words.focus());
    expect(pressEscape(words)).toBe(false);
    expect(selectionOf(editor)).toBe('inner');
    expect(editor.view.dom).toHaveFocus();
  });
});
