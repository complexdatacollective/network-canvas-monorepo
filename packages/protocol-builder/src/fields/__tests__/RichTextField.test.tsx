import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { FieldLabel } from '@codaco/fresco-ui/form/FieldLabel';
import Form from '@codaco/fresco-ui/form/Form';
import {
  ALLOWED_MARKDOWN_SECTION_TAGS,
  RenderMarkdown,
} from '@codaco/fresco-ui/RenderMarkdown';
import { withSafeTypingIntoRichText } from '@codaco/fresco-ui/testing/withSafeTypingIntoRichText';

import RichTextField from '../RichTextField.tsx';

describe('RichTextField', () => {
  it('renders required semantics and the seeded markdown through the shared field', async () => {
    render(
      <Form onSubmit={() => ({ success: true })}>
        <Field
          name="prompt"
          label="Prompt text"
          component={RichTextField}
          initialValue="Who do you know?"
          required
        />
      </Form>,
    );

    const editor = await screen.findByRole('textbox', { name: 'Prompt text' });
    expect(editor).toHaveAttribute('aria-required', 'true');
    expect(editor).toHaveTextContent('Who do you know?');
  });

  /**
   * Typing, which is the whole point of the control and the one thing a test
   * environment can silently make impossible.
   *
   * The editor asks where the caret is after every document change, through
   * `Range.getClientRects` and `elementFromPoint` — neither of which jsdom
   * implements on its own. Unanswered, the question throws out of the editor's
   * own transaction, and a test watches the keystrokes land in the DOM while
   * the field's value never changes: a failure that reads as the field being
   * broken rather than as a missing shim. `src/__tests__/setup.ts` answers it.
   */
  it('writes what the researcher types back out as markdown', async () => {
    const user = withSafeTypingIntoRichText(userEvent.setup());
    let submitted: unknown;
    render(
      <Form
        onSubmit={(values) => {
          submitted = values;
          return { success: true };
        }}
      >
        <Field
          name="prompt"
          label="Prompt text"
          component={RichTextField}
          initialValue=""
        />
        <button type="submit">Save</button>
      </Form>,
    );

    const editor = await screen.findByRole('textbox', { name: 'Prompt text' });
    await user.click(editor);
    await user.type(editor, 'Who do you trust?');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(submitted).toEqual({ prompt: 'Who do you trust?' }),
    );
  });
});

type Saved = { negativeLabel?: string; prompt?: string };

/**
 * Two paragraphs on the clipboard. jsdom implements no `DataTransfer`, and the
 * editor's paste handler only ever asks one for the flavours it was given.
 */
const TWO_PARAGRAPHS = {
  getData: (type: string) =>
    type === 'text/html' ? '<p>Never met</p><p>in person</p>' : '',
  types: ['text/html'],
  files: [],
  items: [],
} as unknown as DataTransfer;

/**
 * Renders one field and answers with whatever the form was last asked to save,
 * so each test below states the markdown the researcher's editing produced
 * rather than reading the editor's document back.
 */
function renderField(props: { singleLine?: boolean; initialValue?: string }) {
  const user = withSafeTypingIntoRichText(userEvent.setup());
  const saved: { current: Saved | undefined } = { current: undefined };
  const name = props.singleLine === true ? 'negativeLabel' : 'prompt';

  render(
    <Form
      onSubmit={(values) => {
        saved.current = values as Saved;
        return { success: true };
      }}
    >
      <Field
        name={name}
        label="Answer"
        component={RichTextField}
        initialValue={props.initialValue ?? ''}
        {...(props.singleLine === true ? { singleLine: true } : {})}
      />
      <button type="submit">Save</button>
    </Form>,
  );

  return {
    user,
    saved,
    editor: () => screen.findByRole('textbox', { name: 'Answer' }),
    paragraphs: (editor: HTMLElement) => editor.querySelectorAll('p'),
    save: async () => {
      await user.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(saved.current).not.toBeUndefined());
      return saved.current;
    },
  };
}

/**
 * A single-line field holds ONE line, and the schema is what holds it there.
 *
 * The restriction used to live only in the markdown conversion, which meant
 * the editor was free to hold a document the conversion had no way to express
 * and the conversion had to invent a join for it. Two paragraphs became one
 * line separated by a space, so a field whose first paragraph the researcher
 * had just emptied saved "Never met" as " Never met" — a leading space in a
 * label a participant reads.
 */
describe('a single-line rich text field', () => {
  it('saves exactly what was typed after the field is cleared', async () => {
    const field = renderField({ singleLine: true, initialValue: 'No' });
    const editor = await field.editor();

    await field.user.clear(editor);
    await field.user.type(editor, 'Never met');

    expect(field.paragraphs(editor)).toHaveLength(1);
    expect(await field.save()).toEqual({ negativeLabel: 'Never met' });
  });

  it('does not open a second paragraph when Enter is pressed', async () => {
    const field = renderField({ singleLine: true });
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.type(editor, 'Never met');
    await field.user.keyboard('{Enter}');
    await field.user.type(editor, ' in person');

    expect(field.paragraphs(editor)).toHaveLength(1);
    expect(await field.save()).toEqual({
      negativeLabel: 'Never met in person',
    });
  });

  it('joins the lines of a pasted passage with spaces', async () => {
    const field = renderField({ singleLine: true });
    const editor = await field.editor();

    fireEvent.focus(editor);
    fireEvent.paste(editor, { clipboardData: TWO_PARAGRAPHS });

    expect(field.paragraphs(editor)).toHaveLength(1);
    expect(await field.save()).toEqual({
      negativeLabel: 'Never met in person',
    });
  });

  it('holds a stored line break to one line', async () => {
    // Markdown's own line break. It survives the parse as a newline inside a
    // single text node — a shape no schema was ever going to refuse — so the
    // field showed two lines while reporting `aria-multiline="false"`, and
    // saved the break back into the label a participant reads.
    const field = renderField({
      singleLine: true,
      initialValue: 'Never met\nin person',
    });
    const editor = await field.editor();

    expect(field.paragraphs(editor)).toHaveLength(1);
    expect(editor.textContent).toBe('Never met in person');

    // The field reports what it holds the first time it is edited, and the
    // caret starts where the document does — so the typed character leads.
    await field.user.type(editor, '!');

    expect(await field.save()).toEqual({
      negativeLabel: '!Never met in person',
    });
  });

  it('offers no control that would need a second block', async () => {
    const field = renderField({ singleLine: true });
    await field.editor();

    expect(
      screen.queryByRole('button', { name: /^Text style:/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'List' }),
    ).not.toBeInTheDocument();
    await field.user.click(screen.getByRole('button', { name: 'Insert' }));
    expect(
      await screen.findByRole('menuitem', { name: /^Emoji/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /^Horizontal line/ }),
    ).not.toBeInTheDocument();
  });
});

/** The restriction is the single-line field's, and nothing else's. */
describe('a multi-line rich text field', () => {
  it('starts a new paragraph when Enter is pressed', async () => {
    const field = renderField({});
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.type(editor, 'Who do you trust?');
    await field.user.keyboard('{Enter}');
    await field.user.type(editor, 'Name up to five people.');

    expect(field.paragraphs(editor)).toHaveLength(2);
    expect(await field.save()).toEqual({
      prompt: 'Who do you trust?\n\nName up to five people.',
    });
  });
});

/**
 * A bracketed placeholder is text the researcher typed, and the interview
 * renderer drops any unescaped tag it does not allow — the consent form read
 * "received ethics clearance through, today." So the saved markdown is what
 * the editor showed, in the form the sample protocol stores it.
 */
describe('angle brackets in a rich text field', () => {
  const STORED =
    'received ethics clearance through, &lt;IRB OR ETHICS BOARD HERE&gt;';

  it('saves a typed placeholder escaped', async () => {
    const field = renderField({});
    const editor = await field.editor();

    await field.user.click(editor);
    await field.user.type(
      editor,
      'Ethics clearance through, <IRB OR ETHICS BOARD HERE> today.',
    );

    expect(await field.save()).toEqual({
      prompt:
        'Ethics clearance through, &lt;IRB OR ETHICS BOARD HERE&gt; today.',
    });
  });

  it('shows a stored placeholder as the brackets it stands for', async () => {
    const field = renderField({ initialValue: STORED });
    const editor = await field.editor();

    expect(editor.textContent).toBe(
      'received ethics clearance through, <IRB OR ETHICS BOARD HERE>',
    );
    expect(await field.save()).toEqual({ prompt: STORED });
  });

  it('keeps a stored placeholder escaped when the text around it is edited', async () => {
    const field = renderField({ initialValue: STORED });
    const editor = await field.editor();

    // The caret starts where the document does, so the typed text leads.
    await field.user.type(editor, 'I understand it ');

    expect(await field.save()).toEqual({
      prompt: `I understand it ${STORED}`,
    });
  });
});

/**
 * An emoji put in with the editor's emoji suggestions is stored as the
 * emoji character itself, never as a `:name:` shortcode, so the interview,
 * which reads stored text as standard markdown with no shortcodes, draws it.
 */
describe('an emoji put in with the editor', () => {
  it.each([
    ['a one-line', true],
    ['a several-line', false],
  ])(
    'is stored as the emoji in %s field, and the interview draws it',
    async (_shape, singleLine) => {
      const field = renderField({ singleLine });
      const editor = await field.editor();

      await field.user.click(editor);
      await field.user.keyboard('Hello :smil');
      const list = await screen.findByRole('listbox', {
        name: 'Emoji suggestions',
      });
      const highlighted = within(list)
        .getAllByRole('option')
        .find((option) => option.getAttribute('aria-selected') === 'true');
      // The option shows the emoji, then the name typed for it.
      const emoji = highlighted?.textContent?.split(':')[0] ?? '';
      expect(emoji).toMatch(/^\p{Extended_Pictographic}/u);
      await field.user.keyboard('{Enter}');
      await waitFor(() => expect(editor.textContent).toBe(`Hello ${emoji}`));

      const saved = await field.save();
      const stored = singleLine ? saved?.negativeLabel : saved?.prompt;
      expect(stored).toBe(`Hello ${emoji}`);
      expect(stored).not.toMatch(/:\w+:/);

      const { container } = render(
        singleLine ? (
          <FieldLabel>{stored}</FieldLabel>
        ) : (
          <RenderMarkdown allowedElements={ALLOWED_MARKDOWN_SECTION_TAGS}>
            {stored}
          </RenderMarkdown>
        ),
      );
      expect(container.textContent).toBe(`Hello ${emoji}`);
    },
  );
});
