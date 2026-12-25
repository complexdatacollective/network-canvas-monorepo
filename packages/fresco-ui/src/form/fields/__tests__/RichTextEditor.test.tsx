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

import { inlineValuesFor } from '../../../testing/inlineValues';
import { withMod } from '../../../testing/modKey';
import { withSafeTypingIntoRichText } from '../../../testing/withSafeTypingIntoRichText';
import { EnclosingHeadingLevel } from '../../../typography/EnclosingHeadingLevel';
import Field from '../../Field/Field';
import Form from '../../Form';
import SubmitButton from '../../SubmitButton';
import type {
  RichTextInsertAbility,
  RichTextInsertItem,
} from '../richText/insertTools';
import RichTextEditorField from '../RichTextEditor';
import { chooseInsertItem, openToolbarMenu } from './toolbarMenus';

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

  // The host's value is not an edit made in the editor. Undone, the first
  // one emptied the whole text, and reported that as the person's edit.
  it('keeps the host’s value out of the history when it first arrives', async () => {
    const onChange = vi.fn();
    const props = {
      'id': 'bio',
      'name': 'bio',
      'aria-describedby': 'bio-hint',
      'aria-label': 'Biography',
      'changeMode': 'input',
      'onChange': onChange,
    } as const;
    const { rerender } = render(
      <RichTextEditorField {...props} value={undefined} />,
    );
    const editor = await screen.findByRole('textbox', { name: 'Biography' });

    rerender(<RichTextEditorField {...props} value={documentWithText} />);
    await waitFor(() => {
      expect(editor).toHaveTextContent('Existing content');
    });

    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo).toHaveAttribute('aria-disabled', 'true');
    // Mod is Control in jsdom, as `navigator.platform` is empty.
    fireEvent.keyDown(editor, { key: 'z', ctrlKey: true });
    expect(editor).toHaveTextContent('Existing content');
    expect(onChange).not.toHaveBeenCalled();
  });

  // The host replacing the document (its own undo, say) leaves nothing to
  // undo in the editor: its edits were to a document no longer shown.
  it('starts the history again from a document the host replaces', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onChange = vi.fn();
    const props = {
      'id': 'bio',
      'name': 'bio',
      'aria-describedby': 'bio-hint',
      'aria-label': 'Biography',
      'changeMode': 'input',
      'onChange': onChange,
    } as const;
    const { rerender } = render(
      <RichTextEditorField {...props} value={documentWithText} />,
    );
    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    await user.click(editor);
    await user.keyboard('!');
    const undo = screen.getByRole('button', { name: 'Undo' });
    await waitFor(() => {
      expect(undo).toHaveAttribute('aria-disabled', 'false');
    });
    fireEvent.blur(editor, { relatedTarget: null });

    rerender(<RichTextEditorField {...props} value={otherDocument} />);
    await waitFor(() => {
      expect(editor).toHaveTextContent('Replacement content');
    });
    await waitFor(() => {
      expect(undo).toHaveAttribute('aria-disabled', 'true');
    });
    const emitted = onChange.mock.calls.length;
    // Mod is Control in jsdom, as `navigator.platform` is empty.
    fireEvent.keyDown(editor, { key: 'z', ctrlKey: true });
    expect(editor).toHaveTextContent('Replacement content');
    expect(onChange).toHaveBeenCalledTimes(emitted);
  });

  // A field that opens on a change that is not saved yet: the first Undo
  // puts back the document the history starts from, and Redo the change.
  it('opens with one step of history back to the document it starts from', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    const onChange = vi.fn();
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        onChange={onChange}
        value={documentWithText}
        historyStart={otherDocument}
      />,
    );
    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    expect(editor).toHaveTextContent('Existing content');
    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });
    await waitFor(() => {
      expect(undo).toHaveAttribute('aria-disabled', 'false');
    });
    // Opening is not a change.
    expect(onChange).not.toHaveBeenCalled();

    await user.click(undo);
    expect(editor).toHaveTextContent('Replacement content');
    expect(onChange).toHaveBeenLastCalledWith(otherDocument);
    expect(undo).toHaveAttribute('aria-disabled', 'true');

    await user.click(redo);
    expect(editor).toHaveTextContent('Existing content');
    expect(onChange).toHaveBeenLastCalledWith(documentWithText);
  });

  // The first edit after opening is a step of its own, however soon it
  // comes and however close to the change that the field opened on: one
  // Undo takes back the edit, and only the next that change.
  it('keeps the first edit apart from the step it opens with', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        value={documentWithText}
        // Ends where the change does, so the edit typed at the end touches
        // the change.
        historyStart={{
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Existing' }],
            },
          ],
        }}
        autoFocus
      />,
    );
    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    await waitFor(() => expect(editor).toHaveFocus());
    await user.keyboard('!');
    expect(editor).toHaveTextContent('Existing content!');

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(editor).toHaveTextContent('Existing content');
    expect(editor).not.toHaveTextContent('!');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(editor).toHaveTextContent(/^Existing$/);
  });

  it('opens with nothing to undo where the document it starts from is its value', async () => {
    render(
      <RichTextEditorField
        id="bio"
        name="bio"
        aria-describedby="bio-hint"
        aria-label="Biography"
        changeMode="input"
        value={documentWithText}
        historyStart={documentWithText}
      />,
    );
    await screen.findByRole('textbox', { name: 'Biography' });
    await afterAutoFocus();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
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
    // toggles disabled there is no set of controls left to group, and a group
    // of one control (the link button alone) is not mounted either.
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

/** Conditional text whose settings the test does not open. */
const OPENS_NOTHING = { onActivate: () => undefined, settings: [] };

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
        versions={OPENS_NOTHING}
        inlineValues={inlineValuesFor({ name: 'Name' })}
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
                          { type: 'inlineValue', attrs: { id: 'name' } },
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
      await within(editor).findByRole('button', {
        name: /^Depending on the name/,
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
        versions={OPENS_NOTHING}
        changeMode="input"
        value={value}
        onChange={() => undefined}
      />,
    );

  // The pill shows the words of the well-formed versions alone, and the field
  // draws without failing.
  const expectOnlyWellFormedVersions = async () => {
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });
    expect(
      await within(editor).findByRole('button', {
        name: 'Depending on the name: nothing / Hi',
      }),
    ).toBeInTheDocument();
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

describe('typing into an ordinary field that holds text', () => {
  // The versions options must not reach a field with no versions: a field
  // that is clicked into and typed in takes its words where it always has
  // (jsdom lays nothing out, so user-event puts the caret at the start).
  it.each([
    ['a plain field', {}],
    [
      'a field that holds conditional text',
      { versions: { onActivate: () => undefined, settings: [] } },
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

describe('a placeholder that changes as the text is written', () => {
  /**
   * A host that says the text shows nothing only while it is empty, as a
   * version of a dynamic attribute does, and passes an empty placeholder
   * otherwise.
   */
  function Host({ onText }: Readonly<{ onText: (text: string) => void }>) {
    const [value, setValue] = useState<JSONContent>(emptyDocument);
    const text = (value.content ?? [])
      .flatMap((block) => block.content ?? [])
      .map((node) => node.text ?? '')
      .join('');
    return (
      <RichTextEditorField
        id="version"
        name="version"
        aria-label="Version"
        singleLine
        changeMode="input"
        value={value}
        placeholder={text === '' ? 'Shows nothing' : ''}
        onChange={(next) => {
          if (next === undefined) return;
          setValue(next);
          onText(
            (next.content ?? [])
              .flatMap((block) => block.content ?? [])
              .map((node) => node.text ?? '')
              .join(''),
          );
        }}
      />
    );
  }

  it('keeps the editor being typed in, so every letter is kept', async () => {
    const onText = vi.fn();
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(<Host onText={onText} />);
    const editor = await screen.findByRole('textbox', { name: 'Version' });
    expect(editor).toHaveAttribute('aria-placeholder', 'Shows nothing');

    await user.type(editor, 'someone');

    await waitFor(() => expect(onText).toHaveBeenLastCalledWith('someone'));
    expect(screen.getByRole('textbox', { name: 'Version' })).toBe(editor);
    expect(editor).toHaveFocus();
    expect(editor).not.toHaveAttribute('aria-placeholder');
  });
});

describe('undo and redo of values and versions', () => {
  const NAME_TOKEN = { type: 'inlineValue', attrs: { id: 'name' } };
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
  const nameItem = ({
    commands,
  }: RichTextInsertAbility): readonly RichTextInsertItem[] => [
    {
      key: 'name',
      group: 'content',
      place: 'sentence',
      icon: null,
      label: 'Name',
      description: 'Show a name.',
      disabled: false,
      onSelect: () => commands.insertContent(NAME_TOKEN),
    },
  ];
  function ReorderingHost({ initial }: { initial: JSONContent }) {
    const [value, setValue] = useState<JSONContent | undefined>(initial);
    const [bound, setBound] = useState(false);
    const labels = { name: 'Name', age: 'Age' };
    return (
      <RichTextEditorField
        id="greeting"
        name="greeting"
        aria-describedby="greeting-hint"
        aria-label="Greeting"
        singleLine
        versions={OPENS_NOTHING}
        inlineValues={inlineValuesFor(
          bound ? { age: labels.age, name: labels.name } : labels,
        )}
        insertTools={{ items: nameItem }}
        changeMode="input"
        value={value}
        onChange={(next) => {
          setValue(next);
          setBound(true);
        }}
      />
    );
  }

  it('undoes and redoes a value inserted by the insert tools, from the keyboard', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(<ReorderingHost initial={helloDocument} />);
    const editor = await screen.findByRole('textbox', { name: 'Greeting' });

    await user.click(editor);
    await chooseInsertItem(user, /^Name/);
    await waitFor(() =>
      expect(editor.querySelector('[data-inline-value="name"]')).not.toBeNull(),
    );
    // The caret is back in the text the value went into.
    await waitFor(() => expect(editor).toHaveFocus());

    await user.keyboard(withMod('z'));
    await waitFor(() =>
      expect(editor.querySelector('[data-inline-value="name"]')).toBeNull(),
    );
    expect(editor).toHaveTextContent(/^Hello$/);

    await user.keyboard(withMod('{Shift>}z{/Shift}'));
    await waitFor(() =>
      expect(editor.querySelector('[data-inline-value="name"]')).not.toBeNull(),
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
        versions={OPENS_NOTHING}
        toolbarOptions={{ bold: true }}
        inlineValues={inlineValuesFor({ name: 'Name' })}
        changeMode="input"
        value={{
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Hello ' },
                {
                  type: 'inlineValue',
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
      within(editor).getByRole('button', { name: /^Depending on the name/ }),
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

  // HTML from a web page or a word processor has no ProseMirror slice in
  // it, so words without a block around them are read as words that fit
  // the line, line break and all: the line is checked, not only the slice.
  it('joins the lines of pasted words that have no paragraph around them', async () => {
    const field = renderSingleLine();
    const editor = await field.editor();
    const lineSeparator = String.fromCodePoint(0x2028);

    fireEvent.focus(editor);
    fireEvent.paste(editor, {
      clipboardData: clipboardOf({
        'text/html': `<span>Never met<br>in person</span> <span>Who${lineSeparator}helps</span>`,
      }),
    });

    expect(editor.querySelectorAll('p')).toHaveLength(1);
    expect(editor.querySelector('br:not(.ProseMirror-trailingBreak)')).toBe(
      null,
    );
    expect(editor.textContent).toBe('Never met in person Who helps');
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
      screen.queryByRole('button', { name: 'List' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument();
    await openToolbarMenu(userEvent.setup(), 'Insert');
    expect(
      screen.getByRole('menuitem', { name: /^Emoji/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /^Horizontal line/ }),
    ).not.toBeInTheDocument();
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

describe('a single-line RichTextEditorField given several lines', () => {
  const lineOf = (...content: JSONContent[]): JSONContent => ({
    type: 'doc',
    content: [{ type: 'paragraph', content }],
  });
  const value = (id: string): JSONContent => ({
    type: 'inlineValue',
    attrs: { id },
  });

  const renderLine = (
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
        inlineValues={inlineValuesFor({ 'name': 'Name', '#': 'Number' })}
        value={lineOf({ type: 'text', text: 'Add ' }, value('name'))}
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

  it('keeps a value when a value it is given is flattened to one line', async () => {
    const field = renderLine({
      value: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Add' }] },
          { type: 'paragraph', content: [value('name')] },
        ],
      },
    });
    const editor = await field.editor();

    expect(editor.textContent).toBe('Add Name');
    expect(editor.querySelector('[data-inline-value="name"]')).not.toBe(null);
  });
});

describe('the keyboard’s Undo and Redo', () => {
  // Chrome sends Undo pressed where there is nothing of its own to
  // undo to the element that was edited last, as a `beforeinput` event. The
  // text takes the step only while the keyboard is in it.
  const historyStep = (
    editor: HTMLElement,
    inputType: 'historyUndo' | 'historyRedo',
  ) => {
    const event = new InputEvent('beforeinput', {
      inputType,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      editor.dispatchEvent(event);
    });
    return event;
  };

  const renderWithButtonBeside = async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    render(
      <>
        <RichTextEditorField
          id="bio"
          name="bio"
          aria-label="Biography"
          changeMode="input"
          value={documentWithText}
          onChange={() => undefined}
        />
        <button type="button">Elsewhere</button>
      </>,
    );
    const editor = await screen.findByRole('textbox', { name: 'Biography' });
    await user.click(editor);
    await user.keyboard('!');
    await waitFor(() => expect(editor).toHaveTextContent('!Existing content'));
    return { editor };
  };

  it('takes a step in the text while the keyboard is in it', async () => {
    const { editor } = await renderWithButtonBeside();
    expect(editor).toHaveFocus();

    historyStep(editor, 'historyUndo');

    await waitFor(() => expect(editor).toHaveTextContent(/^Existing content$/));
  });

  it('refuses a step while the keyboard is in something else', async () => {
    const { editor } = await renderWithButtonBeside();
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    elsewhere.focus();

    const event = historyStep(editor, 'historyUndo');

    expect(event.defaultPrevented).toBe(true);
    expect(editor).toHaveTextContent('!Existing content');
    expect(elsewhere).toHaveFocus();
  });
});
