import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { inlineValuesFor } from '../../../testing/inlineValues';
import { withMod } from '../../../testing/modKey';
import { withSafeTypingIntoRichText } from '../../../testing/withSafeTypingIntoRichText';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../../../Tooltip';
import { headingVariants } from '../../../typography/Heading';
import { paragraphVariants } from '../../../typography/Paragraph';
import { toolbarMessages } from '../richText/toolbarMessages';
import RichTextEditorField from '../RichTextEditor';
import {
  doc,
  type FieldProps,
  heading,
  paragraph,
  renderField,
} from './richTextEditorField';
import {
  doc as sectionsDoc,
  editorOf,
  json,
  paragraph as sectionsParagraph,
  renderSections,
  text,
  value,
} from './sectionEditor';
import {
  chooseInsertItem,
  openToolbarMenu,
  pressMenuItem,
} from './toolbarMenus';

/** A text of one line, as the sections' editor writes it. */
const line = (...content: Parameters<typeof sectionsParagraph>) =>
  sectionsDoc(sectionsParagraph(...content));

const toolbar = () => within(screen.getByRole('toolbar'));
// What a control is called: its label, or failing that the words it shows.
const names = (elements: HTMLElement[]) =>
  elements.map(
    (element) => element.getAttribute('aria-label') ?? element.textContent,
  );
const textStyle = () =>
  toolbar().getByRole('button', { name: /^Text style: / });

const everything: Partial<FieldProps> = {
  toolbarOptions: { links: true, thematicBreak: true },
  inlineValues: inlineValuesFor({ name: 'Name' }),
  insertTools: {
    items: () => [
      {
        key: 'attribute',
        group: 'content',
        place: 'sentence',
        icon: null,
        label: 'Attribute',
        description: 'Show the value of an attribute.',
        disabled: false,
        onSelect: () => undefined,
      },
      {
        key: 'conditionalSection',
        group: 'content',
        place: 'ownLine',
        icon: null,
        label: 'Conditional section',
        description: 'Show different content in different cases.',
        disabled: false,
        onSelect: () => undefined,
      },
    ],
  },
};

/**
 * The groups of the Insert menu with `everything`: each item with the start of
 * its description. What the consumer gives is in the order in which it gives
 * it, and is not sorted.
 */
const EVERY_ITEM = [
  [/^Attribute\s*Show/, /^Conditional section\s*Show/],
  [/^Image\s*Show/, /^Audio\s*Add/, /^Video\s*Show/, /^Horizontal line\s*Draw/],
  [/^Emoji\s*Add/],
];

describe('the toolbar of a multi-line field', () => {
  it('is named after its field, and comes before its text', async () => {
    const field = renderField(everything);
    const editor = await field.editor();

    const bar = screen.getByRole('toolbar', { name: 'Formatting: Content' });
    expect(
      bar.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('has its groups in order, named', async () => {
    const field = renderField(everything);
    await field.editor();

    // The Insert button is alone, and says what it is: no group names it.
    expect(
      toolbar()
        .getAllByRole('group')
        .map((group) => group.getAttribute('aria-label')),
    ).toEqual(['Format', 'History']);
  });

  it('has its controls in the order of its groups', async () => {
    const field = renderField(everything);
    await field.editor();

    // What the consumer adds is in the Insert menu, never beside its button.
    expect(names(toolbar().getAllByRole('button'))).toEqual([
      'Text style: Paragraph',
      'Bold',
      'Italic',
      'List',
      'Add link',
      'Insert',
      'Undo',
      'Redo',
    ]);
    // Each group holds what its name says.
    const group = (name: string) =>
      names(within(screen.getByRole('group', { name })).getAllByRole('button'));
    expect(group('Format')).toEqual(['Bold', 'Italic', 'List', 'Add link']);
    expect(group('History')).toEqual(['Undo', 'Redo']);
  });

  it('offers everything that can be added in the Insert menu, in groups that a line separates, with a description of each item', async () => {
    const field = renderField({
      ...everything,
      pick: vi.fn(() => Promise.resolve(undefined)),
    });
    await field.editor();

    const menu = await openToolbarMenu(field.user, 'Insert');
    const groups: HTMLElement[][] = [[]];
    for (const element of menu.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="separator"]',
    )) {
      if (element.getAttribute('role') === 'separator') groups.push([]);
      else groups.at(-1)?.push(element);
    }
    expect(groups.map((group) => group.length)).toEqual(
      EVERY_ITEM.map((group) => group.length),
    );
    for (const [index, name] of EVERY_ITEM.flat().entries()) {
      expect(groups.flat()[index]).toHaveAccessibleName(name);
    }
  });

  it('offers the kinds of list in the menu of its one list button', async () => {
    const field = renderField(everything);
    await field.editor();

    const menu = await openToolbarMenu(field.user, 'List');
    const [bullet, numbered, ...others] =
      await within(menu).findAllByRole('menuitemcheckbox');
    expect(others).toEqual([]);
    expect(bullet).toHaveAccessibleName(/^Bullet list/);
    expect(numbered).toHaveAccessibleName(/^Numbered list/);
  });

  it('makes no group of a control that stands alone', async () => {
    const field = renderField({
      toolbarOptions: {
        history: false,
        headings: true,
        bold: false,
        italic: false,
        lists: true,
      },
      pick: vi.fn(() => Promise.resolve(undefined)),
    });
    await field.editor();

    expect(toolbar().queryAllByRole('group')).toEqual([]);
    expect(textStyle()).toBeInTheDocument();
    expect(names(toolbar().getAllByRole('button'))).toEqual([
      'Text style: Paragraph',
      'List',
      'Insert',
    ]);
  });

  it('keeps a lone toggle a toggle outside any group', async () => {
    const field = renderField({
      toolbarOptions: { italic: false, lists: false },
    });
    await field.editor();

    expect(screen.queryByRole('group', { name: 'Format' })).toBeNull();
    expect(toolbar().getByRole('button', { name: 'Bold' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  // The rules between groups are drawn, not announced: the groups are what a
  // screen reader is told.
  it('has no separators, and a hidden rule between the groups at its start', async () => {
    const field = renderField(everything);
    await field.editor();

    expect(toolbar().queryAllByRole('separator')).toHaveLength(0);
    const row = screen.getByRole('group', { name: 'Format' }).parentElement;
    const drawn = Array.from(row?.children ?? [], (child) =>
      child.getAttribute('aria-hidden') === 'true'
        ? 'gap'
        : (child.getAttribute('aria-label') ?? child.textContent),
    );
    // The last gap is the space that takes History to the far end.
    expect(drawn).toEqual([
      'Text style: Paragraph',
      'gap',
      'Format',
      'gap',
      'Insert',
      'gap',
      'History',
    ]);
  });

  it('says why a control is off when the pointer is over it', async () => {
    const field = renderField(everything);
    await field.editor();
    const undo = toolbar().getByRole('button', { name: 'Undo' });
    // Not `disabled`, with which React reports nothing of the pointer.
    expect(undo).toHaveAttribute('aria-disabled', 'true');
    expect(undo).not.toHaveAttribute('disabled');

    await field.user.hover(undo);
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      toolbarMessages.nothingToUndo.defaultMessage,
    );
  });

  it('closes a tooltip elsewhere on the page when one of its own opens', async () => {
    const user = userEvent.setup();
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>Outside</TooltipTrigger>
          <TooltipContent>Tooltip of another control</TooltipContent>
        </Tooltip>
        <RichTextEditorField
          id="content"
          name="content"
          aria-label="Content"
          value={doc(paragraph('Hello'))}
          onChange={vi.fn()}
        />
      </TooltipProvider>,
    );
    await screen.findByRole('textbox', { name: 'Content' });

    // Opened by focus, which the pointer does not take away.
    await user.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Tooltip of another control',
    );
    await user.hover(toolbar().getByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(names(screen.getAllByRole('tooltip'))).toEqual([
        expect.stringContaining('Undo'),
      ]);
    });
  });

  it('marks every group name as English, since they are read by a screen reader', async () => {
    const field = renderField(everything);
    await field.editor();

    for (const group of toolbar().getAllByRole('group')) {
      expect(group.getAttribute('lang')).toBe('en');
    }
  });
});

describe('the text style of a line', () => {
  it('is said by the control that changes it', async () => {
    const field = renderField({
      value: doc(heading(2, 'Title'), paragraph('Words')),
    });
    const editor = await field.editor();

    await field.user.click(within(editor).getByText('Title'));
    await waitFor(() => {
      expect(textStyle()).toHaveAccessibleName('Text style: Heading 2');
    });
    await field.user.click(within(editor).getByText('Words'));
    await waitFor(() => {
      expect(textStyle()).toHaveAccessibleName('Text style: Paragraph');
    });
  });

  it('lists a paragraph and each heading the field allows, with the line’s own marked', async () => {
    const field = renderField({
      toolbarOptions: { headings: { h3: false, h4: false } },
      value: doc(heading(2, 'Title')),
    });
    const editor = await field.editor();
    await field.user.click(within(editor).getByText('Title'));

    await field.user.click(textStyle());
    const styles = await screen.findAllByRole('menuitemradio');
    expect(styles.map((style) => style.textContent)).toEqual([
      'Paragraph',
      'Heading 1',
      'Heading 2',
    ]);
    expect(
      styles.filter((style) => style.getAttribute('aria-checked') === 'true'),
    ).toEqual([screen.getByRole('menuitemradio', { name: 'Heading 2' })]);
  });

  // A form shown under a title offers only the levels below it (Architect's
  // `richTextToolbarFor`), and keeps a larger heading that it already
  // contains, for validation to report.
  describe('in a field that offers only Heading 3 and Heading 4', () => {
    const BELOW_A_TITLE = {
      headings: { h1: false, h2: false, h3: true, h4: true },
    };

    it('lists a paragraph, Heading 3 and Heading 4', async () => {
      const field = renderField({
        toolbarOptions: BELOW_A_TITLE,
        value: doc(paragraph('Words')),
      });
      const editor = await field.editor();
      await field.user.click(within(editor).getByText('Words'));

      await field.user.click(textStyle());
      const styles = await screen.findAllByRole('menuitemradio');
      expect(styles.map((style) => style.textContent)).toEqual([
        'Paragraph',
        'Heading 3',
        'Heading 4',
      ]);
    });

    it('names a larger heading that the text contains, and leaves it as it is', async () => {
      const field = renderField({
        toolbarOptions: BELOW_A_TITLE,
        value: doc(heading(1, 'Title'), paragraph('Words')),
      });
      const editor = await field.editor();
      await field.user.click(within(editor).getByText('Title'));

      await waitFor(() => {
        expect(textStyle()).toHaveAccessibleName('Text style: Heading 1');
      });
      expect(within(editor).getByText('Title').tagName).toBe('H1');
      expect(field.onChange).not.toHaveBeenCalled();
    });
  });

  it('sets each style’s name in that style, as a line of it is set without its spacing', async () => {
    const field = renderField({ value: doc(paragraph('Hello')) });
    await field.editor();

    await field.user.click(textStyle());
    await screen.findAllByRole('menuitemradio');
    // The name is the item's last child: the tick before it is the same in
    // every item.
    const nameOf = (name: string) =>
      screen.getByRole('menuitemradio', { name }).lastElementChild;
    expect(nameOf('Paragraph')).toHaveClass(
      paragraphVariants({ margin: 'none' }),
      { exact: true },
    );
    for (const level of [1, 2, 3, 4] as const) {
      expect(nameOf(`Heading ${level}`)).toHaveClass(
        headingVariants({ level: `h${level}`, margin: 'none' }),
        { exact: true },
      );
    }
  });

  it('changes the line to the style chosen, and puts the caret back in it', async () => {
    const field = renderField({ value: doc(paragraph('Hello')) });
    const editor = await field.editor();
    await field.user.click(within(editor).getByText('Hello'));

    await field.user.click(textStyle());
    await field.user.click(
      await screen.findByRole('menuitemradio', { name: 'Heading 1' }),
    );

    await waitFor(() => {
      expect(field.lastDocument()).toEqual(doc(heading(1, 'Hello')));
    });
    // Choosing closes the list: it is one choice, not a set of switches.
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(editor).toHaveFocus();
    });
    // Typed where the caret was left: a click here puts it at the line's start.
    await field.user.keyboard('!');
    await waitFor(() => {
      expect(field.lastDocument()).toEqual(doc(heading(1, '!Hello')));
    });

    // And back to a paragraph, which no button of its own offered before.
    await field.user.click(textStyle());
    await field.user.click(
      await screen.findByRole('menuitemradio', { name: 'Paragraph' }),
    );
    await waitFor(() => {
      expect(field.lastDocument()).toEqual(doc(paragraph('!Hello')));
    });
  });

  // A field that cannot be edited changes nothing: whatever its toolbar had
  // open when it became so closes, as its link and emoji menus do.
  it.each([{ disabled: true }, { readOnly: true }])(
    'closes its list, and changes nothing, once the field cannot be edited (%j)',
    async (unavailable) => {
      const field = renderField({ value: doc(paragraph('Hello')) });
      await field.editor();
      await field.user.click(textStyle());
      const heading1 = await screen.findByRole('menuitemradio', {
        name: 'Heading 1',
      });
      field.change(unavailable);
      // A choice made as the field changes is not taken either.
      fireEvent.click(heading1);

      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      });
      // Whatever the field has said of its text since, it is the same text.
      expect(field.lastDocument() ?? doc(paragraph('Hello'))).toEqual(
        doc(paragraph('Hello')),
      );
    },
  );

  it('leaves focus on its control when its list is closed with nothing chosen', async () => {
    const field = renderField({ value: doc(paragraph('Hello')) });
    await field.editor();

    await field.user.click(textStyle());
    await screen.findByRole('menuitemradio', { name: 'Paragraph' });
    await waitFor(() => {
      expect(screen.getByRole('menu')).toContainElement(
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null,
      );
    });
    await field.user.keyboard('{Escape}');

    await waitFor(() => {
      expect(textStyle()).toHaveFocus();
    });
    expect(field.onChange).not.toHaveBeenCalled();
  });
});

const insertItemNames = async (field: ReturnType<typeof renderField>) => {
  const menu = await openToolbarMenu(field.user, 'Insert');
  return names(await within(menu).findAllByRole('menuitem'));
};

describe('the toolbar without media', () => {
  it.each([
    ['without assetBlocks', { assetBlocks: undefined }],
    ['when assetBlocks has no pick', { pick: undefined }],
  ])('offers no media in the Insert menu %s', async (_, props) => {
    const field = renderField({ ...everything, ...props });
    await field.editor();

    // The rest of the menu is still there.
    const rest = [
      /^Attribute/,
      /^Conditional section/,
      /^Horizontal line/,
      /^Emoji/,
    ];
    const items = await insertItemNames(field);
    expect(items).toHaveLength(rest.length);
    for (const [index, name] of rest.entries()) {
      expect(items[index]).toMatch(name);
    }
  });

  it('has no Insert button when nothing is left to put in', async () => {
    const field = renderField({
      assetBlocks: undefined,
      emojiMenu: false,
    });
    await field.editor();

    expect(toolbar().queryByRole('button', { name: 'Insert' })).toBeNull();
  });
});

describe('the toolbar of a single-line field', () => {
  it('has only what a line can hold, and ignores assetBlocks', async () => {
    const field = renderField({
      singleLine: true,
      inlineValues: inlineValuesFor({ name: 'Name' }),
      pick: vi.fn(() => Promise.resolve('a1')),
    });
    await field.editor();

    expect(names(toolbar().getAllByRole('group'))).toEqual(['Format']);
    expect(names(toolbar().getAllByRole('button'))).toEqual([
      'Bold',
      'Italic',
      'Insert',
    ]);
    const items = await insertItemNames(field);
    expect(items).toHaveLength(1);
    expect(screen.getByRole('menuitem', { name: /^Emoji/ })).toBeVisible();
  });

  it('has its tools after its text', async () => {
    const field = renderField({ singleLine: true });
    const editor = await field.editor();

    expect(
      screen.getByRole('toolbar').compareDocumentPosition(editor) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });
});

// One setting decides both what the toolbar offers and what the text can
// hold: a mark without its button cannot be made from the keyboard either.
describe('the marks a field allows', () => {
  const boldHello = doc({
    type: 'paragraph',
    content: [{ type: 'text', text: 'Hello', marks: [{ type: 'bold' }] }],
  });

  it('makes nothing bold or italic where the toolbar offers neither', async () => {
    const field = renderField({
      singleLine: true,
      toolbarOptions: { bold: false, italic: false },
      value: boldHello,
    });
    const editor = await field.editor();
    expect(toolbar().queryByRole('button', { name: 'Bold' })).toBeNull();
    expect(toolbar().queryByRole('button', { name: 'Italic' })).toBeNull();
    // A value given with a bold word shows it plain.
    expect(editor.querySelector('strong')).toBeNull();

    await field.user.click(editor);
    await field.user.keyboard(' and **this** and *that*');
    await waitFor(() => expect(editor).toHaveTextContent(/\*\*this\*\*/));
    await field.user.keyboard(withMod('a'));
    await field.user.keyboard(withMod('b'));
    await field.user.keyboard(withMod('i'));

    expect(editor).toHaveTextContent(/\*\*this\*\* and \*that\*/);
    expect(editor.querySelector('strong, em')).toBeNull();
  });

  it('offers bold and italic on one line where they are allowed, by button and by key', async () => {
    const field = renderField({
      singleLine: true,
      toolbarOptions: { bold: true, italic: true },
      value: doc(paragraph('Hello')),
    });
    const editor = await field.editor();
    expect(toolbar().getByRole('button', { name: 'Bold' })).toBeInTheDocument();
    expect(
      toolbar().getByRole('button', { name: 'Italic' }),
    ).toBeInTheDocument();

    await field.user.click(editor);
    await field.user.keyboard(withMod('a'));
    await field.user.keyboard(withMod('b'));
    await waitFor(() =>
      expect(editor.querySelector('strong')).toHaveTextContent('Hello'),
    );
    await field.user.keyboard(withMod('i'));
    await waitFor(() =>
      expect(editor.querySelector('em')).toHaveTextContent('Hello'),
    );
  });
});

describe('typing after a press on Bold or Italic', () => {
  it.each([
    ['Bold', 'strong'],
    ['Italic', 'em'],
  ])(
    'goes to the text at once after %s, however late the next frame is drawn',
    async (name, element) => {
      const field = renderField({
        ...everything,
        value: doc(paragraph('Hello')),
      });
      const editor = await field.editor();
      await field.user.click(within(editor).getByText('Hello'));
      await field.user.keyboard(withMod('a'));

      // A frame that is not drawn while the person goes on.
      const frames = vi
        .spyOn(window, 'requestAnimationFrame')
        .mockReturnValue(0);
      try {
        // The press gives the button the focus, as it does in a browser.
        const button = toolbar().getByRole('button', { name });
        act(() => button.focus());
        fireEvent.click(button);
        expect(editor).toHaveFocus();
      } finally {
        frames.mockRestore();
      }
      await waitFor(() =>
        expect(editor.querySelector(element)).toHaveTextContent('Hello'),
      );
    },
  );
});

// A class that repaints a control as the pointer goes over it.
const HOVER_FILL = /(?:^|\s|:)hover:(?:bg|text)-/;

describe('selected controls of the toolbar', () => {
  it('keeps a pressed toggle filled under the pointer, and gives it back its hover fill once released', async () => {
    const field = renderField({
      ...everything,
      value: doc(paragraph('Hello')),
    });
    const editor = await field.editor();
    await field.user.click(within(editor).getByText('Hello'));
    await field.user.keyboard(withMod('a'));

    const bold = toolbar().getByRole('button', { name: 'Bold' });
    // Not pressed: filled at once as the pointer reaches it.
    expect(bold.className).toContain('ui-enabled:hover:bg-(--component-text)');
    expect(bold.className).toContain('ui-enabled:hover:duration-0');
    await field.user.click(bold);
    await waitFor(() => expect(bold).toHaveAttribute('aria-pressed', 'true'));
    expect(bold.className).not.toMatch(HOVER_FILL);

    await field.user.click(bold);
    await waitFor(() => expect(bold).toHaveAttribute('aria-pressed', 'false'));
    expect(bold.className).toContain('ui-enabled:hover:bg-(--component-text)');
  });

  it('keeps the control of an open menu or popover filled under the pointer', async () => {
    const field = renderField({
      ...everything,
      value: doc(paragraph('Hello')),
    });
    const editor = await field.editor();
    await field.user.click(within(editor).getByText('Hello'));

    for (const name of [/^Text style: /, 'Insert']) {
      const control = toolbar().getByRole('button', { name });
      expect(control.className).toMatch(HOVER_FILL);
      await field.user.click(control);
      await waitFor(() =>
        expect(control).toHaveAttribute('aria-expanded', 'true'),
      );
      expect(control.className).not.toMatch(HOVER_FILL);
      await field.user.keyboard('{Escape}');
      await waitFor(() =>
        expect(control).toHaveAttribute('aria-expanded', 'false'),
      );
      expect(control.className).toMatch(HOVER_FILL);
    }
  });

  it('draws the link control as selected while the caret is in a link, without saying it is pressed', async () => {
    const field = renderField({
      ...everything,
      value: doc({
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Read ' },
          {
            type: 'text',
            text: 'this',
            marks: [{ type: 'link', attrs: { href: 'https://example.com' } }],
          },
        ],
      }),
    });
    const editor = await field.editor();
    await field.user.click(within(editor).getByText('this'));

    const link = await toolbar().findByRole('button', { name: 'Edit link' });
    expect(link).not.toHaveAttribute('aria-pressed');
    expect(link.className.split(/\s+/)).toContain('bg-selected');
    expect(link.className).not.toMatch(HOVER_FILL);
  });

  it('sets the selected colour once, on the toolbar, and on none of its controls', async () => {
    const field = renderField({
      ...everything,
      pick: vi.fn(() => Promise.resolve(undefined)),
    });
    await field.editor();

    const bar = screen.getByRole('toolbar');
    expect(bar.className.split(/\s+/)).toEqual(
      expect.arrayContaining([
        '[--selected:var(--primary)]',
        '[--selected-contrast:var(--primary-contrast)]',
      ]),
    );
    const buttons = within(bar).getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(5);
    for (const button of buttons) {
      expect(button.className).not.toMatch(
        /data-pressed:|data-popup-open:|(?:^|\s|:)bg-primary(?:\s|$)/,
      );
    }
  });
});

/**
 * Each element the page was asked to scroll to the middle of what it shows
 * (`revealInserted`), in order.
 */
const watchCentring = () => {
  const spy = vi.spyOn(Element.prototype, 'scrollIntoView');
  return {
    centred: () =>
      spy.mock.calls.flatMap((call, index) => {
        const [options] = call;
        const context: unknown = spy.mock.contexts[index];
        return typeof options === 'object' &&
          (options.block === 'center' || options.block === 'start') &&
          context instanceof Element
          ? [context]
          : [];
      }),
    restore: () => spy.mockRestore(),
  };
};

/** Waits for the next frames, by which a scroll asked for has been made. */
const nextFrames = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

/**
 * Puts ProseMirror's caret at the start of `block`, where a click on it puts
 * the caret under jsdom.
 *
 * Not by a click, when a toolbar control has just been used: the control
 * takes focus from the field, and its command gives focus back on the next
 * frame. ProseMirror then writes its own selection back to the page 20 ms
 * later, unless it has read a newer one by then (`handlers.focus` in
 * prosemirror-view). It reads the caret of a click only from jsdom's
 * `selectionchange`, which jsdom dispatches from a task of its own. When a
 * runner stalls, a click made within those 20 ms has its caret overwritten
 * by the line that the control acted on, and the next control acts on that
 * line again.
 */
const putCaretAtStart = (field: HTMLElement, block: HTMLElement) => {
  const editor = editorOf(field);
  act(() => {
    editor.commands.setTextSelection(editor.view.posAtDOM(block, 0));
  });
};

describe('what the toolbar puts in', () => {
  it('is scrolled to the middle of the page: a rule, a heading, a list', async () => {
    const field = renderField({
      ...everything,
      value: doc(paragraph('Hello'), paragraph('World')),
    });
    const editor = await field.editor();
    const watch = watchCentring();
    try {
      await field.user.click(within(editor).getByText('Hello'));

      await chooseInsertItem(field.user, /^Horizontal line/);
      await waitFor(() => expect(watch.centred()).toHaveLength(1));
      // The rule itself, not the line after it that the caret moves to.
      expect(watch.centred()[0]).toBe(within(editor).getByRole('separator'));

      putCaretAtStart(editor, within(editor).getByText('World'));
      await field.user.click(textStyle());
      await field.user.click(
        await screen.findByRole('menuitemradio', { name: 'Heading 2' }),
      );
      await waitFor(() => expect(watch.centred()).toHaveLength(2));
      expect(watch.centred()[1]?.tagName).toBe('H2');
      expect(watch.centred()[1]).toHaveTextContent('World');

      putCaretAtStart(editor, within(editor).getByText('Hello'));
      expect(textStyle()).toHaveAccessibleName('Text style: Paragraph');
      await pressMenuItem(field.user, 'List', /^Bullet list/);
      await waitFor(() => expect(watch.centred()).toHaveLength(3));
      // The list made, not the line in it.
      expect(watch.centred()[2]).toBe(within(editor).getByRole('list'));
      expect(watch.centred()[2]).toHaveTextContent('Hello');

      // Turning the list off, and Bold, put nothing in.
      const bullets = within(
        await openToolbarMenu(field.user, 'List'),
      ).getByRole('menuitemcheckbox', { name: /^Bullet list/ });
      // Only once it says the list is on: picked before, it would make another.
      await waitFor(() =>
        expect(bullets).toHaveAttribute('aria-checked', 'true'),
      );
      await field.user.click(bullets);
      await waitFor(() =>
        expect(within(editor).queryByRole('list')).toBeNull(),
      );
      await field.user.keyboard(withMod('a'));
      await field.user.click(toolbar().getByRole('button', { name: 'Bold' }));
      await nextFrames();
      expect(watch.centred()).toHaveLength(3);
    } finally {
      watch.restore();
    }
  });

  it('is scrolled to the middle of the page: a list of several lines as a whole, a line that joins a list as its item', async () => {
    const user = userEvent.setup();
    const watch = watchCentring();
    try {
      const made = renderSections({
        value: sectionsDoc(
          sectionsParagraph(text('One')),
          sectionsParagraph(text('Two')),
        ),
      });
      const both = await made.editor();
      act(() => {
        both.commands.setTextSelection({
          from: 1,
          to: both.state.doc.content.size - 1,
        });
      });
      await pressMenuItem(user, 'List', /^Numbered list/);
      await waitFor(() => expect(watch.centred()).toHaveLength(1));
      const list = within(both.view.dom).getByRole('list');
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
      expect(watch.centred()[0]).toBe(list);
      cleanup();

      const joined = renderSections({
        value: sectionsDoc(
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [sectionsParagraph(text('One'))] },
            ],
          },
          sectionsParagraph(text('Two')),
        ),
      });
      const after = await joined.editor();
      act(() => {
        after.commands.setTextSelection(after.state.doc.content.size - 1);
      });
      await pressMenuItem(user, 'List', /^Bullet list/);
      await waitFor(() => expect(watch.centred()).toHaveLength(2));
      const items = within(after.view.dom).getAllByRole('listitem');
      expect(items).toHaveLength(2);
      expect(watch.centred()[1]).toBe(items[1]);
    } finally {
      watch.restore();
    }
  });

  it('is scrolled to the middle of the page: an emoji from its menu', async () => {
    const field = renderField({ ...everything, value: doc(paragraph('Hi')) });
    const editor = await field.editor();
    const watch = watchCentring();
    try {
      await field.user.click(within(editor).getByText('Hi'));
      await chooseInsertItem(field.user, /^Emoji/);
      const search = await screen.findByRole('combobox', { name: 'Search' });
      await field.user.type(search, 'hospital');
      await field.user.click(await screen.findByRole('option', { name: /🏥/ }));
      await waitFor(() => expect(editor).toHaveTextContent('🏥'));
      await waitFor(() => expect(watch.centred()).toHaveLength(1));
      expect(watch.centred()[0]?.tagName).toBe('P');
    } finally {
      watch.restore();
    }
  });

  it('is scrolled to the middle of the page: a value, unless it replaces a typed trigger', async () => {
    const watch = watchCentring();
    try {
      const fromToolbar = renderSections({ value: line(text('Hi ')) });
      const first = await fromToolbar.editor();
      act(() => {
        first.commands.setTextSelection(4);
      });
      act(() => {
        fromToolbar.commands().insertInlineValue('name');
      });
      await waitFor(() => expect(watch.centred()).toHaveLength(1));
      expect(watch.centred()[0]?.tagName).toBe('P');
      cleanup();

      const typed = renderSections({ value: line(text('Hi ')) });
      const second = await typed.editor();
      act(() => {
        second.commands.setTextSelection(4);
      });
      act(() => {
        second.view.someProp('handleTextInput', (handle) =>
          handle(second.view, 4, 4, '{', () => second.state.tr),
        );
        second.commands.insertContent('{');
      });
      await act(async () => {
        await Promise.resolve();
      });
      expect(typed.insert().list).not.toBe(null);
      act(() => {
        typed.commands().insertInlineValue('name');
      });
      await waitFor(() =>
        expect(json(second)).toEqual(line(text('Hi '), value('name'))),
      );
      await nextFrames();
      expect(watch.centred()).toHaveLength(1);
    } finally {
      watch.restore();
    }
  });

  it.each([
    { typed: '---', drawn: 'hr' },
    { typed: '# Title', drawn: 'h1' },
  ])('is not scrolled when it is typed ($typed)', async ({ typed, drawn }) => {
    const field = renderField({
      ...everything,
      value: doc({ type: 'paragraph' }),
    });
    const editor = await field.editor();
    const user = withSafeTypingIntoRichText(field.user);
    const watch = watchCentring();
    try {
      await user.type(editor, typed);
      await waitFor(() => expect(editor.querySelector(drawn)).not.toBeNull());
      await nextFrames();
      expect(watch.centred()).toEqual([]);
    } finally {
      watch.restore();
    }
  });
});
