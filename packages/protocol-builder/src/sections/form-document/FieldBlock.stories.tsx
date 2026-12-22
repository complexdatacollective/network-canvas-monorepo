import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import {
  dynamicValueNameFor,
  fieldBlockMarkdown,
} from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import {
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId } from '../../testing/testId.ts';

const RELATIONSHIP = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const RELATIONSHIP_FIELD = testId('story/field-block/relationship');
const AGE_FIELD = testId('story/field-block/age');
// A field whose attribute was deleted from the codebook: its pill opens the
// attribute list, to choose another.
const DELETED_FIELD = testId('story/field-block/deleted');

const LONG_PARAGRAPH =
  'Before the questions about this person, a few words about how the answers are used: they stay with the study, and nobody outside it sees them. Take as long as you need over each one.';

/** Paragraphs numbered from `from`, to make the form long. */
const paragraphs = (from: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) => `Paragraph ${from + index}. ${LONG_PARAGRAPH}`,
  );

/**
 * A long alter form: many paragraphs, then two fields, then more paragraphs
 * with a field whose attribute was deleted among them, so that a field put
 * in near its end can still stand in the middle of the page.
 */
const LONG_FORM = {
  type: 'AlterForm' as const,
  fields: {
    ...loadFixtureStage('alter-form-1').fields,
    form: {
      content: {
        'en-US': [
          ...paragraphs(1, 4),
          fieldBlockMarkdown(RELATIONSHIP_FIELD),
          fieldBlockMarkdown(AGE_FIELD),
          ...paragraphs(5, 8),
          fieldBlockMarkdown(DELETED_FIELD),
          ...paragraphs(13, 16),
        ].join('\n\n'),
      },
      fields: [
        {
          id: RELATIONSHIP_FIELD,
          variable: RELATIONSHIP,
          prompt: { 'en-US': 'How do you know this person?' },
        },
        {
          id: AGE_FIELD,
          variable: AGE,
          prompt: { 'en-US': 'How old is this person?' },
        },
        {
          id: DELETED_FIELD,
          variable: testId('story/field-block/deleted-attribute'),
          prompt: { 'en-US': 'Where does this person live?' },
        },
      ],
    },
  },
};

const meta = {
  title: 'Protocol Builder/Sections/Form/Field block',
  component: StageEditorStoryHost,
  args: {
    stageId: testId('story/field-block-form'),
    stage: LONG_FORM,
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={alterFormStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A field of a form, drawn in a grey box. At the top of the box is the attribute’s pill, which opens the list of attributes in a popover. The control opens the list of input controls. While the pointer is over the field, or while the field is selected, a tab past the end of the box shows the field’s settings and delete buttons. A selected field has a ring outside its box. The field’s settings are shown at the bottom of the box. A field put in from the toolbar is scrolled to the middle of the page.',
      },
    },
  },
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const formEditor = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole('textbox', { name: 'Form content' });

/** The block of the field `fieldId`. */
const fieldBlock = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const block = editor.querySelector<HTMLElement>(
    `[data-field-id="${fieldId}"]`,
  );
  if (block === null) throw new Error(`No field "${fieldId}"`);
  return block;
};

/** Moves the pointer over `element`, as the editor hears a mouse. */
const pointAt = (element: Element) => {
  const box = element.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const target = element.ownerDocument.elementFromPoint(x, y) ?? element;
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
 * The settings and delete buttons of a field, after its attribute's pill in
 * its actions row. Found by place: while they are not shown, their names
 * (drawn as text that is not shown) are empty.

/** The settings of a field, in the shelf inside its block. */
const settingsOf = (block: HTMLElement) =>
  within(block).findByRole('group', { name: 'Field settings' });

/** Opens the settings of a selected field from the button in its tab. */
const openSettings = async (block: HTMLElement) => {
  await userEvent.click(
    await within(block).findByRole('button', { name: 'Field settings' }),
  );
  return settingsOf(block);
};

/** Selects a field as Escape from its question does. */
const selectField = async (block: HTMLElement) => {
  const question = block.querySelector('[data-field-label]');
  if (question === null) throw new Error('No question');
  await userEvent.click(question);
  await userEvent.keyboard('{Escape}');
  await waitFor(() =>
    expect(getComputedStyle(block).outlineStyle).toBe('solid'),
  );
};

/**
 * A field shows its tab, with its settings and delete buttons, in the
 * gutter at the end of its line while the pointer is over it, and while it
 * is selected. The field's box stays as it is under the pointer. A
 * selected field gives way to the block under the pointer, until a key is
 * pressed in the text.
 */
export const ActionsOfAField: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    const border = getComputedStyle(block).borderTopColor;
    await expect(block.querySelector('[data-block-tab]')).toBeNull();

    pointAt(block);
    const settings = await within(block).findByRole('button', {
      name: 'Field settings',
    });
    // Shown once it has been placed.
    await waitFor(() =>
      expect(
        within(block).getByRole('button', { name: 'Delete field' }),
      ).toBeVisible(),
    );
    // Past the end of the field's box, in the gutter.
    await expect(settings.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      block.getBoundingClientRect().right,
    );
    await expect(getComputedStyle(block).borderTopColor).toBe(border);

    // Selected, with the pointer over a paragraph: the paragraph's handle,
    // and no tab, until a key is pressed in the text.
    await selectField(block);
    const elsewhere = editor.querySelector(':scope > p');
    if (elsewhere === null) throw new Error('No paragraph');
    pointAt(elsewhere);
    await waitFor(() =>
      expect(block.querySelector('[data-block-tab]')).toBeNull(),
    );
    await userEvent.keyboard('{Shift}');
    await waitFor(() =>
      expect(
        within(block).getByRole('button', { name: 'Field settings' }),
      ).toBeVisible(),
    );
  },
};

/**
 * The settings button opens the field's settings in its shelf, the last
 * row of the field's box. The field's question does not move in the box.
 */
export const FieldSettingsOpen: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    await selectField(block);
    const question = block.querySelector('[data-field-label]');
    if (question === null) throw new Error('No question');
    // Where the question is in the field's box.
    const offset = () =>
      question.getBoundingClientRect().top - block.getBoundingClientRect().top;
    const before = offset();
    const shelf = await openSettings(block);
    await expect(
      within(block).getByRole('button', { name: 'Field settings' }),
    ).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => {
      expect(Math.abs(offset() - before)).toBeLessThanOrEqual(1);
      expect(shelf.getBoundingClientRect().top).toBeGreaterThanOrEqual(
        question.getBoundingClientRect().bottom,
      );
    });
  },
};

/**
 * The drawn control opens the list of input controls over the page, each
 * with a picture of it, and shows that its list is open.
 */
export const InputControlOpen: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    await selectField(block);

    const control = block.querySelector<HTMLElement>(
      '[data-field-control-trigger]',
    );
    if (control === null) throw new Error('No input control');
    await userEvent.click(control);
    await within(canvasElement.ownerDocument.body).findByRole('listbox');
    await expect(control).toHaveAttribute('aria-expanded', 'true');
    await expect(
      within(block).queryByRole('group', { name: 'Field settings' }),
    ).toBeNull();
  },
};

/** The attribute's pill opens the list of attributes in a popover under it. */
export const AttributeListOpen: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    await selectField(block);

    const pill = block.querySelector<HTMLElement>('[data-attribute-pill]');
    if (pill === null) throw new Error('No attribute pill');
    await userEvent.click(pill);
    const popover = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: 'Choose an attribute' },
    );
    await expect(pill).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() =>
      expect(within(popover).getByRole('combobox')).toHaveFocus(),
    );
  },
};

/**
 * A field put in from the toolbar opens its list of attributes in a popover
 * at its pill, with the keyboard in the list's search box.
 */
export const ChoosingAnAttribute: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    await selectField(block);
    await userEvent.click(canvas.getByRole('button', { name: 'Field' }));
    const popover = await within(canvasElement.ownerDocument.body).findByRole(
      'dialog',
      { name: 'Choose an attribute' },
    );
    const added = fieldBlock(
      editor,
      popover
        .querySelector('[data-field-insert-picker]')
        ?.getAttribute('data-field-insert-picker') ?? '',
    );
    await expect(added).not.toBe(block);
    await waitFor(() =>
      expect(within(popover).getByRole('combobox')).toHaveFocus(),
    );
  },
};

/**
 * A field in a branch of a logic block opens its settings in its shelf as
 * any field does, inside the branch, and its tab stands in the gutter.
 */
export const FieldInsideALogicBranch: Story = {
  args: {
    stage: {
      ...LONG_FORM,
      fields: {
        ...LONG_FORM.fields,
        form: {
          ...LONG_FORM.fields.form,
          content: {
            'en-US': [
              ...paragraphs(1, 4),
              `{${dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: AGE })}, select, missing {} other {${fieldBlockMarkdown(RELATIONSHIP_FIELD)}}}`,
              ...paragraphs(5, 4),
            ].join('\n\n'),
          },
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    const branch = block.closest('[data-logic-branch-content]');
    await expect(branch).not.toBeNull();
    block.scrollIntoView({ block: 'center' });
    await selectField(block);
    const shelf = await openSettings(block);
    await expect(branch?.contains(shelf)).toBe(true);
    // Its tab, in the gutter past the end of the branch's line.
    const tab = block.querySelector('[data-block-tab]');
    if (tab === null) throw new Error('No tab');
    await expect(tab.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      block.getBoundingClientRect().right,
    );
  },
};

const DRAFT_FIELD = testId('story/field-block/draft');

/** Whether `element` lays out its children side by side, as a flex row. */
const isRow = (element: Element) => {
  const style = getComputedStyle(element);
  return style.display.includes('flex') && style.flexDirection === 'row';
};

/**
 * The column of the field block that contains its question, and the column
 * beside it, read from the layout: the question's ancestor whose parent lays
 * out its children in a row. Undefined while the question is above the
 * control.
 */
const columnsOf = (block: HTMLElement) => {
  for (
    let column = block.querySelector('[data-field-label]')?.parentElement;
    column !== null && column !== undefined && column !== block;
    column = column.parentElement
  ) {
    const parent = column.parentElement;
    if (parent !== null && isRow(parent)) {
      const control = column.nextElementSibling;
      return control instanceof HTMLElement
        ? { question: column, control }
        : undefined;
    }
  }
  return undefined;
};

/**
 * Fields whose question is beside the answer (`inline`) are drawn as the
 * interview draws them: the question in one half of the field, the control
 * in the other, whether the field has an attribute or not. A field whose
 * question is above the answer is drawn as before.
 */
export const QuestionBesideTheAnswer: Story = {
  args: {
    stage: {
      ...LONG_FORM,
      fields: {
        ...LONG_FORM.fields,
        form: {
          content: {
            'en-US': [
              LONG_PARAGRAPH,
              fieldBlockMarkdown(RELATIONSHIP_FIELD),
              fieldBlockMarkdown(DRAFT_FIELD),
              fieldBlockMarkdown(AGE_FIELD),
            ].join('\n\n'),
          },
          fields: [
            {
              id: RELATIONSHIP_FIELD,
              variable: RELATIONSHIP,
              prompt: { 'en-US': 'How do you know this person?' },
              inline: true,
            },
            {
              id: DRAFT_FIELD,
              variable: '',
              prompt: { 'en-US': 'Where did you meet?' },
              inline: true,
            },
            {
              id: AGE_FIELD,
              variable: AGE,
              prompt: { 'en-US': 'How old is this person?' },
            },
          ],
        },
      },
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const relationship = fieldBlock(editor, RELATIONSHIP_FIELD);
    const textBox = await waitFor(() => {
      const found = relationship.querySelector('input');
      if (found === null) throw new Error('No text box');
      return found;
    });

    for (const fieldId of [RELATIONSHIP_FIELD, DRAFT_FIELD]) {
      const block = fieldBlock(editor, fieldId);
      const columns = columnsOf(block);
      await expect(columns, `${fieldId}: beside the control`).toBeDefined();
      if (columns === undefined) continue;
      const row = columns.control.parentElement?.getBoundingClientRect();
      if (row === undefined) throw new Error('No row');
      await expect(
        columns.control.getBoundingClientRect().width,
      ).toBeGreaterThanOrEqual(row.width / 3);
      await expect(
        columns.question.getBoundingClientRect().width,
      ).toBeGreaterThanOrEqual(row.width / 3);
    }
    // The text box is drawn across its half of the field.
    const row = columnsOf(relationship)?.control.parentElement;
    if (row === null || row === undefined) throw new Error('No row');
    await expect(textBox.getBoundingClientRect().width).toBeGreaterThanOrEqual(
      row.getBoundingClientRect().width / 4,
    );
    await expect(columnsOf(fieldBlock(editor, AGE_FIELD))).toBeUndefined();
  },
};
