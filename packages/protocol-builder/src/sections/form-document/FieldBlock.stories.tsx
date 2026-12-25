import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  fieldBlockMarkdown,
  NodeDefinitionSchema,
} from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import {
  fixtureProtocolSections,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';

const RELATIONSHIP = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const RELATIONSHIP_FIELD = testId('story/field-block/relationship');
const AGE_FIELD = testId('story/field-block/age');
// A field whose attribute was deleted from the codebook: another is chosen in
// its settings.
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
          'A field of a form: its question, its hint and its input control, which opens the list of input controls. While the pointer is over the field, or while the field is selected, a tab on its top edge names the field’s attribute and shows the settings and delete buttons, and the field has an outline: platinum under the pointer, and the focus outline of a form field while the researcher is working in it. The field’s settings, in which its attribute is chosen, open under the field from the settings button. A new field is scrolled to the middle of the page, and its settings open by themselves.',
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

/** The attribute list that is open in a field's settings, ready to search. */
const attributeList = (body: HTMLElement) =>
  waitFor(() => {
    const list = body.querySelector<HTMLElement>(
      '[data-attribute-picker-popup][data-open]',
    );
    if (list === null) throw new Error('No attribute list');
    expect(within(list).getByRole('combobox')).toHaveFocus();
    return list;
  });

/** The settings that are open, under their field. */
const openedSettings = (body: HTMLElement) =>
  within(body).findByRole('group', { name: 'Field settings' });

/** Opens the settings of a selected field from the button in its tab. */
const openSettings = async (block: HTMLElement) => {
  await userEvent.click(
    await within(block).findByRole('button', { name: 'Field settings' }),
  );
  return openedSettings(block);
};

/** The tab of the field in `block`, once it is shown where it stands. */
const tabOf = (block: HTMLElement) =>
  waitFor(() => {
    const tab = block.querySelector<HTMLElement>('[data-block-tab]');
    if (tab === null) throw new Error('No tab');
    expect(tab).toBeVisible();
    return tab;
  });

/**
 * The tab is a row on the top edge of the field, clear of its question and
 * within the field from side to side, with the attribute's pill before its
 * two buttons.
 */
const expectTabOnTheTopEdge = async (block: HTMLElement) => {
  const tab = await tabOf(block);
  await waitFor(() => {
    const row = tab.getBoundingClientRect();
    const box = block.getBoundingClientRect();
    expect(row.top).toBeLessThan(box.top);
    expect(row.bottom).toBeLessThanOrEqual(box.top + 1);
    expect(row.left).toBeGreaterThanOrEqual(box.left);
    expect(row.right).toBeLessThanOrEqual(box.right);
    // None of its own parts is pushed out of it.
    for (const part of tab.querySelectorAll('button, [data-field-attribute]')) {
      const drawn = part.getBoundingClientRect();
      expect(drawn.width).toBeGreaterThan(0);
      expect(drawn.left).toBeGreaterThanOrEqual(row.left - 1);
      expect(drawn.right).toBeLessThanOrEqual(row.right + 1);
    }
  });
  return tab;
};

/** Of the editor and its blocks, those that have the focus outline. */
const outlined = (editor: HTMLElement) => {
  const field = editor.closest('[data-rich-text-field]');
  if (field === null) throw new Error('No editor');
  return [field, ...editor.querySelectorAll('[data-field-id]')].filter(
    (element) => getComputedStyle(element).outlineStyle === 'solid',
  );
};

/** Selects a field as Escape from its question does. */
const selectField = async (block: HTMLElement) => {
  const question = block.querySelector('[data-field-label]');
  if (question === null) throw new Error('No question');
  await userEvent.click(question);
  await userEvent.keyboard('{Escape}');
  // The outline alone would not tell a selected field from one that is only
  // under the pointer.
  await waitFor(() => {
    expect(block).toHaveAttribute('data-selected');
    expect(getComputedStyle(block).outlineStyle).toBe('solid');
  });
};

/**
 * A field shows its tab, with its attribute and its settings and delete
 * buttons, on its top edge, and has an outline, while the pointer is over it
 * and while it is selected. The outline is the focus outline of a form field
 * while the field is selected, and the editor then has none. A selected field
 * gives way to the block under the pointer, until a key is pressed in the
 * text.
 */
export const ActionsOfAField: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    await expect(getComputedStyle(block).outlineStyle).toBe('none');
    await expect(block.querySelector('[data-block-tab]')).toBeNull();

    pointAt(block);
    // Shown once it has been placed.
    await waitFor(() =>
      expect(
        within(block).getByRole('button', { name: 'Delete field' }),
      ).toBeVisible(),
    );
    const tab = await expectTabOnTheTopEdge(block);
    await expect(tab).toHaveTextContent('Attribute: relationship_to_ego');
    // The pointer reaches the tab from the field without losing it: the part
    // of the tab outside the field counts as the field.
    for (const button of tab.querySelectorAll('button')) {
      pointAt(button);
      await new Promise((resolve) => setTimeout(resolve, 50));
      await expect(block.querySelector('[data-block-tab]')).toBe(tab);
    }
    await expect(getComputedStyle(block).outlineStyle).toBe('solid');

    // Selected, with the pointer over a paragraph: the paragraph's handle,
    // and no tab, until a key is pressed in the text.
    await selectField(block);
    await expect(outlined(editor)).toEqual([block]);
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
 * The settings button opens the field's settings under the field, inside its
 * ring, with the field's attribute first and the keyboard on it. The field
 * keeps its tab. One Escape closes the attribute's list, and the next closes
 * the settings, with the keyboard back on their button.
 */
export const FieldSettingsOpen: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    await selectField(block);
    const control = block.querySelector('[data-field-control]');
    if (control === null) throw new Error('No input control');
    const settings = await openSettings(block);
    const button = within(block).getByRole('button', {
      name: 'Field settings',
    });
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => {
      const drawn = settings.getBoundingClientRect();
      const box = block.getBoundingClientRect();
      expect(drawn.height).toBeGreaterThan(200);
      expect(drawn.top).toBeGreaterThanOrEqual(
        control.getBoundingClientRect().bottom,
      );
      expect(drawn.bottom).toBeLessThanOrEqual(box.bottom + 1);
      expect(drawn.left).toBeGreaterThanOrEqual(box.left);
      expect(drawn.right).toBeLessThanOrEqual(box.right);
    });
    await expectTabOnTheTopEdge(block);
    await expect(outlined(editor)).toEqual([block]);

    const attribute = within(settings).getByRole('combobox', {
      name: /^Attribute/,
    });
    await waitFor(() => expect(attribute).toHaveFocus());
    await userEvent.click(attribute);
    await attributeList(canvasElement.ownerDocument.body);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(attribute).toHaveFocus());
    await expect(settings).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settings).not.toBeInTheDocument());
    await expect(button).toHaveFocus();

    // Left open, to be looked at.
    await userEvent.click(button);
    await openedSettings(block);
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

/**
 * A field put in from the Insert menu opens its settings by itself, with the
 * attribute list open and the keyboard in its search box. Choosing an
 * attribute keeps the settings open, and the rest of them appear. As they
 * close, the keyboard goes to the field's question.
 */
export const ChoosingAnAttribute: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = canvasElement.ownerDocument.body;
    const editor = await formEditor(canvasElement);
    const block = fieldBlock(editor, RELATIONSHIP_FIELD);
    block.scrollIntoView({ block: 'center' });
    await selectField(block);
    await chooseFromInsertMenu(canvasElement, /^Form Field/);

    await attributeList(body);
    const settings = await openedSettings(body);
    const added = settings.closest<HTMLElement>('[data-field-id]');
    if (added === null) throw new Error('The settings are in no field');
    await expect(added).not.toBe(block);
    await expect(await tabOf(added)).toHaveTextContent('Choose an attribute');
    await expect(within(settings).queryByRole('switch')).toBeNull();

    // Typed at once, with no click first.
    await userEvent.keyboard('flagged{ArrowDown}{Enter}');
    await expect(
      await within(settings).findByRole('switch', {
        name: 'Show validation hints',
      }),
    ).toBeVisible();
    await waitFor(() =>
      expect(
        within(settings).getByRole('combobox', { name: /^Attribute.*flagged/ }),
      ).toHaveFocus(),
    );
    await expect(await tabOf(added)).toHaveTextContent('Attribute: flagged');

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(settings).not.toBeInTheDocument());
    await userEvent.keyboard('Would you like us to ask again?');
    await expect(added.querySelector('[data-field-label]')).toHaveTextContent(
      'Would you like us to ask again?',
    );
  },
};

const LONG_NAME_FIELD = testId('story/field-block/long-name');
const LONG_NAME = testId('story/field-block/long-name-attribute');
/** The control that puts the attribute with a long name in the codebook. */
const ADD_LONG_NAME = 'Add an attribute with a long name as a collaborator';

/** The fixture's person type, with the attributes given as well as its own. */
const personWithAttributes = (
  attributes: Readonly<Record<string, SectionDoc>>,
): SectionDoc => {
  const person =
    fixtureProtocolSections()[
      sectionId({
        kind: 'codebookNode',
        typeId: fixtureTypeId('node', 'person'),
      })
    ];
  const variables = person?.variables;
  if (typeof variables !== 'object' || variables === null) {
    throw new Error('The fixture has no person.');
  }
  return {
    ...person,
    variables: {
      ...variables,
      ...attributes,
    },
  };
};

/** The form of a narrow editor: its first line is a field. */
const LONG_NAME_STORY = {
  stage: {
    ...LONG_FORM,
    fields: {
      ...LONG_FORM.fields,
      form: {
        content: { 'en-US': fieldBlockMarkdown(LONG_NAME_FIELD) },
        fields: [
          {
            id: LONG_NAME_FIELD,
            variable: LONG_NAME,
            prompt: { 'en-US': 'How often do you talk?' },
          },
        ],
      },
    },
  },
  collaboratorRevision: {
    controlLabel: ADD_LONG_NAME,
    section: sectionId({
      kind: 'codebookNode',
      typeId: fixtureTypeId('node', 'person'),
    }),
    document: personWithAttributes({
      [LONG_NAME]: {
        name: 'how_often_they_talked_about_important_matters',
        type: 'text',
        component: 'Text',
      },
    }),
  },
} as const;

const longNameIsCutShort: Story['play'] = async ({ canvasElement }) => {
  await awaitPassiveEffects();
  const editor = await formEditor(canvasElement);
  await userEvent.click(
    within(canvasElement).getByRole('button', { name: ADD_LONG_NAME }),
  );
  const block = fieldBlock(editor, LONG_NAME_FIELD);
  await waitFor(() =>
    expect(block.querySelector('[data-field-control] input')).not.toBeNull(),
  );
  await selectField(block);
  // The first field, directly under the toolbar: the tab stays in the
  // editor's text area.
  const tab = await tabOf(block);
  const host = editor.closest('[data-block-frames-host]');
  if (host === null) throw new Error('No text area');
  await waitFor(() => {
    const row = tab.getBoundingClientRect();
    const box = block.getBoundingClientRect();
    const area = host.getBoundingClientRect();
    expect(row.top).toBeGreaterThanOrEqual(area.top);
    expect(row.left).toBeGreaterThanOrEqual(box.left);
    expect(row.right).toBeLessThanOrEqual(box.right);
    for (const button of tab.querySelectorAll('button')) {
      const drawn = button.getBoundingClientRect();
      expect(drawn.left).toBeGreaterThanOrEqual(row.left);
      expect(drawn.right).toBeLessThanOrEqual(row.right);
    }
  });
  // The settings, and each control in them, stay within the field's width.
  const settings = await openSettings(block);
  await waitFor(() => {
    const box = block.getBoundingClientRect();
    for (const part of [settings, ...settings.querySelectorAll('button')]) {
      const shown = part.getBoundingClientRect();
      expect(shown.left).toBeGreaterThanOrEqual(box.left);
      expect(shown.right).toBeLessThanOrEqual(box.right);
    }
  });
};

/**
 * In a narrow editor, a long attribute name is cut short in the tab rather
 * than pushing the buttons out of it, and the tab of a field directly under
 * the toolbar stays below the toolbar.
 */
export const LongNameInANarrowEditor: Story = {
  args: {
    ...LONG_NAME_STORY,
    renderEditor: ({ actions, ...editor }) => (
      <div className="w-[28rem]">
        <StageEditor
          {...editor}
          registry={alterFormStageEditor}
          actions={actions}
        />
      </div>
    ),
  },
  play: longNameIsCutShort,
};

/** The same for a form written in Arabic, in an interface right to left. */
export const LongNameRightToLeft: Story = {
  args: {
    ...LONG_NAME_STORY,
    stage: {
      ...LONG_FORM,
      fields: {
        ...LONG_FORM.fields,
        form: {
          content: { ar: fieldBlockMarkdown(LONG_NAME_FIELD) },
          fields: [
            {
              id: LONG_NAME_FIELD,
              variable: LONG_NAME,
              prompt: { ar: 'ما اسمك؟' },
            },
          ],
        },
      },
    },
    localization: { defaultLocale: 'ar', locales: ['ar'] },
  },
  globals: { appDirection: 'rtl' },
  play: longNameIsCutShort,
};

/**
 * A field in a branch of a logic block shows its tab on its top edge, as any
 * field does, and opens its settings under it.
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
    await expectTabOnTheTopEdge(block);
    await expect(await openSettings(block)).toBeVisible();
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

const HINTS_ABOVE_FIELD = testId('story/field-block/hints-above');
const HINTS_BESIDE_FIELD = testId('story/field-block/hints-beside');
const NICKNAME = testId('story/field-block/nickname');
const MEETING_PLACE = testId('story/field-block/meeting-place');
/** A text attribute with a rule whose hint is shown before the answer. */
const SHORT_ANSWER = {
  type: 'text',
  component: 'Text',
  validation: { minLength: 4 },
};

/**
 * The validation hints of a field are under its question, as they are during
 * the interview, whether the question is above the answer or beside it. The
 * button that opens the list of input controls covers only the control, so a
 * click on the hints selects the field and does not open the list.
 */
export const ValidationHints: Story = {
  args: {
    stage: {
      ...LONG_FORM,
      fields: {
        ...LONG_FORM.fields,
        form: {
          content: {
            'en-US': [
              LONG_PARAGRAPH,
              fieldBlockMarkdown(HINTS_ABOVE_FIELD),
              fieldBlockMarkdown(HINTS_BESIDE_FIELD),
            ].join('\n\n'),
          },
          fields: [
            {
              id: HINTS_ABOVE_FIELD,
              variable: NICKNAME,
              prompt: { 'en-US': 'What do you call this person?' },
              showValidationHints: true,
            },
            {
              id: HINTS_BESIDE_FIELD,
              variable: MEETING_PLACE,
              prompt: { 'en-US': 'Where did you meet this person?' },
              showValidationHints: true,
              inline: true,
            },
          ],
        },
      },
    },
    nodeTypes: {
      [fixtureTypeId('node', 'person')]: NodeDefinitionSchema.parse(
        personWithAttributes({
          [NICKNAME]: { ...SHORT_ANSWER, name: 'nickname' },
          [MEETING_PLACE]: { ...SHORT_ANSWER, name: 'meeting_place' },
        }),
      ),
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    for (const fieldId of [HINTS_ABOVE_FIELD, HINTS_BESIDE_FIELD]) {
      const block = fieldBlock(editor, fieldId);
      block.scrollIntoView({ block: 'center' });
      const hints = await within(block).findByText(/at least 4 characters/);
      const trigger = block.querySelector('[data-field-control-trigger]');
      const question = block.querySelector('[data-field-label]');
      if (trigger === null || question === null) {
        throw new Error('No question or control');
      }
      const above = hints.getBoundingClientRect();
      const pressed = trigger.getBoundingClientRect();
      await expect(above.top).toBeGreaterThanOrEqual(
        question.getBoundingClientRect().bottom - 1,
      );
      await expect(
        above.bottom <= pressed.top || above.right <= pressed.left,
        `${fieldId}: the hints are outside the button`,
      ).toBe(true);

      await userEvent.click(hints);
      await waitFor(() => expect(block).toHaveAttribute('data-selected'));
      await expect(
        within(canvasElement.ownerDocument.body).queryByRole('listbox'),
      ).toBeNull();
    }
  },
};
