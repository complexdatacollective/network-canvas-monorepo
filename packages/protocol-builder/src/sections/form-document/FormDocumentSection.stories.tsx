import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import { withMod } from '@codaco/fresco-ui/testing/modKey';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

import { alterFormStageEditor } from '../../editors/alter-form/AlterFormStageEditor.ts';
import { egoFormStageEditor } from '../../editors/ego-form/EgoFormStageEditor.ts';
import { nameGeneratorStageEditor } from '../../editors/name-generator/NameGeneratorStageEditor.ts';
import StageEditor from '../../StageEditor.tsx';
import { chooseEditingLanguage } from '../../testing/chooseEditingLanguage.ts';
import {
  fixtureProtocolSections,
  fixtureStageId,
  fixtureTypeId,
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
          'A form, written as one document in each language: its text, and a block for each question among its paragraphs. Each field block shows its attribute, the question and hint that the researcher types in place, and the control that the participant answers with: clicking the control opens its input control popup, where the control and its own settings are chosen. While the pointer is over a field, or the field is selected, a settings button and a delete button show beside the attribute; the settings button opens the field’s settings. The Field button (or Mod-Shift-F) adds a field and opens the list of attributes.',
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
    // Its attribute shows at the top of its box; its settings and delete
    // buttons only while it is selected or the pointer is over it.
    await expect(
      frame.querySelector('[data-attribute-pill]'),
    ).toHaveTextContent('relationship_to_ego');
    // The control is a picture of what the participant answers with, under
    // the button that chooses it.
    const control = frame.querySelector('[data-field-control]');
    await expect(control?.querySelector('[inert] input')).not.toBeNull();
    await expect(
      control?.querySelector('[data-field-control-trigger]'),
    ).toHaveAccessibleName('Input control: Text Input');
    // Selected, the field shows its settings button.
    await caretInQuestion(editor, RELATIONSHIP_FIELD);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        within(frame).getByRole('button', { name: 'Field settings' }),
      ).toBeVisible(),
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
 * Chooses `attribute` in a new field's attribute list with Enter and types
 * `text` straight after it, in the same task: before the browser draws
 * another frame, as a quick typist can. Every key must reach the new field's
 * question.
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
  // No pause between keys, so none of them waits for a frame either.
  await userEvent.setup({ delay: null }).keyboard(`{Enter}${text}`);
};

/** The Field button adds a field and lists the attributes under its pill. */
export const InsertFieldFromToolbar: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    await caretInQuestion(editor, AGE_FIELD);
    // Selected, so that what goes in goes after it: nothing goes in with
    // the caret in a question.
    await userEvent.keyboard('{Escape}');

    await userEvent.click(canvas.getByRole('button', { name: 'Field' }));

    const picker = await body.findByRole('dialog', {
      name: 'Attribute of the new field',
    });
    const added = picker.getAttribute('data-field-insert-picker') ?? '';
    await chooseThenType(picker, 'name', 'What is their name?');

    await waitFor(() =>
      expect(body.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const frame = fieldFrame(editor, added);
    await expect(frame.querySelector('[data-field-label]')).toHaveTextContent(
      /^What is their name\?$/,
    );
    // The field shows its new attribute at the top of its box.
    await waitFor(() =>
      expect(frame.querySelector('[data-attribute-pill]')).toHaveTextContent(
        /^name/,
      ),
    );
  },
};

/** Mod-Shift-F adds a field at the caret and lists the attributes under its pill. */
export const InsertFieldWithKeyboard: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);
    // The key is named on the editor and on the Field button, which does
    // the same, and described in the editor's description.
    await expect(editor).toHaveAttribute(
      'aria-keyshortcuts',
      expect.stringMatching(/ (Meta|Control)\+Shift\+F$/),
    );
    const key = editor.getAttribute('aria-keyshortcuts')?.split(' ').at(-1);
    await expect(
      within(canvasElement).getByRole('button', { name: 'Field' }),
    ).toHaveAttribute('aria-keyshortcuts', key);
    await expect(editor).toHaveAccessibleDescription(
      /Press (Command|Control)\+Shift\+F to add a field\.$/,
    );
    await caretInQuestion(editor, AGE_FIELD);
    // Selected, so that what goes in goes after it: nothing goes in with
    // the caret in a question.
    await userEvent.keyboard('{Escape}');

    await userEvent.keyboard(withMod('{Shift>}f{/Shift}'));

    const picker = await body.findByRole('dialog', {
      name: 'Attribute of the new field',
    });
    const added = picker.getAttribute('data-field-insert-picker') ?? '';
    await expect(fieldFrame(editor, added)).toHaveAttribute(
      'data-indeterminate',
    );

    // Dismissed untouched, the new field goes again.
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        editor.querySelector(`[data-field-id="${added}"]`),
      ).not.toBeInTheDocument(),
    );
  },
};

/**
 * Mod-Shift-F, then an attribute chosen in the list under the new block's pill:
 * the keys typed next go into the new field's question.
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

    const picker = await body.findByRole('dialog', {
      name: 'Attribute of the new field',
    });
    const added = picker.getAttribute('data-field-insert-picker') ?? '';
    await chooseThenType(picker, 'name', 'What is their name?');

    await waitFor(() =>
      expect(body.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await expect(
      fieldFrame(editor, added).querySelector('[data-field-label]'),
    ).toHaveTextContent(/^What is their name\?$/);
  },
};

/** The button over a field's control, which opens its input control popup. */
const controlTrigger = (editor: HTMLElement, fieldId: string): HTMLElement => {
  const trigger = fieldFrame(editor, fieldId).querySelector<HTMLElement>(
    '[data-field-control-trigger]',
  );
  if (trigger === null) throw new Error(`No input control on "${fieldId}"`);
  return trigger;
};

/**
 * A selected field shows its settings button and its delete button beside
 * its attribute, and the settings open from the settings button (or from Enter on the
 * selected field), not as the field is selected.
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
    await expect(body.queryByRole('dialog', { name: 'Field settings' })).toBe(
      null,
    );

    await userEvent.click(button);
    const settings = await body.findByRole('dialog', {
      name: 'Field settings',
    });
    // Attached to the button, on the side of it they say they are on.
    await waitFor(() => {
      const at = button.getBoundingClientRect();
      const shown = settings.getBoundingClientRect();
      expect(shown.height).toBeGreaterThan(0);
      const side = settings.getAttribute('data-side');
      const beside = {
        bottom: shown.top >= at.bottom,
        top: shown.bottom <= at.top,
        right: shown.left >= at.right,
        left: shown.right <= at.left,
      };
      expect(side !== null && side in beside).toBe(true);
      expect(beside[side as keyof typeof beside]).toBe(true);
    });
    // Focus is at the first of them.
    await waitFor(() =>
      expect(settings.contains(document.activeElement)).toBe(true),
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

/** The input control popup, once it is open. */
const controlPopup = async (canvasElement: HTMLElement) =>
  within(canvasElement.ownerDocument.body).findByRole('dialog', {
    name: 'Input control',
  });

/** The "Input control" select in the popup. */
const controlSelect = (popup: HTMLElement) =>
  within(popup).getByRole('combobox', { name: 'Input control' });

/** Chooses `name` in the popup's list of input controls. */
const chooseControl = async (
  canvasElement: HTMLElement,
  popup: HTMLElement,
  name: string,
) => {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(controlSelect(popup));
  const list = await body.findByRole('listbox');
  await userEvent.click(within(list).getByRole('option', { name }));
  await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
};

/**
 * A click on a field's control opens its input control popup, not the
 * settings: the select shows the control in use, and its list shows each
 * control of the attribute's type with a picture of it and a line that
 * describes it. Choosing another draws the field with it, and the popup
 * stays open for the new control's settings.
 */
export const ChooseInputControlWithThePointer: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);

    await userEvent.click(controlTrigger(editor, RELATIONSHIP_FIELD));

    const popup = await controlPopup(canvasElement);
    await expect(controlSelect(popup)).toHaveTextContent('Text Input');
    await expect(
      body.queryByRole('dialog', { name: 'Field settings' }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(fieldFrame(editor, RELATIONSHIP_FIELD)).toHaveAttribute(
        'data-selected',
      ),
    );
    // Placed beside the control, never over it.
    await waitFor(() => {
      const control = fieldFrame(editor, RELATIONSHIP_FIELD)
        .querySelector('[data-field-control]')
        ?.getBoundingClientRect();
      const shown = popup.getBoundingClientRect();
      expect(control).toBeDefined();
      expect(
        shown.top >= (control?.bottom ?? 0) ||
          shown.bottom <= (control?.top ?? 0),
      ).toBe(true);
    });

    await userEvent.click(controlSelect(popup));
    const list = await body.findByRole('listbox');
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
    await expect(controlSelect(popup)).toHaveTextContent('Text Area');
    await expect(popup).toBeVisible();
  },
};

/**
 * From the keyboard: Escape in the question selects the field, Tab moves to
 * its settings button, its delete button and then its control, and Enter
 * opens the popup with focus on its select. Enter opens the list, which
 * starts on the control in use; Escape closes the list, and then the popup,
 * giving focus back to the control.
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
    const popup = await controlPopup(canvasElement);
    await waitFor(() => expect(controlSelect(popup)).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    const list = await body.findByRole('listbox');
    await waitFor(() =>
      expect(
        within(list).getByRole('option', { name: 'Text Input' }),
      ).toHaveAttribute('data-highlighted'),
    );
    await userEvent.keyboard('{ArrowDown}');
    await userEvent.keyboard('{Enter}');

    await waitFor(() =>
      expect(controlTrigger(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
        'Input control: Text Area',
      ),
    );
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());

    // Escape closes the list first, then the popup.
    await userEvent.keyboard('{Enter}');
    await body.findByRole('listbox');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(body.queryByRole('listbox')).toBeNull());
    await expect(popup).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        body.queryByRole('dialog', { name: 'Input control' }),
      ).not.toBeInTheDocument(),
    );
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

    // A new field, kept with its question when its list is dismissed.
    await userEvent.keyboard(withMod('{Shift>}f{/Shift}'));
    const picker = await body.findByRole('dialog', {
      name: 'Attribute of the new field',
    });
    const added = picker.getAttribute('data-field-insert-picker') ?? '';
    await userEvent.click(
      fieldFrame(editor, added).querySelector('[data-field-label]') ?? editor,
    );
    await waitFor(() =>
      expect(body.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    await userEvent.keyboard('How many siblings do they have?');

    await expect(controlTrigger(editor, added)).toHaveAccessibleName(
      'Choose an input control',
    );
    await userEvent.click(controlTrigger(editor, added));
    const popup = await controlPopup(canvasElement);
    await chooseControl(canvasElement, popup, 'Number Input');
    await waitFor(() =>
      expect(controlTrigger(editor, added)).toHaveTextContent('Number Input'),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        body.queryByRole('dialog', { name: 'Input control' }),
      ).not.toBeInTheDocument(),
    );

    // The attribute list offers only Number attributes now. Escape in the
    // question selects the field, and Enter opens its attribute list.
    await caretInQuestion(editor, added);
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(fieldFrame(editor, added)).toHaveAttribute('data-selected'),
    );
    await userEvent.keyboard('{Enter}');
    const list = await body.findByRole('dialog', {
      name: 'Attribute of the new field',
    });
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
    await waitFor(() =>
      expect(
        body.queryByRole('dialog', { name: 'Attribute of the new field' }),
      ).not.toBeInTheDocument(),
    );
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
 * A field moved into a logic block's branch, so the question is asked only
 * in some cases. A field moves by its handle, or by Mod-Shift-ArrowDown
 * while it is selected, which is what this drives.
 */
export const MoveFieldIntoLogicBranch: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const editor = await formEditor(canvasElement);

    // A logic block after the first field, with content for each answer:
    // one with rules that were never written is taken out as its settings
    // close.
    await caretInQuestion(editor, RELATIONSHIP_FIELD);
    // Selected, so that what goes in goes after it: nothing goes in with
    // the caret in a question.
    await userEvent.keyboard('{Escape}');
    await userEvent.click(canvas.getByRole('button', { name: 'Logic block' }));
    const settings = await body.findByRole('dialog', {
      name: 'Logic block settings',
    });
    await userEvent.click(
      within(settings).getByRole('combobox', { name: 'Logic' }),
    );
    await userEvent.click(
      await body.findByRole('option', {
        name: /^Different content for each answer/,
      }),
    );
    await waitFor(() =>
      expect(
        editor.querySelector('[data-logic-block="answers"]'),
      ).not.toBeNull(),
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        body.queryByRole('dialog', { name: 'Logic block settings' }),
      ).toBeNull(),
    );

    // The first field moves down into the logic block's first branch.
    await caretInQuestion(editor, RELATIONSHIP_FIELD);
    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard(withMod('{Shift>}{ArrowDown}{/Shift}'));

    await waitFor(() =>
      expect(
        fieldFrame(editor, RELATIONSHIP_FIELD).closest('[data-logic-branches]'),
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
 * The settings of a field's input control are under its select, in the
 * popup: a change to a scale's end label is drawn on the field's scale at
 * once. Like every change to an attribute in a stage editor, it is kept
 * with the stage until the stage is saved.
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

    await userEvent.click(controlTrigger(editor, CLOSENESS_FIELD));
    const popup = await controlPopup(canvasElement);
    await expect(controlSelect(popup)).toHaveTextContent('Visual Analog Scale');
    const maximum = within(popup).getByRole('textbox', {
      name: 'Maximum label',
    });
    await userEvent.click(maximum);
    await userEvent.keyboard(withMod('a'));
    await userEvent.keyboard('Inseparable');

    await waitFor(() => expect(control).toHaveTextContent('Inseparable'));
    await expect(control).not.toHaveTextContent('Very close');
  },
};
