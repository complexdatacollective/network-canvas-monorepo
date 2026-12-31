import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  dynamicValueNameFor,
  fieldBlockMarkdown,
} from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import { egoFormStageEditor } from '../../editors/ego-form/EgoFormStageEditor.ts';
import { nameGeneratorStageEditor } from '../../editors/name-generator/NameGeneratorStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import { chooseEditingLanguage } from '../../testing/chooseEditingLanguage.ts';
import { chooseFromInsertMenu } from '../../testing/insertMenuStories.ts';
import {
  fixtureProtocolSections,
  fixtureStageId,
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
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const RELATIONSHIP_FIELD = testId('story/field/relationship');
const AGE_FIELD = testId('story/field/age');

/** An alter form written as the participant reads it, in two languages. */
const ALTER_FORM = {
  type: 'AlterForm' as const,
  fields: {
    ...loadFixtureStage('alter-form-1').fields,
    form: {
      content: {
        'en-US': `# About this person\n\nTell us a little about each person that you named.\n\n${fieldBlockMarkdown(RELATIONSHIP_FIELD)}\n\n${fieldBlockMarkdown(AGE_FIELD)}`,
        'es': `# Sobre esta persona\n\nCuéntanos un poco sobre cada persona que nombraste.\n\n${fieldBlockMarkdown(RELATIONSHIP_FIELD)}`,
      },
      fields: [
        {
          id: RELATIONSHIP_FIELD,
          variable: RELATIONSHIP,
          prompt: {
            'en-US': 'How do you know this person?',
            'es': '¿De qué conoces a esta persona?',
          },
          hint: { 'en-US': 'For example, a friend or a colleague.' },
        },
        {
          id: AGE_FIELD,
          variable: AGE,
          prompt: { 'en-US': 'How old is this person?' },
        },
      ],
    },
  },
};

const BILINGUAL = { defaultLocale: 'en-US', locales: ['en-US', 'es'] };

const meta = {
  title: 'Protocol Builder/Sections/Form',
  component: StageEditorStoryHost,
  args: {
    stageId: testId('story/alter-form'),
    stage: ALTER_FORM,
    localization: BILINGUAL,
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
          'A form, written as one document in each language: its text, and a block for each question among its paragraphs. Each field block shows the question and hint that the researcher types in place, and the control that the participant answers with: clicking the control opens the list of input controls. While the pointer is over a field, or the field is selected, a tab on its top edge names its attribute and shows a settings button and a delete button; the settings button opens the field’s settings in a popover, in which its attribute is chosen and its input control and validation are set. The Form field item of the Insert menu (or Mod-Shift-F) adds a field and opens its settings.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The form's editor. */
const formEditor = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole('textbox', { name: 'Form content' });

/** The frame of the field block for `fieldId`. */
const fieldFrame = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const frame = editor.querySelector<HTMLElement>(
    `[data-field-id="${fieldId}"]`,
  );
  if (frame === null) throw new Error(`No field "${fieldId}"`);
  return frame;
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

/** The id of the field whose settings are open. */
const fieldInSettings = async (body: HTMLElement): Promise<string> =>
  (await openedSettings(body)).closest<HTMLElement>('[data-field-id]')?.dataset
    .fieldId ?? '';

/** Puts the caret at the end of a field's question. */
const caretInQuestion = async (editor: HTMLElement, fieldId: string) => {
  const label = fieldFrame(editor, fieldId).querySelector('[data-field-label]');
  if (label === null) throw new Error('No question');
  await userEvent.click(label);
  const range = label.ownerDocument.createRange();
  range.selectNodeContents(label);
  range.collapse(false);
  const selection = label.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};

/** The form as the researcher meets it: text, fields and their controls. */
export const Main: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    await expect(editor).toHaveTextContent('About this person');
    const frame = fieldFrame(editor, RELATIONSHIP_FIELD);
    await expect(frame).toHaveTextContent('How do you know this person?');
    // The control is a picture of what the participant answers with, under
    // the button that chooses it.
    const control = frame.querySelector('[data-field-control]');
    await expect(control?.querySelector('[inert] input')).not.toBeNull();
    await expect(
      control?.querySelector('[data-field-control-trigger]'),
    ).toHaveAccessibleName('Input control: Text Input');
    // Selected, the field shows its tab, which names its attribute.
    await caretInQuestion(editor, RELATIONSHIP_FIELD);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        within(frame).getByRole('button', { name: 'Field settings' }),
      ).toBeVisible(),
    );
    await expect(frame.querySelector('[data-block-tab]')).toHaveTextContent(
      'Attribute: relationship_to_ego',
    );
  },
};

/**
 * The Spanish form leaves out the age question. That is allowed, and the note
 * above the editor says so.
 */
export const SpanishWithNote: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    await formEditor(canvasElement);
    await expect(canvas.queryByText(/does not include/)).toBeNull();

    await chooseEditingLanguage(canvasElement, /español/);

    await expect(
      await canvas.findByText(/does not include 1 field/),
    ).toHaveTextContent('age');
    const editor = await formEditor(canvasElement);
    await expect(editor).toHaveTextContent('¿De qué conoces a esta persona?');
  },
};

/** A name generator's form, shown in a dialog with a title of its own. */
export const NameGeneratorDialogTitle: Story = {
  args: {
    stageId: fixtureStageId('name-generator-1'),
    stage: undefined,
    localization: undefined,
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={nameGeneratorStageEditor}
        actions={actions}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole('textbox', { name: 'Dialog title' }),
    ).toHaveTextContent('Add a person');
    await formEditor(canvasElement);
  },
};

/** The ego form, whose heading and introduction are part of its text. */
export const EgoForm: Story = {
  args: {
    stageId: fixtureStageId('ego-form-1'),
    stage: undefined,
    localization: undefined,
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={egoFormStageEditor}
        actions={actions}
      />
    ),
  },
};

/**
 * Chooses `attribute` in a new field's attribute list with Enter, then closes
 * the settings with Escape and types `text` straight after it, in the same
 * task: before the browser draws another frame, as a quick typist can. Every
 * key must reach the new field's question.
 */
const chooseThenType = async (
  picker: HTMLElement,
  attribute: string,
  text: string,
) => {
  const search = within(picker).getByRole('combobox');
  await waitFor(() => expect(search).toHaveFocus());
  await userEvent.keyboard(attribute);
  await waitFor(() =>
    expect(
      picker.ownerDocument.getElementById(
        search.getAttribute('aria-activedescendant') ?? '',
      )?.textContent,
    ).toMatch(new RegExp(`^${attribute}`)),
  );
  await userEvent.keyboard('{Enter}');
  // The settings stay open, with the keyboard on the attribute chosen.
  const settings = await openedSettings(picker.ownerDocument.body);
  await waitFor(() =>
    expect(
      within(settings).getByRole('combobox', { name: /^Attribute/ }),
    ).toHaveFocus(),
  );
  // No pause between keys, so none of them waits for a frame either.
  await userEvent.setup({ delay: null }).keyboard(`{Escape}${text}`);
};

/** The Insert menu’s Form field item adds a field and opens its settings at the attribute list. */
export const InsertFieldFromToolbar: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    await caretInQuestion(editor, AGE_FIELD);
    // Selected, so that what goes in goes after it: nothing goes in with
    // the caret in a question.
    await userEvent.keyboard('{Escape}');

    await chooseFromInsertMenu(canvasElement, /^Form field/);

    const picker = await attributeList(canvasElement.ownerDocument.body);
    const added = await fieldInSettings(canvasElement.ownerDocument.body);
    await chooseThenType(picker, 'name', 'What is their name?');

    await waitFor(() =>
      expect(
        body.queryByRole('group', { name: 'Field settings' }),
      ).not.toBeInTheDocument(),
    );
    const frame = fieldFrame(editor, added);
    await expect(frame.querySelector('[data-field-label]')).toHaveTextContent(
      /^What is their name\?$/,
    );
    // Selected, the field names its new attribute in its tab.
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(frame.querySelector('[data-block-tab]')).toHaveTextContent(
        /^Attribute: name/,
      ),
    );
  },
};

/** Mod-Shift-F adds a field at the caret and opens its settings. */
export const InsertFieldWithKeyboard: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    // The key is named on the editor and on the Insert menu’s Form field item,
    // which does the same, and described in the editor's description.
    await expect(editor).toHaveAttribute(
      'aria-keyshortcuts',
      expect.stringMatching(/ (Meta|Control)\+Shift\+F$/),
    );
    const key = editor.getAttribute('aria-keyshortcuts')?.split(' ').at(-1);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Insert' }),
    );
    await expect(
      await body.findByRole('menuitem', { name: /^Form field/ }),
    ).toHaveAttribute('aria-keyshortcuts', key);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('menu')).toBeNull());
    await expect(editor).toHaveAccessibleDescription(
      /Press (Command|Control)\+Shift\+F to add a field\.$/,
    );
    await caretInQuestion(editor, AGE_FIELD);
    // Selected, so that what goes in goes after it: nothing goes in with
    // the caret in a question.
    await userEvent.keyboard('{Escape}');

    await userEvent.keyboard(withMod('{Shift>}f{/Shift}'));

    const picker = await attributeList(canvasElement.ownerDocument.body);
    const added = await fieldInSettings(canvasElement.ownerDocument.body);
    await expect(fieldFrame(editor, added)).toHaveAttribute(
      'data-indeterminate',
    );

    // Dismissed untouched, the new field goes again: the first Escape closes
    // the list, and the second the settings.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(picker).not.toHaveAttribute('data-open'));
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        editor.querySelector(`[data-field-id="${added}"]`),
      ).not.toBeInTheDocument(),
    );
  },
};

/**
 * Mod-Shift-F, then an attribute chosen in the settings of the new field:
 * once Escape closes them, the keys typed next go into its question.
 */
export const InsertFieldWithKeyboardThenType: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    await caretInQuestion(editor, AGE_FIELD);
    // Selected, so that what goes in goes after it: nothing goes in with
    // the caret in a question.
    await userEvent.keyboard('{Escape}');

    await userEvent.keyboard(withMod('{Shift>}f{/Shift}'));

    const picker = await attributeList(canvasElement.ownerDocument.body);
    const added = await fieldInSettings(canvasElement.ownerDocument.body);
    await chooseThenType(picker, 'name', 'What is their name?');

    await waitFor(() =>
      expect(
        body.queryByRole('group', { name: 'Field settings' }),
      ).not.toBeInTheDocument(),
    );
    await expect(
      fieldFrame(editor, added).querySelector('[data-field-label]'),
    ).toHaveTextContent(/^What is their name\?$/);
  },
};

/** The button over a field's control, which opens its list of controls. */
const controlTrigger = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const trigger = fieldFrame(editor, fieldId).querySelector<HTMLElement>(
    '[data-field-control-trigger]',
  );
  if (trigger === null) throw new Error(`No input control on "${fieldId}"`);
  return trigger;
};

/**
 * A selected field shows its settings button and its delete button in its
 * tab, and the settings open under it from the settings button (or from
 * Enter on the selected field), not as the field is selected.
 */
export const SettingsFromTheFieldsButton: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    await caretInQuestion(editor, RELATIONSHIP_FIELD);

    await userEvent.keyboard('{Escape}');

    const frame = fieldFrame(editor, RELATIONSHIP_FIELD);
    await waitFor(() => expect(frame).toHaveAttribute('data-selected'));
    const button = await within(frame).findByRole('button', {
      name: 'Field settings',
    });
    await expect(
      body.queryByRole('group', { name: 'Field settings' }),
    ).toBeNull();

    await userEvent.click(button);
    // In the field itself.
    const settings = await within(frame).findByRole('group', {
      name: 'Field settings',
    });
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    // Focus is at the first of them, the field's attribute.
    await waitFor(() =>
      expect(
        within(settings).getByRole('combobox', { name: /^Attribute/ }),
      ).toHaveFocus(),
    );
    // The input control is chosen on the field itself, not here.
    await expect(
      within(settings).queryByText('Input control'),
    ).not.toBeInTheDocument();
    await expect(
      within(settings).queryByText('Interactive preview'),
    ).not.toBeInTheDocument();
    // The field is deleted from the button beside the settings button.
    await expect(
      within(settings).queryByRole('button', { name: 'Delete field' }),
    ).toBeNull();
    const remove = within(frame).getByRole('button', { name: 'Delete field' });
    await expect(remove).toBeInTheDocument();
  },
};

/** Opens the list of input controls of the field `fieldId`. */
const openControlList = async (
  canvasElement: HTMLElement,
  editor: HTMLElement,
  fieldId: string,
) => {
  await userEvent.click(controlTrigger(editor, fieldId));
  return within(canvasElement.ownerDocument.body).findByRole('listbox');
};

/**
 * A click on a field's control opens the list of input controls, not the
 * settings: each control of the attribute's type, with a picture of it and a
 * line that describes it. Choosing another draws the field with it.
 */
export const ChooseInputControlWithThePointer: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);

    const list = await openControlList(
      canvasElement,
      editor,
      RELATIONSHIP_FIELD,
    );
    await expect(
      within(list).getByRole('option', { name: 'Text Input' }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(
      body.queryByRole('group', { name: 'Field settings' }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(fieldFrame(editor, RELATIONSHIP_FIELD)).toHaveAttribute(
        'data-selected',
      ),
    );

    const area = within(list).getByRole('option', { name: 'Text Area' });
    await expect(area).toHaveAccessibleDescription(
      'A larger box in which the participant types a longer answer.',
    );
    await expect(
      area.querySelector('[data-input-control-preview] textarea'),
    ).not.toBeNull();
    await userEvent.click(area);

    await waitFor(() =>
      expect(
        fieldFrame(editor, RELATIONSHIP_FIELD).querySelector(
          '[data-field-control] textarea',
        ),
      ).not.toBeNull(),
    );
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
  },
};

/**
 * From the keyboard: Escape in the question selects the field, Tab moves to
 * its settings button, its delete button and then its control, and Enter
 * opens the list, which starts on the control in use.
 * Escape closes the list, giving focus back to the control.
 */
export const ChooseInputControlWithTheKeyboard: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    await caretInQuestion(editor, RELATIONSHIP_FIELD);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(fieldFrame(editor, RELATIONSHIP_FIELD)).toHaveAttribute(
        'data-selected',
      ),
    );

    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    const trigger = controlTrigger(editor, RELATIONSHIP_FIELD);
    await expect(trigger).toHaveFocus();
    await expect(trigger).toHaveAccessibleName('Input control: Text Input');

    await userEvent.keyboard('{Enter}');
    const list = await body.findByRole('listbox');
    // A key goes to the option that has the focus, which can follow the
    // highlight a frame later.
    await waitFor(() =>
      expect(
        within(list).getByRole('option', { name: 'Text Input' }),
      ).toHaveFocus(),
    );
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() =>
      expect(
        within(list).getByRole('option', { name: 'Text Area' }),
      ).toHaveFocus(),
    );
    await userEvent.keyboard('{Enter}');

    await waitFor(() =>
      expect(controlTrigger(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
        'Input control: Text Area',
      ),
    );
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
    await waitFor(() =>
      expect(controlTrigger(editor, RELATIONSHIP_FIELD)).toHaveFocus(),
    );

    await userEvent.keyboard('{Enter}');
    await body.findByRole('listbox');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
    await waitFor(() =>
      expect(controlTrigger(editor, RELATIONSHIP_FIELD)).toHaveFocus(),
    );
  },
};

/**
 * A field's input control can be chosen before its attribute. The attribute
 * list then offers only the attributes of the type that the control collects,
 * and a new attribute is created with that type and control.
 */
export const ChooseInputControlBeforeAttribute: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    await caretInQuestion(editor, AGE_FIELD);
    await userEvent.keyboard('{Escape}');

    // A new field, kept when its question is pressed, with its settings open.
    await userEvent.keyboard(withMod('{Shift>}f{/Shift}'));
    const first = await attributeList(canvasElement.ownerDocument.body);
    const added = await fieldInSettings(canvasElement.ownerDocument.body);
    // The list first: a press that closes it moves focus in a browser after
    // the list gives it back to its field, and here before.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(first).not.toHaveAttribute('data-open'));
    await userEvent.click(
      fieldFrame(editor, added).querySelector('[data-field-label]') ?? editor,
    );
    await userEvent.keyboard('How many siblings do they have?');

    await expect(controlTrigger(editor, added)).toHaveAccessibleName(
      'Choose an input control',
    );
    const controls = await openControlList(canvasElement, editor, added);
    await userEvent.click(
      within(controls).getByRole('option', { name: 'Number Input' }),
    );
    await waitFor(() =>
      expect(controlTrigger(editor, added)).toHaveTextContent('Number Input'),
    );
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());

    // The attribute list, in the settings that are still open, offers only
    // Number attributes now.
    const settings = await openedSettings(canvasElement.ownerDocument.body);
    await userEvent.click(
      within(settings).getByRole('combobox', { name: /^Attribute/ }),
    );
    const list = await attributeList(canvasElement.ownerDocument.body);
    const text = list.querySelector<HTMLElement>(
      `[role="option"][data-attribute-id="${NAME}"]`,
    );
    await expect(text).toHaveAttribute('data-unavailable');
    await userEvent.click(text ?? list);
    await waitFor(() =>
      expect(
        within(list).getAllByText(
          'Number Input collects only Number attributes.',
        ).length,
      ).toBeGreaterThan(0),
    );

    // A new attribute takes the control's type without asking for it.
    await userEvent.type(within(list).getByRole('combobox'), 'siblings');
    await userEvent.click(
      await within(list).findByRole('option', { name: /Create “siblings”/ }),
    );
    await waitFor(() => expect(list).not.toHaveAttribute('data-open'));
    await waitFor(() =>
      expect(controlTrigger(editor, added)).toHaveAccessibleName(
        'Input control: Number Input',
      ),
    );
    await expect(fieldFrame(editor, added)).not.toHaveAttribute(
      'data-indeterminate',
    );
  },
};

/**
 * A field moved into a case of a conditional section, so that the question is
 * asked only in that case. A field moves by its handle, or by Mod-Shift-ArrowDown
 * while it is selected, which is what this drives.
 */
export const MoveFieldIntoACase: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);

    // A conditional section after the first field, with content for each
    // answer: one with rules that were never written is taken out as the
    // researcher leaves it.
    await caretInQuestion(editor, RELATIONSHIP_FIELD);
    // Selected, so that what goes in goes after it: nothing goes in with
    // the caret in a question.
    await userEvent.keyboard('{Escape}');
    await chooseFromInsertMenu(canvasElement, /^Conditional section/);
    const settings = await body.findByRole('group', {
      name: 'Conditional section settings',
    });
    await userEvent.click(
      within(settings).getByRole('option', { name: /^An answer/ }),
    );
    await waitFor(() =>
      expect(
        editor.querySelector('[data-conditional-section="answers"]'),
      ).not.toBeNull(),
    );

    // The first field moves down into the section's first case.
    await caretInQuestion(editor, RELATIONSHIP_FIELD);
    await waitFor(() =>
      expect(
        body.queryByRole('group', { name: 'Conditional section settings' }),
      ).toBeNull(),
    );
    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard(withMod('{Shift>}{ArrowDown}{/Shift}'));

    await waitFor(() =>
      expect(
        fieldFrame(editor, RELATIONSHIP_FIELD).closest('[data-section-cases]'),
      ).not.toBeNull(),
    );
  },
};

const PERSON = fixtureTypeId('node', 'person');
const CLOSENESS = testId('story/variable/closeness');
const CLOSENESS_FIELD = testId('story/field/closeness');
/** The control that puts the scale attribute in the codebook. */
const ADD_SCALE = 'Add a scale attribute as a collaborator';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The fixture's person type, with a scale attribute it does not have. */
const personWithScale = (): SectionDoc => {
  const person =
    fixtureProtocolSections()[
      sectionId({ kind: 'codebookNode', typeId: PERSON })
    ];
  if (person === undefined) throw new Error('The fixture has no person.');
  return {
    ...person,
    variables: {
      ...(isRecord(person.variables) ? person.variables : {}),
      [CLOSENESS]: {
        name: 'closeness',
        type: 'scalar',
        component: 'VisualAnalogScale',
        parameters: {
          minLabel: { 'en-US': 'Not close' },
          maxLabel: { 'en-US': 'Very close' },
        },
      },
    },
  };
};

/**
 * The settings of a field's input control are in the field's settings: a
 * change to a scale's end label is drawn on the field's scale at once. Like
 * every change to an attribute in a stage editor, it is kept with the stage
 * until the stage is saved.
 */
export const EditControlSettingsInline: Story = {
  args: {
    stage: {
      type: 'AlterForm',
      fields: {
        ...loadFixtureStage('alter-form-1').fields,
        form: {
          content: { 'en-US': fieldBlockMarkdown(CLOSENESS_FIELD) },
          fields: [
            {
              id: CLOSENESS_FIELD,
              variable: CLOSENESS,
              prompt: { 'en-US': 'How close are you?' },
            },
          ],
        },
      },
    },
    collaboratorRevision: {
      controlLabel: ADD_SCALE,
      section: sectionId({ kind: 'codebookNode', typeId: PERSON }),
      document: personWithScale(),
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: ADD_SCALE }),
    );
    const control = await waitFor(() => {
      const found = fieldFrame(editor, CLOSENESS_FIELD).querySelector(
        '[data-field-control]',
      );
      expect(found).toHaveTextContent('Very close');
      return found;
    });

    await caretInQuestion(editor, CLOSENESS_FIELD);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(
      await within(fieldFrame(editor, CLOSENESS_FIELD)).findByRole('button', {
        name: 'Field settings',
      }),
    );
    const settings = await within(canvasElement.ownerDocument.body).findByRole(
      'group',
      { name: 'Field settings' },
    );
    const maximum = within(settings).getByRole('textbox', {
      name: 'Maximum label',
    });
    await userEvent.click(maximum);
    await userEvent.keyboard(withMod('a'));
    await userEvent.keyboard('Inseparable');

    await waitFor(() => expect(control).toHaveTextContent('Inseparable'));
    await expect(control).not.toHaveTextContent('Very close');
  },
};

const YEARS_KNOWN = testId('story/dynamic-attribute/years known');
const YEARS_KNOWN_VALUE = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: YEARS_KNOWN,
});
const PEOPLE = testId('story/function/people');
const PEOPLE_VALUE = dynamicValueNameFor({ kind: 'function', id: PEOPLE });
const KNOWN_FOR_YEARS = 'Think of the years that you have known them.';

/** The control that gives the person's type a dynamic attribute. */
const ADD_YEARS_KNOWN = 'Add a dynamic attribute as a collaborator';

/** The person's type with a dynamic attribute that is a number. */
const personWithYearsKnown = (): SectionDoc => ({
  ...fixtureProtocolSections()[
    sectionId({ kind: 'codebookNode', typeId: PERSON })
  ],
  dynamicAttributes: {
    [YEARS_KNOWN]: {
      name: 'years known',
      type: 'number',
      value: {
        value: dynamicValueNameFor({
          kind: 'attribute',
          role: 'node',
          variableId: AGE,
        }),
      },
    },
  },
});

/**
 * A conditional section of a form that depends on a dynamic attribute. The list
 * of what it can depend on has the answers on the form first, then the
 * other attributes, dynamic ones among them, and then the functions, each with
 * the pill that it has in every other list.
 */
export const SectionByADynamicAttribute: Story = {
  args: {
    stage: {
      ...ALTER_FORM,
      fields: {
        ...ALTER_FORM.fields,
        form: {
          ...ALTER_FORM.fields.form,
          content: {
            'en-US': [
              `You named {${PEOPLE_VALUE}} people.`,
              fieldBlockMarkdown(AGE_FIELD),
              `{${YEARS_KNOWN_VALUE}, select, missing {} other {{${YEARS_KNOWN_VALUE}, plural, one {Think of last year.} other {${KNOWN_FOR_YEARS}}}}}`,
            ].join('\n\n'),
          },
        },
        functions: {
          [PEOPLE]: { function: 'numberOfNodes', nodeType: PERSON },
        },
      },
    },
    localization: undefined,
    collaboratorRevision: {
      controlLabel: ADD_YEARS_KNOWN,
      section: sectionId({ kind: 'codebookNode', typeId: PERSON }),
      document: personWithYearsKnown(),
    },
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const page = canvasElement.ownerDocument.body;
    const editor = await formEditor(canvasElement);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: ADD_YEARS_KNOWN }),
    );
    await waitFor(() =>
      expect(
        editor.querySelector('[data-section-cases]')?.parentElement,
      ).toHaveTextContent(KNOWN_FOR_YEARS),
    );
    await userEvent.click(within(editor).getByText(KNOWN_FOR_YEARS));
    const settings = within(
      await within(canvasElement).findByRole('group', {
        name: 'Conditional section settings',
      }),
    );
    const attribute = settings.getByRole('combobox', { name: /^Attribute/ });
    const pillIn = (element: Element | null | undefined) =>
      element?.querySelector('[data-variable-pill-size]');
    await waitFor(() =>
      expect(pillIn(attribute)).toHaveAttribute('data-attribute-dynamic'),
    );
    await expect(attribute).toHaveTextContent('years known');

    await userEvent.click(attribute);
    const list = await attributeList(page);
    const groups = Array.from(
      list.querySelectorAll<HTMLElement>('[data-attribute-group]'),
    );
    await expect(groups.map(({ dataset }) => dataset.attributeGroup)).toEqual([
      'form-answers',
      'other-attributes',
      'functions',
    ]);
    await expect(groups[1]).toHaveTextContent('years known');
    await expect(pillIn(groups[1])).toHaveAttribute('data-attribute-dynamic');
    await expect(pillIn(groups[2])).toHaveAttribute(
      'data-attribute-type',
      'function',
    );
    // It can depend on the function in the same way.
    await userEvent.click(
      within(list).getByRole('option', { name: /^Number of nodes/ }),
    );
    await waitFor(() =>
      expect(
        pillIn(settings.getByRole('combobox', { name: /^Attribute/ })),
      ).toHaveAttribute('data-attribute-type', 'function'),
    );
  },
};

const EMPLOYED = testId('story/ego/employed');
const EMPLOYER = testId('story/ego/employer');
const EMPLOYED_FIELD = testId('story/field/employed');
const EMPLOYER_FIELD = testId('story/field/employer');
const IS_EMPLOYED = testId('story/condition/employed');
const ABOUT_THE_JOB = 'Tell us about your main job.';

/** The control that puts the participant's work attributes in the codebook. */
const ADD_WORK = 'Add the work attributes as a collaborator';
const EGO_CODEBOOK = sectionId({ kind: 'codebookEgo' });

const egoWithWork = (): SectionDoc => {
  const ego = fixtureProtocolSections()[EGO_CODEBOOK] ?? {};
  return {
    ...ego,
    variables: {
      ...(isRecord(ego.variables) ? ego.variables : {}),
      [EMPLOYED]: { name: 'employed', type: 'boolean', component: 'Boolean' },
      [EMPLOYER]: { name: 'employer', type: 'text', component: 'Text' },
    },
  };
};

const ifEmployed = dynamicValueNameFor({
  kind: 'condition',
  conditionId: IS_EMPLOYED,
});

/**
 * A form with a conditional section: a paragraph and a question that are
 * shown only if the participant is employed. While nothing in it is selected,
 * a line branches to the caption of each case. With the caret in a case, the
 * section shows its settings in place, and the field in it keeps its own.
 */
export const ConditionalSection: Story = {
  args: {
    stageId: testId('story/work-form'),
    stage: {
      type: 'EgoForm',
      fields: {
        ...loadFixtureStage('ego-form-1').fields,
        form: {
          content: {
            'en-US': [
              '# About your work',
              fieldBlockMarkdown(EMPLOYED_FIELD),
              `{${ifEmployed}, select, true {${ABOUT_THE_JOB}\n\n${fieldBlockMarkdown(EMPLOYER_FIELD)}} other {}}`,
              'Thank you.',
            ].join('\n\n'),
          },
          fields: [
            {
              id: EMPLOYED_FIELD,
              variable: EMPLOYED,
              prompt: { 'en-US': 'Are you currently employed?' },
            },
            {
              id: EMPLOYER_FIELD,
              variable: EMPLOYER,
              prompt: { 'en-US': 'Who is your employer?' },
            },
          ],
        },
        conditions: {
          [IS_EMPLOYED]: {
            rules: [
              {
                id: testId('story/rule/employed'),
                type: 'ego',
                options: {
                  attribute: EMPLOYED,
                  operator: 'EXACTLY',
                  value: true,
                },
              },
            ],
          },
        },
      },
    },
    localization: undefined,
    collaboratorRevision: {
      controlLabel: ADD_WORK,
      section: EGO_CODEBOOK,
      document: egoWithWork(),
    },
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={egoFormStageEditor}
        actions={actions}
      />
    ),
  },
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const editor = await formEditor(canvasElement);
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: ADD_WORK }),
    );
    const section = await waitFor(() => {
      const found = editor.querySelector<HTMLElement>(
        '[data-conditional-section-view]',
      );
      if (found === null) throw new Error('No conditional section');
      expect(found).toHaveTextContent(/If .*employed/);
      return found;
    });
    const settings = { name: 'Conditional section settings' };
    await expect(within(section).queryByRole('group', settings)).toBeNull();

    await userEvent.click(within(section).getByText(ABOUT_THE_JOB));
    await within(section).findByRole('group', settings);

    // The caret in the field's question: the section's settings stay, and
    // the field, selected, shows its tab.
    await caretInQuestion(editor, EMPLOYER_FIELD);
    await userEvent.keyboard('{Escape}');
    await expect(
      await within(fieldFrame(editor, EMPLOYER_FIELD)).findByRole('button', {
        name: 'Field settings',
      }),
    ).toBeVisible();
    await expect(within(section).getByRole('group', settings)).toBeVisible();
  },
};
