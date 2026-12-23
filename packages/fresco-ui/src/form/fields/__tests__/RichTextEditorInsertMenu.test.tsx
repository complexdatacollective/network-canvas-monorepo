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
  paragraph as sectionsParagraph,
  renderSections,
  text,
} from './sectionEditor';
import { chooseInsertItem, openToolbarMenu } from './toolbarMenus';

const item = (label: string): RichTextInsertItem => ({
  key: label,
  place: 'sentence',
  icon: null,
  label,
  disabled: false,
  onSelect: () => undefined,
});

describe('matchInsertItems', () => {
  const items = ['Logic', 'Logic block', 'Horizontal line', 'Emoji'].map(item);
  const matched = (typed: string) =>
    matchInsertItems(items, typed).map(({ label }) => label);

  it('gives every item for the trigger alone', () => {
    expect(matched('/')).toEqual([
      'Logic',
      'Logic block',
      'Horizontal line',
      'Emoji',
    ]);
  });

  it('gives the items with a word that begins with each word typed, in any order and case', () => {
    expect(matched('/lo')).toEqual(['Logic', 'Logic block']);
    expect(matched('/logic bl')).toEqual(['Logic block']);
    expect(matched('/LINE ho')).toEqual(['Horizontal line']);
  });

  it('gives nothing for the middle of a word', () => {
    expect(matched('/ogic')).toEqual([]);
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

  it('is off in a field’s question, and the menu says why', async () => {
    const view = renderSections({
      value: sectionsDoc(
        sectionsParagraph(text('Intro')),
        field('f1', 'age', 'How old?'),
      ),
      toolbarOptions: { thematicBreak: true },
    });
    const editor = await view.editor();
    act(() => {
      let at = 0;
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === 'fieldLabel') at = position + 1;
      });
      editor.commands.setTextSelection(at);
    });

    const menu = await openToolbarMenu(userEvent.setup(), 'Insert');

    expect(
      within(menu).getByRole('menuitem', { name: /^Horizontal line/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      within(menu).getByRole('group', { name: 'On a line of its own' }),
    ).toHaveAccessibleDescription(
      'These cannot be added to a question. Move the caret outside the field first.',
    );
  });
});
