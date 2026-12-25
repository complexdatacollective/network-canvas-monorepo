import type { Meta, StoryObj } from '@storybook/react-vite';
import type { JSONContent } from '@tiptap/react';
import {
  Braces,
  Image as ImageIcon,
  Split,
  TextCursorInput,
} from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { Button } from '../../Button';
import { Popover, PopoverContent } from '../../Popover';
import {
  blockChromeProblems,
  CHROME_BLOCK_SELECTOR,
  handleOfPointedSection,
  settledAt,
  tabOfPointedBlock,
} from '../../storybook-support/blockChrome';
import {
  pressAndHold,
  restoreAnimationsAfterwards,
  withAnimations,
} from '../../storybook-support/withAnimations';
import { inlineValuesFor } from '../../testing/inlineValues';
import { withMod } from '../../testing/modKey';
import Paragraph from '../../typography/Paragraph';
import { cx } from '../../utils/cva';
import type { RichTextInsertItem } from './richText/insertTools';
import RichTextEditorField, {
  assetBlockFileProps,
  blockBoxProps,
  BlockDeleteButton,
  BlockSettingsButton,
  BlockShelf,
  BlockShelfRoot,
  BlockTab,
  ConditionalSectionSettingsRow,
  type RichTextAssetBlockViewProps,
  type RichTextFieldBlocks,
  type RichTextFieldBlockViewProps,
  type RichTextInsertState,
  type RichTextInsertTools,
  type RichTextConditionalSections,
  type RichTextConditionalSectionViewProps,
  type RichTextLogicBranchLabelProps,
  type RichTextLogicBranchSettingsProps,
} from './RichTextEditor';

/**
 * The blocks a form's text holds (fields, conditional sections), the values among its
 * words, and the toolbar's insert tools. Everything drawn inside a block is
 * the consumer's: these stories draw plain stand-ins for what Architect
 * draws.
 */
const meta: Meta<typeof RichTextEditorField> = {
  title: 'Systems/Form/Fields/RichTextEditor/Sections',
  component: RichTextEditorField,
  parameters: { layout: 'centered' },
};

export default meta;
type Story = StoryObj<typeof meta>;

const LABELS = {
  first_name: 'first_name',
  employment_status: 'employment_status',
  employer: 'employer',
  today: 'Today’s date',
  name: 'name',
};

const values = inlineValuesFor(LABELS);

const pillClasses =
  'inline-flex items-center rounded-full border-2 border-current/30 px-3 text-sm leading-6 select-none';

/**
 * A stand-in for Architect's field view: the label and hint, and the
 * control; its tab on the top edge of its box, with its attribute and the
 * settings and delete buttons; and its settings in a shelf under the control.
 */
function StoryFieldView({
  attributes,
  content,
  remove,
  selectKeepingFocus,
}: RichTextFieldBlockViewProps) {
  const indeterminate = attributes.variable === '';
  const [open, setOpen] = useState(false);
  return (
    <BlockShelfRoot
      open={open}
      onOpenChange={(next) => {
        if (next) selectKeepingFocus();
        setOpen(next);
      }}
    >
      <div
        className="flex flex-col gap-4"
        data-field-required={indeterminate ? undefined : ''}
        // A field whose attribute is called "broken" has a problem, as a form
        // editor says of one (its ring turns to the invalid colour).
        data-field-invalid={attributes.variable === 'broken' || undefined}
      >
        <BlockTab place="top-edge">
          <span
            data-testid="field-attribute"
            className={cx(
              pillClasses,
              'min-w-0 truncate py-0',
              indeterminate && 'border-dashed italic',
            )}
          >
            {indeterminate ? 'Choose an attribute' : attributes.variable}
          </span>
          <BlockSettingsButton name="Field settings" />
          <BlockDeleteButton name="Delete field" onClick={() => remove()} />
        </BlockTab>
        <div className="min-w-0">{content}</div>
        <div
          contentEditable={false}
          aria-hidden
          className={cx(
            'h-12 rounded-full border-2 border-current/15',
            indeterminate && 'border-transparent bg-current/10',
          )}
        />
      </div>
      <BlockShelf
        name="Field settings"
        className="rounded-sm"
        margins={{ top: '0.5rem' }}
      >
        <label className="flex flex-col gap-1 text-sm">
          Attribute name
          <input
            className="text-own-direction rounded-sm border-2 border-current/20 px-2 py-1"
            defaultValue={attributes.variable}
          />
        </label>
      </BlockShelf>
    </BlockShelfRoot>
  );
}

type StoryLogicMeta = Readonly<{ option: string }>;
type StoryBranchMeta = Readonly<{ label: string }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const textAt = (value: unknown, key: string): string =>
  isRecord(value) && typeof value[key] === 'string' ? value[key] : '';

/**
 * A stand-in for Architect's conditional section, which shows its settings in
 * place while it is being worked in: what its cases depend on above them, and
 * under them the button that deletes it.
 */
function StoryLogicView({
  meta: logicMeta,
  content,
  open,
  remove,
}: RichTextConditionalSectionViewProps) {
  return (
    <>
      {open && (
        <ConditionalSectionSettingsRow
          place="start"
          name="Conditional section settings"
        >
          <label className="flex items-center gap-2 text-sm">
            Cases depend on
            <select
              className="min-w-0 flex-1 rounded-sm border-2 border-current/20 px-2 py-1"
              defaultValue={textAt(logicMeta, 'option')}
            >
              <option>If … else</option>
              <option>Different content for each answer</option>
            </select>
          </label>
        </ConditionalSectionSettingsRow>
      )}
      {content}
      {open && (
        <ConditionalSectionSettingsRow
          place="end"
          name="Conditional section actions"
        >
          <button type="button" onClick={() => remove()}>
            Delete conditional section
          </button>
        </ConditionalSectionSettingsRow>
      )}
    </>
  );
}

/** A stand-in for the settings of a case: a button that opens its rules. */
function StoryBranchSettings({ branch }: RichTextLogicBranchSettingsProps) {
  return (
    <ConditionalSectionSettingsRow place="branch" name="Case settings">
      <button type="button" className="min-h-10 text-sm font-bold">
        {textAt(branch.meta, 'label') || branch.key}
      </button>
    </ConditionalSectionSettingsRow>
  );
}

function StoryBranchLabel({ branch }: RichTextLogicBranchLabelProps) {
  return (
    <span className="bg-info/10 text-info inline-block rounded-sm px-3.5 py-1 text-sm font-bold">
      {textAt(branch.meta, 'label') || branch.key}
    </span>
  );
}

/**
 * A stand-in for Architect's file block. A file whose id starts with
 * "audio" is drawn as a short player across the line, with no shape of its
 * own; the file "gone" is
 * one the page cannot show, which has only its delete button; any other is
 * a picture, with the corner that resizes it.
 */
function StoryAssetView({
  attributes,
  remove,
  selectKeepingFocus,
  resizeHandle,
}: RichTextAssetBlockViewProps) {
  const [open, setOpen] = useState(false);
  if (attributes.assetId === 'gone') {
    return (
      <div className="relative">
        <BlockTab>
          <BlockDeleteButton name="Delete block" onClick={() => remove()} />
        </BlockTab>
        <div
          className="flex h-16 items-center justify-center rounded-sm border-2 border-dashed border-current/30 text-sm"
          {...assetBlockFileProps}
          {...blockBoxProps(true)}
        >
          This file cannot be shown.
        </div>
      </div>
    );
  }
  const audio = attributes.assetId.startsWith('audio');
  const tall = attributes.assetId === 'tall';
  return (
    <BlockShelfRoot
      open={open}
      onOpenChange={(next) => {
        if (next) selectKeepingFocus();
        setOpen(next);
      }}
      className="relative"
    >
      <BlockTab>
        <BlockSettingsButton name="Image settings" />
        <BlockDeleteButton name="Delete image" onClick={() => remove()} />
      </BlockTab>
      <div
        className={cx(
          'relative mx-auto flex items-center justify-center rounded-sm bg-current/10',
          audio ? 'h-12 w-full' : tall ? 'h-[900px] w-96' : 'h-40 w-96',
        )}
        {...assetBlockFileProps}
        // A player has no shape of its own, as in Architect.
        {...blockBoxProps(!audio)}
      >
        <ImageIcon aria-hidden className="size-10 opacity-50" />
        <span className="sr-only">{attributes.assetId}</span>
        {!audio && resizeHandle}
      </div>
      <BlockShelf
        name="Image settings"
        className="rounded-sm"
        margins={{ top: '0.5rem' }}
      >
        <label className="mb-3 flex flex-col gap-1 text-sm">
          Description
          <input
            className="text-own-direction rounded-sm border-2 border-current/20 px-2 py-1"
            defaultValue={attributes.description}
          />
        </label>
      </BlockShelf>
    </BlockShelfRoot>
  );
}

const ifElse = (option = 'If … else') => ({
  meta: { option } satisfies StoryLogicMeta,
  branches: [
    {
      key: 'if',
      meta: {
        label: 'If: employment_status includes Employed or Self-employed',
      } satisfies StoryBranchMeta,
    },
    {
      key: 'otherwise',
      meta: { label: 'Otherwise' } satisfies StoryBranchMeta,
    },
  ],
});

let createdFields = 0;

/** A form editor's list of attributes, which the Attribute item opens. */
function StoryAttributeList({
  insert,
}: Readonly<{ insert: RichTextInsertState }>) {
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
        aria-label="Insert an attribute"
        spacing="xs"
        finalFocus={commands.returnFocus}
      >
        <div className="flex flex-col">
          {Object.entries(LABELS).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="rounded-sm px-2 py-1 text-start hover:bg-current/10"
              onClick={() => commands.insertInlineValue(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const attributeList = (insert: RichTextInsertState) => (
  <StoryAttributeList insert={insert} />
);

/**
 * What a form editor adds to the Insert menu: Attribute, Form field and
 * Conditional section.
 */
const insertToolsFor = (withField: boolean): RichTextInsertTools => ({
  list: attributeList,
  items: ({
    commands,
    canInsertInline,
    canInsertFieldBlocks,
    canInsertConditionalSections,
    openList,
  }) => {
    const items: RichTextInsertItem[] = [
      {
        key: 'attribute',
        group: 'content',
        place: 'sentence',
        icon: <Braces aria-hidden />,
        label: 'Attribute',
        description: 'Show the value of an attribute, such as a person’s name.',
        typed: '{',
        disabled: !canInsertInline,
        onSelect: openList,
      },
    ];
    if (withField) {
      items.push({
        key: 'field',
        group: 'content',
        place: 'ownLine',
        icon: <TextCursorInput aria-hidden />,
        label: 'Form field',
        description: 'Assign a value to an attribute via a form field.',
        shortcut: 'Mod-Shift-f',
        disabled: !canInsertFieldBlocks,
        onSelect: () => {
          createdFields += 1;
          commands.insertFieldBlock({
            fieldId: `story-field-${createdFields}`,
            variable: '',
          });
        },
      });
    }
    items.push({
      key: 'conditionalSection',
      group: 'content',
      place: 'ownLine',
      icon: <Split aria-hidden />,
      label: 'Conditional section',
      description:
        'Show or hide content, such as a question that only some participants answer.',
      disabled: !canInsertConditionalSections,
      onSelect: () => {
        const logic = ifElse();
        commands.insertConditionalSection(logic.meta, logic.branches);
      },
    });
    return items;
  },
});

const fieldBlock = (
  fieldId: string,
  variable: string,
  label: string,
  hint = '',
): JSONContent => ({
  type: 'fieldBlock',
  attrs: {
    fieldId,
    variable,
    showValidationHints: false,
    inline: false,
    component: '',
  },
  content: [
    { type: 'fieldLabel', content: [{ type: 'text', text: label }] },
    hint === ''
      ? { type: 'fieldHint' }
      : { type: 'fieldHint', content: [{ type: 'text', text: hint }] },
  ],
});

const words = (text: string): JSONContent => ({ type: 'text', text });
const paragraph = (...content: JSONContent[]): JSONContent =>
  content.length === 0 ? { type: 'paragraph' } : { type: 'paragraph', content };

/** The approved mockup's form: text, values, fields, a conditional section, a file. */
const aboutYou: JSONContent = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 1 }, content: [words('About you')] },
    paragraph(
      words('Please answer the questions below about your situation on '),
      { type: 'inlineValue', attrs: { id: 'today' } },
      words('.'),
    ),
    fieldBlock(
      'f1',
      'first_name',
      'What is your first name?',
      'We use your first name only during this interview.',
    ),
    fieldBlock(
      'f2',
      'employment_status',
      'What is your employment status?',
      'Choose every option that applies to you.',
    ),
    {
      type: 'conditionalSection',
      attrs: { meta: ifElse().meta },
      content: [
        {
          type: 'logicBranch',
          attrs: ifElse().branches[0],
          content: [
            {
              type: 'heading',
              attrs: { level: 2 },
              content: [words('Your work')],
            },
            fieldBlock(
              'f3',
              'employer',
              'Who is your employer?',
              'If you are self-employed, enter the name of your business.',
            ),
          ],
        },
        {
          type: 'logicBranch',
          attrs: ifElse().branches[1],
          content: [paragraph()],
        },
      ],
    },
    {
      type: 'assetBlock',
      attrs: {
        assetId: 'network',
        description: '',
        size: null,
        autoplay: true,
        loop: true,
      },
    },
  ],
};

const storyFieldBlocks = (
  onInsert: RichTextFieldBlocks['onInsert'] = () => undefined,
): RichTextFieldBlocks => ({
  View: StoryFieldView,
  createId: () => {
    createdFields += 1;
    return `story-field-${createdFields}`;
  },
  onInsert,
  labelPlaceholder: 'Type the question',
  hintPlaceholder: 'Add a hint (optional)',
});

const storyConditionalSections: RichTextConditionalSections = {
  View: StoryLogicView,
  BranchLabel: StoryBranchLabel,
  BranchSettings: StoryBranchSettings,
  emptyBranchText: 'Nothing is shown',
};

/** A form editor as wide as Architect's, showing the document it holds. */
function FormEditor({
  initial,
  label = 'Form',
  withFields = true,
  width = 'w-[56rem]',
  ...props
}: Omit<
  ComponentProps<typeof RichTextEditorField>,
  'value' | 'onChange' | 'id' | 'name'
> & {
  initial: JSONContent;
  label?: string;
  withFields?: boolean;
  /** How wide the editor is drawn, as a class. */
  width?: string;
}) {
  const [value, setValue] = useState<JSONContent | undefined>(initial);
  const [inserted, setInserted] = useState<string | null>(null);
  return (
    <div className={cx('flex flex-col gap-4', width)}>
      <RichTextEditorField
        id={label}
        name={label}
        aria-label={label}
        changeMode="input"
        toolbarOptions={{ links: true, thematicBreak: true }}
        inlineValues={values}
        {...(withFields && {
          fieldBlocks: storyFieldBlocks((event) => setInserted(event.fieldId)),
        })}
        conditionalSections={storyConditionalSections}
        assetBlocks={{
          pick: (kind) => Promise.resolve(`${kind}-1`),
          View: StoryAssetView,
        }}
        insertTools={insertToolsFor(withFields)}
        value={value}
        onChange={setValue}
        {...props}
      />
      <output data-testid="inserted" hidden>
        {inserted}
      </output>
      <pre data-testid={`${label} value`} hidden>
        {JSON.stringify(value)}
      </pre>
    </div>
  );
}

const documentIn = (canvasElement: HTMLElement, label = 'Form'): JSONContent =>
  JSON.parse(
    within(canvasElement).getByTestId(`${label} value`).textContent || 'null',
  ) as JSONContent;

/** The types of the document's own blocks, in order. */
const blockTypes = (document: JSONContent): (string | undefined)[] =>
  (document.content ?? []).map((node) => node.type);

/** Puts the caret at the start or end of `element`'s text. */
const caretIn = (element: Element, at: 'start' | 'end') => {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  range.collapse(at === 'start');
  const selection = element.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

/** Sends a key to the editor, as ProseMirror hears one. */
const press = (
  editor: HTMLElement,
  key: string,
  keyCode: number,
  modifiers: Readonly<{ shift?: boolean }> = {},
) => {
  const event = new KeyboardEvent('keydown', {
    key,
    shiftKey: modifiers.shift ?? false,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(event, 'keyCode', { value: keyCode });
  editor.dispatchEvent(event);
};

/**
 * A form as one document: its text, its fields (each a block whose question
 * and hint are typed in place) and a conditional section whose branch holds a field.
 * Enter moves from a field's question to its hint and on to a new line;
 * Escape selects the whole field; Mod-Shift-F puts in a new field at the
 * caret, indeterminate until its attribute is chosen.
 */
export const FieldBlocks: Story = {
  render: () => <FormEditor initial={aboutYou} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const label = () => {
      const found = editor.querySelector(
        '[data-field-id="f1"] [data-field-label]',
      );
      if (found === null) throw new Error('No label');
      return found;
    };
    await waitFor(() =>
      expect(label()).toHaveTextContent('What is your first name?'),
    );
    // A required field's question is marked, as the interview marks it.
    await expect(getComputedStyle(label(), '::after').content).toContain('*');

    await userEvent.click(label());
    caretIn(label(), 'end');
    press(editor, 'Enter', 13);
    await waitFor(() => {
      const selection = editor.ownerDocument.getSelection();
      const anchor = selection?.anchorNode;
      const element =
        anchor instanceof Element ? anchor : (anchor?.parentElement ?? null);
      expect(element?.closest('[data-field-hint]')).not.toBeNull();
    });

    // Escape selects the whole field.
    press(editor, 'Escape', 27);
    const frame = editor.querySelector('[data-field-id="f1"]');
    await waitFor(() => expect(frame).toHaveAttribute('data-selected'));

    // Mod-Shift-F puts in a new, indeterminate field after it.
    await userEvent.keyboard(withMod('{Shift>}f{/Shift}'));
    const inserted = await canvas.findByTestId('inserted');
    await waitFor(() => expect(inserted.textContent).not.toBe(''));
    const added = editor.querySelector(
      `[data-field-id="${inserted.textContent}"]`,
    );
    await expect(added).toHaveAttribute('data-indeterminate');
    await expect(added?.querySelector('[data-field-label]')).toHaveAttribute(
      'data-placeholder',
      'Type the question',
    );
    await expect(blockTypes(documentIn(canvasElement))).toEqual([
      'heading',
      'paragraph',
      'fieldBlock',
      'fieldBlock',
      'fieldBlock',
      'conditionalSection',
      'assetBlock',
    ]);
  },
};

/**
 * Content shown only in some cases: the cases of a conditional section can
 * contain any blocks, and a case with no content says so. “Conditional
 * section” in the Insert menu puts one in below the caret’s line, selected.
 */
export const ConditionalSections: Story = {
  render: () => (
    <FormEditor
      label="Page content"
      withFields={false}
      initial={{
        type: 'doc',
        content: [
          paragraph(words('Please tell us about your work or your studies.')),
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await userEvent.click(editor);
    caretIn(editor.querySelector('p') ?? editor, 'end');

    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Insert' }));
    const logicItem = await body.findByRole('menuitem', {
      name: /^Conditional section/,
    });
    await expect(
      body.queryByRole('menuitem', { name: /^Form field/ }),
    ).not.toBeInTheDocument();
    await userEvent.click(logicItem);

    const block = await waitFor(() => {
      const found = editor.querySelector('[data-conditional-section-view]');
      if (found === null) throw new Error('No conditional section');
      return found;
    });
    await waitFor(() => expect(block).toHaveAttribute('data-selected'));
    const branches = block.querySelectorAll('[data-logic-branch-view]');
    await expect(branches).toHaveLength(2);
    // An empty branch says that nothing is shown.
    const empty = branches[1]?.querySelector('p');
    if (!(empty instanceof HTMLElement)) throw new Error('No empty line');
    await expect(getComputedStyle(empty, '::before').content).toBe(
      '"Nothing is shown"',
    );
    await expect(blockTypes(documentIn(canvasElement, 'Page content'))).toEqual(
      ['paragraph', 'conditionalSection', 'paragraph'],
    );
  },
};

/** Opens the toolbar's Insert menu and picks the item whose name matches. */
const chooseInsertItem = async (canvasElement: HTMLElement, name: RegExp) => {
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: 'Insert' }),
  );
  await userEvent.click(
    await within(canvasElement.ownerDocument.body).findByRole('menuitem', {
      name,
    }),
  );
};

/**
 * With the caret in a field's question or hint, what goes on a line of its
 * own is added below the field, which stays as it was. A new field takes the
 * caret into its question.
 */
export const AddedBelowTheField: Story = {
  render: () => (
    <FormEditor
      initial={{
        type: 'doc',
        content: [
          fieldBlock('f1', 'name', 'What is your name?', 'As you say it'),
          paragraph(words('Thank you.')),
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    await userEvent.click(editor);
    const question = editor.querySelector('[data-field-label]');
    if (question === null) throw new Error('No question');
    caretIn(question, 'end');

    await chooseInsertItem(canvasElement, /^Form field/);
    await waitFor(() =>
      expect(blockTypes(documentIn(canvasElement, 'Form'))).toEqual([
        'fieldBlock',
        'fieldBlock',
        'paragraph',
      ]),
    );
    await expect(question).toHaveTextContent('What is your name?');

    // Typed at once, the words are the new field's question.
    await waitFor(() => expect(editor).toHaveFocus());
    await userEvent.keyboard('How old are you?');
    const questions = editor.querySelectorAll('[data-field-label]');
    await waitFor(() =>
      expect(questions[1]).toHaveTextContent('How old are you?'),
    );
  },
};

/**
 * Values among the words, drawn by the consumer. The Attribute item of the
 * Insert menu opens the list of them; so does typing `{`.
 */
export const InlineValues: Story = {
  render: () => (
    <FormEditor
      label="Page content"
      withFields={false}
      initial={{ type: 'doc', content: [paragraph(words('Thanks, '))] }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Page content' });
    await userEvent.click(editor);
    caretIn(editor.querySelector('p') ?? editor, 'end');

    await chooseInsertItem(canvasElement, /^Attribute/);
    await userEvent.click(
      await body.findByRole('button', { name: LABELS.name }),
    );
    await waitFor(() =>
      expect(editor.querySelector('[data-inline-value="name"]')).not.toBeNull(),
    );
    await waitFor(() => expect(editor).toHaveFocus());

    // Typed, `{` asks for a value at the caret, and the value replaces it.
    await userEvent.keyboard('{{');
    await userEvent.click(
      await body.findByRole('button', { name: 'employer' }),
    );
    await waitFor(() =>
      expect(
        editor.querySelector('[data-inline-value="employer"]'),
      ).not.toBeNull(),
    );
    await expect(editor.textContent).not.toContain('{');
  },
};

/**
 * The toolbar's buttons sit next to each other, with a thin rule between
 * groups. The Insert menu comes after the formatting controls, and Undo and
 * Redo stand at the end of the row.
 */
export const ToolbarWithoutSpacers: Story = {
  // Wide enough for the full row of controls.
  render: () => <FormEditor initial={aboutYou} width="w-[72rem]" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('textbox', { name: 'Form' });
    const toolbar = canvas.getByRole('toolbar');
    const button = (name: string) =>
      within(toolbar).getByRole('button', { name });
    const box = (name: string) => button(name).getBoundingClientRect();

    // Neighbours in a group touch.
    for (const [before, after] of [
      ['Bold', 'Italic'],
      ['Italic', 'List'],
      ['List', 'Add link'],
      ['Undo', 'Redo'],
    ] as const) {
      await expect(
        Math.abs(box(after).left - box(before).right),
        `${before} ${after}`,
      ).toBeLessThan(0.5);
    }
    // Between groups there is a rule, and room for it.
    await expect(box('Insert').left - box('Add link').right).toBeGreaterThan(8);
    const follows = (before: string, after: string) =>
      Boolean(
        button(before).compareDocumentPosition(button(after)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    await expect(follows('Add link', 'Insert')).toBe(true);
    await expect(follows('Insert', 'Undo')).toBe(true);
    // The row is filled out between the Insert menu and the history.
    await expect(box('Undo').left - box('Insert').right).toBeGreaterThan(8);
  },
};

/**
 * Where the field is narrower than its toolbar, the toolbar does not wrap.
 * It draws a shorter row, whose More menu has the other controls, and draws
 * the full row again where there is room for it.
 */
export const ToolbarStaysOnOneLine: Story = {
  render: () => (
    <div data-testid="frame" className="w-[56rem]">
      <FormEditor initial={aboutYou} width="w-full" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole('textbox', { name: 'Form' });
    const frame = canvas.getByTestId('frame');
    const toolbar = canvas.getByRole('toolbar');
    const onOneLine = async () => {
      const bar = toolbar.getBoundingClientRect();
      const boxes = Array.from(toolbar.querySelectorAll('button'), (button) =>
        button.getBoundingClientRect(),
      );
      const [first] = boxes;
      if (first === undefined) throw new Error('No controls');
      for (const box of boxes) {
        await expect(Math.abs(box.top - first.top)).toBeLessThan(4);
        await expect(box.left).toBeGreaterThanOrEqual(bar.left - 0.5);
        await expect(box.right).toBeLessThanOrEqual(bar.right + 0.5);
      }
    };
    const more = () => within(toolbar).queryByRole('button', { name: 'More' });

    for (const width of [896, 640, 480, 352]) {
      frame.style.width = `${width}px`;
      await waitFor(onOneLine);
    }
    await waitFor(() => expect(more()).toBeInTheDocument());

    frame.style.width = '896px';
    await waitFor(() => expect(more()).not.toBeInTheDocument());
    await waitFor(onOneLine);
  },
};

/** The section `selector` finds in the editor. */
const sectionIn = (editor: HTMLElement, selector: string): HTMLElement => {
  const found = editor.querySelector(selector);
  if (!(found instanceof HTMLElement)) throw new Error(`No ${selector}`);
  return found;
};

/**
 * Moves the pointer to (`x`, `y`) of the window, as a mouse does, over
 * whatever is drawn there.
 */
const pointTo = (document: Document, x: number, y: number) => {
  const target = document.elementFromPoint(x, y) ?? document.body;
  target.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      clientX: x,
      clientY: y,
      pointerType: 'mouse',
    }),
  );
};

/**
 * Moves the pointer over `element`: its middle, or a little in from its top
 * (where a conditional section draws its heading rather than another block). The
 * element is scrolled into the window first, where the pointer can reach it.
 */
const pointAt = (element: Element, where: 'middle' | 'top' = 'middle') => {
  element.scrollIntoView({ block: 'nearest' });
  const box = element.getBoundingClientRect();
  pointTo(
    element.ownerDocument,
    box.left + box.width / 2,
    where === 'top' ? box.top + 8 : box.top + box.height / 2,
  );
};

/** The editor's drag handle, drawn beside the block under the pointer. */
const visibleHandle = (editor: Element): HTMLElement => {
  const handle = editor
    .closest('[data-block-frames-host]')
    ?.querySelector('[data-block-handle]');
  if (!(handle instanceof HTMLElement)) throw new Error('No drag handle');
  return handle;
};

/**
 * The handle of `section`, with the pointer over it (see `pointAt`): beside
 * it, level with it. Of the blocks under the pointer, only a conditional
 * section has a frame: its text says nothing of how far it goes.
 */
const handleOf = async (
  editor: Element,
  section: Element,
  where: 'middle' | 'top' = 'middle',
): Promise<HTMLElement> => {
  pointAt(section, where);
  return waitFor(() => {
    const handle = visibleHandle(editor);
    const grip = handle.getBoundingClientRect();
    const box = section.getBoundingClientRect();
    expect(grip.top).toBeGreaterThanOrEqual(box.top - grip.height / 2);
    expect(grip.bottom).toBeLessThanOrEqual(box.bottom + grip.height / 2);
    const framed =
      (editor
        .closest('[data-block-frames-host]')
        ?.querySelector('[data-block-frame="hovered"]') ?? null) !== null;
    expect(framed).toBe(section.matches('[data-conditional-section-view]'));
    return handle;
  });
};

/**
 * The points of `element` (its middle, and a pixel in from the middle of each
 * edge: the corners are rounded off) where the pointer reaches something
 * else, which covers or clips it there.
 */
const unreachedPointsOf = (element: HTMLElement): string[] => {
  const box = element.getBoundingClientRect();
  if (box.width < 24 || box.height < 24) return ['smaller than 24px'];
  const middleX = box.left + box.width / 2;
  const middleY = box.top + box.height / 2;
  const points = {
    middle: [middleX, middleY],
    left: [box.left + 1, middleY],
    right: [box.right - 1, middleY],
    top: [middleX, box.top + 1],
    bottom: [middleX, box.bottom - 1],
  } as const;
  return Object.entries(points).flatMap(([name, [x, y]]) => {
    const hit = element.ownerDocument.elementFromPoint(x, y);
    return hit !== null && element.contains(hit) ? [] : [name];
  });
};

/** Sends a pointer event at (`x`, `y`) of the window, as a mouse does. */
const pointer = (
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  on: EventTarget,
  x: number,
  y: number,
) =>
  on.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerup' ? 0 : 1,
    }),
  );

/**
 * Picks `section` up by its handle, from whatever the pointer reaches at the
 * handle's middle, and moves the pointer in steps to (`x`, `y`). Returns
 * what lets it go there.
 */
const pickUpByHandle = async (
  editor: Element,
  section: Element,
  to: Readonly<{ x: number; y: number }>,
  where: 'middle' | 'top' = 'middle',
) => {
  const from = (await handleOf(editor, section, where)).getBoundingClientRect();
  const x = from.left + from.width / 2;
  const y = from.top + from.height / 2;
  const grabbed = section.ownerDocument.elementFromPoint(x, y);
  if (grabbed === null) throw new Error('Nothing under the handle');
  const page = section.ownerDocument;
  pointer('pointerdown', grabbed, x, y);
  const steps = 12;
  for (let step = 1; step <= steps; step += 1) {
    pointer(
      'pointermove',
      page,
      x + ((to.x - x) * step) / steps,
      y + ((to.y - y) * step) / steps,
    );
  }
  return () => pointer('pointerup', page, to.x, to.y);
};

/**
 * Drags `section` by its handle and drops it just inside the top of
 * `target`'s text: before `target`.
 */
const dragByHandle = async (
  editor: Element,
  section: Element,
  target: Element,
  where: 'middle' | 'top' = 'middle',
) => {
  // The page may scroll as the handle is shown, so where the target is comes
  // after that.
  await handleOf(editor, section, where);
  const to = target.getBoundingClientRect();
  const drop = await pickUpByHandle(
    editor,
    section,
    { x: to.left + 2, y: to.top + 2 },
    where,
  );
  drop();
};

/**
 * A field or conditional section is moved by its handle, or with Mod-Shift-ArrowUp
 * and Mod-Shift-ArrowDown while it is selected (or while the caret is in a
 * field's question or hint): down past the text, into a conditional section's
 * branch, and out again.
 */
export const DragSectionBlock: Story = {
  // Not centred: the editor stays where it is as the drag changes its height.
  parameters: { layout: 'padded' },
  render: () => <FormEditor initial={aboutYou} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const label = editor.querySelector(
      '[data-field-id="f2"] [data-field-label]',
    );
    if (label === null) throw new Error('No label');
    // The handle shows while the field is under the pointer.
    await userEvent.hover(label);
    await userEvent.click(label);
    caretIn(label, 'end');
    press(editor, 'Escape', 27);

    // Down: into the conditional section's first branch, at its start.
    await userEvent.keyboard(withMod('{Shift>}{ArrowDown}{/Shift}'));
    await waitFor(() => {
      const branch = documentIn(canvasElement).content?.[3]?.content?.[0];
      expect(branch?.content?.[0]?.attrs?.fieldId).toBe('f2');
    });
    await expect(blockTypes(documentIn(canvasElement))).toEqual([
      'heading',
      'paragraph',
      'fieldBlock',
      'conditionalSection',
      'assetBlock',
    ]);

    // Up: out again, where it was.
    await userEvent.keyboard(withMod('{Shift>}{ArrowUp}{/Shift}'));
    await waitFor(() =>
      expect(documentIn(canvasElement).content?.[3]?.attrs?.fieldId).toBe('f2'),
    );

    // Every handle can be reached by the pointer, the whole of it: a
    // paragraph's, a field's, a conditional section's, and that of a field inside a
    // conditional section's branch.
    const para = sectionIn(editor, ':scope > p');
    const field = sectionIn(editor, '[data-field-id="f1"]');
    const block = sectionIn(editor, '[data-conditional-section-view]');
    const nested = sectionIn(editor, '[data-field-id="f3"]');
    for (const [name, section, where] of [
      ['paragraph', para, 'middle'],
      ['field', field, 'middle'],
      ['conditional section', block, 'top'],
      ['field in a branch', nested, 'middle'],
    ] as const) {
      const handle = await handleOf(editor, section, where);
      await expect(unreachedPointsOf(handle), name).toEqual([]);
    }

    // Dragged by its handle from where the pointer reaches it: the conditional
    // section to the top of the form, then the field in its branch out of it.
    const heading = () => {
      const found = editor.querySelector(':scope > h1');
      if (found === null) throw new Error('No heading');
      return found;
    };
    await dragByHandle(editor, block, heading(), 'top');
    await waitFor(() =>
      expect(blockTypes(documentIn(canvasElement))).toEqual([
        'conditionalSection',
        'heading',
        'paragraph',
        'fieldBlock',
        'fieldBlock',
        'assetBlock',
      ]),
    );
    await dragByHandle(
      editor,
      sectionIn(editor, '[data-field-id="f3"]'),
      heading(),
    );
    await waitFor(() => {
      const moved = documentIn(canvasElement);
      expect(blockTypes(moved)).toEqual([
        'conditionalSection',
        'fieldBlock',
        'heading',
        'paragraph',
        'fieldBlock',
        'fieldBlock',
        'assetBlock',
      ]);
      expect(moved.content?.[1]?.attrs?.fieldId).toBe('f3');
    });
  },
};

/** The box that a conditional section's branch is written in. */
const branchBoxOf = (branch: Element): HTMLElement => {
  const box = branch.querySelector('[data-logic-branch-content]');
  if (!(box instanceof HTMLElement)) throw new Error('No branch box');
  return box;
};

/** Sends a mouse event at the middle of the left part of `element`. */
const mouseAt = (
  type: 'mousedown' | 'mouseup',
  element: Element,
  inset = 20,
) => {
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: box.left + inset,
      clientY: box.top + box.height / 2,
      button: 0,
      buttons: type === 'mousedown' ? 1 : 0,
      view: window,
    }),
  );
};

/** Presses and lets go at the middle of the left part of `element`. */
const clickAt = (element: Element, inset = 20) => {
  mouseAt('mousedown', element, inset);
  mouseAt('mouseup', element, inset);
};

/**
 * At rest, what each case of a conditional section shows is under its label,
 * set in from the text around the section, and a case that shows nothing says
 * so beside its label. A case is not a block: the blocks in it have handles,
 * but the pointer over a case that shows nothing shows only the section's
 * handle, and its empty line has none. While the section is selected, a press
 * in the text of a case puts the caret there, so that the browser cannot pick
 * the section up from inside one of its cases.
 */
export const LogicBranchesAreNotBlocks: Story = {
  // Not centred: the editor stays where it is as the selection changes.
  parameters: { layout: 'padded' },
  render: () => <FormEditor initial={aboutYou} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    await editor.ownerDocument.fonts.ready;
    const block = sectionIn(editor, '[data-conditional-section-view]');
    const branches = Array.from(
      block.querySelectorAll('[data-logic-branch-view]'),
    );
    await expect(branches).toHaveLength(2);
    const [written, empty] = branches;
    if (written === undefined || empty === undefined) {
      throw new Error('No branches');
    }

    // Neither box nor frame at rest: a line down the start of what is shown.
    const labelOf = (branch: Element) => {
      const label = branch.querySelector(
        '[data-logic-caption] > span:last-child',
      );
      if (label === null) throw new Error('No label');
      return label.getBoundingClientRect();
    };
    for (const branch of branches) {
      await expect(getComputedStyle(branchBoxOf(branch)).borderTopWidth).toBe(
        '0px',
      );
    }
    const shown = branchBoxOf(written).getBoundingClientRect();
    await expect(Math.round(shown.left - labelOf(written).left)).toBe(0);
    await expect(labelOf(written).bottom).toBeLessThanOrEqual(shown.top);
    const nothing = branchBoxOf(empty).getBoundingClientRect();
    await expect(nothing.left).toBeGreaterThan(labelOf(empty).right);
    await expect(nothing.top).toBeLessThan(labelOf(empty).bottom);

    // A block in a branch has its own handle, inside the section.
    const nested = sectionIn(editor, '[data-field-id="f3"]');
    const nestedGrip = (await handleOf(editor, nested)).getBoundingClientRect();
    await expect(nestedGrip.left).toBeGreaterThan(
      block.getBoundingClientRect().left - 20,
    );

    // Over the branch that shows nothing: the section's own handle, clear of
    // its frame and level with its first label, and none for the branch.
    pointAt(branchBoxOf(empty));
    await waitFor(() => {
      const grip = visibleHandle(editor).getBoundingClientRect();
      // Read again: the pointer scrolled the branch into the window.
      const now = block.getBoundingClientRect();
      expect(Math.round(now.left - grip.left)).toBe(48);
      const label = labelOf(written);
      expect(
        Math.abs((grip.top + grip.bottom - label.top - label.bottom) / 2),
      ).toBeLessThan(2);
    });

    // Its empty line, selected, has no handle either.
    const host = editor.closest('[data-block-frames-host]');
    if (host === null) throw new Error('No frames host');
    const line = branchBoxOf(empty).querySelector('p');
    if (line === null) throw new Error('No empty line');
    host.dispatchEvent(new PointerEvent('pointerleave'));
    await userEvent.click(line);
    caretIn(line, 'start');
    press(editor, 'Escape', 27);
    await waitFor(() => expect(line).toHaveClass('ProseMirror-selectednode'));
    await waitFor(() =>
      expect(host.querySelector('[data-block-handle]')).toBeNull(),
    );

    // The section, at rest again, selected by a click on its first label.
    // Found afresh each time: the editor can draw it again as the selection
    // changes.
    const conditionalSection = () =>
      sectionIn(editor, '[data-conditional-section-view]');
    await userEvent.click(sectionIn(editor, ':scope > p'));
    await waitFor(() =>
      expect(
        conditionalSection().querySelector('[data-logic-settings]'),
      ).toBeNull(),
    );
    clickAt(
      sectionIn(conditionalSection(), '[data-conditional-section-heading]'),
      60,
    );
    await waitFor(() =>
      expect(conditionalSection()).toHaveAttribute('data-selected'),
    );

    // A press in a branch's text puts the caret there. ProseMirror makes
    // what a press would drag draggable; nothing is.
    const title = conditionalSection().querySelector('h2');
    if (title === null) throw new Error('No title');
    mouseAt('mousedown', title);
    await expect(title.draggable).toBe(false);
    await waitFor(() =>
      expect(conditionalSection(), 'pressed in the text').not.toHaveAttribute(
        'data-selected',
      ),
    );
    mouseAt('mouseup', title);
  },
};

/** One editor whose language can be switched, each language its own document. */
function LanguageSwitchingEditor() {
  const [language, setLanguage] = useState<'English' | 'Spanish'>('English');
  const [documents, setDocuments] = useState<
    Record<'English' | 'Spanish', JSONContent | undefined>
  >({ English: aboutYou, Spanish: { type: 'doc', content: [paragraph()] } });
  return (
    <div className="flex w-[56rem] flex-col gap-4">
      <div className="flex gap-2">
        {(['English', 'Spanish'] as const).map((each) => (
          <button
            key={each}
            type="button"
            aria-pressed={language === each}
            className="rounded-sm border px-3 py-1 aria-pressed:font-bold"
            onClick={() => setLanguage(each)}
          >
            {each}
          </button>
        ))}
      </div>
      <RichTextEditorField
        // Switching the language draws the editor afresh.
        key={language}
        id={`form-${language}`}
        name={`form-${language}`}
        aria-label={`Form in ${language}`}
        changeMode="input"
        inlineValues={values}
        fieldBlocks={storyFieldBlocks()}
        conditionalSections={storyConditionalSections}
        assetBlocks={{ View: StoryAssetView }}
        value={documents[language]}
        onChange={(next) =>
          setDocuments((current) => ({ ...current, [language]: next }))
        }
      />
      {(['English', 'Spanish'] as const).map((each) => (
        <pre key={each} data-testid={`${each} value`} hidden>
          {JSON.stringify(documents[each])}
        </pre>
      ))}
    </div>
  );
}

/**
 * Each language's form is its own document. Copying the whole English form
 * and pasting it into the empty Spanish one carries every block: text, values,
 * fields with their ids, the conditional section with its branches, and the file.
 */
export const CopyBetweenLanguages: Story = {
  render: () => <LanguageSwitchingEditor />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const english = await canvas.findByRole('textbox', {
      name: 'Form in English',
    });
    await userEvent.click(english);
    await userEvent.keyboard(withMod('a'));
    const clipboardData = new DataTransfer();
    english.dispatchEvent(
      new ClipboardEvent('copy', {
        bubbles: true,
        cancelable: true,
        clipboardData,
      }),
    );
    await expect(clipboardData.getData('text/html')).toContain(
      'data-field-block',
    );

    await userEvent.click(canvas.getByRole('button', { name: 'Spanish' }));
    const spanish = await canvas.findByRole('textbox', {
      name: 'Form in Spanish',
    });
    await userEvent.click(spanish);
    await userEvent.keyboard(withMod('a'));
    spanish.dispatchEvent(
      new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData,
      }),
    );

    await waitFor(() =>
      expect(documentIn(canvasElement, 'Spanish')).toEqual(
        documentIn(canvasElement, 'English'),
      ),
    );
    await expect(
      spanish.querySelectorAll('[data-field-block-view]'),
    ).toHaveLength(3);
  },
};

/**
 * A stand-in for Architect's field view whose settings stay open while the
 * field is selected, as Architect's do, drawn where the toolbar's emoji
 * popover opens (under the "Insert" button), so the two overlap. (A
 * link cannot go on a selected field, so its button is unavailable then.)
 */
function FieldWithSettingsView(props: RichTextFieldBlockViewProps) {
  const { selected, element } = props;
  // Looked for while selected: the toolbar is drawn by then.
  const menuButtons = selected
    ? (element()?.ownerDocument.querySelectorAll(
        '[role="toolbar"] [aria-haspopup="menu"]',
      ) ?? [])
    : [];
  const toolbarButton =
    Array.from(menuButtons).find((button) => button.textContent === 'Insert') ??
    null;
  return (
    <>
      <StoryFieldView {...props} />
      <Popover open={selected && toolbarButton !== null}>
        <PopoverContent
          anchor={toolbarButton}
          side="bottom"
          align="start"
          aria-label="Stand-in popup"
          className="h-64 w-96"
        >
          <p>A popup of the selected field</p>
        </PopoverContent>
      </Popover>
    </>
  );
}

/**
 * The popup opened last is drawn on top, whenever each was mounted. A
 * stand-in popup here stays open while a field is selected; the toolbar's
 * emoji popover, mounted with the editor (before it) and kept mounted while
 * it is closed, opens after it, and is drawn over it where the two overlap.
 */
export const LastOpenedPopupOnTop: Story = {
  render: () => (
    <FormEditor
      initial={aboutYou}
      fieldBlocks={{ ...storyFieldBlocks(), View: FieldWithSettingsView }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const label = editor.querySelector(
      '[data-field-id="f1"] [data-field-label]',
    );
    if (label === null) throw new Error('No label');
    await userEvent.click(label);
    caretIn(label, 'end');
    press(editor, 'Escape', 27);
    const settings = await page.findByRole('dialog', {
      name: 'Stand-in popup',
    });

    await userEvent.click(canvas.getByRole('button', { name: 'Insert' }));
    await userEvent.click(
      await page.findByRole('menuitem', { name: /^Emoji/ }),
    );
    const emoji = await page.findByRole('dialog', { name: 'Insert emoji' });

    await waitFor(() => {
      const box = emoji.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      // Both are open, and the settings are under the emoji popover there.
      const under = settings.getBoundingClientRect();
      expect(settings).toBeVisible();
      expect(
        x > under.left && x < under.right && y > under.top && y < under.bottom,
        'the settings reach the middle of the emoji popover',
      ).toBe(true);
      const hit = emoji.ownerDocument.elementFromPoint(x, y);
      expect(
        hit !== null && emoji.contains(hit),
        'the emoji popover is drawn on top there',
      ).toBe(true);
    });
  },
};

/**
 * In an editor that is not told the text's direction, a field's question and
 * hint each read in the direction of their own first letter, as the
 * paragraphs around them do.
 */
export const QuestionsReadInTheirOwnDirection: Story = {
  render: () => (
    <FormEditor
      initial={{
        type: 'doc',
        content: [
          paragraph(words('مرحبا')),
          fieldBlock('f1', 'first_name', 'ما اسمك؟', 'اسمك الأول فقط.'),
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const lines = [
      editor.querySelector('p'),
      editor.querySelector('[data-field-label]'),
      editor.querySelector('[data-field-hint]'),
    ];
    for (const line of lines) {
      if (line === null) throw new Error('A line is missing');
      await expect(getComputedStyle(line).unicodeBidi).toBe('plaintext');
    }
  },
};

/** Every kind of block: a heading, paragraphs, a list, a rule, a field, a conditional section and a file. */
const everyBlock: JSONContent = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [words('About you')],
    },
    paragraph(words('Before the interview, please have these ready:')),
    {
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [paragraph(words('your address'))] },
        { type: 'listItem', content: [paragraph(words('your work hours'))] },
      ],
    },
    { type: 'horizontalRule' },
    fieldBlock('f1', 'first_name', 'What is your first name?', ''),
    {
      type: 'conditionalSection',
      attrs: { meta: ifElse().meta },
      content: [
        {
          type: 'logicBranch',
          attrs: ifElse().branches[0],
          content: [paragraph(words('Thank you for working with us.'))],
        },
        {
          type: 'logicBranch',
          attrs: ifElse().branches[1],
          content: [paragraph()],
        },
      ],
    },
    {
      type: 'assetBlock',
      attrs: {
        assetId: 'network',
        description: '',
        size: null,
        autoplay: true,
        loop: true,
      },
    },
    paragraph(words('Thank you.')),
  ],
};

/** The frame drawn over an editor: the one for the selected block. */
const frameOf = (editor: Element, which: 'selected') =>
  editor
    .closest('[data-block-frames-host]')
    ?.querySelector(`[data-block-frame="${which}"]`) ?? null;

/** The field's settings button, in its tab. */
const settingsButtonOf = (field: Element): HTMLElement => {
  const button = field.querySelector('[data-block-tab] [data-block-action]');
  if (!(button instanceof HTMLElement)) throw new Error('No settings button');
  return button;
};

/** Whether a field draws the ring that it has while the pointer is over it. */
const hoverRinged = (field: Element) => {
  const { outlineStyle, outlineColor } = getComputedStyle(field);
  return (
    outlineStyle === 'solid' &&
    outlineColor === resolvedColour(field, 'oklch(var(--platinum))')
  );
};

/** Whether a field has the focus ring. */
const ringed = (field: Element) =>
  getComputedStyle(field).outlineStyle === 'solid' && !hoverRinged(field);

/**
 * Whether the editor itself has the focus ring, which it has while the
 * researcher is working in it and in none of its blocks.
 */
const editorRinged = (editor: Element) => {
  const field = editor.closest('[data-rich-text-field]');
  if (field === null) throw new Error('No editor');
  return getComputedStyle(field).outlineStyle === 'solid';
};

/** Whether `element` is drawn, as CSS's `visibility` says. */
const isVisible = (element: Element) =>
  getComputedStyle(element).visibility === 'visible';

/**
 * Where each of the editor's blocks is drawn in the editor, for comparing
 * layouts (the page may scroll between two readings).
 */
const blockBoxes = (editor: Element) => {
  const origin = editor.getBoundingClientRect();
  return Array.from(editor.children, (child) => {
    const { top, left, width, height } = child.getBoundingClientRect();
    return {
      top: top - origin.top,
      left: left - origin.left,
      width,
      height,
    };
  });
};

/** The blocks of `everyBlock`, as the editor draws them, by name. */
const blocksOf = (editor: HTMLElement) =>
  ({
    heading: sectionIn(editor, ':scope > h1'),
    paragraph: sectionIn(editor, ':scope > p'),
    list: sectionIn(editor, ':scope > ul'),
    rule: sectionIn(editor, ':scope > hr'),
    field: sectionIn(editor, '[data-field-block-view]'),
    logic: sectionIn(editor, '[data-conditional-section-view]'),
    file: sectionIn(editor, '[data-block-box]'),
  }) as const;

/**
 * At rest, nothing marks the blocks: no frame, no handle and no tab, so a
 * field shows neither its attribute nor its settings and delete buttons, and
 * it is as wide as the text round it, with no border.
 */
export const BlockFramesAtRest: Story = {
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const host = editor.closest('[data-block-frames-host]');
    await expect(host).not.toBeNull();
    await expect(host?.querySelector('[data-block-frame]')).toBeNull();
    await expect(host?.querySelector('[data-block-handle]')).toBeNull();
    await expect(host?.querySelector('[data-block-tab]')).toBeNull();
    const field = blocksOf(editor).field;
    await expect(canvas.queryByTestId('field-attribute')).toBeNull();
    const style = getComputedStyle(field);
    await expect(style.borderTopWidth).toBe('0px');
    await expect(style.paddingTop).toBe('0px');
    await expect(style.outlineStyle).toBe('none');
  },
};

/**
 * The pointer over any block shows its handle in the gutter before it, 40px
 * before the start of its line (a file's too, which is narrower than its
 * line), and draws no frame round it but a field's own ring, in platinum, and
 * the frame of a conditional section, whose handle is 48px before its line,
 * clear of the frame. A field and a file also show their tab: a field's on
 * its top edge, above its question, and a file's in the gutter past the end of
 * its line. Nothing in the document moves.
 */
export const BlockFramesOnHover: Story = {
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    await editor.ownerDocument.fonts.ready;
    const atRest = blockBoxes(editor);
    const blocks = blocksOf(editor);
    const host = editor.closest('[data-block-frames-host]');
    for (const [name, block] of Object.entries(blocks)) {
      const handle = await handleOf(
        editor,
        block,
        name === 'logic' ? 'top' : 'middle',
      );
      await expect(
        Array.from(
          host?.querySelectorAll<HTMLElement>('[data-block-frame]') ?? [],
          (frame) => frame.dataset.blockFrame,
        ),
        `the frame of ${name}`,
      ).toEqual(name === 'logic' ? ['hovered'] : []);
      const box = block.getBoundingClientRect();
      const grip = handle.getBoundingClientRect();
      // Before the start of the block's line, however narrow a file on it.
      const line = (
        block.closest('[data-node-view-wrapper]') ?? block
      ).getBoundingClientRect();
      await expect(Math.round(line.left - grip.left), name).toBe(
        name === 'logic' ? 48 : 40,
      );
      if (name === 'field' || name === 'file') {
        const tab = await waitFor(() => {
          const found = editor.querySelectorAll('[data-block-tab]');
          if (found.length !== 1) throw new Error(`${name} has no tab`);
          return found[0];
        });
        await waitFor(() => {
          const drawn = tab?.getBoundingClientRect();
          if (name === 'field') {
            // On the top edge of the field, clear of its question, at the
            // end of the line.
            expect(drawn?.top).toBeLessThan(box.top);
            expect(drawn?.bottom).toBeLessThanOrEqual(box.top + 1);
            expect(drawn?.left).toBeGreaterThan(box.left + box.width / 2);
            expect(drawn?.right).toBeLessThanOrEqual(box.right);
            return;
          }
          // Past the end of the line, off the block above it.
          expect(drawn?.left).toBeGreaterThanOrEqual(line.right);
          expect(drawn?.top).toBeGreaterThanOrEqual(box.top - 8);
        });
      } else {
        const tab = editor.querySelector('[data-block-tab]');
        await expect(tab, `${name} has no tab`).toBeNull();
      }
      await expect(blockBoxes(editor), `${name} moved nothing`).toEqual(atRest);
    }
    // The field's tab and its platinum ring show only while the pointer is
    // over the field.
    pointAt(blocks.field);
    const settings = await waitFor(() => settingsButtonOf(blocks.field));
    await waitFor(() => expect(isVisible(settings)).toBe(true));
    await expect(canvas.getByTestId('field-attribute')).toHaveTextContent(
      'first_name',
    );
    await expect(hoverRinged(blocks.field)).toBe(true);
    pointAt(blocks.paragraph);
    await waitFor(() => expect(settings.isConnected).toBe(false));
    await expect(getComputedStyle(blocks.field).outlineStyle).toBe('none');
  },
};

/**
 * Escape in a block's text selects the block. A selected paragraph or
 * heading shows no frame (the selection marks it, and the editor keeps its
 * focus ring); a selected block of any other kind has the focus ring in place
 * of the editor, round the whole of it: round
 * a list's markers too, whose handle stands where every other block's does.
 * Mod-Shift-ArrowDown and Mod-Shift-ArrowUp move the selected block.
 */
export const SelectAndMoveABlock: Story = {
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const { paragraph: para, heading, list } = blocksOf(editor);
    await userEvent.click(para);
    caretIn(para, 'end');
    press(editor, 'Escape', 27);
    // Selected (its handle shows beside it), with no frame.
    const paragraphHandle = await handleOf(editor, para);
    await expect(frameOf(editor, 'selected')).toBeNull();
    await expect(editorRinged(editor)).toBe(true);

    // A list: its frame takes in its markers, and its handle is in line
    // with the paragraph's.
    const item = list.querySelector('li p');
    if (item === null) throw new Error('No list item');
    const paragraphGrip = paragraphHandle.getBoundingClientRect().left;
    await userEvent.click(item);
    caretIn(item, 'end');
    press(editor, 'Escape', 27);
    await waitFor(() => {
      const frame = frameOf(editor, 'selected');
      expect(frame).not.toBeNull();
      const drawn = frame?.getBoundingClientRect();
      const text = para.getBoundingClientRect();
      // The markers stand in the 32px before the items' text; the frame is
      // 4px outside the list, which starts where the paragraph does.
      expect(drawn?.left).toBeCloseTo(text.left - 4, 0);
      expect(item.getBoundingClientRect().left - (drawn?.left ?? 0)).toBe(36);
    });
    await expect(editorRinged(editor)).toBe(false);
    const listGrip = (await handleOf(editor, list)).getBoundingClientRect();
    await expect(listGrip.left).toBeCloseTo(paragraphGrip, 0);

    // Back to the paragraph, to move it.
    await userEvent.click(para);
    caretIn(para, 'end');
    press(editor, 'Escape', 27);
    pointAt(heading);
    await userEvent.keyboard(withMod('{Shift>}{ArrowDown}{/Shift}'));
    await waitFor(() =>
      expect(blockTypes(documentIn(canvasElement))).toEqual([
        'heading',
        'bulletList',
        'paragraph',
        'horizontalRule',
        'fieldBlock',
        'conditionalSection',
        'assetBlock',
        'paragraph',
      ]),
    );
    await userEvent.keyboard(withMod('{Shift>}{ArrowUp}{/Shift}'));
    await waitFor(() =>
      expect(blockTypes(documentIn(canvasElement)).slice(0, 3)).toEqual([
        'heading',
        'paragraph',
        'bulletList',
      ]),
    );
  },
};

function SettingsThatGrow() {
  const [open, setOpen] = useState(true);
  const [rules, setRules] = useState(0);
  return (
    <BlockShelfRoot open={open} onOpenChange={setOpen}>
      <BlockShelf name="Field settings" className="rounded-sm">
        {Array.from({ length: rules }, (_, index) => (
          <Paragraph key={index}>Validation rule {index + 1}</Paragraph>
        ))}
        <Button onClick={() => setRules(4)}>Show four rules</Button>
        <Button onClick={() => setRules(0)}>Hide the rules</Button>
      </BlockShelf>
      <Paragraph>The text below the settings.</Paragraph>
    </BlockShelfRoot>
  );
}

/**
 * The settings of a block grow and shrink smoothly when what is in them
 * changes height, and what is below them moves with them.
 */
export const SettingsFollowTheirContents: Story = {
  tags: ['!autodocs'],
  decorators: [withAnimations()],
  beforeEach: restoreAnimationsAfterwards,
  render: () => <SettingsThatGrow />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const shelf = await canvas.findByRole('group', { name: 'Field settings' });
    // Its opening has ended, so its height is that of its contents again.
    await waitFor(() => expect(shelf.style.height).toBe('auto'));
    const holdPressOf = (name: string) =>
      pressAndHold(canvas.getByRole('button', { name }));
    const height = () => shelf.offsetHeight;
    const small = height();

    const growing = await holdPressOf('Show four rules');
    const heights = [0, 40, 80, 120, 160, 240, 320].map((time) => {
      growing.at(time);
      return height();
    });
    await expect(Math.abs((heights[0] ?? 0) - small)).toBeLessThanOrEqual(1);
    await expect(heights).toEqual(heights.toSorted((a, b) => a - b));
    await expect(new Set(heights).size).toBeGreaterThan(4);
    await growing.finish();
    const large = height();
    await expect(large).toBeGreaterThan(small + 40);

    const shrinking = await holdPressOf('Hide the rules');
    shrinking.at(0);
    await expect(Math.abs(height() - large)).toBeLessThanOrEqual(1);
    await shrinking.finish();
    await expect(height()).toBe(small);
  },
};

/**
 * A block's settings open only from its settings button, in a shelf inside
 * the block: a click on the block selects it and opens nothing. From the
 * keyboard, Escape in the field's question selects the field, Tab moves to
 * its settings button, Enter opens the shelf, and Escape closes it, back
 * on the button. Enter on the selected block opens it too.
 */
export const SettingsFromTheButton: Story = {
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const label = editor.querySelector(
      '[data-field-id="f1"] [data-field-label]',
    );
    if (label === null) throw new Error('No label');
    const field = sectionIn(editor, '[data-field-id="f1"]');
    await userEvent.click(label);
    caretIn(label, 'end');
    press(editor, 'Escape', 27);
    // Its own ring marks it; the frame layer draws none round it.
    await waitFor(() => expect(ringed(field)).toBe(true));
    await expect(frameOf(editor, 'selected')).toBeNull();
    await expect(
      canvas.queryByRole('group', { name: 'Field settings' }),
    ).toBeNull();

    // Tab: to the settings button, which has the shared focus ring.
    await userEvent.keyboard('{Tab}');
    const button = await canvas.findByRole('button', {
      name: 'Field settings',
    });
    await waitFor(() => expect(button).toHaveFocus());
    await expect(
      canvas.queryByRole('group', { name: 'Field settings' }),
    ).toBeNull();
    await userEvent.keyboard('{Enter}');
    const settings = await canvas.findByRole('group', {
      name: 'Field settings',
    });
    // Inside the field, in the page's flow, within the field's own ring.
    await expect(field.contains(settings)).toBe(true);
    await expect(ringed(field)).toBe(true);
    await expect(editorRinged(editor)).toBe(false);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settings).not.toBeInTheDocument());
    await waitFor(() => expect(button).toHaveFocus());

    // Enter on the selected block presses the button.
    await userEvent.click(label);
    caretIn(label, 'end');
    press(editor, 'Escape', 27);
    // Its own ring marks it; the frame layer draws none round it.
    await waitFor(() => expect(ringed(field)).toBe(true));
    await expect(frameOf(editor, 'selected')).toBeNull();
    await canvas.findByRole('button', { name: 'Field settings' });
    press(editor, 'Enter', 13);
    await canvas.findByRole('group', { name: 'Field settings' });
  },
};

/**
 * In right-to-left text the handle stands at the start of the line, on the
 * right, and a field's tab is at the end of its box's top edge, on the left.
 */
export const BlockFramesRightToLeft: Story = {
  render: () => (
    <FormEditor
      dir="rtl"
      initial={{
        type: 'doc',
        content: [
          paragraph(words('مرحبا بكم في هذه المقابلة.')),
          fieldBlock('f1', 'first_name', 'ما اسمك؟', 'اسمك الأول فقط.'),
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const field = sectionIn(editor, '[data-field-block-view]');
    const handle = await handleOf(editor, field);
    const box = field.getBoundingClientRect();
    const grip = handle.getBoundingClientRect();
    await expect(Math.round(grip.right - box.right)).toBe(40);
    const tab = await waitFor(() => {
      const found = field.querySelector('[data-block-tab]');
      if (found === null) throw new Error('No tab');
      return found;
    });
    const drawn = tab.getBoundingClientRect();
    await expect(drawn.left - box.left).toBeLessThan(box.width / 4);
    await expect(drawn.left).toBeGreaterThanOrEqual(box.left);
    // The attribute first, on the right, then the buttons.
    const attribute = within(field).getByTestId('field-attribute');
    await expect(attribute.getBoundingClientRect().left).toBeGreaterThan(
      settingsButtonOf(field).getBoundingClientRect().right - 1,
    );
  },
};

/**
 * Arrowing off a selected block (from the file, after the conditional section) and
 * typing there, in a form written in either direction: what the play
 * functions of `ArrowOffABlock` and its right-to-left copy check.
 *
 * Arrowing off a selected block where no text follows it puts an ordinary
 * text caret on an empty line there, laid out as the paragraph that typing
 * then makes: the blocks below do not move again as the first letter is
 * typed. The caret is the start border of an empty inline box at the start
 * of the line: the text's own box, shorter than the line, which is where the
 * browser draws its own caret once a letter is typed. The box is generated
 * content, not an element, so the browser never puts its own caret in it.
 */
const arrowOffABlock = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const editor = await canvas.findByRole('textbox', { name: 'Form' });
  const { file } = blocksOf(editor);
  await userEvent.click(file);
  await waitFor(() => expect(frameOf(editor, 'selected')).not.toBeNull());

  await userEvent.keyboard('{ArrowLeft}');
  const line = await waitFor(() => {
    const found = editor.querySelector('[data-gap-caret]');
    if (!(found instanceof HTMLElement)) throw new Error('No caret line');
    return found;
  });
  // No horizontal gap cursor.
  await expect(editor.querySelector('.ProseMirror-gapcursor')).toBeNull();
  const drawn = line.getBoundingClientRect();
  // A vertical caret one pixel wide: the start border of an empty inline
  // box, with nothing in the line that the browser could put its caret in.
  const caret = getComputedStyle(line, '::before');
  await expect(caret.content).toBe('""');
  await expect(caret.display).toBe('inline');
  await expect(caret.borderInlineStartWidth).toBe('1px');
  await expect(caret.borderInlineStartStyle).toBe('solid');
  await expect(line.childNodes).toHaveLength(0);
  await expect(drawn.height).toBeGreaterThan(16);
  const fileTop = file.getBoundingClientRect().top;

  await userEvent.keyboard('Hi');
  const typed = await waitFor(() => {
    const found = Array.from(editor.querySelectorAll(':scope > p')).find(
      (each) => each.textContent === 'Hi',
    );
    if (found === undefined) throw new Error('Nothing typed');
    return found;
  });
  await expect(blockTypes(documentIn(canvasElement)).slice(5, 8)).toEqual([
    'conditionalSection',
    'paragraph',
    'assetBlock',
  ]);
  await expect(editor.querySelector('[data-gap-caret]')).toBeNull();
  await expect(typed.getBoundingClientRect().top).toBeCloseTo(drawn.top, 0);
  await expect(file.getBoundingClientRect().top).toBeCloseTo(fileTop, 0);
};

/** Arrowing off a block in left-to-right text: see `arrowOffABlock`. */
export const ArrowOffABlock: Story = {
  parameters: { layout: 'padded' },
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => arrowOffABlock(canvasElement),
};

/**
 * Arrowing off a block in right-to-left text: the caret stands at the
 * start of the line, on the right. See `arrowOffABlock`.
 */
export const ArrowOffABlockRightToLeft: Story = {
  parameters: { layout: 'padded' },
  render: () => <FormEditor dir="rtl" initial={everyBlock} />,
  play: async ({ canvasElement }) => arrowOffABlock(canvasElement),
};

/** `everyBlock` without its last paragraph: it ends with the file. */
const endsWithABlock: JSONContent = {
  ...everyBlock,
  content: [
    ...(everyBlock.content ?? []).slice(0, -1),
    fieldBlock('f2', 'last_name', 'What is your last name?', ''),
  ],
};

/**
 * Arrowing off the last block of a document, below which nothing follows,
 * puts the caret on an empty line at the end of the document, and what is
 * typed there becomes a paragraph at the end. The caret stays there: the
 * text does not go into the heading at the top of the document, and the
 * blocks above are left as they were.
 */
export const ArrowOffTheLastBlock: Story = {
  parameters: { layout: 'padded' },
  render: () => <FormEditor initial={endsWithABlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const { heading } = blocksOf(editor);
    const fields = editor.querySelectorAll('[data-field-block-view]');
    const last = fields[fields.length - 1];
    const label = last?.querySelector('[data-field-label]');
    if (!(last instanceof HTMLElement) || !label) throw new Error('No field');
    await userEvent.click(label);
    caretIn(label, 'end');
    press(editor, 'Escape', 27);
    await waitFor(() => expect(ringed(last)).toBe(true));

    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(editor.lastElementChild?.hasAttribute('data-gap-caret')).toBe(
        true,
      ),
    );
    // Typed as the browser types: Chromium puts the text where its own
    // caret is, which is where ProseMirror put the selection.
    editor.ownerDocument.execCommand('insertText', false, 'Hi');
    await waitFor(() =>
      expect(blockTypes(documentIn(canvasElement)).slice(-2)).toEqual([
        'fieldBlock',
        'paragraph',
      ]),
    );
    const blocks = documentIn(canvasElement).content ?? [];
    await expect(blocks.at(-1)?.content?.[0]?.text).toBe('Hi');
    await expect(heading).toHaveTextContent(/^About you$/);
    await expect(blocks).toHaveLength(
      (endsWithABlock.content ?? []).length + 1,
    );
  },
};

/**
 * A press on a field that is not on its question or its control
 * selects the field, whether the caret is in its question or the field is
 * already selected: it does not put the caret in the question nearest the
 * press. The field has the focus ring in both states.
 */
export const PressAFieldBesideItsQuestion: Story = {
  parameters: { layout: 'padded' },
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const field = editor.querySelector('[data-field-block-view]');
    const label = field?.querySelector('[data-field-label]');
    if (!(field instanceof HTMLElement) || !label) throw new Error('No field');
    await userEvent.click(label);
    caretIn(label, 'end');
    await waitFor(() => expect(ringed(field)).toBe(true));
    await expect(field).not.toHaveAttribute('data-selected');

    // The field itself, not what is drawn in it.
    await userEvent.click(field);
    await waitFor(() => expect(field).toHaveAttribute('data-selected'));
    await expect(ringed(field)).toBe(true);
    await userEvent.click(field);
    await expect(field).toHaveAttribute('data-selected');
    await expect(ringed(field)).toBe(true);
  },
};

/**
 * Dragging a block by its handle, straight down: a copy of the block alone
 * follows the pointer, and the document shows at once where it would go, the
 * blocks around making room, while what it holds stays as it was. Letting go
 * moves it there, below a file, where its actions row stays inside its box,
 * above its question; one Undo puts it back.
 */
export const DragShowsWhereTheBlockGoes: Story = {
  // Not centred: the editor stays where it is as the drag changes its height.
  parameters: { layout: 'padded' },
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const host = editor.closest('[data-block-frames-host]');
    const { field, file } = blocksOf(editor);
    const before = blockTypes(documentIn(canvasElement));
    const fileTop = file.getBoundingClientRect().top;
    const page = canvasElement.ownerDocument;

    // Picked up and held where it is: it stays.
    const start = (await handleOf(editor, field)).getBoundingClientRect();
    await pickUpByHandle(editor, field, {
      x: start.left + 40,
      y: start.top + start.height / 2,
    });
    await waitFor(() =>
      expect(host?.querySelector('[data-block-drag-preview]')).not.toBeNull(),
    );
    await expect(editor.querySelector('[data-block-drop-preview]')).toBeNull();
    page.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    pointer('pointerup', page, start.left, start.top);
    await waitFor(() =>
      expect(host?.querySelector('[data-block-drag-preview]')).toBeNull(),
    );

    const handle = (await handleOf(editor, field)).getBoundingClientRect();
    const fileBox = file.getBoundingClientRect();

    // Straight down from the handle, to the lower half of the file.
    const drop = await pickUpByHandle(editor, field, {
      x: handle.left + handle.width / 2,
      y: fileBox.top + fileBox.height * 0.75,
    });

    // The copy under the pointer is the field alone: no tab, no frame, none
    // of the text around it.
    const preview = host?.querySelector('[data-block-drag-preview]');
    if (!(preview instanceof HTMLElement)) throw new Error('No preview');
    await expect(preview).toHaveTextContent('What is your first name?');
    await expect(preview.textContent).not.toContain('Thank you');
    await expect(preview.querySelector('[data-block-tab]')).toBeNull();
    await expect(host?.querySelector('[data-block-frame]')).toBeNull();
    await expect(host?.querySelector('[data-block-handle]')).toBeNull();
    // Where it would go: after the file, which moved up into its place.
    const shown = await waitFor(() => {
      const found = editor.querySelector('[data-block-drop-preview]');
      if (!(found instanceof HTMLElement)) throw new Error('Not shown');
      return found;
    });
    await expect(shown.getBoundingClientRect().top).toBeGreaterThan(
      file.getBoundingClientRect().bottom,
    );
    await expect(file.getBoundingClientRect().top).toBeLessThan(fileTop - 50);
    await expect(blockTypes(documentIn(canvasElement))).toEqual(before);

    drop();
    await waitFor(() =>
      expect(blockTypes(documentIn(canvasElement))).toEqual([
        'heading',
        'paragraph',
        'bulletList',
        'horizontalRule',
        'conditionalSection',
        'assetBlock',
        'fieldBlock',
        'paragraph',
      ]),
    );
    await expect(host?.querySelector('[data-block-drag-preview]')).toBeNull();
    await expect(editor.querySelector('[data-block-drop-preview]')).toBeNull();
    // Right below the file now, the field's tab stands on the field's top
    // edge, at the end of the line: over the end of the file, for there is
    // only the interview's space between them.
    const placed = blocksOf(editor).field;
    pointAt(placed);
    const tab = await waitFor(() => {
      const found = placed.querySelector('[data-block-tab]');
      if (found === null) throw new Error('No tab');
      return found.getBoundingClientRect();
    });
    const fileNow = file.getBoundingClientRect();
    await expect(tab.top).toBeGreaterThan(fileNow.top);
    await expect(tab.bottom).toBeLessThanOrEqual(
      placed.getBoundingClientRect().top,
    );
    await expect(tab.right).toBeLessThanOrEqual(
      placed.getBoundingClientRect().right,
    );
    // The whole file shows again as the pointer moves over it.
    pointAt(file);
    await waitFor(() =>
      expect(placed.querySelector('[data-block-tab]')).toBeNull(),
    );
    await userEvent.keyboard(withMod('z'));
    await waitFor(() =>
      expect(blockTypes(documentIn(canvasElement))).toEqual(before),
    );
  },
};

/**
 * The page the editor is on has bars of its own over its content (as
 * Architect's top bar and its floating bar of actions, at z-20): a file's
 * tab, and the copy of a block being dragged, go under them, never over.
 */
export const UnderTheBarsOfThePage: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <>
      <div
        data-testid="page-bar"
        className="bg-primary fixed inset-x-0 top-0 z-20"
      />
      <FormEditor initial={everyBlock} />
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = canvasElement.ownerDocument;
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const host = editor.closest('[data-block-frames-host]');
    const bar = canvas.getByTestId('page-bar');
    const { field, file } = blocksOf(editor);
    // The bar reaches down into the top of the file: the file's tab, which
    // stands inside its top corner, is under it.
    file.scrollIntoView({ block: 'center' });
    bar.style.height = `${file.getBoundingClientRect().top + 16}px`;
    const coveredBy = (element: Element) => {
      const box = element.getBoundingClientRect();
      return page.elementFromPoint(
        box.left + box.width / 2,
        Math.min(
          box.top + box.height / 2,
          bar.getBoundingClientRect().bottom - 2,
        ),
      );
    };
    pointAt(file);
    const tab = await waitFor(() => {
      const found = file
        .closest('[data-node-view-wrapper]')
        ?.querySelector('[data-block-tab]');
      if (found === null || found === undefined) throw new Error('No tab');
      return found;
    });
    await expect(tab.getBoundingClientRect().top).toBeLessThan(
      bar.getBoundingClientRect().bottom,
    );
    await expect(coveredBy(tab)).toBe(bar);

    // The bar reaches down to just above the field again, whose handle
    // stays clear of it.
    field.scrollIntoView({ block: 'center' });
    bar.style.height = `${field.getBoundingClientRect().top - 4}px`;
    // Picked up and moved up under the bar: the copy goes under it too.
    // The copy cannot be reached by the pointer (nor is it in the way of
    // anything), so it is made reachable to find what is drawn on top
    // where it is.
    const barBottom = bar.getBoundingClientRect().bottom;
    await pickUpByHandle(editor, field, {
      x: field.getBoundingClientRect().left + 100,
      y: barBottom - 20,
    });
    const preview = host?.querySelector('[data-block-drag-preview]');
    if (!(preview instanceof HTMLElement)) throw new Error('No preview');
    await expect(preview.getBoundingClientRect().top).toBeLessThan(
      barBottom - 20,
    );
    preview.inert = false;
    preview.style.pointerEvents = 'auto';
    await expect(coveredBy(preview)).toBe(bar);
    preview.style.pointerEvents = 'none';
    preview.inert = true;

    page.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    pointer('pointerup', page, 0, 0);
    await waitFor(() =>
      expect(host?.querySelector('[data-block-drag-preview]')).toBeNull(),
    );
  },
};

const longParagraph =
  'Before the interview starts, please find a quiet place where you can talk for about an hour, and have your calendar from the last month beside you, since several of the questions ask about the people you met.';

/**
 * Text picked up by its handle is drawn on a card 8px larger than it on
 * each side, so that it reads as a thing held: the text keeps its own
 * width, and breaks its lines where the block does, and stays exactly
 * where the pointer holds it.
 */
export const TextPickedUpOnACard: Story = {
  parameters: { layout: 'padded' },
  render: () => (
    <FormEditor
      initial={{
        type: 'doc',
        content: [
          paragraph(words(longParagraph)),
          paragraph(words('After it.')),
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = canvasElement.ownerDocument;
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    await page.fonts.ready;
    const host = editor.closest('[data-block-frames-host]');
    const block = editor.querySelector(':scope > p');
    if (!(block instanceof HTMLElement)) throw new Error('No paragraph');
    const original = block.getBoundingClientRect();
    /** Where each word's line starts: the words that begin a line. */
    const lineStarts = (element: Element): string[] => {
      const text = element.firstChild?.firstChild ?? element.firstChild;
      if (text === null || text.nodeType !== Node.TEXT_NODE) {
        throw new Error('No text');
      }
      const content = text.textContent ?? '';
      const starts: string[] = [];
      let lastTop: number | undefined;
      const range = page.createRange();
      let at = 0;
      for (const word of content.split(' ')) {
        range.setStart(text, at);
        range.setEnd(text, at + word.length);
        const { top } = range.getBoundingClientRect();
        if (lastTop === undefined || top > lastTop + 2) starts.push(word);
        lastTop = top;
        at += word.length + 1;
      }
      return starts;
    };
    const breaks = lineStarts(block);
    await expect(breaks.length).toBeGreaterThan(1);

    const grip = (await handleOf(editor, block, 'top')).getBoundingClientRect();
    const from = {
      x: grip.left + grip.width / 2,
      y: grip.top + grip.height / 2,
    };
    const to = { x: from.x + 60, y: from.y + 140 };
    await pickUpByHandle(editor, block, to, 'top');
    const preview = host?.querySelector('[data-block-drag-preview]');
    if (!(preview instanceof HTMLElement)) throw new Error('No preview');
    const card = getComputedStyle(preview);
    await expect([
      card.paddingTop,
      card.paddingRight,
      card.paddingBottom,
      card.paddingLeft,
    ]).toEqual(['8px', '8px', '8px', '8px']);
    await expect(preview.getBoundingClientRect().width).toBeCloseTo(
      original.width + 16,
      0,
    );
    const copy = preview.querySelector('p');
    if (copy === null) throw new Error('No copy of the paragraph');
    const copied = copy.getBoundingClientRect();
    await expect(copied.width).toBeCloseTo(original.width, 0);
    // Held from the handle, before the text: the text starts at the
    // pointer, and is as far below it as the handle's middle was below the
    // text's top.
    await expect(copied.left).toBeCloseTo(to.x, 0);
    await expect(copied.top - to.y).toBeCloseTo(original.top - from.y, 0);
    // Its lines break where the block's do: each element of the copy is
    // wrapped as its original is.
    const originals = [block, ...block.querySelectorAll('*')];
    const copies = [copy, ...copy.querySelectorAll('*')];
    const wrapping = (each: Element) => {
      const drawn = getComputedStyle(each);
      return [
        drawn.whiteSpaceCollapse,
        drawn.textWrapMode,
        drawn.textWrapStyle,
      ];
    };
    await expect(copies.map(wrapping)).toEqual(originals.map(wrapping));
    await expect(lineStarts(copy)).toEqual(breaks);

    page.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    pointer('pointerup', page, to.x, to.y);
    await waitFor(() =>
      expect(host?.querySelector('[data-block-drag-preview]')).toBeNull(),
    );
  },
};

/**
 * Blocks are spaced as the interview spaces the same form: a field 32px
 * above what follows it, a paragraph and a list 1em above what follows them
 * (a field, with its tab, included), a file 16px each side,
 * and nothing after the last block. A conditional section is the exception:
 * the 32px above and below it are only in the editor, where they keep its
 * line and its frame clear of the text around it.
 */
export const SpacedAsTheInterview: Story = {
  render: () => <FormEditor initial={everyBlock} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const below = (element: Element) => getComputedStyle(element).marginBottom;
    const block = (selector: string) => {
      const found = editor.querySelector(`:scope > ${selector}`);
      if (found === null) throw new Error(`No ${selector}`);
      return found;
    };
    await expect(below(block('.node-fieldBlock'))).toBe('32px');
    await expect(below(block('p'))).toBe('16px');
    await expect(below(block('ul'))).toBe('16px');
    await expect(below(block('.node-conditionalSection'))).toBe('32px');
    await expect(below(block('.node-assetBlock'))).toBe('16px');
    await expect(getComputedStyle(block('.node-assetBlock')).marginTop).toBe(
      '16px',
    );
    // A list's items have no space between them.
    const items = editor.querySelectorAll(':scope > ul > li');
    await expect(items.length).toBe(2);
    await expect(
      Math.round(
        (items[1]?.getBoundingClientRect().top ?? 0) -
          (items[0]?.getBoundingClientRect().bottom ?? 0),
      ),
    ).toBe(0);
    await expect(below(block('p:last-child'))).toBe('0px');
    // Space taken by the field's margin is between it and the conditional section.
    const field = block('.node-fieldBlock').getBoundingClientRect();
    // A field adds none above itself: there is only what the line before it
    // has below it, as in the interview.
    const beforeIt = block(':has(+ .node-fieldBlock)');
    await expect(
      Math.round(field.top - beforeIt.getBoundingClientRect().bottom),
    ).toBe(Number.parseFloat(below(beforeIt)));
    const logic = block('.node-conditionalSection').getBoundingClientRect();
    await expect(Math.round(logic.top - field.bottom)).toBe(32);
  },
};

/** A field with no question and no hint, so both show their placeholders. */
const emptyField = (fieldId: string, variable: string): JSONContent => ({
  type: 'fieldBlock',
  attrs: {
    fieldId,
    variable,
    showValidationHints: false,
    inline: false,
    component: '',
  },
  content: [{ type: 'fieldLabel' }, { type: 'fieldHint' }],
});

/**
 * The placeholders of an empty field's question and hint are set as the
 * question and the hint are (the question bold, the hint small), muted and
 * italic. A required field's asterisk follows the question's placeholder on
 * its line, as it follows a question that has been typed.
 */
export const PlaceholdersSetAsTheirText: Story = {
  render: () => (
    <FormEditor
      initial={{
        type: 'doc',
        content: [paragraph(words('Before.')), emptyField('f1', 'first_name')],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const label = editor.querySelector('[data-field-label]');
    const hint = editor.querySelector('[data-field-hint]');
    if (!(label instanceof HTMLElement) || !(hint instanceof HTMLElement)) {
      throw new Error('No question or hint');
    }
    // The hint's placeholder shows while the field is being written.
    await userEvent.click(label);
    caretIn(label, 'start');
    await waitFor(() => expect(hint).toHaveAttribute('data-placeholder'));
    await expect(label).toHaveAttribute('data-placeholder');

    const question = getComputedStyle(label);
    const questionPlaceholder = getComputedStyle(label, '::before');
    await expect(Number(question.fontWeight)).toBeGreaterThanOrEqual(600);
    await expect(questionPlaceholder.fontWeight).toBe(question.fontWeight);
    await expect(questionPlaceholder.fontFamily).toBe(question.fontFamily);
    await expect(questionPlaceholder.fontStyle).toBe('italic');

    const hintPlaceholder = getComputedStyle(hint, '::before');
    await expect(hintPlaceholder.fontSize).toBe(
      getComputedStyle(hint).fontSize,
    );
    await expect(hintPlaceholder.fontWeight).toBe(
      getComputedStyle(hint).fontWeight,
    );
    await expect(hintPlaceholder.fontStyle).toBe('italic');

    // The question is required: its asterisk is on the placeholder's line,
    // which is the question's only line, and starts where the placeholder
    // ends.
    const asterisk = getComputedStyle(label, '::after');
    await expect(asterisk.content).toContain('*');
    await expect(label.getBoundingClientRect().height).toBeCloseTo(
      Number.parseFloat(question.lineHeight),
      0,
    );
    await expect(Number.parseFloat(asterisk.top)).toBe(0);
    await expect(Number.parseFloat(asterisk.left)).toBeCloseTo(
      Number.parseFloat(questionPlaceholder.width),
      0,
    );
  },
};

/** The colour that `value` (a CSS colour) resolves to inside `inside`. */
const resolvedColour = (inside: Element, value: string) => {
  const probe = inside.ownerDocument.createElement('span');
  probe.style.color = value;
  inside.append(probe);
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
};

/**
 * Only one thing in the editor has the focus ring at a time. The editor has
 * it while the caret is in its text. A field has it, in place of the editor,
 * while the caret is in its question, while it is selected and while its
 * settings are open. It is 8px outside the field, so that it is clear of the
 * question and the control. While the field has a problem (an element inside
 * its view carries `data-field-invalid`), the ring is in the invalid colour.
 * The frame layer draws no frame round a field.
 */
export const FocusedFieldRing: Story = {
  render: () => (
    <FormEditor
      initial={{
        type: 'doc',
        content: [
          fieldBlock('f1', 'first_name', 'What is your first name?'),
          fieldBlock('f2', 'broken', 'How old are you?'),
          paragraph(words('After.')),
        ],
      }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = await canvas.findByRole('textbox', { name: 'Form' });
    const after = Array.from(editor.querySelectorAll(':scope > p')).at(-1);
    if (after === undefined) throw new Error('No paragraph');
    await expect(editorRinged(editor)).toBe(false);
    await userEvent.click(after);
    caretIn(after, 'end');
    await waitFor(() => expect(editorRinged(editor)).toBe(true));
    const host = editor.closest('[data-rich-text-field]');
    if (host === null) throw new Error('No editor');
    const editorRingColour = getComputedStyle(host).outlineColor;

    const select = async (fieldId: string) => {
      const field = sectionIn(editor, `[data-field-id="${fieldId}"]`);
      const label = field.querySelector('[data-field-label]');
      if (label === null) throw new Error('No label');
      await userEvent.click(label);
      caretIn(label, 'end');
      await waitFor(() => expect(ringed(field)).toBe(true));
      await expect(editorRinged(editor)).toBe(false);
      press(editor, 'Escape', 27);
      await waitFor(() => expect(field).toHaveAttribute('data-selected'));
      await expect(ringed(field)).toBe(true);
      await expect(editorRinged(editor)).toBe(false);
      return field;
    };

    const first = await select('f1');
    const ring = getComputedStyle(first);
    await expect(ring.outlineWidth).toBe('2px');
    await expect(ring.outlineOffset).toBe('8px');
    // The field has the same ring as the editor.
    await expect(ring.outlineColor).toBe(editorRingColour);
    await expect(frameOf(editor, 'selected')).toBeNull();

    const second = await select('f2');
    await expect(ringed(first)).toBe(false);
    await expect(getComputedStyle(second).outlineColor).toBe(
      resolvedColour(second, 'var(--destructive)'),
    );
  },
};

const tallParagraphs = Array.from({ length: 24 }, (_, index) =>
  paragraph(words(`Paragraph ${index + 1}. ${longParagraph}`)),
);

/** A form too long for the box it is in, which scrolls. */
const renderInScroller = () => (
  <div data-testid="scroller" className="h-[32rem] w-[60rem] overflow-y-auto">
    <FormEditor initial={{ type: 'doc', content: tallParagraphs }} />
  </div>
);

/**
 * Puts the caret at the end of a paragraph below what the box shows, with
 * more than half a box of text after it, so that what goes in there can
 * stand in the middle.
 */
const caretBelowTheBox = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  const editor = await canvas.findByRole('textbox', { name: 'Form' });
  const scroller = canvas.getByTestId('scroller');
  const target = editor.querySelectorAll(':scope > p')[15];
  if (!(target instanceof HTMLElement)) throw new Error('No paragraph');
  await userEvent.click(target);
  caretIn(target, 'end');
  await userEvent.keyboard('!');
  await waitFor(() => expect(target.textContent?.endsWith('!')).toBe(true));
  scroller.scrollTop = 0;
  await expect(target.getBoundingClientRect().top).toBeGreaterThan(
    scroller.getBoundingClientRect().bottom,
  );
  return { canvas, editor, scroller };
};

/**
 * Waits until the box has stopped scrolling with the centre of `element`
 * within 2px of the centre of what the box shows of the text: the part of it
 * below the toolbar, which stays in view over the text.
 */
const settlesInTheMiddle = async (scroller: HTMLElement, element: Element) => {
  let lastScroll: number | undefined;
  await waitFor(
    () => {
      const box = element.getBoundingClientRect();
      const view = scroller.getBoundingClientRect();
      const bar = within(scroller).getByRole('toolbar').getBoundingClientRect();
      const now = scroller.scrollTop;
      const still = lastScroll === now;
      lastScroll = now;
      expect(still).toBe(true);
      // The toolbar is at the top of the box, over the text that scrolls.
      expect(Math.abs(bar.top - view.top)).toBeLessThanOrEqual(1);
      expect(
        Math.abs(box.top + box.height / 2 - (bar.bottom + view.bottom) / 2),
      ).toBeLessThanOrEqual(2);
    },
    { timeout: 5000 },
  );
};

/**
 * What the toolbar puts in is scrolled to the middle of what the page shows
 * below the toolbar: here a field put in near the end of a long form, in a box that scrolls.
 */
export const PutInAndScrolledToTheMiddle: Story = {
  parameters: { layout: 'padded' },
  render: renderInScroller,
  play: async ({ canvasElement }) => {
    const { canvas, editor, scroller } = await caretBelowTheBox(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Insert' }));
    await userEvent.click(
      await body.findByRole('menuitem', { name: /^Form field/ }),
    );
    const field = await waitFor(() => {
      const found = editor.querySelector('[data-field-id^="story-field-"]');
      if (!(found instanceof HTMLElement)) throw new Error('No new field');
      return found;
    });
    await settlesInTheMiddle(scroller, field);
  },
};

/**
 * A rule put in from the toolbar is itself what stands in the middle, not
 * the line after it that the caret moves to.
 */
export const RuleScrolledToTheMiddle: Story = {
  parameters: { layout: 'padded' },
  render: renderInScroller,
  play: async ({ canvasElement }) => {
    const { canvas, editor, scroller } = await caretBelowTheBox(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole('button', { name: 'Insert' }));
    await userEvent.click(
      await body.findByRole('menuitem', { name: /^Horizontal line/ }),
    );
    const rule = await within(editor).findByRole('separator');
    await settlesInTheMiddle(scroller, rule);
  },
};

const asset = (assetId: string): JSONContent => ({
  type: 'assetBlock',
  attrs: { assetId, description: '', size: null, autoplay: true, loop: true },
});

/** The words of the chrome stories, in either direction. */
const CHROME_WORDS = {
  ltr: {
    before: 'Please read this before you start.',
    name: 'What is your first name?',
    thanks: 'Thank you for working with us.',
    employer: 'Who do you work for?',
    week: 'Tell us about your week.',
    end: 'Thank you.',
  },
  rtl: {
    before: 'يرجى قراءة هذا قبل أن تبدأ.',
    name: 'ما اسمك الأول؟',
    thanks: 'شكرا لعملك معنا.',
    employer: 'لمن تعمل؟',
    week: 'أخبرنا عن أسبوعك.',
    end: 'شكرا لك.',
  },
} as const;

/**
 * Every kind of block that shows a tab: a field at the top level and one in
 * a case of a conditional section, short audio as the last block of the case,
 * a picture with its corner, a file that cannot be shown, and short audio as
 * the last block of the text; and the section, which shows only its handle.
 */
const chromeCases = (direction: 'ltr' | 'rtl'): JSONContent => {
  const text = CHROME_WORDS[direction];
  return {
    type: 'doc',
    content: [
      paragraph(words(text.before)),
      fieldBlock('f1', 'first_name', text.name),
      {
        type: 'conditionalSection',
        attrs: { meta: ifElse().meta },
        content: [
          {
            type: 'logicBranch',
            attrs: ifElse().branches[0],
            content: [
              paragraph(words(text.thanks)),
              fieldBlock('f2', 'employer', text.employer),
              asset('audio-branch'),
            ],
          },
          {
            type: 'logicBranch',
            attrs: ifElse().branches[1],
            content: [paragraph(words(text.week))],
          },
        ],
      },
      asset('image-1'),
      asset('gone'),
      paragraph(words(text.end)),
      asset('audio-end'),
    ],
  };
};

/**
 * Points at each of `blocks` and opens the settings of those that have
 * any, checking each time that the block's chrome covers nothing
 * (`blockChromeProblems`); `withSettings` of them have settings.
 */
const expectChromeOfEveryBlockClear = async (
  editor: HTMLElement,
  blocks: readonly HTMLElement[],
  withSettings: number,
) => {
  const host = editor.closest('[data-block-frames-host]');
  if (host === null) throw new Error('No frames');
  const checked: string[] = [];
  const measured = { chrome: 0, own: 0, others: 0 };
  const check = async (block: HTMLElement, state: string) => {
    const { problems, counts } = blockChromeProblems(editor, block);
    await expect(problems).toEqual([]);
    measured.chrome += counts.chrome;
    measured.own += counts.own;
    measured.others += counts.others;
    checked.push(`${block.textContent?.slice(0, 24) ?? ''} (${state})`);
  };
  for (const block of blocks) {
    block.scrollIntoView({ block: 'center' });
    await tabOfPointedBlock(host, block);
    await check(block, 'pointed at');
    const tab = await tabOfPointedBlock(host, block);
    const settings = tab.querySelector<HTMLElement>('[data-block-action]');
    if (settings === null) continue;
    await userEvent.click(settings);
    const opened = await waitFor(() => {
      const found = document.getElementById(
        settings.getAttribute('aria-controls') ?? '',
      );
      if (found === null) throw new Error('No settings');
      return found;
    });
    await settledAt(opened);
    await settledAt(tab);
    await check(block, 'settings open');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(opened).not.toBeInTheDocument());
    // Escape gave focus back to the settings button, whose block keeps its
    // tab while it has focus: back to the text.
    editor.focus();
  }
  await expect(checked).toHaveLength(blocks.length + withSettings);
  await expect(measured.chrome).toBeGreaterThan(0);
  await expect(measured.own).toBeGreaterThan(0);
  await expect(measured.others).toBeGreaterThan(0);
};

/**
 * Each block that shows a tab is pointed at, and then has its settings
 * opened where it has any: both times, its chrome covers nothing that the
 * text shows. Nor does the handle of a conditional section.
 */
const chromeNeverCovers: Story['play'] = async ({ canvasElement }) => {
  const editor = await within(canvasElement).findByRole('textbox', {
    name: 'Form',
  });
  const blocks = [
    ...editor.querySelectorAll<HTMLElement>(CHROME_BLOCK_SELECTOR),
  ];
  await expect(blocks.length).toBe(6);
  const section = sectionIn(editor, '[data-conditional-section-view]');
  const handle = await handleOfPointedSection(editor, section);
  await expect(handle).toBeVisible();
  const { problems, counts } = blockChromeProblems(editor, section);
  await expect(problems).toEqual([]);
  await expect(counts.chrome).toBe(1);
  await expect(counts.own).toBeGreaterThan(0);
  await expectChromeOfEveryBlockClear(editor, blocks, 5);
};

/**
 * No block's tab, shelf, handle or picture corner covers what the text
 * shows: another block's line, the block's own words or pictures, or the
 * edge of the branch or the text that the block is in. Short audio at the
 * end of a branch or of the text has its tab moved up beside it.
 */
export const BlockChromeNeverCoversContent: Story = {
  render: () => <FormEditor initial={chromeCases('ltr')} />,
  play: chromeNeverCovers,
};

/**
 * The same, in Arabic, written right to left: the handle is on the right
 * and the tab on the left.
 */
export const BlockChromeRightToLeft: Story = {
  name: 'Block chrome, right to left',
  // Pinned right to left, as the text is: the page's direction is not
  // what it checks.
  tags: ['!mirror'],
  render: () => <FormEditor dir="rtl" initial={chromeCases('rtl')} />,
  play: chromeNeverCovers,
};

/**
 * One block shows its chrome at a time. While a block's shelf is open, its
 * tab stays, and the pointer over another block shows no other tab. With
 * nothing open, the pointer over a block shows its tab rather than the
 * selected block's, until a key is pressed in the text.
 */
export const OneChromeAtATime: Story = {
  render: () => <FormEditor initial={chromeCases('ltr')} />,
  play: async ({ canvasElement }) => {
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Form',
    });
    const host = editor.closest('[data-block-frames-host]');
    if (host === null) throw new Error('No frames');
    const picture = sectionIn(editor, '[data-asset-block]');
    const field = sectionIn(editor, '[data-field-block-view]');
    const tabs = () => [...host.querySelectorAll('[data-block-tab]')];
    const onlyTabOf = (block: Element) =>
      waitFor(() => {
        expect(tabs()).toHaveLength(1);
        expect(block.contains(tabs()[0] ?? null)).toBe(true);
      });

    // The picture's shelf open, the pointer over the field.
    pointAt(picture.querySelector('[data-block-box]') ?? picture);
    await onlyTabOf(picture);
    await userEvent.click(
      await within(picture).findByRole('button', { name: 'Image settings' }),
    );
    await within(picture).findByRole('group', { name: 'Image settings' });
    pointAt(field);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await onlyTabOf(picture);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(within(picture).queryByRole('group')).toBeNull(),
    );

    // The picture selected, the pointer over the field: the field's tab.
    const box = picture.querySelector('[data-block-box]');
    if (box === null) throw new Error('No picture');
    await userEvent.click(box);
    await waitFor(() => expect(picture).toHaveAttribute('data-selected'));
    pointAt(field);
    await onlyTabOf(field);
    // A key pressed in the text: the selected picture's.
    await userEvent.keyboard('{Shift}');
    await onlyTabOf(picture);

    // The picture's settings opened and closed with the pointer: the focus
    // that the press gave the settings button does not keep the picture's
    // tab, and the pointer over the field shows the field's.
    pointAt(box);
    await onlyTabOf(picture);
    await userEvent.click(
      await within(picture).findByRole('button', { name: 'Image settings' }),
    );
    await within(picture).findByRole('group', { name: 'Image settings' });
    await userEvent.click(
      await within(picture).findByRole('button', { name: 'Image settings' }),
    );
    await waitFor(() =>
      expect(within(picture).queryByRole('group')).toBeNull(),
    );
    pointAt(field);
    await onlyTabOf(field);
  },
};

/**
 * A file's handle stays where it was as the file's settings open: level
 * with the top of a picture, and beside the middle of an audio player,
 * however tall the settings below them are.
 */
export const HandleStaysAsTheShelfOpens: Story = {
  render: () => <FormEditor initial={chromeCases('ltr')} />,
  play: async ({ canvasElement }) => {
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Form',
    });
    const host = editor.closest('[data-block-frames-host]');
    if (host === null) throw new Error('No frames');
    const files = [
      ...editor.querySelectorAll<HTMLElement>('[data-asset-block]'),
    ].filter((block) =>
      ['image-1', 'audio-end'].some((name) =>
        block.textContent?.includes(name),
      ),
    );
    await expect(files).toHaveLength(2);
    for (const block of files) {
      const file = block.querySelector('[data-block-box]');
      if (file === null) throw new Error('No file');
      block.scrollIntoView({ block: 'start' });
      pointAt(file);
      const handle = await waitFor(() => {
        const found = host.querySelector('[data-block-handle]');
        if (found === null) throw new Error('No handle');
        return found;
      });
      const before = await settledAt(handle);
      const fileBefore = file.getBoundingClientRect();
      const settings = await within(block).findByRole('button', {
        name: /settings$/,
      });
      await userEvent.click(settings);
      const shelf = await within(block).findByRole('group');
      await settledAt(shelf);
      const after = await settledAt(handle);
      const fileAfter = file.getBoundingClientRect();
      // Where the handle is beside the file, before and after.
      await expect(
        Math.abs(after.top - fileAfter.top - (before.top - fileBefore.top)),
      ).toBeLessThanOrEqual(1);
      await expect(Math.abs(after.left - before.left)).toBeLessThanOrEqual(1);
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(shelf.isConnected).toBe(false));
      editor.focus();
    }
  },
};

const tallText = (): JSONContent => ({
  type: 'doc',
  content: [
    ...Array.from({ length: 8 }, (_, index) =>
      paragraph(words(`Paragraph ${index + 1}. ${LONG_WORDS}`)),
    ),
    asset('tall'),
    asset('image-1'),
    ...Array.from({ length: 8 }, (_, index) =>
      paragraph(words(`Paragraph ${index + 9}. ${LONG_WORDS}`)),
    ),
  ],
});

const LONG_WORDS =
  'The answers stay with the study, and nobody outside it sees them. Take as long as you need over each one.';

/** A page 600 pixels tall that scrolls, with the editor in it. */
const ScrollingPage = ({ initial }: Readonly<{ initial: JSONContent }>) => (
  <div data-testid="page" className="h-[600px] w-[62rem] overflow-y-auto">
    <FormEditor initial={initial} />
  </div>
);

/**
 * A block's tab sticks at the top of the page as the page scrolls past the
 * top of a tall block, 8 pixels below what the page's bars cover, and goes
 * no lower than the block's frame.
 */
export const TabSticksToTheTop: Story = {
  render: () => <ScrollingPage initial={tallText()} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement).getByTestId('page');
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Form',
    });
    const tall = await waitFor(() => {
      const found = [
        ...editor.querySelectorAll<HTMLElement>('[data-asset-block]'),
      ].find((block) => block.textContent?.includes('tall'));
      if (found === undefined) throw new Error('No tall block');
      return found;
    });
    const box = tall.querySelector('[data-block-box]');
    if (box === null) throw new Error('No picture');
    // The block's top 200 pixels above the top of the page.
    page.scrollBy({
      top:
        box.getBoundingClientRect().top -
        page.getBoundingClientRect().top +
        200,
      behavior: 'instant',
    });
    pointAt(box);
    const tab = await waitFor(() => {
      const found = tall.querySelector<HTMLElement>('[data-block-tab]');
      if (found === null) throw new Error('No tab');
      return found;
    });
    const drawn = await settledAt(tab);
    const covered = Number.parseFloat(
      getComputedStyle(page).getPropertyValue('--rich-text-covered-top') || '0',
    );
    await expect(drawn.top).toBeGreaterThanOrEqual(
      page.getBoundingClientRect().top + covered + 8 - 0.5,
    );
    await expect(drawn.bottom).toBeLessThanOrEqual(
      box.getBoundingClientRect().bottom + 6,
    );
  },
};

/**
 * A press on a paragraph below a block whose shelf is open closes the
 * shelf, and the paragraph pressed stays where it was on the screen.
 */
export const HeldStillAsTheShelfCloses: Story = {
  render: () => <ScrollingPage initial={tallText()} />,
  play: async ({ canvasElement }) => {
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Form',
    });
    const picture = await waitFor(() => {
      const found = [
        ...editor.querySelectorAll<HTMLElement>('[data-asset-block]'),
      ].find((block) => block.textContent?.includes('image-1'));
      if (found === undefined) throw new Error('No picture');
      return found;
    });
    picture.scrollIntoView({ block: 'start' });
    const box = picture.querySelector('[data-block-box]');
    if (box === null) throw new Error('No picture');
    pointAt(box);
    await userEvent.click(
      await within(picture).findByRole('button', { name: 'Image settings' }),
    );
    const shelf = await within(picture).findByRole('group', {
      name: 'Image settings',
    });
    await settledAt(shelf);
    const line = [...editor.children].find((child) => child.contains(picture));
    const below = line?.nextElementSibling;
    if (!(below instanceof HTMLElement)) throw new Error('No paragraph');
    const before = below.getBoundingClientRect().top;
    await userEvent.click(below);
    await waitFor(() => expect(shelf.isConnected).toBe(false));
    const after = await settledAt(below);
    await expect(Math.abs(after.top - before)).toBeLessThanOrEqual(1);
  },
};

/**
 * Opening a block's settings does not scroll the page where the shelf is
 * already in view, and does not move the block's picture. Near the bottom
 * of the page, the page scrolls only as far as the bottom of the shelf's
 * first row.
 */
export const ShelfOpensWithoutScrolling: Story = {
  render: () => <ScrollingPage initial={tallText()} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement).getByTestId('page');
    const editor = await within(canvasElement).findByRole('textbox', {
      name: 'Form',
    });
    const picture = await waitFor(() => {
      const found = [
        ...editor.querySelectorAll<HTMLElement>('[data-asset-block]'),
      ].find((block) => block.textContent?.includes('image-1'));
      if (found === undefined) throw new Error('No picture');
      return found;
    });
    const box = picture.querySelector('[data-block-box]');
    if (box === null) throw new Error('No picture');
    const open = async () => {
      pointAt(box);
      await userEvent.click(
        await within(picture).findByRole('button', { name: 'Image settings' }),
      );
      const shelf = await within(picture).findByRole('group', {
        name: 'Image settings',
      });
      await waitFor(() =>
        expect(within(shelf).getByRole('textbox')).toHaveFocus(),
      );
      await settledAt(shelf);
      return shelf;
    };

    // In the middle of the page.
    picture.scrollIntoView({ block: 'center' });
    const pictureBefore = box.getBoundingClientRect();
    const scrolledBefore = page.scrollTop;
    const shelf = await open();
    await expect(page.scrollTop).toBe(scrolledBefore);
    const pictureAfter = box.getBoundingClientRect();
    await expect(pictureAfter.top).toBe(pictureBefore.top);
    await expect(pictureAfter.left).toBe(pictureBefore.left);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(shelf.isConnected).toBe(false));

    // At the bottom of the page: the picture's bottom at the page's bottom.
    page.scrollBy({
      top:
        box.getBoundingClientRect().bottom -
        page.getBoundingClientRect().bottom,
      behavior: 'instant',
    });
    await settledAt(box);
    const scrolled = page.scrollTop;
    const near = await open();
    // The shelf shows its first row a frame after it has opened, by a smooth
    // scroll, which can start after the shelf has already settled: wait for
    // the page to move, and then for the scroll to end.
    await waitFor(() => expect(page.scrollTop - scrolled).toBeGreaterThan(0));
    await settledAt(near);
    const firstRow = near.querySelector('[data-block-shelf-rows] > *');
    if (firstRow === null) throw new Error('No row');
    // How far below the picture the bottom of the first row is.
    const rowBelow =
      firstRow.getBoundingClientRect().bottom -
      box.getBoundingClientRect().bottom;
    await expect(page.scrollTop - scrolled).toBeGreaterThan(0);
    await expect(page.scrollTop - scrolled).toBeLessThanOrEqual(rowBelow + 1);
    await expect(rowBelow).toBeLessThan(near.getBoundingClientRect().height);
  },
};
