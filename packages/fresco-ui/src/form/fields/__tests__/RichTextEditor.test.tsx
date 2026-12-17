import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { JSONContent } from '@tiptap/react';
import { type ComponentProps, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { withMod } from '../../../testing/modKey';
import { withSafeTypingIntoRichText } from '../../../testing/withSafeTypingIntoRichText';
import { tokenPillClasses } from '../../../TokenPill';
import { EnclosingHeadingLevel } from '../../../typography/EnclosingHeadingLevel';
import Field from '../../Field/Field';
import Form from '../../Form';
import SubmitButton from '../../SubmitButton';
import RichTextEditorField, { hasVersionRowBeside } from '../RichTextEditor';

const documentWithText = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Existing content' }],
    },
  ],
};

// What a host hands back for "there is nothing here" once its own value has
// been cleared: an adapter that parses stored text into a document returns an
// empty document, never `undefined`. The `value === undefined` branch is
// therefore unreachable from such a host, and this is the document that has to
// reach the editor.
const emptyDocument = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

const otherDocument = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Replacement content' }],
    },
  ],
};

const documentWithAHeading = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Thank you' }],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Existing content' }],
    },
  ],
};

describe('RichTextEditorField', () => {
  it('places the text’s headings below the heading the field sits under', async () => {
    const editorWithAHeading = (
      <RichTextEditorField
        id="closing"
        name="closing"
        aria-describedby="closing-hint"
        aria-label="Closing text"
        value={documentWithAHeading}
        onChange={() => undefined}
      />
    );
    const { rerender } = render(
      <EnclosingHeadingLevel level="h3">
        {editorWithAHeading}
      </EnclosingHeadingLevel>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Thank you', level: 4 }),
    ).toBeInTheDocument();

    // At the top of a page there is nothing to sit below.
    rerender(editorWithAHeading);
    expect(
      await screen.findByRole('heading', { name: 'Thank you', level: 1 }),
    ).not.toHaveAttribute('aria-level');
  });

  it('clears editor content when its controlled value becomes undefined', async () => {
    const { rerender } = render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        value={documentWithText}
        onChange={() => undefined}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    expect(editor).toHaveTextContent('Existing content');

    rerender(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        value={undefined}
        onChange={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(editor).not.toHaveTextContent('Existing content');
    });
  });

  it('uses the visible field label and disables every editing control when readonly', async () => {
    render(
      <>
        <span id="bio-label">Biography</span>
        <span id="bio-hint">Tell us about yourself</span>
        <RichTextEditorField
          id="bio"
          name="bio"
          aria-labelledby="bio-label"
          aria-describedby="bio-hint"
          value={documentWithText}
          onChange={() => undefined}
          toolbarOptions={{ links: true, thematicBreak: true }}
          readOnly
        />
      </>,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    expect(editor).toHaveAccessibleDescription('Tell us about yourself');
    expect(editor).toHaveAttribute('aria-readonly', 'true');

    // EVERY button, asked for as a set rather than one at a time: the link
    // control is a disclosure whose trigger works out its own availability,
    // and it went on reporting itself available — undimmed, and ready to open
    // its popover — while all eleven of its siblings were unavailable.
    const buttons = within(screen.getByRole('toolbar')).getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(1);
    for (const button of buttons) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('aria-disabled', 'true');
    }
    expect(
      screen.getByRole('button', { name: 'Add link' }),
    ).toBeInTheDocument();

    // Still readable: unavailable to edit is not unavailable to read.
    expect(editor).toHaveTextContent('Existing content');
  });

  it('closes an open link popover when the field stops being editable', async () => {
    // The trigger is disabled with the rest of the toolbar, but the popover it
    // opened is a portal of its own: its URL box and its Apply and Remove
    // buttons went on running editor commands against a field the host had
    // just made read-only, and the change was reported back as if a
    // researcher had made it.
    const onChange = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const field = (readOnly: boolean) => (
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        toolbarOptions={{ links: true }}
        value={documentWithText}
        onChange={onChange}
        readOnly={readOnly}
      />
    );
    const { rerender } = render(field(false));
    await screen.findByRole('textbox', { name: 'Biography' });

    await user.click(screen.getByRole('button', { name: 'Add link' }));
    const url = await screen.findByLabelText('Link URL');
    // The panel is a dialog, named as the button that opened it.
    expect(screen.getByRole('dialog', { name: 'Add link' })).toContainElement(
      url,
    );
    await user.type(url, 'https://example.com');

    rerender(field(true));

    // Gone, rather than merely dimmed: the panel is what could still reach the
    // editor, and with Apply on screen a click on it inserted the link and
    // reported the document back as an edit.
    await waitFor(() => {
      expect(screen.queryByLabelText('Link URL')).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: 'Apply link' }),
    ).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  // The interview draws only whole web, email and telephone addresses as
  // links (see `linkAddress`); the field refuses any other, with the
  // browser's message, rather than closing with no link made.
  it.each(['ftp://files.example.org', 'https:example.org'])(
    'refuses %j as a link address, and says so',
    async (address) => {
      const onChange = vi.fn();
      const user = withSafeTypingIntoRichText(userEvent.setup());
      render(
        <RichTextEditorField
          id="bio"
          name="bio"
          aria-describedby="bio-hint"
          aria-label="Biography"
          changeMode="input"
          toolbarOptions={{ links: true }}
          value={documentWithText}
          onChange={onChange}
        />,
      );
      await screen.findByRole('textbox', { name: 'Biography' });

      await user.click(screen.getByRole('button', { name: 'Add link' }));
      const url = await screen.findByLabelText('Link URL');
      await user.type(url, address);
      await user.click(screen.getByRole('button', { name: 'Apply link' }));

      expect(screen.getByLabelText('Link URL')).toHaveAttribute(
        'aria-invalid',
        'true',
      );
      const description = url.getAttribute('aria-describedby') ?? '';
      expect(document.getElementById(description)?.textContent).not.toBe('');
      expect(onChange).not.toHaveBeenCalled();
    },
  );

  /**
   * A button unavailable because of where the caret is says so the way the
   * ARIA toolbar pattern asks: still focusable, marked `aria-disabled`. Only a
   * toolbar whose FIELD nobody can edit leaves the tab order, because there is
   * nothing in it left to go and read.
   */
  it('keeps a button the editor state disables reachable', async () => {
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        value={documentWithText}
        onChange={() => undefined}
      />,
    );

    await screen.findByRole('textbox', { name: 'Biography' });
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo).toHaveAttribute('aria-disabled', 'true');
    expect(undo).toBeEnabled();
  });

  // The editor takes `autoFocus` a tick after it mounts. Waiting past the
  // tick, a frame, and another tick covers every point at which it could.
  const afterAutoFocus = () =>
    act(
      () =>
        new Promise<void>((resolve) => {
          setTimeout(() => {
            requestAnimationFrame(() => {
              setTimeout(resolve, 0);
            });
          }, 0);
        }),
    );

  it('takes focus when asked to', async () => {
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        autoFocus
        value={documentWithText}
        onChange={() => undefined}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    await afterAutoFocus();
    expect(editor).toHaveFocus();
  });

  // In Architect's translation table, a researcher who tabs on and then
  // clicks straight into another cell had their click undone: the next cell's
  // editor took focus back a frame later, then closed, leaving focus nowhere.
  it('leaves focus where it went before the editor could take it', async () => {
    render(
      <>
        <RichTextEditorField
          id="bio"
          name="bio"
          aria-describedby="bio-hint"
          aria-label="Biography"
          autoFocus
          value={documentWithText}
          onChange={() => undefined}
        />
        <input aria-label="Elsewhere" />
      </>,
    );

    const elsewhere = screen.getByRole('textbox', { name: 'Elsewhere' });
    elsewhere.focus();
    await afterAutoFocus();
    expect(elsewhere).toHaveFocus();
  });

  // TipTap's own focus command waits a frame more, and a click in that frame
  // was undone just the same.
  it('leaves focus where it went once the editor has taken it', async () => {
    render(
      <>
        <RichTextEditorField
          id="bio"
          name="bio"
          aria-describedby="bio-hint"
          aria-label="Biography"
          autoFocus
          value={documentWithText}
          onChange={() => undefined}
        />
        <input aria-label="Elsewhere" />
      </>,
    );

    await act(
      () =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, 0);
        }),
    );
    const elsewhere = screen.getByRole('textbox', { name: 'Elsewhere' });
    elsewhere.focus();
    await afterAutoFocus();
    expect(elsewhere).toHaveFocus();
  });

  it('forwards container class, focus, and blur callbacks', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const { container } = render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-description"
        aria-label="Biography"
        className="max-w-full"
        value={documentWithText}
        onChange={() => undefined}
        onFocus={onFocus}
        onBlur={onBlur}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    expect(container.querySelector('.max-w-full')).toBeInTheDocument();

    fireEvent.focus(editor);
    fireEvent.blur(editor, { relatedTarget: null });
    expect(onFocus).toHaveBeenCalled();
    expect(onBlur).toHaveBeenCalled();
  });

  // The editor used to keep showing a document its host had already replaced.
  // `setEditable` emits a TipTap update by default, and that emission set a
  // one-shot "ignore the next sync" flag — which then swallowed the host's
  // real change instead of the emission's own echo. In Architect's Information
  // stage that stale document was an image asset's id, and the next submit
  // wrote it back as the text a participant reads (#1393).
  it('applies a host value change to an empty document', async () => {
    const { rerender } = render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        value={documentWithText}
        onChange={() => undefined}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    expect(editor).toHaveTextContent('Existing content');

    rerender(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        value={emptyDocument}
        onChange={() => undefined}
      />,
    );

    await waitFor(() => {
      expect(editor).not.toHaveTextContent('Existing content');
    });
  });

  // Recognising the echo of the editor's own emission must not become a
  // standing refusal to ever apply that document again: undo followed by redo
  // hands back exactly the document the editor last emitted, and refusing it
  // leaves the editor showing the undone text while the form holds the redone
  // one — invisible, and overwritten by the next keystroke.
  it('applies a host value it previously emitted itself, after an intervening one', async () => {
    let emitted: unknown;
    const onChange = vi.fn((next: unknown) => {
      emitted = next;
    });
    const props = {
      'id': 'bio',
      'name': 'bio',
      'aria-describedby': 'bio-hint',
      'aria-label': 'Biography',
      'onChange': onChange,
    } as const;

    const { rerender } = render(
      <RichTextEditorField {...props} value={documentWithText} />,
    );
    const editor = await screen.findByRole('textbox', { name: 'Biography' });

    // The editor emits its own document (changeMode defaults to 'blur').
    fireEvent.focus(editor);
    fireEvent.blur(editor, { relatedTarget: null });
    await waitFor(() => {
      expect(onChange).toHaveBeenCalled();
    });

    // Undo: the host applies an earlier document.
    rerender(<RichTextEditorField {...props} value={otherDocument} />);
    await waitFor(() => {
      expect(editor).toHaveTextContent('Replacement content');
    });

    // Redo: the host applies the document the editor itself emitted.
    rerender(<RichTextEditorField {...props} value={emitted as JSONContent} />);
    await waitFor(() => {
      expect(editor).toHaveTextContent('Existing content');
    });
  });

  it('reports no change merely by mounting', async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        value={documentWithText}
        onChange={onChange}
      />,
    );

    await screen.findByRole('textbox', { name: 'Biography' });
    expect(onChange).not.toHaveBeenCalled();
  });

  // The release test found a blank line under a last line made a heading, and
  // it was saved with the text.
  it('adds no empty line under a last line made a heading', async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditorField
        id="explanation"
        name="explanation"
        aria-describedby="explanation-hint"
        aria-label="Explanation"
        changeMode="input"
        value={documentWithText}
        onChange={onChange}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Explanation' });
    await userEvent.click(editor);
    await userEvent.click(
      screen.getByRole('button', { name: /^Text style:\s*Paragraph$/ }),
    );
    await userEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Heading 1' }),
    );

    const heading = {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Existing content' }],
    };
    await waitFor(() => {
      expect(onChange).toHaveBeenLastCalledWith({
        type: 'doc',
        content: [heading],
      });
    });
    expect(editor.querySelectorAll('p')).toHaveLength(0);
  });

  // Every form disables its fields while it submits, so an emission here made
  // submitting a form a write of whatever the editor was showing.
  it('reports no change when the host disables or re-enables it', async () => {
    const onChange = vi.fn();
    const props = {
      'id': 'bio',
      'name': 'bio',
      'aria-describedby': 'bio-hint',
      'aria-label': 'Biography',
      'changeMode': 'input',
      'value': documentWithText,
      'onChange': onChange,
    } as const;

    const { rerender } = render(<RichTextEditorField {...props} />);
    await screen.findByRole('textbox', { name: 'Biography' });
    onChange.mockClear();

    rerender(<RichTextEditorField {...props} disabled />);
    rerender(<RichTextEditorField {...props} />);

    expect(onChange).not.toHaveBeenCalled();
  });

  // A blocked submit has to land on the control that blocked it. The editable
  // flag lives in the DOM as `contenteditable`, and a non-editable ProseMirror
  // node takes no focus at all, so this only holds while the editable state is
  // restored before the form's focus pass runs.
  it('takes focus when a submit is blocked by its own error', async () => {
    render(
      <Form onSubmit={() => ({ success: true })}>
        <Field
          name="bio"
          label="Biography"
          component={RichTextEditorField}
          changeMode="input"
          required="Biography is required."
        />
        <SubmitButton>Save</SubmitButton>
      </Form>,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('Biography is required.')).toBeInTheDocument();
    });
    expect(document.activeElement).toBe(editor);
    expect(editor).toHaveAccessibleDescription(/Biography is required\./);
  });

  it('mounts no toggle group on a links-only toolbar', async () => {
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        value={documentWithText}
        onChange={() => undefined}
        emojiMenu={false}
        toolbarOptions={{
          bold: false,
          italic: false,
          links: true,
          headings: false,
          lists: false,
          thematicBreak: false,
          history: false,
        }}
      />,
    );

    await screen.findByRole('textbox', { name: 'Biography' });
    // The link control renders at toolbar level; with both formatting
    // toggles disabled there is no toggle set left to group, and a group of
    // one control (the link button alone in "Insert") is not mounted either.
    expect(
      screen.getByRole('button', { name: 'Add link' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('exposes exactly one group role per toolbar section', async () => {
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        value={documentWithText}
        onChange={() => undefined}
        toolbarOptions={{ links: true }}
      />,
    );

    await screen.findByRole('textbox', { name: 'Biography' });
    const groups = screen.getAllByRole('group');
    // A ToggleGroup nested inside a Toolbar.Group wrapper renders two nested
    // group roles announcing nothing new; the merged element must be flat.
    for (const group of groups) {
      expect(group.querySelector('[role="group"]')).toBeNull();
    }
  });
});

/**
 * `singleLine` is a promise about the VALUE — one line of text — so it is kept
 * in the schema rather than by whatever serialises the document afterwards. A
 * serialiser handed two paragraphs has to invent a join for them, and the join
 * shows up in what the researcher saved: Architect's markdown adapter turned a
 * label whose first paragraph had just been emptied into " Never met".
 */
const TWO_PARAGRAPHS = {
  'text/html': '<p>Never <strong>met</strong></p><p>in person</p>',
};

/** The same passage as a stored value, which is the other way in. */
const TWO_PARAGRAPH_DOCUMENT = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Never met' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'in person' }] },
  ],
};

/**
 * The same passage stored as blocks a single-line field has no schema for at
 * all. A value like this is what an author's markdown becomes the moment the
 * field it was written in is turned into a single-line one.
 */
const HEADING_DOCUMENT = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Never met' }],
    },
    { type: 'paragraph', content: [{ type: 'text', text: 'in person' }] },
  ],
};

const LIST_DOCUMENT = {
  type: 'doc',
  content: [
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Never met' }],
            },
          ],
        },
      ],
    },
    { type: 'horizontalRule' },
    { type: 'paragraph', content: [{ type: 'text', text: 'in person' }] },
  ],
};

/**
 * The same passage carrying a mark rather than a block: a phrase the author
 * linked. Whether the schema has a `link` mark is a toolbar option, and by
 * default it does not.
 */
const LINKED_DOCUMENT = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Never met ' },
        {
          type: 'text',
          marks: [{ type: 'link', attrs: { href: 'https://example.com/' } }],
          text: 'in person',
        },
      ],
    },
  ],
};

/**
 * A clipboard payload the editor's paste handler can read. jsdom implements no
 * `DataTransfer`, and the handler only ever asks one for the flavours it was
 * given.
 */
const clipboardOf = (data: Readonly<Record<string, string>>) =>
  ({
    getData: (type: string) => data[type] ?? '',
    types: Object.keys(data),
    files: [],
    items: [],
  }) as unknown as DataTransfer;

describe('a single-line RichTextEditorField with versions', () => {
  it('keeps the versions a stored line holds', async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        tokens={[{ id: 'name', label: 'Name', inToolbar: false }]}
        changeMode="input"
        value={{
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Hello' },
                {
                  type: 'versions',
                  attrs: {
                    label: 'Depending on the name',
                    meta: { argument: 'name' },
                    versions: [
                      { key: 'missing', label: 'If not known', content: [] },
                      {
                        key: 'other',
                        label: 'If known',
                        content: [
                          { type: 'text', text: ', ' },
                          { type: 'token', attrs: { id: 'name' } },
                        ],
                      },
                    ],
                  },
                },
              ],
            },
          ],
        }}
        onChange={onChange}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Greeting' });
    expect(
      await within(editor).findByRole('group', {
        name: 'Depending on the name',
      }),
    ).toBeInTheDocument();
  });
});

describe('versions holding malformed members', () => {
  // Stored or pasted versions can hold anything; a member that is not a
  // version is dropped, as unreadable JSON is, rather than crashing the field.
  const MIXED_VERSIONS = [
    { key: 'missing', label: 'If not known', content: [] },
    { key: 'broken', label: 'No content' },
    { key: 7, label: 'Numbered key', content: [] },
    'not a version',
    null,
    {
      key: 'other',
      label: 'If known',
      // Not a node, no type, a type no editor has, and a text node with no
      // text: each would stop the field, and each is dropped.
      content: [
        { type: 'text', text: 'Hi' },
        'stray',
        {},
        { type: 'unknown' },
        { type: 'text' },
      ],
    },
  ];

  const renderField = (value: JSONContent) =>
    render(
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        changeMode="input"
        value={value}
        onChange={() => undefined}
      />,
    );

  const expectOnlyWellFormedVersions = async () => {
    const version = await screen.findByRole('textbox', {
      name: 'If known',
      hidden: true,
    });
    await waitFor(() => expect(version.textContent).toBe('Hi'));
    expect(
      screen.getByRole('textbox', { name: 'If not known', hidden: true }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('textbox', { name: 'No content', hidden: true }),
    ).toBeNull();
    expect(
      screen.queryByRole('textbox', { name: 'Numbered key', hidden: true }),
    ).toBeNull();
  };

  it('shows only the well-formed versions of a stored line', async () => {
    renderField({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'versions',
              attrs: {
                label: 'Depending on the name',
                versions: MIXED_VERSIONS,
              },
            },
          ],
        },
      ],
    });
    await expectOnlyWellFormedVersions();
  });

  it('shows only the well-formed versions of a pasted line', async () => {
    renderField(emptyDocument);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });

    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({
        'text/html': `<p><span data-versions='${JSON.stringify(
          MIXED_VERSIONS,
        )}' aria-label="Depending on the name"></span></p>`,
      }),
    });
    await expectOnlyWellFormedVersions();
  });
});

describe('versions folded to a pill', () => {
  const NAME_VERSIONS = {
    type: 'versions',
    attrs: {
      label: 'Wording depending on whether Name is known',
      summary: 'Name',
      meta: { argument: 'name' },
      // In the order the consumer shows them: the value first, then the
      // version for when it is missing.
      versions: [
        {
          key: 'other',
          label: 'If known',
          content: [{ type: 'token', attrs: { id: 'name' } }],
        },
        { key: 'missing', label: 'If not known', content: [] },
      ],
    },
  };

  const renderFolding = (value: JSONContent = emptyDocument) => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <>
        <RichTextEditorField
          id="greeting"
          name="greeting"
          aria-describedby="greeting-hint"
          aria-label="Greeting"
          singleLine
          versions
          tokens={[{ id: 'name', label: 'Name', inToolbar: false }]}
          insertMenu={{
            label: 'Insert a value',
            items: [{ id: 'name', label: 'Name', content: NAME_VERSIONS }],
          }}
          changeMode="input"
          value={value}
          onChange={() => undefined}
        />
        <button type="button">Elsewhere</button>
      </>,
    );
    // Hidden while the element is open, when it has no accessible name to
    // be found by, so found by what it is.
    const pill = () => {
      const found = document.querySelector<HTMLElement>('[data-versions-pill]');
      if (found === null) throw new Error('No pill');
      return found;
    };
    return { user, pill };
  };

  const holdingVersions = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Hello ' }, NAME_VERSIONS],
      },
    ],
  };

  const expectFolded = (pill: HTMLElement) => {
    expect(pill).toHaveAttribute('aria-expanded', 'false');
    expect(pill).not.toHaveAttribute('hidden');
    expect(screen.queryByRole('textbox', { name: 'If not known' })).toBeNull();
    // Still mounted, so its editors keep their history.
    expect(
      screen.getByRole('textbox', { name: 'If not known', hidden: true }),
    ).toBeInTheDocument();
  };

  const expectOpen = (pill: HTMLElement) => {
    expect(pill).toHaveAttribute('aria-expanded', 'true');
    // Open, the versions take the pill's place: the pill is not also shown.
    expect(pill).toHaveAttribute('hidden');
    expect(
      screen.getByRole('textbox', { name: 'If not known' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'If known' })).toBeVisible();
  };

  it('shows only its pill, naming the value, until it is selected', async () => {
    const { pill } = renderFolding(holdingVersions);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Name' })).toBe(pill()),
    );
    expect(pill()).toHaveTextContent(/^Name$/);
    expect(pill().querySelector('svg.lucide-syringe')).not.toBeNull();
    expect(editor).toHaveTextContent(/^Hello Name/);
    expectFolded(pill());
  });

  it('opens when its pill is clicked, and folds back when the field is left', async () => {
    const { user, pill } = renderFolding(holdingVersions);
    await waitFor(() => expect(pill()).toBeInTheDocument());

    await user.click(pill());
    await waitFor(() => expectOpen(pill()));

    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    await waitFor(() => expectFolded(pill()));
  });

  it('opens and folds from the keyboard, handing focus back to the line on its pill', async () => {
    const { user, pill } = renderFolding(holdingVersions);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });
    await waitFor(() => expect(pill()).toBeInTheDocument());

    await user.click(pill());
    await waitFor(() => expectOpen(pill()));

    // Escape folds it, and it stays selected in the line.
    await user.keyboard('{Escape}');
    await waitFor(() => expectFolded(pill()));
    expect(editor).toHaveFocus();
    expect(pill()).toHaveAttribute('data-selected', 'true');

    await user.keyboard('{Enter}');
    await waitFor(() => expectOpen(pill()));
    await user.keyboard('{Escape}');
    await waitFor(() => expectFolded(pill()));
    await user.keyboard(' ');
    await waitFor(() => expectOpen(pill()));
    // Nothing was typed over it.
    expect(editor).toHaveTextContent(/^Hello Name/);

    // Open, Enter moves into its first version; Escape there folds it and
    // hands the caret back to the line.
    await user.keyboard('{Enter}');
    const known = screen.getByRole('textbox', { name: 'If known' });
    await waitFor(() => expect(known).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expectFolded(pill()));
    // Tiptap moves focus in the next animation frame.
    await waitFor(() => expect(editor).toHaveFocus());
  });

  it('offers headings, lists and rules only for the text around a version', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <RichTextEditorField
        id="intro"
        name="intro"
        aria-label="Introduction"
        aria-describedby="intro-hint"
        versions
        toolbarOptions={{ headings: true, lists: true, thematicBreak: true }}
        tokens={[{ id: 'name', label: 'Name', inToolbar: false }]}
        changeMode="input"
        value={holdingVersions}
        onChange={() => undefined}
      />,
    );
    const toolbar = within(screen.getByRole('toolbar'));
    const blockControls = () => [
      toolbar.getByRole('button', { name: /^Text style:/ }),
      toolbar.getByRole('button', { name: 'Bullet list' }),
      toolbar.getByRole('button', { name: 'Thematic break' }),
    ];
    const pill = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-versions-pill]');
      if (found === null) throw new Error('No pill');
      return found;
    });
    for (const control of blockControls()) {
      expect(control).not.toHaveAttribute('aria-disabled', 'true');
    }

    // A version's line holds one line of text: no heading, list or rule
    // goes in it.
    await user.click(pill);
    await user.click(await screen.findByRole('textbox', { name: 'If known' }));
    await waitFor(() => {
      for (const control of blockControls()) {
        expect(control).toHaveAttribute('aria-disabled', 'true');
      }
    });
  });

  it('keeps the Escape that folds it from a dialog around the text', async () => {
    const { user, pill } = renderFolding(holdingVersions);
    await waitFor(() => expect(pill()).toBeInTheDocument());
    // A dialog closes on an Escape that reaches the document.
    const reachedDocument = vi.fn();
    document.addEventListener('keydown', reachedDocument);
    try {
      await user.click(pill());
      await waitFor(() => expectOpen(pill()));
      await user.keyboard('{Escape}');
      await waitFor(() => expectFolded(pill()));

      await user.keyboard('{Enter}');
      await waitFor(() => expectOpen(pill()));
      await user.keyboard('{Enter}');
      const known = screen.getByRole('textbox', { name: 'If known' });
      await waitFor(() => expect(known).toHaveFocus());
      await user.keyboard('{Escape}');
      await waitFor(() => expectFolded(pill()));

      const escapes = reachedDocument.mock.calls.filter(
        ([event]) => (event as KeyboardEvent).key === 'Escape',
      );
      expect(escapes).toHaveLength(0);
    } finally {
      document.removeEventListener('keydown', reachedDocument);
    }
  });

  // That a just-inserted element opens is checked in a real browser, by the
  // WithVersionsAndInsertMenu story: jsdom cannot hold a node selection once
  // a selectionchange makes ProseMirror read the selection back from the DOM,
  // so here the element could fold again as soon as it opened.

  it('lists its versions one to a row, in the order it is given them', async () => {
    const { user, pill } = renderFolding(holdingVersions);
    await waitFor(() => expect(pill()).toBeInTheDocument());
    await user.click(pill());
    await waitFor(() => expectOpen(pill()));

    const rows = screen.getAllByRole('textbox', { name: /^If / });
    expect(rows.map((row) => row.getAttribute('aria-label'))).toEqual([
      'If known',
      'If not known',
    ]);
    // A grid of label and line, one row for each version.
    const list = rows[0]?.closest('[id]:not([role])');
    expect(list?.className).toMatch(/inline-grid/);
    expect(list?.className).toMatch(/grid-cols-/);
  });

  it('says that an empty version shows nothing, without writing it into the text', async () => {
    const onChange = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        tokens={[{ id: 'name', label: 'Name', inToolbar: false }]}
        changeMode="input"
        value={holdingVersions}
        onChange={onChange}
      />,
    );
    await user.click(await screen.findByRole('button', { name: 'Name' }));

    const missing = await screen.findByRole('textbox', {
      name: 'If not known',
    });
    expect(missing.querySelector('p')).toHaveAttribute(
      'data-placeholder',
      'Shows nothing',
    );
    expect(missing.textContent).toBe('');
    // The known version has words, so it has no hint.
    const known = screen.getByRole('textbox', { name: 'If known' });
    expect(known.querySelector('p[data-placeholder]')).toBeNull();
    // Nothing was written into the text by showing the hint.
    expect(onChange).not.toHaveBeenCalled();
  });

  it('sizes each version to its words rather than to the field', async () => {
    renderFolding(holdingVersions);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });

    // The field's own text area is held to a minimum height; the rule names
    // only its own editor, never a version's editor nested inside it.
    const content = editor.parentElement;
    expect(content?.className).toMatch(/\[&>\.tiptap\]:min-h-/);
    expect(content?.className).not.toMatch(/\[&_\.tiptap\]:(min-h|grid)/);
  });
});

describe('versions that are the whole message', () => {
  const COUNT_VERSIONS = {
    type: 'versions',
    attrs: {
      label: 'Wording that changes with a number',
      summary: 'Number',
      meta: { argument: 'count' },
      versions: [
        {
          key: 'one',
          label: 'When it is 1',
          content: [{ type: 'text', text: 'one item' }],
        },
        {
          key: 'other',
          label: 'When it is 0, 2, 3, …',
          content: [{ type: 'text', text: 'many items' }],
        },
      ],
    },
  };

  const lineOf = (...content: JSONContent[]): JSONContent => ({
    type: 'doc',
    content: [{ type: 'paragraph', content }],
  });

  const renderField = ({
    value,
    open = true,
    onChange = () => undefined,
  }: {
    value: JSONContent;
    open?: boolean;
    onChange?: (value: JSONContent | undefined) => void;
  }) => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const view = render(
      <>
        <RichTextEditorField
          id="minimum"
          name="minimum"
          aria-describedby="minimum-hint"
          aria-label="Minimum not reached"
          singleLine
          versions
          openWholeMessageVersions={open}
          tokens={[{ id: 'count', label: 'Number', inToolbar: false }]}
          changeMode="input"
          value={value}
          onChange={onChange}
        />
        <button type="button">Elsewhere</button>
      </>,
    );
    return { user, ...view };
  };

  const pillOf = () =>
    document.querySelector<HTMLElement>('[data-versions-pill]');

  const expectBothRowsShown = () => {
    expect(screen.getByRole('textbox', { name: 'When it is 1' })).toBeVisible();
    expect(
      screen.getByRole('textbox', { name: 'When it is 0, 2, 3, …' }),
    ).toBeVisible();
  };

  it('lists every version at rest, with nothing to open', async () => {
    renderField({ value: lineOf(COUNT_VERSIONS) });

    await waitFor(expectBothRowsShown);
    expect(
      screen.getByRole('textbox', { name: 'When it is 1' }),
    ).toHaveTextContent('one item');
    // No pill to open and nothing in the text that claims to be expanded or
    // collapsed (the toolbar's menu buttons are another matter).
    expect(pillOf()).toBeNull();
    expect(document.querySelector('.tiptap [aria-expanded]')).toBeNull();
    expect(
      screen.getByRole('group', { name: 'Wording that changes with a number' }),
    ).toBeVisible();
  });

  it('keeps them listed when the field is left', async () => {
    const { user } = renderField({ value: lineOf(COUNT_VERSIONS) });
    await waitFor(expectBothRowsShown);

    await user.click(screen.getByRole('textbox', { name: 'When it is 1' }));
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    // Folding waits a task after the field loses focus.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expectBothRowsShown();
    expect(pillOf()).toBeNull();
  });

  it('lists a single version as one labelled row', async () => {
    renderField({
      value: lineOf({
        type: 'versions',
        attrs: {
          label: 'Wording that changes with a number',
          versions: [
            {
              key: 'other',
              label: 'Whatever the number',
              content: [{ type: 'text', text: '个' }],
            },
          ],
        },
      }),
    });

    const row = await screen.findByRole('textbox', {
      name: 'Whatever the number',
    });
    expect(row).toBeVisible();
    expect(row).toHaveTextContent('个');
    expect(screen.getAllByRole('textbox', { name: /^Whatever/ })).toHaveLength(
      1,
    );
    expect(pillOf()).toBeNull();
  });

  it('writes an edit in a row as that version, leaving the others', async () => {
    const onChange = vi.fn();
    const { user } = renderField({
      value: lineOf(COUNT_VERSIONS),
      onChange,
    });
    const row = await screen.findByRole('textbox', { name: 'When it is 1' });

    await user.type(row, '!');

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const written = onChange.mock.calls.at(-1)?.[0] as JSONContent;
    const versions = written.content?.[0]?.content?.[0]?.attrs?.versions as {
      key: string;
      content: JSONContent[];
    }[];
    expect(versions.map(({ key }) => key)).toEqual(['one', 'other']);
    expect(versions[0]?.content.map((node) => node.text).join('')).toMatch(/!/);
    expect(versions[1]?.content).toEqual([
      { type: 'text', text: 'many items' },
    ]);
  });

  it('is folded to a pill unless the field asks for it open', async () => {
    renderField({ value: lineOf(COUNT_VERSIONS), open: false });

    await waitFor(() => expect(pillOf()).not.toBeNull());
    expect(pillOf()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: 'When it is 1' })).toBeNull();
  });

  it('folds when the message is more than the versions', async () => {
    const { rerender } = renderField({ value: lineOf(COUNT_VERSIONS) });
    await waitFor(expectBothRowsShown);

    const withTextBeside = lineOf(
      { type: 'text', text: 'Add ' },
      COUNT_VERSIONS,
    );
    rerender(
      <>
        <RichTextEditorField
          id="minimum"
          name="minimum"
          aria-describedby="minimum-hint"
          aria-label="Minimum not reached"
          singleLine
          versions
          openWholeMessageVersions
          tokens={[{ id: 'count', label: 'Number', inToolbar: false }]}
          changeMode="input"
          value={withTextBeside}
          onChange={() => undefined}
        />
        <button type="button">Elsewhere</button>
      </>,
    );

    await waitFor(() => expect(pillOf()).not.toBeNull());
    expect(pillOf()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: 'When it is 1' })).toBeNull();
  });

  it('counts spaces around the versions as nothing', async () => {
    renderField({
      value: lineOf({ type: 'text', text: ' ' }, COUNT_VERSIONS, {
        type: 'text',
        text: ' ',
      }),
    });

    await waitFor(expectBothRowsShown);
    expect(pillOf()).toBeNull();
  });

  it('folds a pill inside a sentence even when the field asks for open versions', async () => {
    renderField({
      value: lineOf({ type: 'text', text: 'You must add ' }, COUNT_VERSIONS),
    });

    await waitFor(() => expect(pillOf()).not.toBeNull());
    expect(pillOf()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: 'When it is 1' })).toBeNull();
  });

  describe('with versions inside versions', () => {
    const NAMED = (content: JSONContent[] = []) => ({
      type: 'versions',
      attrs: {
        label: 'Wording that changes with whether you are named',
        summary: 'Named',
        versions: [
          {
            key: 'named',
            label: 'If named',
            content: [{ type: 'text', text: 'Add them' }],
          },
          { key: 'unnamed', label: 'If not named', content },
        ],
      },
    });

    // The first version is only another set of versions; the second has
    // another among words.
    const nestedValue = lineOf({
      type: 'versions',
      attrs: {
        label: 'Wording that changes with a number',
        versions: [
          {
            key: 'one',
            label: 'When it is 1',
            content: [NAMED()],
          },
          {
            key: 'other',
            label: 'When it is 0, 2, 3, …',
            content: [{ type: 'text', text: 'Add ' }, NAMED()],
          },
        ],
      },
    });

    it('lists a set that is the whole of a version, naming each row by every case it is for', async () => {
      renderField({ value: nestedValue });

      const named = await screen.findByRole('textbox', {
        name: 'When it is 1, If named',
      });
      expect(named).toBeVisible();
      expect(named).toHaveTextContent('Add them');
      expect(
        screen.getByRole('textbox', { name: 'When it is 1, If not named' }),
      ).toBeVisible();
      // Two sets are listed open: the field's, and the one that is a whole
      // version.
      expect(document.querySelectorAll('[data-always-open]')).toHaveLength(2);
    });

    it('folds a set among words in a version to a pill, at any depth', async () => {
      renderField({ value: nestedValue });
      await screen.findByRole('textbox', { name: 'When it is 1, If named' });

      // Folded, the pill says what the set depends on, then what its
      // versions can show.
      const pill = screen.getByRole('button', { name: /^Named: / });
      expect(pill).toHaveAttribute('aria-expanded', 'false');
      // Its rows stay mounted, hidden, named by the cases around them too.
      expect(
        screen.queryByRole('textbox', {
          name: 'When it is 0, 2, 3, …, If named',
        }),
      ).toBeNull();
      expect(
        screen.getByRole('textbox', {
          name: 'When it is 0, 2, 3, …, If named',
          hidden: true,
        }),
      ).toBeInTheDocument();
      expect(document.querySelectorAll('[data-always-open]')).toHaveLength(2);
    });

    it('is a frame for its rows, not a stop of its own, for Tab', async () => {
      const { user } = renderField({ value: nestedValue });
      const named = await screen.findByRole('textbox', {
        name: 'When it is 1, If named',
      });
      const notNamed = screen.getByRole('textbox', {
        name: 'When it is 1, If not named',
      });
      const frame = screen.getByRole('textbox', { name: 'When it is 1' });
      expect(frame).toHaveAttribute('tabindex', '-1');

      screen.getByRole('textbox', { name: 'Minimum not reached' }).focus();
      await user.tab();
      expect(named).toHaveFocus();
      await user.tab();
      expect(notNamed).toHaveFocus();
    });

    it('steps through every row in reading order with the arrow keys, across the levels', async () => {
      // Every row empty, so each caret is at both ends of its line.
      const empty = (versions: { key: string; label: string }[]) =>
        versions.map((version) => ({ ...version, content: [] }));
      const { user } = renderField({
        value: lineOf({
          type: 'versions',
          attrs: {
            label: 'Wording that changes with a number',
            versions: [
              {
                key: 'one',
                label: 'When it is 1',
                content: [
                  {
                    type: 'versions',
                    attrs: {
                      label: 'Whether named',
                      versions: empty([
                        { key: 'named', label: 'If named' },
                        { key: 'unnamed', label: 'If not named' },
                      ]),
                    },
                  },
                ],
              },
              { key: 'other', label: 'When it is 0, 2, 3, …', content: [] },
            ],
          },
        }),
      });
      const named = await screen.findByRole('textbox', {
        name: 'When it is 1, If named',
      });
      const notNamed = screen.getByRole('textbox', {
        name: 'When it is 1, If not named',
      });
      const other = screen.getByRole('textbox', {
        name: 'When it is 0, 2, 3, …',
      });

      named.focus();
      await user.keyboard('{ArrowDown}');
      await waitFor(() => expect(notNamed).toHaveFocus());
      // Out of the inner set, to the next row of the outer one.
      await user.keyboard('{ArrowDown}');
      await waitFor(() => expect(other).toHaveFocus());
      await user.keyboard('{ArrowUp}');
      await waitFor(() => expect(notNamed).toHaveFocus());
      await user.keyboard('{ArrowUp}{ArrowUp}');
      await waitFor(() => expect(named).toHaveFocus());
      // Nothing above the first row.
      await user.keyboard('{ArrowUp}');
      expect(named).toHaveFocus();
    });

    it('takes Escape out one level at a time, hiding nothing, then leaves it to a dialog', async () => {
      const { user } = renderField({ value: nestedValue });
      const line = screen.getByRole('textbox', { name: 'Minimum not reached' });
      const named = await screen.findByRole('textbox', {
        name: 'When it is 1, If named',
      });
      const frame = screen.getByRole('textbox', { name: 'When it is 1' });
      const reachedDocument = vi.fn();
      document.addEventListener('keydown', reachedDocument);
      try {
        await user.click(named);
        await user.keyboard('{Escape}');
        await waitFor(() => expect(frame).toHaveFocus());
        await user.keyboard('{Escape}');
        await waitFor(() => expect(line).toHaveFocus());
        expect(
          screen.getByRole('textbox', { name: 'When it is 1, If named' }),
        ).toBeVisible();
        expectBothRowsShown();
        expect(
          reachedDocument.mock.calls.filter(
            ([event]) => (event as KeyboardEvent).key === 'Escape',
          ),
        ).toHaveLength(0);

        await user.keyboard('{Escape}');
        expect(
          reachedDocument.mock.calls.filter(
            ([event]) => (event as KeyboardEvent).key === 'Escape',
          ),
        ).toHaveLength(1);
      } finally {
        document.removeEventListener('keydown', reachedDocument);
      }
    });

    it('writes an edit in an inner row into that row of that version', async () => {
      const onChange = vi.fn();
      const { user } = renderField({ value: nestedValue, onChange });
      const row = await screen.findByRole('textbox', {
        name: 'When it is 1, If named',
      });

      await user.type(row, '!');

      await waitFor(() => expect(onChange).toHaveBeenCalled());
      const written = onChange.mock.calls.at(-1)?.[0] as JSONContent;
      const outer = written.content?.[0]?.content?.[0]?.attrs?.versions as {
        key: string;
        content: JSONContent[];
      }[];
      const inner = outer[0]?.content[0]?.attrs?.versions as {
        key: string;
        content: JSONContent[];
      }[];
      expect(inner[0]?.content.map((node) => node.text).join('')).toMatch(/!/);
      expect(inner[1]?.content).toEqual([]);
      // The sibling outer version is untouched.
      expect(outer[1]?.content[0]).toEqual({
        type: 'text',
        text: 'Add ',
      });
    });
  });

  it('is reached by Tab one row at a time, and the arrow keys step between rows', async () => {
    // Empty rows, whose caret is at both ends of the line at once.
    const { user } = renderField({
      value: lineOf({
        type: 'versions',
        attrs: {
          ...COUNT_VERSIONS.attrs,
          versions: COUNT_VERSIONS.attrs.versions.map((version) => ({
            ...version,
            content: [],
          })),
        },
      }),
    });
    const first = await screen.findByRole('textbox', { name: 'When it is 1' });
    const second = screen.getByRole('textbox', {
      name: 'When it is 0, 2, 3, …',
    });
    const line = screen.getByRole('textbox', { name: 'Minimum not reached' });

    line.focus();
    await user.tab();
    expect(first).toHaveFocus();
    await user.tab();
    expect(second).toHaveFocus();
    await user.tab({ shift: true });
    expect(first).toHaveFocus();

    // Down from the first line goes to the second; Up goes back.
    await user.keyboard('{ArrowDown}');
    await waitFor(() => expect(second).toHaveFocus());
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(first).toHaveFocus());
    // The first row has nothing above it.
    await user.keyboard('{ArrowUp}');
    expect(first).toHaveFocus();
  });

  describe('with a folded set of versions among the words of a row', () => {
    const NAMED = {
      type: 'versions',
      attrs: {
        label: 'Wording that changes with whether you are named',
        summary: 'Named',
        versions: [
          { key: 'named', label: 'If named', content: [] },
          { key: 'unnamed', label: 'If not named', content: [] },
        ],
      },
    };
    const wholeWith = (first: JSONContent[], second: JSONContent[]) =>
      lineOf({
        type: 'versions',
        attrs: {
          label: 'Wording that changes with a number',
          versions: [
            { key: 'one', label: 'When it is 1', content: first },
            { key: 'other', label: 'When it is 0, 2, 3, …', content: second },
          ],
        },
      });
    const WORDS = { type: 'text', text: 'Add ' };

    it('does not take its hidden rows for the row below the last visible one', async () => {
      renderField({ value: wholeWith([], [WORDS, NAMED]) });
      const other = await screen.findByRole('textbox', {
        name: 'When it is 0, 2, 3, …',
      });
      const one = screen.getByRole('textbox', { name: 'When it is 1' });

      // The folded set's rows are mounted but hidden: no row follows.
      expect(
        screen.getByRole('textbox', {
          name: 'When it is 0, 2, 3, …, If named',
          hidden: true,
        }),
      ).toBeInTheDocument();
      expect(hasVersionRowBeside(other, 1)).toBe(false);
      expect(hasVersionRowBeside(one, 1)).toBe(true);
      expect(hasVersionRowBeside(other, -1)).toBe(true);
    });

    it('steps over its hidden rows, up and down', async () => {
      const { user } = renderField({
        value: wholeWith([WORDS, NAMED], []),
      });
      const one = await screen.findByRole('textbox', { name: 'When it is 1' });
      const other = screen.getByRole('textbox', {
        name: 'When it is 0, 2, 3, …',
      });

      // From the start of the row below, up is the row above, not the hidden
      // rows inside it.
      other.focus();
      await user.keyboard('{ArrowUp}');
      await waitFor(() => expect(one).toHaveFocus());
      expect(hasVersionRowBeside(one, 1)).toBe(true);
      expect(hasVersionRowBeside(one, -1)).toBe(false);
    });

    it('reaches its rows while it is open, and stops when it folds again', async () => {
      const { user } = renderField({ value: wholeWith([], [WORDS, NAMED]) });
      const other = await screen.findByRole('textbox', {
        name: 'When it is 0, 2, 3, …',
      });
      expect(hasVersionRowBeside(other, 1)).toBe(false);

      await user.click(screen.getByRole('button', { name: 'Named' }));
      await screen.findByRole('textbox', {
        name: 'When it is 0, 2, 3, …, If named',
      });
      expect(hasVersionRowBeside(other, 1)).toBe(true);

      await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
      await waitFor(() =>
        expect(
          screen.queryByRole('textbox', {
            name: 'When it is 0, 2, 3, …, If named',
          }),
        ).toBeNull(),
      );
      expect(hasVersionRowBeside(other, 1)).toBe(false);
    });

    it('leaves its hidden rows out of the Tab order', async () => {
      const { user } = renderField({ value: wholeWith([], [WORDS, NAMED]) });
      const other = await screen.findByRole('textbox', {
        name: 'When it is 0, 2, 3, …',
      });
      const hiddenRow = screen.getByRole('textbox', {
        name: 'When it is 0, 2, 3, …, If named',
        hidden: true,
      });

      other.focus();
      await user.tab();
      expect(hiddenRow).not.toHaveFocus();
      expect(hiddenRow.closest('[hidden]')).not.toBeNull();
    });
  });

  describe('when the versions change while the field is shown', () => {
    const empty = (...keys: string[]) =>
      lineOf({
        type: 'versions',
        attrs: {
          label: 'Wording that changes with a number',
          versions: keys.map((key) => ({
            key,
            label: `When ${key}`,
            content: [],
          })),
        },
      });

    // As switching to a language with other plural categories does.
    function Host({ first, then }: { first: JSONContent; then: JSONContent }) {
      const [value, setValue] = useState<JSONContent | undefined>(first);
      return (
        <>
          <RichTextEditorField
            id="minimum"
            name="minimum"
            aria-describedby="minimum-hint"
            aria-label="Minimum not reached"
            singleLine
            versions
            openWholeMessageVersions
            changeMode="input"
            value={value}
            onChange={() => undefined}
          />
          <button type="button" onClick={() => setValue(then)}>
            Change language
          </button>
        </>
      );
    }
    const rowNamed = (key: string) =>
      screen.getByRole('textbox', { name: `When ${key}` });

    it('steps to a row that was added, from the row before it and back', async () => {
      const user = withSafeTypingIntoRichText(userEvent.setup());
      render(
        <Host
          first={empty('one', 'other')}
          then={empty('one', 'few', 'other')}
        />,
      );
      await screen.findByRole('textbox', { name: 'When one' });

      await user.click(screen.getByRole('button', { name: 'Change language' }));
      await screen.findByRole('textbox', { name: 'When few' });

      rowNamed('few').focus();
      await user.keyboard('{ArrowDown}');
      await waitFor(() => expect(rowNamed('other')).toHaveFocus());
      await user.keyboard('{ArrowUp}');
      await waitFor(() => expect(rowNamed('few')).toHaveFocus());
      await user.keyboard('{ArrowUp}');
      await waitFor(() => expect(rowNamed('one')).toHaveFocus());
    });

    it('steps past a row that was removed, and cannot reach it', async () => {
      const user = withSafeTypingIntoRichText(userEvent.setup());
      render(
        <Host first={empty('one', 'few', 'other')} then={empty('other')} />,
      );
      await screen.findByRole('textbox', { name: 'When few' });
      const removed = rowNamed('few');

      await user.click(screen.getByRole('button', { name: 'Change language' }));
      await waitFor(() => expect(removed).not.toBeInTheDocument());

      rowNamed('other').focus();
      await user.keyboard('{ArrowUp}');
      // Nothing above the only row left; focus stays and nothing throws.
      expect(rowNamed('other')).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(rowNamed('other')).toHaveFocus();
    });

    it('steps between the rows of a set that replaced another of the same kind', async () => {
      const user = withSafeTypingIntoRichText(userEvent.setup());
      render(
        <Host
          first={empty('one', 'other')}
          then={empty('other', 'one', 'many')}
        />,
      );
      await screen.findByRole('textbox', { name: 'When one' });
      await user.click(screen.getByRole('button', { name: 'Change language' }));
      await waitFor(() =>
        expect(
          screen
            .getAllByRole('textbox', { name: /^When / })
            .map((row) => row.getAttribute('aria-label')),
        ).toEqual(['When other', 'When one', 'When many']),
      );

      rowNamed('other').focus();
      await user.keyboard('{ArrowDown}');
      await waitFor(() => expect(rowNamed('one')).toHaveFocus());
      await user.keyboard('{ArrowDown}');
      await waitFor(() => expect(rowNamed('many')).toHaveFocus());
    });
  });

  it('keeps Escape from hiding the words, and from reaching a dialog around them', async () => {
    const { user } = renderField({ value: lineOf(COUNT_VERSIONS) });
    const line = await screen.findByRole('textbox', {
      name: 'Minimum not reached',
    });
    const first = screen.getByRole('textbox', { name: 'When it is 1' });
    const reachedDocument = vi.fn();
    document.addEventListener('keydown', reachedDocument);
    try {
      await user.click(first);
      await user.keyboard('{Escape}');
      // The caret goes back to the line; every row is still there.
      await waitFor(() => expect(line).toHaveFocus());
      expectBothRowsShown();
      expect(pillOf()).toBeNull();
      // The Escape that did that was spent on it.
      expect(
        reachedDocument.mock.calls.filter(
          ([event]) => (event as KeyboardEvent).key === 'Escape',
        ),
      ).toHaveLength(0);

      // From the line there is nothing to fold, so Escape is left to the
      // dialog around the field.
      await user.keyboard('{Escape}');
      expectBothRowsShown();
      expect(
        reachedDocument.mock.calls.filter(
          ([event]) => (event as KeyboardEvent).key === 'Escape',
        ),
      ).toHaveLength(1);
    } finally {
      document.removeEventListener('keydown', reachedDocument);
    }
  });
});

describe('typing into an ordinary field that holds text', () => {
  // The versions options must not reach a field with no versions: a field
  // that is clicked into and typed in takes its words where it always has
  // (jsdom lays nothing out, so user-event puts the caret at the start).
  it.each([
    ['a plain field', {}],
    [
      'a field that lists whole-message versions',
      { versions: true, openWholeMessageVersions: true },
    ],
  ])('puts the words typed at the start of %s', async (_name, options) => {
    const onChange = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <RichTextEditorField
        id="question"
        name="question"
        aria-label="Question text"
        aria-describedby="question-hint"
        singleLine
        changeMode="input"
        value={documentWithText}
        onChange={onChange}
        {...options}
      />,
    );
    const editor = await screen.findByRole('textbox', {
      name: 'Question text',
    });

    await user.type(editor, 'Also: ');

    await waitFor(() =>
      expect(editor).toHaveTextContent('Also: Existing content'),
    );
    const written = onChange.mock.calls.at(-1)?.[0] as JSONContent;
    expect(
      written.content?.[0]?.content?.map((node) => node.text).join(''),
    ).toBe('Also: Existing content');
  });
});

describe('undo and redo of values and versions', () => {
  const NAME_TOKEN = { type: 'token', attrs: { id: 'name' } };
  const helloDocument = {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Hello ' }] },
    ],
  };

  /**
   * A host like Architect's: the placeholders it offers come back in another
   * order once a value is bound, as inserting one binds it.
   */
  function ReorderingHost({ initial }: { initial: JSONContent }) {
    const [value, setValue] = useState<JSONContent | undefined>(initial);
    const [bound, setBound] = useState(false);
    const tokens = [
      { id: 'name', label: 'Name', inToolbar: false },
      { id: 'age', label: 'Age', inToolbar: false },
    ];
    return (
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        tokens={bound ? tokens.toReversed() : tokens}
        insertMenu={{
          label: 'Insert a value',
          items: [{ id: 'name', label: 'Name', content: NAME_TOKEN }],
        }}
        changeMode="input"
        value={value}
        onChange={(next) => {
          setValue(next);
          setBound(true);
        }}
      />
    );
  }

  it('undoes and redoes a value inserted from the menu, from the keyboard', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(<ReorderingHost initial={helloDocument} />);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });

    await user.click(editor);
    await user.click(screen.getByRole('button', { name: 'Insert a value' }));
    // The menu is a dialog, named as the button that opened it.
    expect(
      await screen.findByRole('dialog', { name: 'Insert a value' }),
    ).toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Name/ }));
    await waitFor(() =>
      expect(editor.querySelector('[data-token="name"]')).not.toBeNull(),
    );
    // The caret is back in the text the value went into.
    await waitFor(() => expect(editor).toHaveFocus());

    await user.keyboard(withMod('z'));
    await waitFor(() =>
      expect(editor.querySelector('[data-token="name"]')).toBeNull(),
    );
    expect(editor).toHaveTextContent(/^Hello$/);

    await user.keyboard(withMod('{Shift>}z{/Shift}'));
    await waitFor(() =>
      expect(editor.querySelector('[data-token="name"]')).not.toBeNull(),
    );
  });

  // A consumer that keeps part of what a version says outside the text (the
  // rules an "If" tests) restates it in the version's label. Undoing in the
  // text cannot take the consumer's own change back, so the new label must
  // not be undone either, or the text would show rules that no longer hold.
  it.each([
    { undoable: false, afterUndo: 'If: two friends' },
    { undoable: true, afterUndo: 'If: one friend' },
  ])(
    'leaves a relabelled version as it is on undo only when told the change is not undoable ($undoable)',
    async ({ undoable, afterUndo }) => {
      const user = withSafeTypingIntoRichText(userEvent.setup());
      render(
        <RichTextEditorField
          id="greeting"
          name="greeting"
          aria-describedby="greeting-hint"
          aria-label="Greeting"
          singleLine
          versions
          changeMode="input"
          value={{
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Hello' },
                  {
                    type: 'versions',
                    attrs: {
                      label: 'If',
                      versions: [
                        {
                          key: 'yes',
                          label: 'If: one friend',
                          action: 'Edit rules',
                          content: [],
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          }}
          onChange={() => undefined}
          onVersionsAction={(event) =>
            event.update(
              {
                versions: event.attributes.versions.map((version) => ({
                  ...version,
                  label: 'If: two friends',
                })),
              },
              { undoable },
            )
          }
        />,
      );
      const editor = await screen.findByRole('textbox', { name: 'Greeting' });
      const pill = await waitFor(() => {
        const found = document.querySelector<HTMLElement>(
          '[data-versions-pill]',
        );
        if (found === null) throw new Error('No pill');
        return found;
      });
      await user.click(pill);
      await user.click(
        await screen.findByRole('button', { name: 'Edit rules' }),
      );
      expect(
        await screen.findByRole('textbox', { name: 'If: two friends' }),
      ).toBeInTheDocument();

      await user.click(editor);
      await user.keyboard(withMod('z'));
      await user.click(pill);
      expect(
        await screen.findByRole('textbox', { name: afterUndo }),
      ).toBeInTheDocument();
    },
  );

  it('undoes an edit in a version from the line, and redoes it from the version', async () => {
    const onChange = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        changeMode="input"
        value={{
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Hello' },
                {
                  type: 'versions',
                  attrs: {
                    label: 'Depending on the name',
                    meta: { argument: 'name' },
                    versions: [
                      { key: 'missing', label: 'If not known', content: [] },
                    ],
                  },
                },
              ],
            },
          ],
        }}
        onChange={onChange}
      />,
    );
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });
    await user.click(
      await screen.findByRole('button', { name: 'Depending on the name' }),
    );
    const version = await screen.findByRole('textbox', {
      name: 'If not known',
    });
    await user.click(version);
    await user.type(version, ' friend');
    expect(version.textContent).toBe(' friend');

    // Undone in the line around it.
    await user.keyboard('{Escape}');
    await waitFor(() => expect(editor).toHaveFocus());
    await user.keyboard(withMod('z'));
    await waitFor(() => expect(version.textContent).toBe(''));

    // Redone from inside the version: its edits are the line's.
    const pill = document.querySelector<HTMLElement>('[data-versions-pill]');
    if (pill === null) throw new Error('No pill');
    await user.click(pill);
    const reopened = await screen.findByRole('textbox', {
      name: 'If not known',
    });
    await user.click(reopened);
    await user.keyboard(withMod('{Shift>}z{/Shift}'));
    await waitFor(() => expect(reopened.textContent).toBe(' friend'));

    // And undone from inside it again.
    await user.keyboard(withMod('z'));
    await waitFor(() => expect(reopened.textContent).toBe(''));
    const reported = onChange.mock.lastCall?.[0] as JSONContent;
    const versions = reported.content?.[0]?.content?.[1]?.attrs?.versions as {
      content: JSONContent[];
    }[];
    expect(versions[0]?.content).toEqual([]);
  });
});

describe('the insert menu opened by typing in a version', () => {
  const VERSIONED_GREETING: JSONContent = {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Hello' },
          {
            type: 'versions',
            attrs: {
              label: 'Depending on the name',
              meta: { argument: 'name' },
              versions: [
                { key: 'missing', label: 'If not known', content: [] },
              ],
            },
          },
        ],
      },
    ],
  };

  function Host() {
    const [value, setValue] = useState<JSONContent | undefined>(
      VERSIONED_GREETING,
    );
    return (
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        tokens={[{ id: 'name', label: 'Name', inToolbar: false }]}
        insertMenu={{
          label: 'Insert a value',
          trigger: '{',
          items: [
            {
              id: 'name',
              label: 'Name',
              content: { type: 'token', attrs: { id: 'name' } },
            },
          ],
        }}
        changeMode="input"
        value={value}
        onChange={setValue}
      />
    );
  }

  it('hands the caret back to the version, not to where an earlier pick went', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(<Host />);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });

    // An item picked into the line: the menu hands the caret to the line.
    await user.click(editor);
    await user.click(screen.getByRole('button', { name: 'Insert a value' }));
    await user.click(await screen.findByRole('option', { name: /Name/ }));
    await waitFor(() =>
      expect(editor.querySelector('[data-token="name"]')).not.toBeNull(),
    );
    await waitFor(() => expect(editor).toHaveFocus());

    // Opened again by typing its trigger in a version, and dismissed: the
    // caret goes back to the version it was typed in.
    await user.click(
      await screen.findByRole('button', { name: 'Depending on the name' }),
    );
    const version = await screen.findByRole('textbox', {
      name: 'If not known',
    });
    await user.click(version);
    await user.keyboard('{{');
    const search = await screen.findByRole('combobox', { name: 'Search' });
    // The menu takes focus a moment after it is drawn. Escape pressed before
    // that is the version's own, which hands the caret to the line around it.
    await waitFor(() => expect(search).toHaveFocus());
    await user.keyboard('{Escape}');

    await waitFor(() => expect(version).toHaveFocus());
  });
});

describe('a version edited in a field that reports on blur', () => {
  it('reports the edit when the caret leaves the field', async () => {
    const onChange = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <>
        <RichTextEditorField
          id="greeting"
          name="greeting"
          aria-describedby="greeting-hint"
          aria-label="Greeting"
          singleLine
          versions
          value={{
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Hello' },
                  {
                    type: 'versions',
                    attrs: {
                      label: 'Depending on the name',
                      meta: { argument: 'name' },
                      versions: [
                        { key: 'other', label: 'If known', content: [] },
                      ],
                    },
                  },
                ],
              },
            ],
          }}
          onChange={onChange}
        />
        <button type="button">Elsewhere</button>
      </>,
    );

    // Folded to its pill until it is opened.
    await user.click(
      await screen.findByRole('button', { name: 'Depending on the name' }),
    );
    const version = await screen.findByRole('textbox', { name: 'If known' });
    await user.click(version);
    await user.type(version, ' there');
    expect(version.textContent).toBe(' there');
    onChange.mockClear();

    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const reported = onChange.mock.lastCall?.[0] as JSONContent;
    const versions = reported.content?.[0]?.content?.[1]?.attrs?.versions as {
      content: JSONContent[];
    }[];
    expect(versions[0]?.content).toEqual([{ type: 'text', text: ' there' }]);
  });
});

describe('the toolbar after a version folds', () => {
  it('acts on the field, not on the version that was last written in', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <>
        <RichTextEditorField
          id="greeting"
          name="greeting"
          aria-describedby="greeting-hint"
          aria-label="Greeting"
          singleLine
          versions
          toolbarOptions={{ bold: true }}
          changeMode="input"
          value={{
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Hello' },
                  {
                    type: 'versions',
                    attrs: {
                      label: 'Depending on the name',
                      meta: { argument: 'name' },
                      versions: [
                        { key: 'other', label: 'If known', content: [] },
                      ],
                    },
                  },
                ],
              },
            ],
          }}
          onChange={() => undefined}
        />
        <button type="button">Elsewhere</button>
      </>,
    );

    await user.click(
      await screen.findByRole('button', { name: 'Depending on the name' }),
    );
    const version = await screen.findByRole('textbox', { name: 'If known' });
    await user.click(version);
    await user.type(version, ' there');

    // Leaving the field folds the version back to its pill.
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }));
    await screen.findByRole('button', { name: 'Depending on the name' });

    await user.click(screen.getByRole('button', { name: 'Bold' }));

    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Greeting' })).toHaveFocus(),
    );
  });
});

describe('a single-line field holding marked values and versions', () => {
  it('keeps the marks it offers on a value, and the words of linked versions', async () => {
    render(
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        toolbarOptions={{ bold: true }}
        tokens={[{ id: 'name', label: 'Name', inToolbar: false }]}
        changeMode="input"
        value={{
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Hello ' },
                {
                  type: 'token',
                  attrs: { id: 'name' },
                  marks: [{ type: 'bold' }],
                },
                { type: 'text', text: ' ' },
                {
                  type: 'versions',
                  marks: [
                    { type: 'link', attrs: { href: 'https://example.com/' } },
                  ],
                  attrs: {
                    label: 'Depending on the name',
                    meta: { argument: 'name' },
                    versions: [
                      {
                        key: 'other',
                        label: 'If known',
                        content: [{ type: 'text', text: 'welcome' }],
                      },
                    ],
                  },
                },
              ],
            },
          ],
        }}
        onChange={() => undefined}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Greeting' });
    await waitFor(() =>
      expect(editor.querySelector('strong')).toHaveTextContent('Name'),
    );
    expect(
      within(editor).getByRole('group', { name: 'Depending on the name' }),
    ).toBeInTheDocument();
    expect(editor.querySelector('a')).toBe(null);
  });
});

describe('a multi-line field holding a mark it does not offer', () => {
  it('keeps the words of a link it is mounted with, and of one that arrives later', async () => {
    const field = (value: JSONContent) => (
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Bio"
        changeMode="input"
        value={value}
        onChange={() => undefined}
      />
    );
    const { rerender } = render(field(LINKED_DOCUMENT));
    const editor = await screen.findByRole('textbox', { name: 'Bio' });
    await waitFor(() => expect(editor.textContent).toBe('Never met in person'));
    expect(editor.querySelector('a')).toBe(null);

    rerender(field(documentWithText));
    await waitFor(() => expect(editor.textContent).toBe('Existing content'));
    rerender(field(LINKED_DOCUMENT));
    await waitFor(() => expect(editor.textContent).toBe('Never met in person'));
  });
});

describe('a version holding a mark its field does not offer', () => {
  // A single-line field offers no links, so a version's own editor has no
  // `link` mark. A version that holds one anyway (loaded from a message, or
  // pasted from a multi-line field) must still show its words: an editor
  // that cannot read a mark starts empty, and the next edit saves the blank.
  const LINKED_VERSIONS = {
    type: 'versions',
    attrs: {
      label: 'Depending on the name',
      meta: { argument: 'name' },
      versions: [
        {
          key: 'other',
          label: 'If known',
          content: [
            { type: 'text', text: 'Read ' },
            {
              type: 'text',
              marks: [
                { type: 'bold' },
                { type: 'link', attrs: { href: 'https://example.com/' } },
              ],
              text: 'this site',
            },
          ],
        },
      ],
    },
  };

  const renderVersionsField = (value: JSONContent) =>
    render(
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions
        toolbarOptions={{ bold: true }}
        changeMode="input"
        value={value}
        onChange={() => undefined}
      />,
    );

  it('keeps the words of a linked version it is mounted with', async () => {
    renderVersionsField({
      type: 'doc',
      content: [{ type: 'paragraph', content: [LINKED_VERSIONS] }],
    });

    const version = await screen.findByRole('textbox', {
      name: 'If known',
      hidden: true,
    });
    await waitFor(() => expect(version.textContent).toBe('Read this site'));
    expect(version.querySelector('a')).toBe(null);
    expect(version.querySelector('strong')).toHaveTextContent('this site');
  });

  it('keeps the words of a linked version pasted into it', async () => {
    renderVersionsField(emptyDocument);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });

    const attrs = LINKED_VERSIONS.attrs;
    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({
        'text/html': `<p><span data-versions='${JSON.stringify(
          attrs.versions,
        )}' data-versions-meta='${JSON.stringify(attrs.meta)}' aria-label="${
          attrs.label
        }"></span></p>`,
      }),
    });

    const version = await screen.findByRole('textbox', {
      name: 'If known',
      hidden: true,
    });
    await waitFor(() => expect(version.textContent).toBe('Read this site'));
    expect(version.querySelector('a')).toBe(null);
  });
});

describe('a single-line RichTextEditorField', () => {
  type SingleLineProps = Pick<
    ComponentProps<typeof RichTextEditorField>,
    'toolbarOptions' | 'value'
  >;

  const renderSingleLine = (props?: SingleLineProps) => {
    const user = withSafeTypingIntoRichText(userEvent.setup());

    const singleLineField = (overrides?: SingleLineProps) => (
      <RichTextEditorField
        id="label"
        name="label"
        aria-describedby="label-hint"
        aria-label="Answer"
        singleLine
        changeMode="input"
        value={emptyDocument}
        onChange={() => undefined}
        {...props}
        {...overrides}
      />
    );

    const { rerender } = render(singleLineField());

    return {
      user,
      editor: () => screen.findByRole('textbox', { name: 'Answer' }),
      setValue: (value: JSONContent) => rerender(singleLineField({ value })),
    };
  };

  it('says it is not a multi-line box', async () => {
    const field = renderSingleLine();

    expect(await field.editor()).toHaveAttribute('aria-multiline', 'false');
  });

  it('keeps the document to one paragraph when Enter is pressed', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.type(editor, 'Never met');
    await field.user.keyboard('{Enter}');
    await field.user.type(editor, ' in person');

    // One paragraph and no hard break inside it. Both matter: the schema
    // refuses the split, and pressing Enter against a schema that refuses it
    // otherwise falls through to inserting a line break instead.
    expect(editor.querySelectorAll('p')).toHaveLength(1);
    expect(editor.querySelector('br:not(.ProseMirror-trailingBreak)')).toBe(
      null,
    );
    expect(editor).toHaveTextContent('Never met in person');
  });

  it('collapses the newlines of pasted plain text', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();

    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({ 'text/plain': 'Never met\nin person' }),
    });

    expect(editor.querySelectorAll('p')).toHaveLength(1);
    expect(editor).toHaveTextContent('Never met in person');
  });

  it('joins the paragraphs of a pasted passage with spaces', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();

    fireEvent.focus(editor);
    fireEvent.paste(editor, { clipboardData: clipboardOf(TWO_PARAGRAPHS) });

    // Joined rather than clipped: fitting a slice the schema will not hold
    // drops everything after the first block, and a researcher pasting two
    // lines of a question meant both. The line loses its breaks, not its
    // formatting.
    expect(editor.querySelectorAll('p')).toHaveLength(1);
    expect(editor).toHaveTextContent('Never met in person');
    expect(editor.querySelector('strong')).toHaveTextContent('met');
  });

  it('spells one boundary per pasted line however deeply it is nested', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();

    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({
        'text/html': '<ul><li>Never met</li><li>in person</li></ul>',
      }),
    });

    // A list item wraps a paragraph, so counting every block as a boundary
    // spelled this one twice and saved "Never met  in person". Read through
    // `textContent`: `toHaveTextContent` collapses runs of whitespace, and so
    // cannot see the difference at all.
    expect(editor.querySelectorAll('p')).toHaveLength(1);
    expect(editor.textContent).toBe('Never met in person');
  });

  it('treats pasted line and paragraph separators as line breaks', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();
    const lineSeparator = String.fromCodePoint(0x2028);
    const paragraphSeparator = String.fromCodePoint(0x2029);

    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({
        'text/plain': `Who${lineSeparator}helps${paragraphSeparator}you?`,
      }),
    });

    // The schema refuses either separator in one-line text, so a field
    // that kept one would save a value the protocol then rejects.
    expect(editor.textContent).toBe('Who helps you?');
  });

  it('drops a pasted paragraph that says nothing rather than spelling it', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();

    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({
        'text/html': '<p>Never met</p><p></p><p>in person</p><p></p>',
      }),
    });

    // Nothing sits on the other side of an empty paragraph, so there is
    // nothing to separate from: the one in the middle used to double the
    // space, and the one at the end used to leave the line ending in one.
    expect(editor.textContent).toBe('Never met in person');
  });

  /**
   * The schema is not consulted on the way IN: a value is read with
   * `Node.fromJSON`, which builds what it is told to build. Every document
   * that arrives is therefore flattened by the rule a paste uses, so the
   * field cannot be handed a line it has promised it cannot show.
   */
  it('flattens a two-paragraph value it is mounted with', async () => {
    const field = renderSingleLine({ value: TWO_PARAGRAPH_DOCUMENT });
    const editor = await field.editor();

    expect(editor.querySelectorAll('p')).toHaveLength(1);
    expect(editor.textContent).toBe('Never met in person');
  });

  it('flattens a two-paragraph value that arrives later', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();

    field.setValue(TWO_PARAGRAPH_DOCUMENT);

    await waitFor(() => {
      expect(editor.textContent).toBe('Never met in person');
    });
    expect(editor.querySelectorAll('p')).toHaveLength(1);
  });

  it('spells a hard break in an incoming value as a space', async () => {
    // A hard break sits INSIDE the paragraph, so a document holding one is a
    // document the single-line schema was never going to refuse.
    const field = renderSingleLine({
      value: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Never met' },
              { type: 'hardBreak' },
              { type: 'text', text: 'in person' },
            ],
          },
        ],
      },
    });
    const editor = await field.editor();

    expect(editor.querySelector('br:not(.ProseMirror-trailingBreak)')).toBe(
      null,
    );
    expect(editor.textContent).toBe('Never met in person');
  });

  /**
   * A block this schema does not have at all, which is the harder half of the
   * same problem: the flattening cannot ask the editor to read the value
   * first, because reading it is what fails.
   */
  it('flattens a heading it is mounted with', async () => {
    const field = renderSingleLine({ value: HEADING_DOCUMENT });
    const editor = await field.editor();

    expect(editor.querySelectorAll('p')).toHaveLength(1);
    expect(editor.textContent).toBe('Never met in person');
  });

  it('flattens a list and a rule that arrive later', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();

    field.setValue(LIST_DOCUMENT);

    await waitFor(() => {
      expect(editor.textContent).toBe('Never met in person');
    });
    expect(editor.querySelectorAll('p')).toHaveLength(1);
  });

  it('keeps what a field held when it becomes single-line', async () => {
    // Changing the restriction rebuilds the editor around the new schema, and
    // the value it is rebuilt from is the one the host is still holding: the
    // blocks it had a moment ago.
    const multiLineField = (singleLine: boolean) => (
      <RichTextEditorField
        id="label"
        name="label"
        aria-describedby="label-hint"
        aria-label="Answer"
        changeMode="input"
        value={HEADING_DOCUMENT}
        onChange={() => undefined}
        {...(singleLine ? { singleLine: true } : {})}
      />
    );
    const { rerender } = render(multiLineField(false));
    const before = await screen.findByRole('textbox', { name: 'Answer' });
    expect(before.textContent).toBe('Never metin person');

    rerender(multiLineField(true));

    const after = await screen.findByRole('textbox', { name: 'Answer' });
    await waitFor(() => {
      expect(after.textContent).toBe('Never met in person');
    });
  });

  it('keeps typing the host has not been told about when it becomes single-line', async () => {
    // `changeMode="blur"` is the default, and it means the host's `value` is
    // deliberately BEHIND what the field holds for as long as the caret is in
    // it. Changing the restriction rebuilds the editor around a new schema,
    // and rebuilding it from that stale value threw away everything typed
    // since the field was entered — silently, mid-sentence.
    const onChange = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const field = (singleLine: boolean) => (
      <RichTextEditorField
        id="label"
        name="label"
        aria-describedby="label-hint"
        aria-label="Answer"
        value={emptyDocument}
        onChange={onChange}
        {...(singleLine ? { singleLine: true } : {})}
      />
    );
    const { rerender } = render(field(false));
    const before = await screen.findByRole('textbox', { name: 'Answer' });

    await user.click(before);
    await user.type(before, 'Never met');
    expect(onChange).not.toHaveBeenCalled();

    rerender(field(true));

    const after = await screen.findByRole('textbox', { name: 'Answer' });
    await waitFor(() => {
      expect(after.textContent).toBe('Never met');
    });
    // And the host is told, because the document it holds is now one the
    // field's schema could not have made a moment ago.
    expect(onChange).toHaveBeenCalled();
  });

  it('flattens typing the host has not been told about', async () => {
    const onChange = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const field = (singleLine: boolean) => (
      <RichTextEditorField
        id="label"
        name="label"
        aria-describedby="label-hint"
        aria-label="Answer"
        value={emptyDocument}
        onChange={onChange}
        {...(singleLine ? { singleLine: true } : {})}
      />
    );
    const { rerender } = render(field(false));
    const before = await screen.findByRole('textbox', { name: 'Answer' });

    await user.click(before);
    await user.type(before, 'Never met');
    await user.keyboard('{Enter}');
    await user.type(before, 'in person');
    expect(before.querySelectorAll('p')).toHaveLength(2);

    rerender(field(true));

    const after = await screen.findByRole('textbox', { name: 'Answer' });
    await waitFor(() => {
      expect(after.textContent).toBe('Never met in person');
    });
    expect(after.querySelectorAll('p')).toHaveLength(1);
  });

  it('spells a newline inside an incoming text node as a space', async () => {
    // Markdown's own line break: a paragraph holding one arrives as a single
    // text node with the newline still in it, which no schema is going to
    // refuse either. `white-space: pre-wrap` is what the editor renders with,
    // so the field showed the second line under `aria-multiline="false"`.
    const field = renderSingleLine({
      value: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Never met\r\nin person' }],
          },
        ],
      },
    });
    const editor = await field.editor();

    expect(editor.textContent).toBe('Never met in person');
  });

  it('keeps the words of a mark its schema has no room for', async () => {
    // A link is a MARK, and marks are the half of a document the flattener
    // carries through untouched. Turn links off — the default — and the
    // schema has no `link` mark at all, so reading the flattened value fails
    // on the mark instead of on a block, and the reader answers a failure the
    // only way it can: with an empty document. The value said something; the
    // field showed nothing, and the next edit saved the nothing.
    const field = renderSingleLine({ value: LINKED_DOCUMENT });
    const editor = await field.editor();

    expect(editor.textContent).toBe('Never met in person');
    expect(editor.querySelector('a')).toBe(null);
  });

  it('keeps a mark its schema does have', async () => {
    // The other side of the same rule: what is dropped is the mark this
    // schema cannot express, not formatting in general.
    const field = renderSingleLine({
      value: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Never met ' },
              {
                type: 'text',
                marks: [{ type: 'bold' }],
                text: 'in person',
              },
            ],
          },
        ],
      },
    });
    const editor = await field.editor();

    expect(editor.textContent).toBe('Never met in person');
    expect(editor.querySelector('strong')).toHaveTextContent('in person');
  });

  it('keeps a link when the field offers one', async () => {
    const field = renderSingleLine({
      toolbarOptions: { links: true },
      value: LINKED_DOCUMENT,
    });
    const editor = await field.editor();

    expect(editor.textContent).toBe('Never met in person');
    expect(editor.querySelector('a')).toHaveAttribute(
      'href',
      'https://example.com/',
    );
  });

  it('offers no control that would need a block it cannot hold', async () => {
    // Asked for explicitly, and still withheld: a heading, a list or a rule
    // cannot exist in this document, so the button would do nothing.
    const field = renderSingleLine({
      toolbarOptions: { headings: true, lists: true, thematicBreak: true },
    });
    await field.editor();

    expect(
      screen.queryByRole('button', { name: /^Text style:/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Bullet list' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Thematic break' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument();
  });
});

/** The restriction belongs to the single-line field, and to nothing else. */
describe('a multi-line RichTextEditorField', () => {
  it('keeps the paragraphs of a pasted passage apart', async () => {
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        value={emptyDocument}
        onChange={() => undefined}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    fireEvent.focus(editor);
    fireEvent.paste(editor, { clipboardData: clipboardOf(TWO_PARAGRAPHS) });

    expect(editor.querySelectorAll('p')).toHaveLength(2);
  });

  it('starts a second paragraph when Enter is pressed', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        value={emptyDocument}
        onChange={() => undefined}
      />,
    );

    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    await user.click(editor);
    await user.type(editor, 'Who do you trust?');
    await user.keyboard('{Enter}');
    await user.type(editor, 'Name up to five people.');

    expect(editor).toHaveAttribute('aria-multiline', 'true');
    expect(editor.querySelectorAll('p')).toHaveLength(2);
  });
});

describe('a RichTextEditorField with tokens', () => {
  const TOKENS = [
    { id: 'name', label: 'Name' },
    { id: '#', label: 'Number' },
  ];

  const lineOf = (...content: JSONContent[]): JSONContent => ({
    type: 'doc',
    content: [{ type: 'paragraph', content }],
  });
  const token = (id: string): JSONContent => ({
    type: 'token',
    attrs: { id },
  });

  const renderWithTokens = (
    props?: Partial<ComponentProps<typeof RichTextEditorField>>,
  ) => {
    const onChange = vi.fn<(value: JSONContent | undefined) => void>();
    const user = userEvent.setup();
    render(
      <RichTextEditorField
        id="item"
        name="item"
        aria-describedby="item-hint"
        aria-label="List item"
        singleLine
        changeMode="input"
        toolbarOptions={{ bold: false, italic: false, history: false }}
        tokens={TOKENS}
        value={lineOf({ type: 'text', text: 'Add ' }, token('name'))}
        onChange={onChange}
        {...props}
      />,
    );
    return {
      user,
      onChange,
      editor: () => screen.findByRole('textbox', { name: 'List item' }),
    };
  };

  it('shows a token by its label, as one piece of the line', async () => {
    const field = renderWithTokens();
    const editor = await field.editor();

    expect(editor.textContent).toBe('Add Name');
    const chip = editor.querySelector('[data-token="name"]');
    expect(chip).toHaveTextContent('Name');
    expect(chip).toHaveAttribute('contenteditable', 'false');
    // The pill read-only text shows is drawn with the same classes, with a
    // pointer over it, since the pill is one object.
    expect(chip?.className).toBe(tokenPillClasses('cursor-pointer'));
    // It opens with the value icon, hidden from screen readers.
    const icon = chip?.querySelector('svg.lucide-syringe');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    // Held on one line with the label's first word, so it never ends a line
    // the label does not start on.
    const lead = chip?.firstElementChild;
    expect(lead).toHaveClass('whitespace-nowrap');
    expect(lead?.firstChild).toBe(icon);
    expect(lead).toHaveTextContent(/^Name$/);
  });

  it('offers its insert menu from an icon button named, and tipped, by the menu', async () => {
    const field = renderWithTokens({
      insertMenu: {
        label: 'Insert a value',
        items: [
          {
            id: 'name',
            label: 'Name',
            content: { type: 'token', attrs: { id: 'name' } },
          },
        ],
      },
    });
    await field.editor();

    const button = screen.getByRole('button', { name: 'Insert a value' });
    // Its name is the menu's; what it shows is the value icon alone.
    expect(button.textContent).toBe('');
    expect(button.querySelector('svg.lucide-syringe')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await field.user.hover(button);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Insert a value',
    );
    await field.user.click(button);
    expect(
      await screen.findByRole('option', { name: /Name/ }),
    ).toBeInTheDocument();
  });

  it('marks a menu item the text requires and lacks, and its menu button', async () => {
    const places: unknown[] = [];
    const field = renderWithTokens({
      value: lineOf({ type: 'text', text: 'Add ' }),
      insertMenu: {
        label: 'Insert a value',
        items: [
          {
            id: 'name',
            label: 'Name',
            description: 'A person',
            content: { type: 'token', attrs: { id: 'name' } },
            required: (place) => {
              places.push(place);
              return true;
            },
          },
          {
            id: 'number',
            label: 'Number',
            content: { type: 'token', attrs: { id: '#' } },
            required: () => false,
          },
        ],
      },
    });
    await field.editor();

    const button = screen.getByRole('button', { name: 'Insert a value' });
    expect(button).toHaveAttribute('data-missing', 'true');
    expect(button).toHaveAccessibleDescription(
      'Something that this string requires is missing',
    );
    // The field's own line is in no version.
    expect(places.at(-1)).toEqual([]);
    await field.user.click(button);

    const name = await screen.findByRole('option', {
      name: 'Name, A person, Required in this string',
    });
    expect(name).toHaveAttribute('data-required', 'true');
    expect(name.querySelector('[data-required-marker]')).toHaveTextContent(
      'Required in this string',
    );
    const number = screen.getByRole('option', { name: 'Number' });
    expect(number).not.toHaveAttribute('data-required');
    expect(number.querySelector('[data-required-marker]')).toBeNull();
  });

  it('leaves the menu button unmarked while nothing required is missing', async () => {
    renderWithTokens({
      insertMenu: {
        label: 'Insert a value',
        items: [
          {
            id: 'name',
            label: 'Name',
            content: { type: 'token', attrs: { id: 'name' } },
            required: () => false,
          },
        ],
      },
    });

    expect(
      await screen.findByRole('button', { name: 'Insert a value' }),
    ).not.toHaveAttribute('data-missing');
  });

  it('says which required tokens the text does not include yet', async () => {
    const field = renderWithTokens({
      tokens: [
        { id: 'name', label: 'Name', required: true },
        { id: '#', label: 'Number', required: true },
      ],
    });
    const editor = await field.editor();

    // The name is in the text; the number is not.
    expect(
      screen.getByRole('button', { name: 'Insert “Name”' }),
    ).not.toHaveAttribute('data-missing');
    const number = screen.getByRole('button', {
      name: 'Insert “Number” (required in this text)',
    });
    expect(number).toHaveAttribute('data-missing', 'true');

    await field.user.click(editor);
    await field.user.click(number);

    expect(
      await screen.findByRole('button', { name: 'Insert “Number”' }),
    ).not.toHaveAttribute('data-missing');
  });

  it('inserts a token at the caret from its toolbar button', async () => {
    const field = renderWithTokens({ value: lineOf() });
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.type(editor, 'Parents: ');
    await field.user.click(
      screen.getByRole('button', { name: 'Insert “Number”' }),
    );

    expect(field.onChange).toHaveBeenLastCalledWith(
      lineOf({ type: 'text', text: 'Parents: ' }, token('#')),
    );
    // Typing goes on where the token went in.
    await waitFor(() => {
      expect(editor).toHaveFocus();
    });
  });

  it('groups the insert buttons under one name', async () => {
    renderWithTokens();

    const group = await screen.findByRole('group', {
      name: 'Insert a placeholder',
    });
    expect(within(group).getAllByRole('button')).toHaveLength(2);
  });

  it('keeps a token when a value it is given is flattened to one line', async () => {
    const field = renderWithTokens({
      value: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Add' }] },
          { type: 'paragraph', content: [token('name')] },
        ],
      },
    });
    const editor = await field.editor();

    expect(editor.textContent).toBe('Add Name');
    expect(editor.querySelector('[data-token="name"]')).not.toBe(null);
  });

  it('keeps a pasted token it offers, and the words of one it does not', async () => {
    const field = renderWithTokens({ value: lineOf() });
    const editor = await field.editor();

    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({
        'text/html':
          '<p>For <span data-token="name">Name</span> and <span data-token="relation">Relation</span></p>',
        'text/plain': 'For Name and Relation',
      }),
    });

    expect(editor.textContent).toBe('For Name and Relation');
    expect(editor.querySelector('[data-token="name"]')).not.toBe(null);
    expect(editor.querySelector('[data-token="relation"]')).toBe(null);
  });

  it('offers no insert button while the field is read-only', async () => {
    renderWithTokens({ readOnly: true });

    expect(
      await screen.findByRole('button', { name: 'Insert “Name”' }),
    ).toBeDisabled();
  });

  it('is not rebuilt by a host passing the same tokens anew', async () => {
    const onChange = vi.fn();
    const props = {
      'id': 'item',
      'name': 'item',
      'aria-describedby': 'item-hint',
      'aria-label': 'List item',
      'singleLine': true,
      'changeMode': 'input',
      'value': lineOf({ type: 'text', text: 'Add ' }, token('name')),
      onChange,
    } as const;
    const { rerender } = render(
      <RichTextEditorField {...props} tokens={[...TOKENS]} />,
    );
    const editor = await screen.findByRole('textbox', { name: 'List item' });

    rerender(<RichTextEditorField {...props} tokens={[...TOKENS]} />);

    expect(await screen.findByRole('textbox', { name: 'List item' })).toBe(
      editor,
    );
    expect(onChange).not.toHaveBeenCalled();
  });
});
