import { Autocomplete } from '@base-ui/react/autocomplete';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSONContent } from '@tiptap/react';
import { Braces, Split, Trash2 } from 'lucide-react';
import { type ComponentProps, useState, useSyncExternalStore } from 'react';
import { action } from 'storybook/actions';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { z } from 'zod/mini';

import { Button } from '../../Button';
import { Popover, PopoverContent } from '../../Popover';
import { inlineValuesFor } from '../../testing/inlineValues';
import { withMod } from '../../testing/modKey';
import { OPENS_NOTHING } from '../../testing/versions';
import Field from '../Field/Field';
import Form from '../Form';
import SubmitButton from '../SubmitButton';
import {
  assetBlockControlsProps,
  type RichTextAssetBlockViewProps,
  type RichTextAssetBlocks,
} from './richText/assetBlockNode';
import { BLOCK_FRAME_OFFSET, BLOCK_FRAME_WIDTH } from './richText/blockFrames';
import type {
  RichTextInsertState,
  RichTextInsertTools,
} from './richText/insertTools';
import RichTextEditorField, {
  type InlineValueMenuRequest,
  type RichTextInlineValueSlots,
  type RichTextVersionsHandle,
  RichTextVersionField,
} from './RichTextEditor';

const meta: Meta<typeof RichTextEditorField> = {
  title: 'Systems/Form/Fields/RichTextEditor',
  component: RichTextEditorField,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  argTypes: {
    'disabled': { control: 'boolean' },
    'readOnly': { control: 'boolean' },
    'aria-invalid': { control: 'boolean' },
  },
  args: {
    id: 'rich-text-editor',
    name: 'content',
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

// Comprehensive initial content with all supported elements
const allElementsContent: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Heading Level 1' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'This is a paragraph with ' },
        { type: 'text', marks: [{ type: 'bold' }], text: 'bold text' },
        { type: 'text', text: ' and ' },
        { type: 'text', marks: [{ type: 'italic' }], text: 'italic text' },
        { type: 'text', text: ', as well as ' },
        {
          type: 'text',
          marks: [{ type: 'bold' }, { type: 'italic' }],
          text: 'bold italic text',
        },
        { type: 'text', text: '.' },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'Heading Level 2' }],
    },
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Here is another paragraph demonstrating the rich text capabilities.',
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: 'Heading Level 3' }],
    },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'First bullet point' }],
            },
          ],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Second bullet with ' },
                { type: 'text', marks: [{ type: 'bold' }], text: 'bold' },
              ],
            },
          ],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Third bullet point' }],
            },
          ],
        },
      ],
    },
    {
      type: 'heading',
      attrs: { level: 4 },
      content: [{ type: 'text', text: 'Heading Level 4' }],
    },
    {
      type: 'orderedList',
      attrs: { start: 1 },
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'First numbered item' }],
            },
          ],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Second with ' },
                { type: 'text', marks: [{ type: 'italic' }], text: 'italics' },
              ],
            },
          ],
        },
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Third numbered item' }],
            },
          ],
        },
      ],
    },
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'Final paragraph after the lists.' }],
    },
  ],
};

const simpleContent: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [{ type: 'text', text: 'This is simple content.' }],
    },
  ],
};

export const Default: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField {...args} onChange={action('onChange')} />
    </div>
  ),
};

export const WithAllElements: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        value={allElementsContent}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const ArchitectToolbar: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{ links: true, thematicBreak: true }}
        value={{
          type: 'doc',
          content: [
            {
              type: 'heading',
              attrs: { level: 2 },
              content: [{ type: 'text', text: 'Architect toolbar' }],
            },
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'This mode matches Architect and adds ' },
                {
                  type: 'text',
                  marks: [
                    {
                      type: 'link',
                      attrs: { href: 'https://networkcanvas.com' },
                    },
                  ],
                  text: 'hyperlinks',
                },
                { type: 'text', text: '.' },
              ],
            },
            { type: 'horizontalRule' },
            {
              type: 'bulletList',
              content: [
                {
                  type: 'listItem',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'Bulleted item' }],
                    },
                  ],
                },
              ],
            },
          ],
        }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const Disabled: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        value={simpleContent}
        disabled
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const ReadOnly: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        value={simpleContent}
        readOnly
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const Invalid: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        value={simpleContent}
        aria-invalid
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const InForm: Story = {
  render: () => (
    <Form
      onSubmit={async (data) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        action('form-submitted')(data);
        return { success: true };
      }}
      className="w-[600px]"
    >
      <Field
        name="description"
        label="Description"
        hint="Write a detailed description using rich text formatting"
        component={RichTextEditorField}
        custom={{
          schema: z.looseObject({}),
          hint: 'Enter rich text content',
        }}
      />
      <SubmitButton className="mt-4">Submit</SubmitButton>
    </Form>
  ),
};

// Toolbar Options Stories

export const NoHeadings: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{ headings: false }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const OnlyH2AndH3: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{
          headings: { h1: false, h2: true, h3: true, h4: false },
        }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const TextFormattingOnly: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{
          headings: false,
          lists: false,
          history: false,
        }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const NoLists: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{ lists: false }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const BulletListOnly: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{
          lists: { bullet: true, ordered: false },
        }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const NoHistory: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{ history: false }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const MinimalEditor: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{
          bold: true,
          italic: false,
          headings: false,
          lists: false,
          history: false,
        }}
        onChange={action('onChange')}
      />
    </div>
  ),
};

export const NoToolbar: Story = {
  render: (args) => (
    <div className="w-[600px]">
      <RichTextEditorField
        {...args}
        toolbarOptions={{
          bold: false,
          italic: false,
          headings: false,
          lists: false,
          history: false,
        }}
        emojiMenu={false}
        onChange={action('onChange')}
      />
    </div>
  ),
};

const singleLineContent: JSONContent = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'A short label' }] },
  ],
};

/** The editable area and the toolbar of the editor a story rendered. */
async function measureEditor(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await waitFor(() =>
    expect(
      canvas.getByTestId('editor').querySelector('.tiptap'),
    ).not.toBeNull(),
  );
  const editor = canvas.getByTestId('editor');
  const editable = editor.querySelector('.tiptap')?.parentElement;
  const toolbar = within(editor).getByRole('toolbar');
  if (!editable) throw new Error('the story did not render');
  return {
    editable: editable.getBoundingClientRect().height,
    toolbar: toolbar.getBoundingClientRect().height,
  };
}

/** Opens the toolbar's Insert menu and picks the item whose name matches. */
const chooseInsertItem = async (canvasElement: HTMLElement, name: RegExp) => {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'Insert' }),
  );
  await userEvent.click(await body.findByRole('menuitem', { name }));
};

/**
 * `singleLine` is for text Enter cannot add a line to, such as a prompt or the
 * name of an option. The text area opens one line tall, as tall as the toolbar
 * above it, so the editor reads as two equal rows rather than as a box for
 * paragraphs.
 */
export const SingleLine: Story = {
  render: (args) => (
    <div className="flex w-[480px] flex-col gap-4">
      <div data-testid="editor">
        <RichTextEditorField
          {...args}
          singleLine
          value={singleLineContent}
          onChange={action('onChange')}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const { editable, toolbar } = await measureEditor(canvasElement);

    // Two equal rows, and neither one is the 120px box of a multi-line editor.
    await expect(Math.abs(editable - toolbar)).toBeLessThanOrEqual(1);
    await expect(editable).toBeLessThan(120);
  },
};

/**
 * Reaching the text with the keyboard rings the whole field, as it rings any
 * other text control: the text is not an input element, so the ring has to
 * name it.
 */
export const KeyboardFocusRing: Story = {
  render: (args) => (
    <div className="flex w-[480px] flex-col gap-4">
      <RichTextEditorField
        {...args}
        aria-label="Notes"
        singleLine
        value={singleLineContent}
        onChange={action('onChange')}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Notes',
    });
    const field = editor.parentElement?.parentElement;
    if (!field) throw new Error('No field');
    await expect(getComputedStyle(field).outlineStyle).toBe('none');

    await userEvent.tab();
    await waitFor(() => expect(editor).toHaveFocus());
    // The ring's width eases in, so it is read once it has settled.
    await waitFor(() => {
      expect(getComputedStyle(field).outlineStyle).toBe('solid');
      expect(getComputedStyle(field).outlineWidth).toBe('2px');
    });
  },
};

/**
 * An invalid field keeps its focus ring: its red border says it is wrong, not
 * which field the keyboard is in.
 */
export const InvalidKeyboardFocusRing: Story = {
  render: (args) => (
    <div className="flex w-[480px] flex-col gap-4">
      <RichTextEditorField
        {...args}
        aria-label="Notes"
        aria-invalid
        singleLine
        value={singleLineContent}
        onChange={action('onChange')}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Notes',
    });
    const field = editor.parentElement?.parentElement;
    if (!field) throw new Error('No field');

    await userEvent.tab();
    await waitFor(() => expect(editor).toHaveFocus());
    await waitFor(() => {
      expect(getComputedStyle(field).outlineStyle).toBe('solid');
      expect(getComputedStyle(field).outlineWidth).toBe('2px');
    });
    await expect(getComputedStyle(field).borderTopColor).not.toBe(
      'rgba(0, 0, 0, 0)',
    );
  },
};

const wrappingLine: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Within the past six months, who are the people you have discussed important personal matters with, whether in person, by phone, or online?',
        },
      ],
    },
  ],
};

/**
 * A single line that is longer than the field wraps, and the row grows to
 * hold it. The row keeps its padding, so the wrapped lines stay as clear of the
 * field's edges as a single line is, in a row as tall as the tools at its end.
 */
export const SingleLineWrapped: Story = {
  render: (args) => (
    <div className="flex w-[480px] flex-col gap-4">
      <div data-testid="editor">
        <RichTextEditorField
          {...args}
          singleLine
          value={wrappingLine}
          onChange={action('onChange')}
        />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const { editable, toolbar } = await measureEditor(canvasElement);
    const text = canvasElement.querySelector('.tiptap p');
    if (!text) throw new Error('the story did not render');
    const lineHeight = Number.parseFloat(getComputedStyle(text).lineHeight);
    const textBox = text.getBoundingClientRect();
    const editableBox = canvasElement
      .querySelector('.tiptap')
      ?.parentElement?.getBoundingClientRect();
    if (!editableBox) throw new Error('the story did not render');

    // The text wrapped, and the row grew past the toolbar's height to hold it.
    await expect(textBox.height).toBeGreaterThan(lineHeight * 1.5);
    await expect(editable).toBeGreaterThan(toolbar);
    // Space between the wrapped lines and the row's edges: what one line has
    // in a row as tall as the tools, to within a pixel.
    const space = (toolbar - lineHeight) / 2 - 1;
    await expect(space).toBeGreaterThan(8);
    await expect(textBox.top - editableBox.top).toBeGreaterThanOrEqual(space);
    await expect(editableBox.bottom - textBox.bottom).toBeGreaterThanOrEqual(
      space,
    );
  },
};

const plainLine: JSONContent = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'Ask about ' }] },
  ],
};

const oneValueLine: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Add ' },
        { type: 'inlineValue', attrs: { id: 'name' } },
        { type: 'text', text: ' parents' },
      ],
    },
  ],
};

function InlineValueEditor({
  label,
  labels,
  initial,
}: {
  label: string;
  /** The values it holds, by id; none at all where absent. */
  labels?: Record<string, string>;
  initial: JSONContent;
}) {
  const [value, setValue] = useState<JSONContent | undefined>(initial);
  return (
    <div className="flex w-[480px] flex-col gap-2">
      <RichTextEditorField
        id={label}
        name={label}
        aria-label={label}
        singleLine
        toolbarOptions={{ bold: false, italic: false }}
        inlineValues={
          labels === undefined ? undefined : inlineValuesFor(labels)
        }
        changeMode="input"
        value={value}
        onChange={setValue}
      />
      <pre data-testid={`${label} value`} className="text-xs">
        {JSON.stringify(value)}
      </pre>
    </div>
  );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const childrenOf = (node: unknown): readonly unknown[] =>
  isRecord(node) && Array.isArray(node.content) ? node.content : [];

/** The paragraph's parts in order: a run of words, or `{id}` for a value. */
const namePill = (editor: Element): HTMLElement => {
  const found = editor.querySelector('[data-inline-value="name"]');
  if (!(found instanceof HTMLElement)) throw new Error('No pill');
  return found;
};

const partsOf = (canvasElement: HTMLElement, label: string): string[] => {
  const value: unknown = JSON.parse(
    within(canvasElement).getByTestId(`${label} value`).textContent || 'null',
  );
  const paragraph = childrenOf(value)[0];
  return childrenOf(paragraph).map((node) => {
    if (!isRecord(node)) return '';
    if (node.type !== 'inlineValue') {
      return typeof node.text === 'string' ? node.text : '';
    }
    return `{${isRecord(node.attrs) ? String(node.attrs.id) : ''}}`;
  });
};

/**
 * A pill is one thing to the keyboard. The arrow keys go past it in one
 * step once it is selected, Backspace takes all of it, and undo puts it
 * back.
 */
export const InlineValuesFromTheKeyboard: Story = {
  render: () => (
    <InlineValueEditor
      label="Question"
      labels={{ name: 'Name' }}
      initial={oneValueLine}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });
    const doc = canvasElement.ownerDocument;
    const pill = () => namePill(editor);
    await userEvent.click(editor);

    // user-event cannot move a caret through a contenteditable, so the
    // caret is placed directly and each key reaches ProseMirror's own
    // keydown handling, which is what keeps a pill whole.
    const press = (key: string, keyCode: number) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
      });
      Object.defineProperty(event, 'keyCode', { value: keyCode });
      editor.dispatchEvent(event);
    };
    const caret = () => {
      const selection = doc.getSelection();
      if (selection === null || selection.rangeCount === 0) {
        throw new Error('No caret');
      }
      return selection.getRangeAt(0);
    };
    /** -1 before the pill, 1 after it, with no text between; 0 otherwise. */
    const besidePill = () => {
      const at = caret();
      if (!at.collapsed) return 0;
      const before = doc.createRange();
      before.setStartBefore(pill());
      before.collapse(true);
      const after = doc.createRange();
      after.setStartAfter(pill());
      after.collapse(true);
      const between = doc.createRange();
      if (before.comparePoint(at.startContainer, at.startOffset) <= 0) {
        between.setStart(at.startContainer, at.startOffset);
        between.setEndBefore(pill());
        return between.toString() === '' ? -1 : 0;
      }
      if (after.comparePoint(at.startContainer, at.startOffset) >= 0) {
        between.setStartAfter(pill());
        between.setEnd(at.startContainer, at.startOffset);
        return between.toString() === '' ? 1 : 0;
      }
      return 0;
    };

    const after = doc.createRange();
    after.setStartAfter(pill());
    after.collapse(true);
    doc.getSelection()?.removeAllRanges();
    doc.getSelection()?.addRange(after);
    await waitFor(() => expect(besidePill()).toBe(1));

    // One step selects the pill whole; the next leaves it, before it.
    press('ArrowLeft', 37);
    await waitFor(() => expect(pill()).toHaveClass('ProseMirror-selectednode'));
    press('ArrowLeft', 37);
    await waitFor(() => expect(besidePill()).toBe(-1));
    await expect(pill()).not.toHaveClass('ProseMirror-selectednode');

    // And the same forward, to just after it.
    press('ArrowRight', 39);
    await waitFor(() => expect(pill()).toHaveClass('ProseMirror-selectednode'));
    press('ArrowRight', 39);
    await waitFor(() => expect(besidePill()).toBe(1));

    // One Backspace takes the whole pill, and nothing else.
    press('Backspace', 8);
    await waitFor(() =>
      expect(partsOf(canvasElement, 'Question')).toEqual(['Add  parents']),
    );

    await userEvent.keyboard(withMod('z'));
    await waitFor(() =>
      expect(partsOf(canvasElement, 'Question')).toEqual([
        'Add ',
        '{name}',
        ' parents',
      ]),
    );
  },
};

/** A point just past the last character of `element`'s text. */
const endOf = (element: HTMLElement) => {
  const walker = element.ownerDocument.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
  );
  let last: Text | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text && node.data !== '') last = node;
  }
  if (last === null) throw new Error('No text to drop after');
  const range = element.ownerDocument.createRange();
  range.setStart(last, last.data.length);
  const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
  return { clientX: rect.right - 1, clientY: rect.top + rect.height / 2 };
};

const dragPill = (pill: HTMLElement, onto: HTMLElement) => {
  const dataTransfer = new DataTransfer();
  pill.dispatchEvent(
    new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
    }),
  );
  onto.dispatchEvent(
    new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      ...endOf(onto),
    }),
  );
  pill.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  return dataTransfer;
};

/**
 * A value can be dragged to another place in the text, and it arrives whole.
 * Dropped into a field that holds no values, it becomes what pasting it there
 * makes: its words.
 */
export const DraggingAnInlineValue: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <InlineValueEditor
        label="Question"
        labels={{ name: 'Name' }}
        initial={oneValueLine}
      />
      <InlineValueEditor
        label="Dropped into"
        labels={undefined}
        initial={plainLine}
      />
      <InlineValueEditor
        label="Pasted into"
        labels={undefined}
        initial={plainLine}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });

    const pill = () => namePill(editor);
    await waitFor(() => expect(pill().draggable).toBe(true));

    dragPill(pill(), editor);
    await waitFor(() =>
      expect(partsOf(canvasElement, 'Question')).toEqual([
        'Add  parents',
        '{name}',
      ]),
    );

    const dropTarget = canvas.getByRole('textbox', { name: 'Dropped into' });
    const pasteTarget = canvas.getByRole('textbox', { name: 'Pasted into' });
    const dragged = dragPill(pill(), dropTarget);

    const clipboardData = new DataTransfer();
    clipboardData.setData('text/html', dragged.getData('text/html'));
    clipboardData.setData('text/plain', dragged.getData('text/plain'));
    await userEvent.click(pasteTarget);
    const end = pasteTarget.ownerDocument.createRange();
    end.selectNodeContents(pasteTarget);
    end.collapse(false);
    pasteTarget.ownerDocument.getSelection()?.removeAllRanges();
    pasteTarget.ownerDocument.getSelection()?.addRange(end);
    pasteTarget.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData,
      }),
    );

    await waitFor(() => {
      const dropped = partsOf(canvasElement, 'Dropped into');
      expect(dropped.some((part) => part.startsWith('{'))).toBe(false);
      expect(dropped.join('')).toContain('Name');
      expect(dropped).toEqual(partsOf(canvasElement, 'Pasted into'));
    });
  },
};

/**
 * Where the text changes while a value is dragged, the drop still moves that
 * value: it is found where the change put it.
 */
export const DraggingAValueWhileTheTextChanges: Story = {
  render: () => (
    <InlineValueEditor
      label="Question"
      labels={{ name: 'Name' }}
      initial={oneValueLine}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });
    await waitFor(() => expect(namePill(editor).draggable).toBe(true));

    const dataTransfer = new DataTransfer();
    namePill(editor).dispatchEvent(
      new DragEvent('dragstart', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      }),
    );
    // Words typed at the start of the line, before the value, while it is
    // dragged.
    await userEvent.click(editor);
    const start = editor.ownerDocument.createRange();
    start.selectNodeContents(editor);
    start.collapse(true);
    editor.ownerDocument.getSelection()?.removeAllRanges();
    editor.ownerDocument.getSelection()?.addRange(start);
    await userEvent.keyboard('So ');
    await waitFor(() =>
      expect(partsOf(canvasElement, 'Question')).toEqual([
        'So Add ',
        '{name}',
        ' parents',
      ]),
    );

    editor.dispatchEvent(
      new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
        ...endOf(editor),
      }),
    );
    namePill(editor).dispatchEvent(new DragEvent('dragend', { bubbles: true }));
    await waitFor(() =>
      expect(partsOf(canvasElement, 'Question')).toEqual([
        'So Add  parents',
        '{name}',
      ]),
    );
  },
};

const offeredValues = inlineValuesFor(
  { name: 'Name', age: 'Age' },
  {
    written: [
      { id: 'name', text: '{name}' },
      { id: 'age', text: '{age}' },
    ],
  },
);

const INSERT_LABEL = 'Insert a value';

type OfferedValue = Readonly<{
  id: string;
  label: string;
  content: JSONContent;
}>;

const OFFERED: readonly OfferedValue[] = [
  {
    id: 'name',
    label: 'Name',
    content: { type: 'inlineValue', attrs: { id: 'name' } },
  },
  {
    id: 'age',
    label: 'Age',
    content: { type: 'inlineValue', attrs: { id: 'age' } },
  },
];

/**
 * The consumer's own list of values: a search box, with the first match
 * highlighted so Enter inserts it.
 */
function ValueList({ onPick }: { onPick: (value: OfferedValue) => void }) {
  return (
    <Autocomplete.Root
      items={OFFERED}
      inline
      open
      autoHighlight="always"
      keepHighlight
      itemToStringValue={(item: OfferedValue) => item.label}
    >
      <div className="flex w-72 flex-col gap-2">
        <Autocomplete.Input
          autoFocus
          aria-label="Search"
          placeholder="Search"
          className="focusable h-10 rounded-sm border border-current/20 px-3 text-sm"
        />
        <Autocomplete.List aria-label={INSERT_LABEL}>
          {(item: OfferedValue) => (
            <Autocomplete.Item
              key={item.id}
              value={item}
              onClick={() => onPick(item)}
              className="data-highlighted:bg-primary data-highlighted:text-primary-contrast rounded-sm px-2 py-1.5 text-sm"
            >
              {item.label}
            </Autocomplete.Item>
          )}
        </Autocomplete.List>
      </div>
    </Autocomplete.Root>
  );
}

/**
 * A consumer's list of values, open where `{` was typed or under the Insert
 * button. A pick goes in through `insert.commands.insertContent`, in place of
 * the brace.
 */
function ValueMenu({ insert }: { insert: RichTextInsertState }) {
  const { list, commands } = insert;
  return (
    <Popover
      open={list !== null}
      onOpenChange={(open) => {
        if (!open) list?.dismiss();
      }}
    >
      <PopoverContent
        anchor={list?.anchor}
        side="bottom"
        align="start"
        spacing="xs"
        aria-label={INSERT_LABEL}
        finalFocus={commands.returnFocus}
      >
        <ValueList onPick={(item) => commands.insertContent(item.content)} />
      </PopoverContent>
    </Popover>
  );
}

/** The item of the Insert menu that opens the list, and the list. */
const valueMenu: RichTextInsertTools = {
  items: ({ canInsertInline, openList }) => [
    {
      key: 'value',
      group: 'content',
      place: 'sentence',
      icon: <Braces aria-hidden />,
      label: 'Value',
      description: 'Show an answer that the participant gave.',
      typed: '{',
      disabled: !canInsertInline,
      onSelect: openList,
    },
  ],
  list: (insert: RichTextInsertState) => <ValueMenu insert={insert} />,
};

function EditorWithValue({ initial }: { initial: JSONContent | undefined }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="flex w-[560px] flex-col gap-4">
      <RichTextEditorField
        id="versions-editor"
        name="versions-editor"
        aria-label="Question"
        singleLine
        toolbarOptions={{ headings: false, lists: false }}
        inlineValues={offeredValues}
        insertTools={valueMenu}
        changeMode="input"
        value={value}
        onChange={setValue}
      />
      <pre data-testid="value" className="text-xs whitespace-pre-wrap">
        {JSON.stringify(value)}
      </pre>
    </div>
  );
}

/**
 * Waits until the open value menu's search box holds focus, as someone
 * typing into it would. Keys pressed before then go wherever focus still is:
 * in CI the first letter of a search has landed in the text instead.
 */
const searchHasFocus = async (body: ReturnType<typeof within>) => {
  const search = await body.findByRole('combobox', { name: 'Search' });
  await waitFor(() => expect(search).toHaveFocus());
};

const typeIntoTheValueMenu = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const body = within(canvasElement.ownerDocument.body);
  const editor = await canvas.findByRole('textbox', { name: 'Question' });
  await userEvent.click(editor);

  await userEvent.keyboard('Aged {{');
  await searchHasFocus(body);
  await userEvent.keyboard('age{Enter}');
  // Waited for as text, so a failure shows where the typing went.
  await waitFor(() => expect(editor).toHaveTextContent(/^Aged Age$/));
  await expect(
    editor.querySelector('[data-inline-value="age"]'),
  ).not.toBeNull();

  // Typed where the pick left the caret: after the item.
  await userEvent.keyboard(' {{');
  await searchHasFocus(body);
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(editor).toHaveTextContent(/^Aged Age \{$/));

  // Pasted where Escape left the caret: after the brace.
  await userEvent.paste(' and {age}');
  await waitFor(() =>
    expect(editor.querySelectorAll('[data-inline-value="age"]')).toHaveLength(
      2,
    ),
  );
  await expect(editor).toHaveTextContent(/^Aged Age \{ and Age$/);
};

/**
 * Typing `{` (`INSERT_TRIGGER`) opens the insert tools' list where it was
 * typed (`insert.list`). Choosing an item replaces the brace; Escape closes
 * the list and keeps the brace as text (`insert.list.dismiss`).
 * Either way the caret comes back where it was. Pasting a placeholder written
 * as text, such as `{age}`, makes the placeholder.
 */
export const InsertToolsFromTheKeyboard: Story = {
  render: () => <EditorWithValue initial={undefined} />,
  play: ({ canvasElement }) => typeIntoTheValueMenu(canvasElement),
};

/**
 * Has `win` run as a slow device does, until the returned function puts it
 * back. Animation frames come after the tasks already waiting, and every time
 * an editor takes focus a long task follows, longer than the 200 ms within
 * which ProseMirror takes back a caret the browser moved to the start of the
 * text as it focused the editor.
 */
const runAsASlowDevice = (win: Window) => {
  const requestFrame = win.requestAnimationFrame.bind(win);
  const cancelFrame = win.cancelAnimationFrame.bind(win);
  const cancelled = new Set<number>();
  win.requestAnimationFrame = (callback) => {
    const id = requestFrame((time) => {
      win.setTimeout(() => {
        if (!cancelled.delete(id)) callback(time);
      });
    });
    return id;
  };
  win.cancelAnimationFrame = (id) => {
    cancelled.add(id);
    cancelFrame(id);
  };
  const longTaskOnFocus = ({ target }: FocusEvent) => {
    if (!(target instanceof HTMLElement) || !target.isContentEditable) return;
    const until = win.performance.now() + 250;
    while (win.performance.now() < until) {
      // The device is busy.
    }
  };
  win.document.addEventListener('focusin', longTaskOnFocus);
  return () => {
    win.document.removeEventListener('focusin', longTaskOnFocus);
    win.requestAnimationFrame = requestFrame;
    win.cancelAnimationFrame = cancelFrame;
  };
};

/**
 * The same on a slow device: the caret still comes back where it was, rather
 * than at the start of the text where the browser puts it as the editor takes
 * focus.
 */
export const InsertToolsFromTheKeyboardOnASlowDevice: Story = {
  render: () => <EditorWithValue initial={undefined} />,
  play: async ({ canvasElement }) => {
    const restore = runAsASlowDevice(
      canvasElement.ownerDocument.defaultView ?? window,
    );
    try {
      await typeIntoTheValueMenu(canvasElement);
    } finally {
      restore();
    }
  },
};

/**
 * Every editor offers emoji. Typing a colon and the start of an emoji's name
 * (`:ro`) suggests emoji beside the caret while the keyboard stays in the
 * text: what is typed next narrows the list, the arrow keys move through
 * it, Enter or Tab takes the one highlighted, and Escape puts it away. A
 * colon in a sentence ("Note: …", "10:30") suggests nothing. “Emoji” in the
 * toolbar's Insert menu opens the same emoji as a menu to search. An emoji is inserted as
 * the character itself, so the stored text is unchanged.
 * `emojiMenu={false}` leaves both out.
 */
export const Emoji: Story = {
  render: () => <EditorWithValue initial={undefined} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });
    await userEvent.click(editor);

    // Typed: suggestions beside the caret, the keyboard still in the text.
    await userEvent.keyboard(':ro');
    // The list is drawn where popups are, outside the editor.
    const list = await body.findByRole('listbox', {
      name: 'Emoji suggestions',
    });
    await expect(editor).toHaveFocus();
    await userEvent.keyboard('cket');
    await waitFor(() =>
      expect(within(list).getAllByRole('option')[0]).toHaveTextContent(
        '🚀:rocket:',
      ),
    );
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(editor).toHaveTextContent('🚀'));
    await expect(body.queryByRole('listbox')).toBeNull();

    // From the Insert menu: the same emoji, as a menu to search.
    await chooseInsertItem(canvasElement, /^Emoji/);
    const search = await body.findByRole('combobox', { name: 'Search' });
    await userEvent.type(search, 'hospital');
    await userEvent.click(await body.findByRole('option', { name: /🏥/ }));
    await waitFor(() => expect(editor).toHaveTextContent('🚀🏥'));
  },
};

// A stand-in for what a consumer draws for a file: it says which file and how
// it is shown, and offers the controls a block's view is given.
function StoryAssetBlockView({
  attributes,
  selected,
  editable,
  update,
  remove,
}: RichTextAssetBlockViewProps) {
  return (
    <div className="bg-surface-1 rounded-sm border p-3">
      <p data-testid="asset-block-summary">
        {attributes.assetId}, size {attributes.size ?? 'full'}
      </p>
      {selected && editable && (
        <div {...assetBlockControlsProps} className="mt-2 flex gap-2">
          <button type="button" onClick={() => update({ size: 'small' })}>
            Small
          </button>
          <button type="button" onClick={() => remove()}>
            Remove
          </button>
        </div>
      )}
    </div>
  );
}

const storyAssetBlocks: RichTextAssetBlocks = {
  pick: (kind) => Promise.resolve(`${kind}-1`),
  View: StoryAssetBlockView,
};

/** The field as wide as a page's content, holding its text as it changes. */
function PageContentField({
  initial,
  ...props
}: Omit<ComponentProps<typeof RichTextEditorField>, 'value' | 'onChange'> & {
  initial: JSONContent;
}) {
  const [value, setValue] = useState<JSONContent | undefined>(initial);
  return (
    <div className="w-[48rem]">
      <RichTextEditorField
        {...props}
        aria-label="Page content"
        changeMode="input"
        value={value}
        onChange={setValue}
      />
    </div>
  );
}

/**
 * A field whose text can hold files as blocks among its paragraphs. The
 * consumer chooses a file (`pick`) and draws a block (`View`); the Insert
 * menu offers one item for each kind of file. A block is one whole thing,
 * selected with a frame drawn round it (see `BlockFrameLayer`).
 */
export const WithAssetBlocks: Story = {
  render: (args) => (
    <PageContentField
      {...args}
      assetBlocks={storyAssetBlocks}
      initial={{
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Before the picture' }],
          },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await userEvent.click(editor);
    await chooseInsertItem(canvasElement, /^Image/);
    const summary = await canvas.findByTestId('asset-block-summary');
    await expect(summary).toHaveTextContent('image-1, size full');
    // The block just placed is selected, and framed as its consumer is told
    // it is: a consumer places things on that frame by these numbers.
    const block = summary.closest('[data-asset-block]');
    if (block === null) throw new Error('No block around the view');
    await waitFor(() => expect(block).toHaveAttribute('data-selected'));
    const frame = await waitFor(() => {
      const found = editor
        .closest('[data-block-frames-host]')
        ?.querySelector('[data-block-frame="selected"]');
      if (!(found instanceof HTMLElement)) throw new Error('No frame');
      return found;
    });
    await expect(getComputedStyle(frame).borderTopWidth).toBe(
      `${BLOCK_FRAME_WIDTH}px`,
    );
    const box = block.getBoundingClientRect();
    const drawn = frame.getBoundingClientRect();
    await expect(box.left - drawn.left).toBeCloseTo(BLOCK_FRAME_OFFSET, 0);
    await expect(box.top - drawn.top).toBeCloseTo(BLOCK_FRAME_OFFSET, 0);
    await expect(drawn.right - box.right).toBeCloseTo(BLOCK_FRAME_OFFSET, 0);
    await expect(drawn.bottom - box.bottom).toBeCloseTo(BLOCK_FRAME_OFFSET, 0);
  },
};

/**
 * The list of text styles, open: each style's name is set the way a line of
 * that style is, so the list shows how large each is before it is chosen.
 * The control that opens it keeps to the toolbar's size.
 */
export const TextStyleMenu: Story = {
  render: (args) => (
    <PageContentField
      {...args}
      initial={{
        type: 'doc',
        content: [1, 2, 3, 4].map((level) => ({
          type: 'heading',
          attrs: { level },
          content: [{ type: 'text', text: `Heading ${level}` }],
        })),
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await userEvent.click(within(editor).getByText('Heading 2'));
    const trigger = await canvas.findByRole('button', {
      name: 'Text style: Heading 2',
    });
    const triggerHeight = trigger.getBoundingClientRect().height;

    await userEvent.click(trigger);
    await body.findByRole('menu');
    const font = (element: Element) => {
      const style = getComputedStyle(element);
      return `${style.fontFamily} ${style.fontWeight} ${style.fontSize}`;
    };
    // The name is the item's last child, after the tick every item has.
    const nameIn = (name: string) => {
      const label = body.getByRole('menuitemradio', { name }).lastElementChild;
      if (label === null) throw new Error(`No name in the ${name} item`);
      return label;
    };
    // Each heading's name in the list is set as that heading is in the text.
    for (const level of [1, 2, 3, 4]) {
      const line = editor.querySelector(`h${level}`);
      if (line === null) throw new Error(`No heading ${level} in the text`);
      await expect(font(nameIn(`Heading ${level}`))).toBe(font(line));
      // And the item is tall enough to hold it.
      const item = body.getByRole('menuitemradio', {
        name: `Heading ${level}`,
      });
      await expect(item.scrollHeight).toBeLessThanOrEqual(item.clientHeight);
    }
    // Largest first, down to the paragraph.
    const sizes = [
      'Heading 1',
      'Heading 2',
      'Heading 3',
      'Heading 4',
      'Paragraph',
    ].map((name) => Number.parseFloat(getComputedStyle(nameIn(name)).fontSize));
    await expect(sizes.toSorted((a, b) => b - a)).toEqual(sizes);
    await expect(new Set(sizes).size).toBe(sizes.length);
    // The control keeps the toolbar's size whatever the line's style is.
    await expect(trigger.getBoundingClientRect().height).toBe(triggerHeight);
  },
};

/**
 * The toolbar's selected controls, a pressed toggle and the control of an
 * open menu alike, are filled with the primary colour, which the toolbar sets
 * for all of them: the Text style menu's open control too.
 */
export const SelectedControlsOfTheToolbar: Story = {
  render: (args) => (
    <PageContentField
      {...args}
      initial={{
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    const bar = canvas.getByRole('toolbar');
    // The primary colour as the toolbar resolves it.
    const probe = canvasElement.ownerDocument.createElement('span');
    probe.style.backgroundColor = 'var(--primary)';
    bar.append(probe);
    const primary = getComputedStyle(probe).backgroundColor;
    probe.remove();

    await userEvent.click(within(editor).getByText('Hello'));
    await userEvent.keyboard('{Control>}a{/Control}{Meta>}a{/Meta}');
    const bold = canvas.getByRole('button', { name: 'Bold' });
    await userEvent.click(bold);
    await waitFor(() => expect(bold).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() =>
      expect(getComputedStyle(bold).backgroundColor).toBe(primary),
    );

    // The Text style menu, opened from the keyboard.
    const trigger = canvas.getByRole('button', { name: /^Text style: / });
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await body.findByRole('menu');
    await waitFor(() =>
      expect(getComputedStyle(trigger).backgroundColor).toBe(primary),
    );
    await userEvent.keyboard('{Escape}');
  },
};

/**
 * Text in English, written in an Arabic interface: the field sits in a region
 * that says the text's language, as a host marks the translation it edits.
 * The words the field writes itself, the text style's name and the
 * placeholder, say the interface's language, and so take its typeface.
 */
export const InterfaceWordsInTextOfAnotherLanguage: Story = {
  globals: { appLocale: 'ar' },
  render: (args) => (
    <div lang="en-US" dir="ltr" data-testid="text-region">
      <PageContentField
        {...args}
        placeholder="Type your page content..."
        initial={{ type: 'doc', content: [{ type: 'paragraph' }] }}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    const trigger = canvas.getByRole('button', { name: /^Text style: / });
    const label = trigger.querySelector(':scope > span:not(.sr-only)');
    if (label === null) throw new Error('The text style shows no name');
    const languageOf = (element: Element) => ({
      lang: element.closest('[lang]')?.getAttribute('lang'),
      dir: element.closest('[dir]')?.getAttribute('dir'),
    });
    await expect(languageOf(label)).toEqual({ lang: 'ar', dir: 'rtl' });
    // Set in the Arabic typeface, which `:lang(ar)` gives (arabic-text.css),
    // where the text's own paragraphs are not.
    const face = (element: Element) => getComputedStyle(element).fontFamily;
    await expect(face(label)).toMatch(/Readex Pro/);
    // The empty text's placeholder: its paragraph says the interface's
    // language until something is typed, and the placeholder reads in its
    // own direction while the caret stays where the text starts.
    const empty = editor.querySelector('p');
    if (empty === null) throw new Error('The text holds no paragraph');
    await expect(empty).toHaveAttribute('lang', 'ar');
    await expect(getComputedStyle(empty, '::before').unicodeBidi).toBe(
      'plaintext',
    );
    await userEvent.click(editor);
    await userEvent.keyboard('Hello');
    await waitFor(() => expect(editor).toHaveTextContent('Hello'));
    const typed = editor.querySelector('p');
    if (typed === null) throw new Error('The text holds no paragraph');
    await expect(typed).not.toHaveAttribute('lang');
    await expect(languageOf(typed).lang).toBe('en-US');
    await expect(face(typed)).not.toMatch(/Readex Pro/);
  },
};

/**
 * Text selected across a block: the block is covered in the colour of the
 * selected text around it, as it is copied, cut or typed over with it. A
 * block selected by itself is framed instead (`WithAssetBlocks`).
 */
export const SelectionAcrossAnAssetBlock: Story = {
  render: (args) => (
    <PageContentField
      {...args}
      assetBlocks={storyAssetBlocks}
      initial={{
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Before the picture' }],
          },
          { type: 'assetBlock', attrs: { assetId: 'image-1' } },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'After the picture' }],
          },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    const summary = await canvas.findByTestId('asset-block-summary');
    const block = summary.closest('[data-asset-block]');
    if (block === null) throw new Error('No block around the view');

    // A caret is no selection.
    await userEvent.click(within(editor).getByText('After the picture'));
    await expect(block).not.toHaveAttribute('data-in-selected-text');

    // Everything, with the platform's select-all: the block goes with the
    // text, and is covered as the text is.
    await userEvent.keyboard(withMod('a'));
    await waitFor(() => expect(block).toHaveAttribute('data-in-selected-text'));
    // Part of the selection, not the selection itself: no frame.
    await expect(block).not.toHaveAttribute('data-selected');
    await expect(getComputedStyle(block, '::after').content).not.toBe('none');

    // Collapsed again, to the end of the text, it is not.
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() =>
      expect(block).not.toHaveAttribute('data-in-selected-text'),
    );
    await expect(getComputedStyle(block, '::after').content).toBe('none');

    // And left selected, to be seen.
    await userEvent.keyboard(withMod('a'));
    await waitFor(() => expect(block).toHaveAttribute('data-in-selected-text'));
  },
};

/**
 * Selects all of the editor's text the way a test driver or another tool
 * does, by changing the page's selection, then focuses the editor and presses
 * Delete, all in one task: the browser's `selectionchange` event, which is
 * how the editor hears of the new selection, has not run yet.
 */
const selectEverythingAndDelete = (editor: HTMLElement) => {
  const selection = editor.ownerDocument.getSelection();
  if (selection === null) throw new Error('The page has no selection');
  const range = editor.ownerDocument.createRange();
  range.selectNodeContents(editor);
  selection.removeAllRanges();
  selection.addRange(range);
  editor.focus();
  editor.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Delete',
      code: 'Delete',
      keyCode: 46,
      bubbles: true,
      cancelable: true,
    }),
  );
};

/**
 * A key pressed straight after the page's selection changes acts on the new
 * selection. The browser tells the editor of a selection a moment after it
 * changes, and a key can arrive first: a test driver, a screen reader or a
 * script that selects the text and presses Delete would otherwise delete
 * nothing, because the key would act on the caret the editor had before.
 */
export const DeleteStraightAfterSelectingEverything: Story = {
  render: (args) => (
    <PageContentField
      {...args}
      initial={{
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 1 },
            content: [{ type: 'text', text: 'Welcome' }],
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Welcome to this interview.' }],
          },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await expect(editor).toHaveTextContent('Welcome to this interview.');

    // The editor takes focus as the text is selected.
    selectEverythingAndDelete(editor);
    await waitFor(() => expect(editor.textContent).toBe(''));

    // And it already has focus, with a caret of its own.
    await userEvent.keyboard('Thank you');
    await expect(editor).toHaveTextContent('Thank you');
    selectEverythingAndDelete(editor);
    await waitFor(() => expect(editor.textContent).toBe(''));
  },
};

/**
 * Text that the editor itself selected is replaced by the next key. Reading
 * the page's selection before a key (see the story above) must not put back
 * an older selection: the select-all and the typing are one keyboard call, so
 * each key arrives straight after the one before it.
 */
export const TypeOverTextTheEditorSelected: Story = {
  render: (args) => (
    <PageContentField
      {...args}
      initial={{
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Welcome to this interview.' }],
          },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await expect(editor).toHaveTextContent('Welcome to this interview.');

    await userEvent.click(editor);
    await userEvent.keyboard(`${withMod('a')}Thank you`);
    await waitFor(() => expect(editor.textContent).toBe('Thank you'));
  },
};

const IF_ELSE = [
  { key: 'true', label: 'If' },
  { key: 'other', label: 'Otherwise' },
] as const;

/**
 * A consumer's Conditional text item of the Insert menu: wraps the line, or what is
 * selected, in logic.
 */
const logicTool: RichTextInsertTools = {
  items: ({ commands, canInsertVersions }) => [
    {
      key: 'logic',
      group: 'content',
      place: 'sentence',
      icon: <Split aria-hidden />,
      label: 'Conditional text',
      description:
        'Change the wording in different cases, such as “friend” or “friends”.',
      disabled: !canInsertVersions,
      onSelect: () => {
        commands.insertVersions({
          meta: { logic: 'if' },
          label: 'Conditional text',
          versions: IF_ELSE,
          wrapSelection: true,
        });
      },
    },
  ],
};

/** The Show fields' Attribute item: puts in the Age value. */
const attributeTool: RichTextInsertTools = {
  items: ({ commands, canInsertInline }) => [
    {
      key: 'attribute',
      group: 'content',
      place: 'sentence',
      icon: <Braces aria-hidden />,
      label: 'Attribute',
      description: 'Show the value of an attribute, such as an age.',
      disabled: !canInsertInline,
      onSelect: () => commands.insertInlineValue('age'),
    },
  ],
};

/** The settings of conditional text: a Show field for each version. */
function LogicSettings({ handle }: { handle: RichTextVersionsHandle }) {
  const attributes = useSyncExternalStore(handle.subscribe, handle.attributes);
  return (
    <>
      {attributes?.versions.map((version) => (
        <div key={version.key} className="mb-4">
          <p className="text-info mb-1 text-sm font-semibold">
            {version.label}
          </p>
          <RichTextVersionField
            versions={handle}
            versionKey={version.key}
            aria-label={`Show: ${version.label}`}
            placeholder="Nothing is shown"
            insertTools={attributeTool}
          />
        </div>
      ))}
      <Button
        size="sm"
        color="destructive"
        icon={<Trash2 />}
        onClick={() => handle.remove()}
      >
        Delete logic
      </Button>
    </>
  );
}

function ConditionalTextEditor({ initial }: { initial: JSONContent }) {
  const [value, setValue] = useState<JSONContent | undefined>(initial);
  const [opened, setOpened] = useState<RichTextVersionsHandle | null>(null);
  return (
    <div className="flex w-[560px] flex-col gap-4">
      <RichTextEditorField
        id="conditional-text"
        name="conditional-text"
        aria-label="Question"
        singleLine
        inlineValues={offeredValues}
        versions={{
          onActivate: setOpened,
          settings:
            opened === null
              ? []
              : [
                  {
                    handle: opened,
                    name: 'Conditional text settings',
                    onClose: () => setOpened(null),
                    children: <LogicSettings handle={opened} />,
                  },
                ],
        }}
        insertTools={logicTool}
        changeMode="input"
        value={value}
        onChange={setValue}
      />
      <pre data-testid="value" className="text-xs whitespace-pre-wrap">
        {JSON.stringify(value)}
      </pre>
    </div>
  );
}

/**
 * Conditional text: a line of text that reads differently in different cases.
 * `versions` draws each set of versions as a pill that shows them
 * ("Are you / Is this person"), and each case with its words in a tooltip.
 * Clicking it, or Enter or Space while it is selected, asks the consumer for
 * its `settings`, which open in the page under the line, for as long as the
 * logic is selected. Each version is written there in a single-line Show
 * field (`RichTextVersionField`) with Bold, Italic and an Insert menu of the
 * consumer's own items and emoji. The Show fields' edits are the line's: one
 * history undoes both.
 * The Conditional text item of the Insert menu here puts it in with
 * `commands.insertVersions`, wrapping the line into the first version.
 *
 * ```tsx
 * <RichTextEditorField
 *   singleLine
 *   versions={{
 *     onActivate: setOpened,
 *     settings: opened === null ? [] : [{ handle: opened, name, onClose, children }],
 *   }}
 *   insertTools={{
 *     items: ({ commands }) => [
 *       { key: 'logic', group: 'content', place: 'sentence', icon, label: 'Conditional text', disabled: false,
 *         onSelect: () => commands.insertVersions({ meta, versions, wrapSelection: true }) },
 *     ],
 *   }}
 * />
 * <RichTextVersionField versions={handle} versionKey="other" insertTools={attributeTool} />
 * ```
 */
export const ConditionalText: Story = {
  render: () => (
    <ConditionalTextEditor
      initial={{
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Are you living or deceased?' }],
          },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });

    // The Conditional text item wraps the line into the first version, and the logic's
    // settings open at once.
    await userEvent.click(editor);
    await chooseInsertItem(canvasElement, /^Conditional text/);
    const settings = await canvas.findByRole('group', {
      name: 'Conditional text settings',
    });
    const ifShow = within(settings).getByRole('textbox', { name: 'Show: If' });
    await expect(ifShow).toHaveTextContent('Are you living or deceased?');
    const pill = canvas.getByRole('button', {
      name: 'Conditional text: Are you living or deceased? / nothing',
    });
    await expect(pill).toHaveAttribute('aria-expanded', 'true');

    // A Show field has Bold, Italic and the Insert menu.
    const otherShow = within(settings).getByRole('textbox', {
      name: 'Show: Otherwise',
    });
    const otherField = otherShow.closest<HTMLElement>('[data-version-field]');
    if (otherField === null) throw new Error('No Show field');
    const toolbar = within(within(otherField).getByRole('toolbar'));
    for (const name of ['Bold', 'Italic', 'Insert']) {
      await expect(toolbar.getByRole('button', { name })).toBeVisible();
    }

    // What is written there is the pill's second version.
    await userEvent.click(otherShow);
    await userEvent.keyboard('Is this person living?');
    await expect(
      await canvas.findByRole('button', {
        name: 'Conditional text: Are you living or deceased? / Is this person living?',
      }),
    ).toBeVisible();

    // Undone from the Show field, in the field's one history.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await chooseInsertItem(otherField, /^Attribute/);
    await waitFor(() =>
      expect(otherShow.querySelector('[data-inline-value="age"]')).not.toBe(
        null,
      ),
    );
    // The keys go to whatever has the keyboard, which the menu keeps until
    // the field takes it back.
    await waitFor(() => expect(otherShow).toHaveFocus());
    await userEvent.keyboard(withMod('z'));
    await waitFor(() =>
      expect(otherShow.querySelector('[data-inline-value="age"]')).toBe(null),
    );

    // Escape closes the settings, and the line has the keyboard with the
    // logic selected.
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        canvas.queryByRole('group', { name: 'Conditional text settings' }),
      ).toBeNull(),
    );
    await waitFor(() => expect(editor).toHaveFocus());
    const logicPill = canvas.getByRole('button', {
      name: /^Conditional text: /,
    });
    await waitFor(() => expect(logicPill).toHaveAttribute('data-selected'));
    const line = editor.closest('[data-rich-text-field]');
    if (line === null) throw new Error('No field');
    await expect(line).toHaveAttribute('data-focused-part', 'inline');
    await expect(getComputedStyle(line).outlineStyle).toBe('none');

    // Enter opens the settings again; the pill never opens in place.
    await userEvent.keyboard('{Enter}');
    await canvas.findByRole('group', {
      name: 'Conditional text settings',
    });
    await expect(canvas.queryByRole('textbox', { name: 'If' })).toBeNull();
    // Escape is theirs only once they have the keyboard.
    await waitFor(() =>
      expect(
        canvas
          .getByRole('group', { name: 'Conditional text settings' })
          .contains(document.activeElement),
      ).toBe(true),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(editor).toHaveFocus());

    // The arrow keys pass over it: off it, then back onto it.
    await waitFor(() => expect(logicPill).toHaveAttribute('data-selected'));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(logicPill).not.toHaveAttribute('data-selected'));
    await waitFor(() =>
      expect(getComputedStyle(line).outlineStyle).toBe('solid'),
    );
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(logicPill).toHaveAttribute('data-selected'));

    // Backspace deletes it whole; undo brings it back.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await userEvent.keyboard('{Backspace}');
    await waitFor(() =>
      expect(
        canvas.queryByRole('button', { name: /^Conditional text: / }),
      ).toBeNull(),
    );
    await userEvent.keyboard(withMod('z'));
    await expect(
      await canvas.findByRole('button', { name: /^Conditional text: / }),
    ).toBeVisible();
  },
};

const storyText = (text: string): JSONContent => ({ type: 'text', text });
const storyValue = (id: string): JSONContent => ({
  type: 'inlineValue',
  attrs: { id },
});
const storyLogic = (
  shown: readonly (readonly JSONContent[])[],
): JSONContent => ({
  type: 'versions',
  attrs: {
    label: 'Conditional text',
    meta: { logic: 'if' },
    versions: shown.map((content, index) => ({
      key: IF_ELSE[index]?.key ?? String(index),
      label: IF_ELSE[index]?.label ?? String(index),
      content,
    })),
  },
});

/** The width of the column of `TextTouchingAPillWrapsWithIt`, at first. */
const TOUCHING_TEXT_WIDTH = 520;

/**
 * The narrowest width of that column that the story tries. Narrower still,
 * the words that are kept together across a pill ("of Name/your") are wider
 * than a line, and break as a long word does.
 */
const TOUCHING_TEXT_NARROWEST = 280;

const touchingTextValues = inlineValuesFor({
  name: 'Name',
  age: 'Age',
  nickname: 'Nickname or first name',
});

const TOUCHING_TEXT_DOCUMENT: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        storyText('Tell us about '),
        storyLogic([
          [storyText('your brothers and sisters')],
          [storyText('the brothers and sisters of '), storyValue('name')],
        ]),
        storyText('/'),
        storyLogic([
          [storyText('your parents')],
          [storyText('the parents of '), storyValue('name')],
        ]),
        storyText(', or ask ('),
        storyValue('name'),
        storyText(') about '),
        storyValue('age'),
        storyText('’s friends, and of '),
        storyLogic([[storyText('the person called '), storyValue('nickname')]]),
        storyText('.'),
      ],
    },
  ],
};

function TouchingTextEditor({
  initial = TOUCHING_TEXT_DOCUMENT,
}: Readonly<{ initial?: JSONContent }>) {
  const [value, setValue] = useState<JSONContent | undefined>(initial);
  return (
    <div data-testid="column" style={{ width: TOUCHING_TEXT_WIDTH }}>
      <RichTextEditorField
        id="touching-text"
        name="touching-text"
        aria-label="Question"
        inlineValues={touchingTextValues}
        versions={OPENS_NOTHING}
        changeMode="input"
        value={value}
        onChange={setValue}
      />
    </div>
  );
}

/** The rectangles of the lines that `element` is drawn on. */
const linesOfElement = (element: Element): DOMRect[] =>
  [...element.getClientRects()].filter((rect) => rect.width > 0);

/** The rectangle of the character of the text node `node` at `at`. */
const characterRect = (node: Node, at: number): DOMRect | undefined => {
  const range = document.createRange();
  range.setStart(node, at);
  range.setEnd(node, at + 1);
  return [...range.getClientRects()].find((rect) => rect.width > 0);
};

/** Whether two rectangles are on one line: each one's middle is inside the other. */
const onOneLine = (one: DOMRect | undefined, other: DOMRect | undefined) => {
  if (one === undefined || other === undefined) return false;
  const middle = (rect: DOMRect) => rect.top + rect.height / 2;
  return (
    one.top <= middle(other) &&
    middle(other) <= one.bottom &&
    other.top <= middle(one) &&
    middle(one) <= other.bottom
  );
};

/**
 * Text that touches a pill wraps with it, as punctuation wraps with the word
 * it touches: at no width of the column does a line break between a value or
 * conditional text and a character right before or after it ("{logic}/{logic}",
 * "({value})", "{value}’s"). A space beside a pill is still a place to break,
 * and a long piece of conditional text still wraps at the spaces inside it.
 */
export const TextTouchingAPillWrapsWithIt: Story = {
  render: () => <TouchingTextEditor />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });
    const column = canvas.getByTestId('column');
    await document.fonts.ready;
    const line = await waitFor(() => {
      const found = editor.querySelector('p');
      if (found?.querySelectorAll('[data-versions-pill]').length !== 3) {
        throw new Error('The pills are not drawn yet');
      }
      return found;
    });

    // Each pill, as the element it is drawn in among the words of the line,
    // and the line's own text around them.
    const pills = [...line.querySelectorAll('[contenteditable="false"]')];
    await expect(pills).toHaveLength(5);
    const words: Text[] = [];
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    for (
      let node = walker.nextNode();
      node !== null;
      node = walker.nextNode()
    ) {
      if (
        node instanceof Text &&
        !pills.some((pill) => pill.contains(node)) &&
        node.data !== ''
      ) {
        words.push(node);
      }
    }
    const textBefore = (pill: Element) =>
      words.findLast(
        (node) =>
          (pill.compareDocumentPosition(node) &
            Node.DOCUMENT_POSITION_PRECEDING) !==
          0,
      );
    const textAfter = (pill: Element) =>
      words.find(
        (node) =>
          (pill.compareDocumentPosition(node) &
            Node.DOCUMENT_POSITION_FOLLOWING) !==
          0,
      );
    // Where a character touches a pill: the pill, which side, and the text.
    const touches = pills.flatMap((pill, index) => {
      const before = textBefore(pill);
      const after = textAfter(pill);
      return [
        ...(before !== undefined && !/\s$/u.test(before.data)
          ? [
              {
                what: `the character before pill ${index + 1}`,
                pill,
                side: 'start' as const,
                node: before,
                at: before.data.length - 1,
              },
            ]
          : []),
        ...(after !== undefined && !/^\s/u.test(after.data)
          ? [
              {
                what: `the character after pill ${index + 1}`,
                pill,
                side: 'end' as const,
                node: after,
                at: 0,
              },
            ]
          : []),
      ];
    });
    // "/" on both of its sides, "(" and ")", "," and "’", and ".".
    await expect(touches.map(({ node, at }) => node.data[at])).toEqual([
      '/',
      '/',
      ',',
      '(',
      ')',
      '’',
      '.',
    ]);
    // The first piece of conditional text, the last value with the text before
    // it, which ends in a space, and the run of words that ends the last
    // piece of conditional text ("called Nickname or first name").
    const firstLogic = pills[0];
    const lastValue = pills[3];
    const about = lastValue === undefined ? undefined : textBefore(lastValue);
    const lastRun = [
      ...(pills[4]?.querySelectorAll('[data-conditional-text-together]') ?? []),
    ].at(-1);
    if (
      firstLogic === undefined ||
      lastValue === undefined ||
      about?.data !== ') about ' ||
      lastRun?.textContent !== 'called Nickname or first name'
    ) {
      throw new Error('The line is not drawn as the story wrote it');
    }

    const apart: string[] = [];
    let brokeAtASpace = false;
    let logicWrapped = false;
    let lastRunWrapped = false;
    for (
      let width = TOUCHING_TEXT_WIDTH;
      width >= TOUCHING_TEXT_NARROWEST;
      width -= 2
    ) {
      column.style.width = `${width}px`;
      // Conditional text settles whether a run of its words is a box of its own
      // on the frame after the column's width changes.
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const lastRunLines = linesOfElement(lastRun).length;
      for (const { what, pill, side, node, at } of touches) {
        const lines = linesOfElement(pill);
        const edge = side === 'start' ? lines[0] : lines.at(-1);
        if (!onOneLine(edge, characterRect(node, at))) {
          apart.push(`${what}, at ${width}px`);
        }
      }
      brokeAtASpace ||= !onOneLine(
        characterRect(about, about.data.length - 2),
        linesOfElement(lastValue)[0],
      );
      logicWrapped ||= linesOfElement(firstLogic).length > 1;
      lastRunWrapped ||= lastRunLines > 1;
    }
    column.style.width = `${TOUCHING_TEXT_WIDTH}px`;

    await expect(apart).toEqual([]);
    // A space beside a pill is still a place to break the line, and conditional
    // text still wraps inside itself, also inside the run of words that
    // ends it, where that run is wider than a line.
    await expect(brokeAtASpace).toBe(true);
    await expect(logicWrapped).toBe(true);
    await expect(lastRunWrapped).toBe(true);
  },
};

/** Waits until the browser has drawn two more frames. */
const twoFrames = () =>
  new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)),
  );

/**
 * A character typed straight after conditional text wraps with it, also where
 * the words that end the conditional text fit on a line by themselves, but not
 * with that character. Those words are then drawn among the pill's words,
 * and wrap at their spaces, so that the character stays on a line with the
 * last of them. Typing the character changes neither the size of those words
 * nor the number of lines, so nothing but the change to the text settles
 * them again.
 */
export const CharacterTypedAfterAPillWrapsWithIt: Story = {
  render: () => (
    <TouchingTextEditor
      initial={{
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              storyText('Ask about '),
              storyLogic([
                [storyText('the person called '), storyValue('nickname')],
              ]),
              storyText(' and so on'),
            ],
          },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });
    const column = canvas.getByTestId('column');
    await document.fonts.ready;
    const { line, pill, lastRun } = await waitFor(() => {
      const found = editor.querySelector('p');
      const logic = found?.querySelector('[data-versions-pill]');
      const run = [
        ...(logic?.querySelectorAll<HTMLElement>(
          '[data-conditional-text-together]',
        ) ?? []),
      ].at(-1);
      if (
        found === null ||
        logic === null ||
        logic === undefined ||
        run?.textContent !== 'called Nickname or first name'
      ) {
        throw new Error('The pill is not drawn yet');
      }
      return { line: found, pill: logic, lastRun: run };
    });

    // The column is made as narrow as it can be while the words that end
    // the pill ("called Nickname or first name") are a box on a line with
    // the end of the pill, so that no character fits after them.
    const room = () => {
      const style = getComputedStyle(line);
      const right =
        line.getBoundingClientRect().right -
        Number.parseFloat(style.paddingInlineEnd);
      const end = linesOfElement(pill).at(-1);
      return (
        right -
        (end?.right ?? right) -
        Number.parseFloat(getComputedStyle(pill).marginInlineEnd)
      );
    };
    column.style.width = '300px';
    await twoFrames();
    column.style.width = `${300 - Math.floor(room())}px`;
    await twoFrames();
    const spare = room();
    if (
      lastRun.dataset.flows !== undefined ||
      linesOfElement(lastRun).length !== 1 ||
      spare < 0 ||
      spare >= 1
    ) {
      throw new Error('The column is not set up as the story needs it');
    }

    // A "." typed straight after the pill: the caret is put at the start of
    // the text after it.
    const after = [...line.childNodes].find(
      (node): node is Text =>
        node instanceof Text && node.data === ' and so on',
    );
    if (after === undefined)
      throw new Error('The text after the pill is not drawn');
    editor.focus();
    document.getSelection()?.collapse(after, 0);
    await twoFrames();
    await userEvent.keyboard('.');
    const typed = await waitFor(() => {
      const text = [...line.childNodes].find(
        (node): node is Text =>
          node instanceof Text && node.data.startsWith('. and'),
      );
      if (text === undefined) throw new Error('The "." is not typed yet');
      return text;
    });

    await waitFor(() =>
      expect(
        onOneLine(linesOfElement(pill).at(-1), characterRect(typed, 0)),
      ).toBe(true),
    );
    // Once settled, the words stay among the pill's words: they are not
    // drawn as a box again on a later frame, which would put the "." on a
    // line of its own again until the frame after.
    const frames: boolean[] = [];
    for (let frame = 0; frame < 6; frame += 1) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      frames.push(
        onOneLine(linesOfElement(pill).at(-1), characterRect(typed, 0)),
      );
    }
    await expect(frames).toEqual(frames.map(() => true));
    await expect(lastRun.dataset.flows).toBe('');
    column.style.width = `${TOUCHING_TEXT_WIDTH}px`;
  },
};

/**
 * A character straight before conditional text wraps with it, also where the
 * words that start the conditional text ("Nickname or first name and") fit on a
 * line by themselves, but not with that character. Those words are then
 * drawn among the pill's words, and wrap at their spaces, so that the
 * character stays on a line with the first of them.
 */
export const TextBeforeAPillWrapsWithItsFirstWords: Story = {
  render: () => (
    <TouchingTextEditor
      initial={{
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              storyText('Ask ('),
              storyLogic([
                [storyValue('nickname'), storyText(' and their friends')],
              ]),
              storyText(')'),
            ],
          },
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Question' });
    const column = canvas.getByTestId('column');
    await document.fonts.ready;
    const { line, pill, firstRun, opening } = await waitFor(() => {
      const found = editor.querySelector('p');
      const logic = found?.querySelector('[data-versions-pill]');
      const run = logic?.querySelector<HTMLElement>(
        '[data-conditional-text-together]',
      );
      const text = [...(found?.childNodes ?? [])]
        .flatMap((node) => (node instanceof Text ? [node] : []))
        .concat(
          [...(found?.querySelectorAll('[data-word-joiner]') ?? [])].flatMap(
            (element) =>
              [...element.childNodes].filter(
                (node): node is Text => node instanceof Text,
              ),
          ),
        )
        .find((node) => node.data === '(');
      if (
        found === null ||
        logic === null ||
        logic === undefined ||
        run?.textContent !== 'Nickname or first name and' ||
        text === undefined
      ) {
        throw new Error('The pill is not drawn yet');
      }
      return { line: found, pill: logic, firstRun: run, opening: text };
    });

    // The column is made as narrow as the pill's start and the words that
    // start it ("Nickname or first name and"), as a box, so that the "("
    // does not fit on a line with them.
    const contentWidth = () => {
      const style = getComputedStyle(line);
      return (
        line.getBoundingClientRect().width -
        Number.parseFloat(style.paddingInlineStart) -
        Number.parseFloat(style.paddingInlineEnd) -
        Number.parseFloat(style.borderInlineStartWidth) -
        Number.parseFloat(style.borderInlineEndWidth)
      );
    };
    const start = linesOfElement(pill)[0];
    const box = firstRun.getBoundingClientRect();
    if (start === undefined || firstRun.dataset.flows !== undefined) {
      throw new Error('The pill is not drawn on one line');
    }
    const needed =
      Number.parseFloat(getComputedStyle(pill).marginInlineStart) +
      (box.left - start.left) +
      box.width;
    column.style.width = `${TOUCHING_TEXT_WIDTH - contentWidth() + needed + 0.5}px`;
    await twoFrames();
    if (Math.abs(contentWidth() - needed - 0.5) > 0.01) {
      throw new Error('The column is not set up as the story needs it');
    }

    await waitFor(() =>
      expect(
        onOneLine(linesOfElement(pill)[0], characterRect(opening, 0)),
      ).toBe(true),
    );
    // The words that start the pill wrap at their space.
    await expect(linesOfElement(pill).length).toBeGreaterThan(1);
    column.style.width = `${TOUCHING_TEXT_WIDTH}px`;
  },
};

/** The data of the story's value with slots: a word, and a colour. */
type Shade = Readonly<{ word: string; colour?: string }>;

const shadeOf = (data: unknown): Shade => {
  if (!isRecord(data)) return { word: '' };
  const word = typeof data.word === 'string' ? data.word : '';
  return typeof data.colour === 'string'
    ? { word, colour: data.colour }
    : { word };
};

const COLOURS = ['red', 'green', 'blue'] as const;

/**
 * A value with slots, as a function's pill draws its parameters: a word
 * typed into the pill, and a colour chosen from a menu at the slot. Left
 * without a word, a value just put in is taken back.
 */
function ValueWithSlots() {
  const [value, setValue] = useState<JSONContent | undefined>({
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Shade ' },
          {
            type: 'inlineValue',
            attrs: { id: 'shade', data: { word: 'sky', colour: 'blue' } },
          },
        ],
      },
    ],
  });
  const [menu, setMenu] = useState<InlineValueMenuRequest | null>(null);
  const slots: RichTextInlineValueSlots = {
    frame: () => [
      'span',
      {
        class:
          'inline-flex items-baseline rounded-full border border-current/30 px-2',
      },
      0,
    ],
    parts: () => ['Shade (', { slot: 'word' }, ', ', { slot: 'colour' }, ')'],
    slots: (_id, data) => {
      const { word, colour } = shadeOf(data);
      return [
        {
          key: 'word',
          label: 'Word, Shade',
          entry: { kind: 'text', value: word, placeholder: 'word' },
          menu: false,
          ...(word === '' && { problem: 'Enter a word.' }),
        },
        {
          key: 'colour',
          label:
            colour === undefined
              ? 'Colour, Shade. Press Enter or Alt+Down Arrow to choose it.'
              : `Colour, Shade: ${colour}. Press Enter or Alt+Down Arrow to change it, or Delete to clear it.`,
          entry: {
            kind: 'chip',
            display: colour === undefined ? null : ['span', {}, colour],
            placeholder: 'colour',
          },
          menu: true,
          menuLabel: 'Choose a colour for Shade',
        },
      ];
    },
    typed: (_id, data, key, typed) =>
      key === 'word' ? { ...shadeOf(data), word: typed } : data,
    cleared: (_id, data, key) =>
      key === 'colour' ? { word: shadeOf(data).word } : data,
    openMenu: setMenu,
    leaving: (_id, data) =>
      shadeOf(data).word === ''
        ? { outcome: 'takeBack', announcement: 'Shade was removed.' }
        : { outcome: 'keep' },
    description: 'Press Enter to edit its parameters.',
  };
  return (
    <div className="flex w-[32rem] flex-col">
      <RichTextEditorField
        id="slots"
        name="slots"
        aria-label="Text with a value with slots"
        singleLine
        changeMode="input"
        inlineValues={inlineValuesFor({ shade: 'Shade' }, { slots })}
        value={value}
        onChange={setValue}
      />
      {menu !== null && (
        <Popover
          open
          onOpenChange={(next) => {
            if (next) return;
            setMenu(null);
            menu.dismiss();
          }}
        >
          <PopoverContent
            anchor={menu.anchor}
            side="bottom"
            align="start"
            spacing="xs"
            aria-label="Choose a colour"
            finalFocus={false}
          >
            <div role="listbox" aria-label="Colours">
              {COLOURS.map((colour) => (
                <div
                  key={colour}
                  role="option"
                  aria-selected={false}
                  tabIndex={0}
                  className="cursor-pointer px-3 py-1"
                  onClick={() => {
                    setMenu(null);
                    menu.choose({ ...shadeOf(menu.data), colour });
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    setMenu(null);
                    menu.choose({ ...shadeOf(menu.data), colour });
                  }}
                >
                  {colour}
                </div>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}
      <pre data-testid="slots value" className="mt-4 text-xs">
        {JSON.stringify(value)}
      </pre>
    </div>
  );
}

/**
 * A value whose parameters are slots inside its pill: Tab moves between
 * them, Alt+Down Arrow opens a chip's menu, and Undo undoes what was typed
 * in a slot with the rest of the text.
 */
export const InlineValueWithSlots: StoryObj<typeof ValueWithSlots> = {
  render: () => <ValueWithSlots />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const word = await canvas.findByRole('textbox', { name: 'Word, Shade' });
    await userEvent.click(word);
    await userEvent.keyboard('{End}er');
    await waitFor(() =>
      expect(canvas.getByTestId('slots value')).toHaveTextContent(
        '"word":"skyer"',
      ),
    );
    await userEvent.keyboard(withMod('z'));
    await waitFor(() =>
      expect(canvas.getByTestId('slots value')).toHaveTextContent(
        '"word":"sky"',
      ),
    );
    await expect(word).toHaveFocus();

    await userEvent.keyboard('{Tab}');
    const colour = canvas.getByRole('button', { name: /^Colour, Shade: blue/ });
    await expect(colour).toHaveFocus();
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    await userEvent.click(await body.findByRole('option', { name: 'red' }));
    await waitFor(() =>
      expect(canvas.getByTestId('slots value')).toHaveTextContent(
        '"colour":"red"',
      ),
    );
  },
};

// Drawn as `inlineValuesFor` draws a value without slots, as a function's
// pill is: a line of its own (`leading-none`) in a smaller font, so that a
// slot taller than that line would make the pill taller than a value without
// slots.
const PILL_CLASSES =
  'inline-flex items-baseline rounded-full border border-current/30 px-2 text-[0.9em] leading-none';

const sizedShade = (word: string, colour?: string): JSONContent => ({
  type: 'inlineValue',
  attrs: {
    id: 'shade',
    data: colour === undefined ? { word } : { word, colour },
  },
});

/**
 * Lines that hold a value with slots, a value without them, and no value, at
 * the editor's size and in a one-line field.
 */
function ValuesWithSlotsInLines({ singleLine }: { singleLine: boolean }) {
  const line = (...content: JSONContent[]): JSONContent => ({
    type: 'paragraph',
    content,
  });
  const lines = [
    line({ type: 'text', text: 'Typed ' }, sizedShade('sky')),
    line({ type: 'text', text: 'Chosen ' }, sizedShade('sky', 'blue')),
    line(
      { type: 'text', text: 'Plain ' },
      { type: 'inlineValue', attrs: { id: 'name' } },
    ),
    line({ type: 'text', text: 'No value' }),
  ];
  const slots: RichTextInlineValueSlots = {
    frame: (id) =>
      id === 'shade' ? ['span', { class: PILL_CLASSES }, 0] : undefined,
    parts: () => ['Shade (', { slot: 'word' }, ', ', { slot: 'colour' }, ')'],
    slots: (_id, data) => {
      const { word, colour } = shadeOf(data);
      return [
        {
          key: 'word',
          label: 'Word, Shade',
          entry: { kind: 'text', value: word, placeholder: 'word' },
          menu: true,
          menuLabel: 'Choose a value for Word, Shade',
        },
        {
          key: 'colour',
          label: 'Colour, Shade',
          entry: {
            kind: 'chip',
            display: colour === undefined ? null : ['span', {}, colour],
            placeholder: 'colour',
          },
          menu: true,
          menuLabel: 'Choose a colour for Shade',
        },
      ];
    },
    typed: (_id, data, key, typed) =>
      key === 'word' ? { ...shadeOf(data), word: typed } : data,
    cleared: (_id, data) => ({ word: shadeOf(data).word }),
    openMenu: () => undefined,
    leaving: () => ({ outcome: 'keep' }),
    description: 'Press Enter to edit its parameters.',
  };
  return (
    <div className="flex w-[32rem] flex-col gap-4">
      {(singleLine ? lines : [undefined]).map((each, index) => (
        <div key={index} data-sized-editor="">
          <RichTextEditorField
            id={`sized-${index}`}
            name={`sized-${index}`}
            aria-label={`Lines ${index}`}
            singleLine={singleLine}
            changeMode="input"
            inlineValues={inlineValuesFor(
              { shade: 'Shade', name: 'name' },
              { slots },
            )}
            value={{
              type: 'doc',
              content: each === undefined ? lines : [each],
            }}
            onChange={() => undefined}
          />
        </div>
      ))}
    </div>
  );
}

/** The baseline of the line `element` is in, read where it is drawn. */
const baselineIn = (element: Element) => {
  const marker = document.createElement('span');
  marker.style.cssText = 'display:inline-block;width:0;height:0';
  element.prepend(marker);
  const at = marker.getBoundingClientRect().bottom;
  marker.remove();
  return at;
};

/** What each line is drawn as, read in one go before anything redraws it. */
const measureLines = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<HTMLElement>('.ProseMirror p')).map(
    (paragraph) => {
      const value = paragraph.querySelector('[data-inline-value] > span');
      const chip = value?.querySelector(
        '[data-inline-slot-control][role="button"] > span',
      );
      // Read before a marker is put in: ProseMirror draws the line again
      // once it sees one.
      const height = paragraph.getBoundingClientRect().height;
      const box = value?.getBoundingClientRect();
      const line = baselineIn(paragraph);
      return {
        height,
        value:
          box === undefined
            ? undefined
            : { height: box.height, top: box.top - line },
        chip:
          chip === null || chip === undefined
            ? undefined
            : baselineIn(chip) - line,
      };
    },
  );

const assertLinesKeepTheirHeight = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await waitFor(() =>
    expect(
      canvas.getAllByRole('textbox', { name: 'Word, Shade' }),
    ).toHaveLength(2),
  );
  const [typed, chosen, plain, none] = measureLines(canvasElement);
  if (!typed || !chosen || !plain?.value || !none) {
    throw new Error('The four lines are not drawn.');
  }
  for (const slotted of [typed, chosen]) {
    // The line is as tall as a line without a value, and the value is as
    // tall as a value without slots, as high above the baseline.
    await expect(slotted.height).toBeCloseTo(none.height, 1);
    await expect(slotted.value?.height).toBeCloseTo(plain.value.height, 1);
    await expect(slotted.value?.top).toBeCloseTo(plain.value.top, 1);
  }
  // A chosen value rests on the baseline of the words around it.
  await expect(chosen.chip).toBeCloseTo(0, 0);
};

/**
 * A value with slots keeps the height of the line and the baseline of the
 * words around it, whatever its slots contain (an input, a chip, a menu
 * button), as a value without slots does.
 */
export const InlineValueWithSlotsKeepsTheLine: StoryObj<
  typeof ValuesWithSlotsInLines
> = {
  render: () => <ValuesWithSlotsInLines singleLine={false} />,
  play: async ({ canvasElement }) => {
    await assertLinesKeepTheirHeight(canvasElement);
  },
};

/** The same, in one-line fields, such as a field's question. */
export const InlineValueWithSlotsKeepsTheLineInOneLineFields: StoryObj<
  typeof ValuesWithSlotsInLines
> = {
  render: () => <ValuesWithSlotsInLines singleLine />,
  play: async ({ canvasElement }) => {
    await assertLinesKeepTheirHeight(canvasElement);
  },
};

/** What a page editor adds to the Insert menu. */
const pageTools: RichTextInsertTools = {
  ...valueMenu,
  items: (insert) => [...valueMenu.items(insert), ...logicTool.items(insert)],
};

/** The same, while the text lacks a value that it must show. */
const pageToolsMissingAValue: RichTextInsertTools = {
  ...pageTools,
  items: (insert) =>
    pageTools
      .items(insert)
      .map((item) =>
        item.key === 'value' ? { ...item, missing: MISSING_VALUE } : item,
      ),
};

const MISSING_VALUE = 'This text must show the participant’s name.';

function EditorWithInsertMenu({
  insertTools = pageTools,
}: {
  insertTools?: RichTextInsertTools;
}) {
  return (
    <PageContentField
      id="insert-menu"
      name="insert-menu"
      toolbarOptions={{ links: true, thematicBreak: true }}
      inlineValues={offeredValues}
      versions={OPENS_NOTHING}
      assetBlocks={storyAssetBlocks}
      insertTools={insertTools}
      initial={{ type: 'doc', content: [{ type: 'paragraph' }] }}
    />
  );
}

/**
 * The toolbar's Insert menu lists everything that can be added to the text, in
 * groups that a line separates: what the text says, then media, then symbols.
 * Each item says what it does and gives an example of its use.
 */
export const InsertMenu: Story = {
  render: () => <EditorWithInsertMenu />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Insert' }),
    );
    const menu = within(await body.findByRole('menu'));
    const items = menu.getAllByRole('menuitem');
    const names = [
      /^Value/,
      /^Conditional text/,
      /^Image/,
      /^Audio/,
      /^Video/,
      /^Horizontal line/,
      /^Emoji/,
    ];
    await expect(items).toHaveLength(names.length);
    for (const [index, name] of names.entries()) {
      await expect(items[index]).toHaveTextContent(name);
    }
    await expect(menu.getAllByRole('separator')).toHaveLength(2);
  },
};

/**
 * Typing `/` at the start of a line or after a space opens the same menu at
 * the caret. The keyboard stays in the text: what is typed next narrows the
 * list, and Enter adds the item in place of what was typed.
 */
export const InsertMenuFromSlash: Story = {
  render: () => <EditorWithInsertMenu />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await userEvent.click(editor);
    await userEvent.keyboard('/hor');
    const list = await body.findByRole('listbox', { name: 'Insert' });
    await waitFor(() =>
      expect(within(list).getAllByRole('option')).toHaveLength(1),
    );
    await userEvent.keyboard('{Enter}');
    await within(editor).findByRole('separator');
    await expect(editor).not.toHaveTextContent('/hor');
  },
};

/**
 * An item of the consumer's can open a list of its own. It opens under the
 * Insert button, and what is chosen goes in where the caret was.
 */
export const InsertMenuOpensAList: Story = {
  render: () => <EditorWithInsertMenu />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await userEvent.click(editor);
    await chooseInsertItem(canvasElement, /^Value/);
    await body.findByRole('dialog', { name: INSERT_LABEL });
    await searchHasFocus(body);
    await userEvent.keyboard('age{Enter}');
    await waitFor(() =>
      expect(editor.querySelector('[data-inline-value="age"]')).not.toBeNull(),
    );
    await waitFor(() => expect(editor).toHaveFocus());
  },
};

/**
 * While the text lacks something that an item adds (`missing`), the Insert
 * button and the item each have a dot, and the item says what is missing.
 */
export const InsertMenuMissingAValue: Story = {
  render: () => <EditorWithInsertMenu insertTools={pageToolsMissingAValue} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const button = await canvas.findByRole('button', { name: 'Insert' });
    await expect(button).toHaveAccessibleDescription(MISSING_VALUE);
    await userEvent.click(button);
    const menu = within(await body.findByRole('menu'));
    await expect(
      menu.getByRole('menuitem', { name: /^Value/ }),
    ).toHaveTextContent(MISSING_VALUE);
  },
};

/**
 * Where the editor is too narrow for its full row of controls, the toolbar
 * stays one row, and its More menu has the rest.
 */
export const NarrowToolbar: Story = {
  render: () => (
    <div className="w-[22rem]">
      <RichTextEditorField
        id="narrow-toolbar"
        name="narrow-toolbar"
        aria-label="Page content"
        toolbarOptions={{ links: true, thematicBreak: true }}
        inlineValues={offeredValues}
        insertTools={attributeTool}
        value={simpleContent}
        onChange={action('onChange')}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole('button', { name: 'More' }));
    const menu = within(await body.findByRole('menu'));
    await expect(
      menu.getByRole('menuitemcheckbox', { name: /^Italic/ }),
    ).toBeInTheDocument();
    await expect(
      menu.getByRole('menuitem', { name: 'Add link' }),
    ).toBeInTheDocument();
  },
};

/**
 * Italic chosen from the More menu leaves the keyboard in the text, so that
 * what is typed next replaces what is selected.
 */
export const NarrowToolbarItalicKeepsTyping: Story = {
  ...NarrowToolbar,
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await userEvent.click(editor);
    await userEvent.keyboard(withMod('a'));
    await userEvent.click(await canvas.findByRole('button', { name: 'More' }));
    const menu = within(await body.findByRole('menu'));
    await userEvent.click(
      menu.getByRole('menuitemcheckbox', { name: /^Italic/ }),
    );
    await waitFor(() =>
      expect(body.queryByRole('menu')).not.toBeInTheDocument(),
    );
    await expect(editor.querySelector('em')).toHaveTextContent(
      'This is simple content.',
    );
    await waitFor(() => expect(editor).toHaveFocus());
    await userEvent.keyboard('new words');
    await expect(editor).toHaveTextContent(/^new words$/);
  },
};
