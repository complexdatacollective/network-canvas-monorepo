import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { withSafeTypingIntoRichText } from '../../../testing/withSafeTypingIntoRichText';
import { matchInsertItems } from '../richText/InsertMenu';
import type { RichTextInsertItem } from '../richText/insertTools';
import { doc, paragraph, renderField } from './richTextEditorField';
import {
  doc as sectionsDoc,
  field,
  json,
  paragraph as sectionsParagraph,
  press,
  renderSections,
  text,
} from './sectionEditor';
import { chooseInsertItem, openToolbarMenu } from './toolbarMenus';

const item = (label: string): RichTextInsertItem => ({
  key: label,
  group: 'content',
  place: 'sentence',
  icon: null,
  label,
  description: '',
  disabled: false,
  onSelect: () => undefined,
});

describe('matchInsertItems', () => {
  const items = [
    'Conditional text',
    'Conditional section',
    'Horizontal line',
    'Emoji',
  ].map(item);
  const matched = (typed: string) =>
    matchInsertItems(items, typed).map(({ label }) => label);

  it('gives every item for the trigger alone', () => {
    expect(matched('/')).toEqual([
      'Conditional text',
      'Conditional section',
      'Horizontal line',
      'Emoji',
    ]);
  });

  it('gives the items with a word that begins with each word typed, in any order and case', () => {
    expect(matched('/co')).toEqual(['Conditional text', 'Conditional section']);
    expect(matched('/section cond')).toEqual(['Conditional section']);
    expect(matched('/LINE ho')).toEqual(['Horizontal line']);
  });

  it('gives nothing for the middle of a word', () => {
    expect(matched('/ditional')).toEqual([]);
  });
});

const renderInsertable = () =>
  renderField({
    value: doc({ type: 'paragraph' }),
    toolbarOptions: { thematicBreak: true },
    pick: vi.fn(() => Promise.resolve(undefined)),
  });

const typeInto = async (typed: string) => {
  const rendered = renderInsertable();
  const editor = await rendered.editor();
  const user = withSafeTypingIntoRichText(rendered.user);
  await user.click(editor);
  await user.keyboard(typed);
  return { ...rendered, user, editor };
};

const insertList = () => screen.findByRole('listbox', { name: 'Insert' });

describe('the Insert menu opened by typing a slash', () => {
  it('opens at a slash that starts a word, with the keyboard left in the text', async () => {
    const { editor } = await typeInto('Hello /');

    const list = await insertList();
    expect(within(list).getAllByRole('option')).toHaveLength(5);
    expect(editor).toHaveFocus();
  });

  it('has the same groups as the toolbar’s menu, a line before each but the first', async () => {
    const { user } = await typeInto('/');
    /** What the list draws, in order: each option, and a line as a dash. */
    const drawn = async () =>
      [
        ...(await insertList()).querySelectorAll(
          '[role="option"], [data-insert-group-line]',
        ),
      ].map((element) =>
        element.getAttribute('role') === 'option'
          ? element.querySelector('.font-semibold')?.textContent
          : '-',
      );
    expect(await drawn()).toEqual([
      'Image',
      'Audio',
      'Video',
      'Horizontal line',
      '-',
      'Emoji',
    ]);

    // Narrowed to one group, there is nothing to separate it from.
    await user.keyboard('e');
    await waitFor(async () => expect(await drawn()).toEqual(['Emoji']));
  });

  it('narrows as more is typed, and Enter adds the item in place of what was typed', async () => {
    const { user, editor, lastDocument } = await typeInto('Hello /hor');

    const list = await insertList();
    const [only, ...others] = within(list).getAllByRole('option');
    expect(others).toEqual([]);
    expect(only).toHaveAccessibleName(/^Horizontal line/);
    await user.keyboard('{Enter}');

    await waitFor(() =>
      expect(lastDocument()?.content?.map(({ type }) => type)).toEqual([
        'paragraph',
        'horizontalRule',
        'paragraph',
      ]),
    );
    expect(lastDocument()?.content?.[0]).toEqual(paragraph('Hello '));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(editor).toHaveFocus();
  });

  it('is put away by Escape, which leaves what was typed', async () => {
    const { user, editor } = await typeInto('Hello /hor');
    await insertList();

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(editor.textContent).toBe('Hello /hor');
  });

  it('does not open in the middle of a word or an address', async () => {
    const { editor } = await typeInto('and/or http://a');

    expect(screen.queryByRole('listbox')).toBeNull();
    expect(editor.textContent).toBe('and/or http://a');
  });
});

describe('the Insert menu opened by typing a slash in a field’s question', () => {
  const typeInQuestion = async () => {
    const view = renderSections({
      value: sectionsDoc(field('f1', 'age', 'How old?', 'In years')),
      toolbarOptions: { thematicBreak: true },
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.focus(2 + 'How old?'.length);
    });
    // Tiptap gives the text focus in the next frame, and only what is typed
    // in text that has focus opens the menu.
    await waitFor(() => expect(editor.view.hasFocus()).toBe(true));
    act(() => {
      editor.commands.insertContent(' /hor');
    });
    const list = await insertList();
    expect(within(list).getAllByRole('option')).toHaveLength(1);
    return editor;
  };

  it('takes Enter, which otherwise moves to the hint', async () => {
    const editor = await typeInQuestion();

    press(editor, 'Enter');

    await waitFor(() =>
      expect(json(editor).content?.slice(0, 2)).toEqual([
        field('f1', 'age', 'How old? ', 'In years'),
        { type: 'horizontalRule' },
      ]),
    );
  });

  it('takes Escape, which otherwise selects the field', async () => {
    const editor = await typeInQuestion();
    const { from } = editor.state.selection;

    press(editor, 'Escape');

    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(editor.state.selection.empty).toBe(true);
    expect(editor.state.selection.from).toBe(from);
  });
});

describe('what goes on a line of its own', () => {
  it('is added below the caret’s line, which is not split', async () => {
    const rendered = renderField({ toolbarOptions: { thematicBreak: true } });
    const editor = await rendered.editor();
    await rendered.user.click(editor);
    await rendered.user.keyboard('!');

    await chooseInsertItem(rendered.user, /^Horizontal line/);

    await waitFor(() =>
      expect(rendered.lastDocument()?.content?.[0]).toEqual(
        paragraph('!Hello'),
      ),
    );
    expect(rendered.lastDocument()?.content?.[1]?.type).toBe('horizontalRule');
  });

  it('is added below the field whose question the caret is in', async () => {
    const question = field('f1', 'age', 'How old?');
    const view = renderSections({
      value: sectionsDoc(
        sectionsParagraph(text('Intro')),
        question,
        sectionsParagraph(text('After')),
      ),
      toolbarOptions: { thematicBreak: true },
    });
    const editor = await view.editor();
    act(() => {
      let at = 0;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === 'fieldLabel') at = position + 3;
      });
      editor.commands.setTextSelection(at);
    });

    await chooseInsertItem(userEvent.setup(), /^Horizontal line/);

    await waitFor(() =>
      expect(json(editor)).toEqual(
        sectionsDoc(
          sectionsParagraph(text('Intro')),
          question,
          { type: 'horizontalRule' },
          sectionsParagraph(text('After')),
        ),
      ),
    );
  });

  it('is off across several lines, and the menu says why', async () => {
    const view = renderSections({
      value: sectionsDoc(
        sectionsParagraph(text('One')),
        sectionsParagraph(text('Two')),
      ),
      toolbarOptions: { thematicBreak: true },
    });
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection({ from: 2, to: 8 });
    });

    const menu = await openToolbarMenu(userEvent.setup(), 'Insert');

    const rule = within(menu).getByRole('menuitem', {
      name: /^Horizontal line/,
    });
    expect(rule).toHaveAttribute('aria-disabled', 'true');
    expect(rule).toHaveTextContent(
      'This cannot be added while more than one line is selected.',
    );
  });
});

describe('an item that adds what the text lacks', () => {
  const MISSING = 'This text must show a name.';
  const nameItem = (
    openList: RichTextInsertItem['onSelect'],
    missing: boolean,
  ): RichTextInsertItem => ({
    key: 'name',
    group: 'content',
    place: 'sentence',
    icon: null,
    label: 'Name',
    description: 'Shows a name.',
    ...(missing && { missing: MISSING }),
    disabled: false,
    onSelect: openList,
  });

  it('is described by what is missing, and so is the Insert button', async () => {
    const rendered = renderField({
      insertTools: { items: ({ openList }) => [nameItem(openList, true)] },
    });
    await rendered.editor();

    expect(
      screen.getByRole('button', { name: 'Insert' }),
    ).toHaveAccessibleDescription(MISSING);
    const menu = await openToolbarMenu(rendered.user, 'Insert');
    const name = within(menu).getByRole('menuitem', { name: /^Name/ });
    expect(name).toHaveTextContent(MISSING);
    expect(name).not.toHaveTextContent('Shows a name.');
  });

  it('is described by what it does once nothing is missing', async () => {
    const rendered = renderField({
      insertTools: { items: ({ openList }) => [nameItem(openList, false)] },
    });
    await rendered.editor();

    expect(
      screen.getByRole('button', { name: 'Insert' }),
    ).not.toHaveAccessibleDescription();
    const menu = await openToolbarMenu(rendered.user, 'Insert');
    expect(
      within(menu).getByRole('menuitem', { name: /^Name/ }),
    ).toHaveTextContent('Shows a name.');
  });
});
