import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { NodeSelection } from '@tiptap/pm/state';
import type { JSONContent } from '@tiptap/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OPENS_NOTHING } from '../../../testing/versions';
import RichTextEditorField from '../RichTextEditor';
import { doc, paragraph, text } from './sectionEditor';
import { conditionalText, renderHost, SETTINGS } from './versionsHost';

const PAGE = doc(
  paragraph(text('Before')),
  paragraph(text('A '), conditionalText(), text(' line')),
  paragraph(text('After')),
);

const isOpen = () => screen.queryByRole('group', SETTINGS) !== null;

const openedIn = async (view: ReturnType<typeof renderHost>) => {
  await view.user.click(await view.pill());
  return screen.findByRole('group', SETTINGS);
};

/**
 * Presses Escape as a browser does, with the key's code, which the editor
 * reads: it prevents the default of every Escape that has it.
 */
const pressEscape = (target: Element) =>
  fireEvent.keyDown(target, { key: 'Escape', keyCode: 27 });

afterEach(() => vi.restoreAllMocks());

describe('the settings of a set of versions', () => {
  it('open under the line, inside a field of one line', async () => {
    const view = renderHost();
    expect(isOpen()).toBe(false);
    const settings = await openedIn(view);

    const textbox = await view.textbox();
    const field = textbox.closest('[data-rich-text-field]');
    expect(field).toContainElement(settings);
    expect(textbox).not.toContainElement(settings);
    expect(
      textbox.compareDocumentPosition(settings) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(await view.pill()).toHaveAttribute('aria-expanded', 'true');
  });

  it('open after the paragraph that contains the set, in text of several lines, and are no part of the document', async () => {
    const view = renderHost(PAGE, { multiLine: true });
    const editor = await view.editor();
    const before = editor.getJSON();
    const settings = await openedIn(view);

    const paragraphs = [
      ...(await view.textbox()).querySelectorAll(':scope > p'),
    ];
    expect(paragraphs).toHaveLength(3);
    const [, own, after] = paragraphs;
    expect(own?.nextElementSibling).toContainElement(settings);
    expect(own?.nextElementSibling?.nextElementSibling).toBe(after);
    expect(editor.getJSON()).toEqual(before);
    expect(editor.can().undo()).toBe(false);
  });

  it.each([
    ['one line', false],
    ['several lines', true],
  ])(
    'close with Escape from the words of a version, in text of %s, with the set selected and the keyboard back in the text',
    async (_length, multiLine) => {
      const view = renderHost(multiLine ? PAGE : undefined, { multiLine });
      const outside = vi.fn();
      document.body.addEventListener('keydown', outside);
      try {
        const settings = await openedIn(view);
        const show = within(settings).getByRole('textbox', {
          name: 'Show for other',
        });
        await view.user.click(show);
        pressEscape(show);
      } finally {
        document.body.removeEventListener('keydown', outside);
      }

      await waitFor(() => expect(isOpen()).toBe(false));
      expect(view.onClose).toHaveBeenCalledTimes(1);
      expect(view.onClose.mock.lastCall?.[0].change.reason).toBe('escape');
      const editor = await view.editor();
      expect(editor.state.selection).toBeInstanceOf(NodeSelection);
      await waitFor(() => expect(editor.isFocused).toBe(true));
      // What the field stands in, such as a dialog, does not close with them.
      expect(outside).not.toHaveBeenCalled();
    },
  );

  it('close, and say so, when something else in the text is selected', async () => {
    const view = renderHost();
    await openedIn(view);
    const editor = await view.editor();
    act(() => {
      editor.commands.setTextSelection(4);
    });
    await waitFor(() => expect(isOpen()).toBe(false));
    expect(view.onClose).toHaveBeenCalledTimes(1);
    expect(view.onClose.mock.lastCall?.[0].change.reason).toBe('deselected');
  });

  it('stay open when words are put in just before the set', async () => {
    const view = renderHost();
    const settings = await openedIn(view);
    const editor = await view.editor();
    act(() => {
      editor.view.dispatch(
        editor.state.tr.insertText('Hi ', editor.state.selection.from),
      );
    });
    expect(await view.textbox()).toHaveTextContent(/^Hi /);
    expect(settings).toBeInTheDocument();
    expect(await view.pill()).toHaveAttribute('aria-expanded', 'true');
    expect(view.onClose).not.toHaveBeenCalled();
  });

  it('close, and say so, when the set is taken out of the text', async () => {
    const view = renderHost();
    const settings = await openedIn(view);
    await view.user.click(
      within(settings).getByRole('button', { name: 'Delete logic' }),
    );
    await waitFor(() => expect(isOpen()).toBe(false));
    expect(view.onClose).toHaveBeenCalledTimes(1);
  });

  it('stay open through a press elsewhere, unless they are to close with it', async () => {
    const closes = vi.fn(() => false);
    const view = renderHost(undefined, { closesOnOutsidePress: closes });
    const settings = await openedIn(view);
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });

    await view.user.click(elsewhere);
    expect(closes).toHaveBeenCalled();
    expect(settings).toBeInTheDocument();

    closes.mockReturnValue(true);
    // A press in them is not one elsewhere.
    await view.user.click(
      within(settings).getByRole('textbox', { name: 'Show for other' }),
    );
    expect(settings).toBeInTheDocument();
    await view.user.click(elsewhere);
    await waitFor(() => expect(isOpen()).toBe(false));
    expect(view.onClose.mock.lastCall?.[0].change.reason).toBe('outside-press');
    expect(elsewhere).toHaveFocus();
  });
});

describe('a set of versions inside a version of another', () => {
  it('opens its settings under the text of that version, and tells which set it is inside', async () => {
    const inner = conditionalText([{ key: 'inner', content: [text('Inner')] }]);
    const view = renderHost(
      doc(
        paragraph(
          conditionalText([{ key: 'other', content: [text('Outer '), inner] }]),
        ),
      ),
    );
    await view.user.click(
      await screen.findByRole('button', { name: /^Conditional text: Outer/ }),
    );
    const settings = await screen.findByRole('group', SETTINGS);
    const show = within(settings).getByRole('textbox', {
      name: 'Show for other',
    });
    await view.user.click(
      await within(show).findByRole('button', {
        name: 'Conditional text: Inner',
      }),
    );
    await waitFor(() =>
      expect(screen.getAllByRole('group', SETTINGS)).toHaveLength(2),
    );
    const [first, second] = view.onActivate.mock.calls.map(
      ([handle]) => handle,
    );
    if (first === undefined || second === undefined) throw new Error('None');
    expect(second.isInside(first)).toBe(true);
    expect(first.isInside(second)).toBe(false);
    expect(first.isInside(first)).toBe(false);
    expect(show.closest('[data-version-field]')).toHaveAttribute(
      'data-version-of',
      first.id,
    );
    expect(show.closest('[data-version-field]')).toContainElement(
      within(settings).getByRole('group', SETTINGS),
    );
  });
});

describe('the tooltip of a set of versions', () => {
  it('has a line for each version, named as the consumer names it', async () => {
    const view = renderHost(
      doc(
        paragraph(
          conditionalText([
            { key: 'participant', content: [text('Are you')] },
            { key: 'named', content: [text('Is Sam')] },
            { key: 'other', content: [] },
          ]),
        ),
      ),
    );
    const pill = await screen.findByRole('button', {
      name: /^Conditional text: /,
    });
    await view.user.hover(pill);
    const tooltip = await screen.findByRole('tooltip');
    expect(
      within(tooltip)
        .getAllByRole('listitem')
        .map((line) => line.textContent),
    ).toEqual([
      'participant: Are you',
      'If the name is known: Is Sam',
      'other: nothing',
    ]);
  });

  it('tells apart versions that differ only in bold or italic, as the pill does', async () => {
    const view = renderHost(
      doc(
        paragraph(
          conditionalText([
            { key: 'plain', content: [text('friend')] },
            {
              key: 'bold',
              content: [{ ...text('friend'), marks: [{ type: 'bold' }] }],
            },
            {
              key: 'italic',
              content: [{ ...text('friend'), marks: [{ type: 'italic' }] }],
            },
          ]),
        ),
      ),
    );
    await view.user.hover(
      await screen.findByRole('button', {
        name: /^Conditional text: /,
      }),
    );
    const lines = within(await screen.findByRole('tooltip')).getAllByRole(
      'listitem',
    );
    expect(
      lines.map((line) => [
        within(line).queryByRole('strong')?.textContent,
        within(line).queryByRole('emphasis')?.textContent,
      ]),
    ).toEqual([
      [undefined, undefined],
      ['friend', undefined],
      [undefined, 'friend'],
    ]);
  });
});

describe('a document that the host replaces', () => {
  it('is shown without React being asked to draw while it runs effects', async () => {
    const reported = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const field = (value: JSONContent) => (
      <RichTextEditorField
        id="question"
        name="question"
        aria-label="Question"
        singleLine
        versions={OPENS_NOTHING}
        value={value}
        onChange={() => undefined}
      />
    );
    const { rerender } = render(field(doc(paragraph(text('Hello')))));
    await screen.findByRole('textbox', { name: 'Question' });

    rerender(field(doc(paragraph(text('Hello '), conditionalText()))));
    expect(
      await screen.findByRole('button', { name: /^Conditional text: / }),
    ).toBeInTheDocument();
    expect(
      reported.mock.calls.filter(([message]) =>
        String(message).includes('flushSync'),
      ),
    ).toEqual([]);
  });
});
