import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { withMod } from '@codaco/fresco-ui/testing/modKey';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { testId } from '@codaco/protocol-builder-core/testing/testId';
import { type Codebook, fieldBlockMarkdown } from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';

import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { switchOnValidation } from '../../../testing/validationSection.ts';
import FormDocumentSection from '../FormDocumentSection.tsx';
import {
  attributePillOf,
  giveAgeAControl,
  blockFor,
  caretInQuestion,
  chooseInSettings,
  closeFieldSettings,
  controlTriggerOf,
  deleteButtonOf,
  fieldSettings,
  formEditor,
  noAttributeList,
  noFieldSettings,
  openAttributeList,
  openFieldSettings,
  reasonIn,
  selectField,
  settingsButtonOf,
} from './formDocumentTesting.ts';

const PERSON = fixtureTypeId('node', 'person');
const RELATIONSHIP = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');

const FIXTURE = loadFixtureStage('alter-form-1');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const RELATIONSHIP_FIELD = testId('field/relationship');
const AGE_FIELD = testId('field/age');

const FIELDS = [
  {
    id: RELATIONSHIP_FIELD,
    variable: RELATIONSHIP,
    prompt: { 'en-US': 'How do you know them?' },
  },
  { id: AGE_FIELD, variable: AGE, prompt: { 'en-US': 'How old are they?' } },
];

const openForm = async () => {
  const harness = renderStageEditor({
    stage: {
      ...FIXTURE,
      fields: {
        ...FIXTURE.fields,
        form: {
          content: {
            'en-US': `Intro\n\n${fieldBlockMarkdown(RELATIONSHIP_FIELD)}\n\n${fieldBlockMarkdown(AGE_FIELD)}`,
          },
          fields: FIELDS,
        },
      },
    },
    sections: <FormDocumentSection subject="node" />,
  });
  await harness.opened();
  giveAgeAControl(harness);
  const editor = await formEditor();
  return { harness, editor };
};

type SavedForm = Readonly<{
  content: Readonly<Record<string, string>>;
  fields: readonly Record<string, unknown>[];
}>;

const savedForm = (saved: Awaited<ReturnType<typeof submitOf>>) =>
  saved?.stageDocument.form as SavedForm | undefined;

const submitOf = (harness: Awaited<ReturnType<typeof openForm>>['harness']) =>
  harness.submit();

// The settings change the attribute, which other stages and the forms of
// other languages can also use; they used to end with a note that said so.
// The note is gone, in every case in which it was shown.
describe('the settings of a field whose attribute is used elsewhere', () => {
  const CONTACT_TYPE = fixtureVariableId(
    { entity: 'node', typeName: 'person' },
    'contactType',
  );
  const CONTACT_FIELD = testId('field/contact');

  it('show no note about the stages and languages that also use it', async () => {
    // Spanish has no document of its own, so its participants are shown the
    // English one, with this field in it; the fixture's Categorical Bin and
    // Narrative stages also use the attribute.
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: {
              'en-US': `Intro\n\n${fieldBlockMarkdown(CONTACT_FIELD)}`,
            },
            fields: [
              {
                id: CONTACT_FIELD,
                variable: CONTACT_TYPE,
                prompt: { 'en-US': 'How do you keep in touch?' },
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
      localization: { defaultLocale: 'en-US', locales: ['en-US', 'es'] },
    });
    await harness.opened();
    const editor = await formEditor();
    const settings = await openFieldSettings(harness, editor, CONTACT_FIELD);

    // Drawn in full: the last of them, the switch that puts the question
    // beside the answer, is there.
    expect(
      settings.getByRole('switch', {
        name: 'Show the question beside the answer',
      }),
    ).toBeInTheDocument();
    expect(settings.queryByRole('alert')).toBeNull();
    expect(settings.queryByText(/belong to the attribute/)).toBeNull();
    expect(settings.queryByText(/also used on the stage/)).toBeNull();
    expect(settings.queryByText(/also in the .* form/)).toBeNull();
  });
});

describe('the settings of a field', () => {
  it('open only from their button, not as the field is selected or its question typed', async () => {
    const { harness, editor } = await openForm();

    await caretInQuestion(harness, editor, AGE_FIELD, 3);
    noFieldSettings();

    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(blockFor(editor, AGE_FIELD)).toHaveAttribute('data-selected'),
    );
    const button = await settingsButtonOf(editor, AGE_FIELD);
    // Selected, the field shows its settings button, and not its settings.
    noFieldSettings();

    await harness.user.click(button);
    const settings = await fieldSettings();
    expect(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    ).toBeVisible();
  });

  it('start with the field’s attribute, and contain no input control and no interactive preview: the field itself shows them', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);

    const picker = settings.getByRole('combobox', { name: /^Attribute/ });
    expect(picker).toHaveTextContent('age');
    // First, and with the keyboard on it as the settings open.
    await waitFor(() => expect(picker).toHaveFocus());
    // The field itself names its attribute only in its tab.
    const block = blockFor(editor, AGE_FIELD);
    expect(block.querySelectorAll('[data-field-attribute]')).toHaveLength(1);
    expect(await attributePillOf(editor, AGE_FIELD)).toHaveTextContent(
      'Attribute: age',
    );
    expect(
      settings.queryByRole('combobox', { name: 'Input control' }),
    ).toBeNull();
    expect(settings.queryByText('Input control')).toBeNull();
    expect(
      settings.queryByRole('region', { name: 'Interactive preview' }),
    ).toBeNull();
    expect(
      settings.queryByRole('button', { name: 'Check response' }),
    ).toBeNull();
  });

  it('do not open as the field’s control is clicked, which selects the field', async () => {
    const { harness, editor } = await openForm();

    await harness.user.click(controlTriggerOf(editor, AGE_FIELD));

    await waitFor(() =>
      expect(blockFor(editor, AGE_FIELD)).toHaveAttribute('data-selected'),
    );
    noFieldSettings();
  });

  // The field itself, outside the rows that the view draws inside it.
  it('do not open as the field is clicked outside its question and control, which selects the field', async () => {
    const { harness, editor } = await openForm();
    const box = blockFor(editor, AGE_FIELD);
    expect(box).not.toHaveAttribute('data-selected');

    await harness.user.click(box);

    await waitFor(() => expect(box).toHaveAttribute('data-selected'));
    noFieldSettings();
  });

  it('open with Enter on the field, and close with Escape, giving focus back to their button', async () => {
    const { harness, editor } = await openForm();
    await selectField(harness, editor, AGE_FIELD);
    const button = await settingsButtonOf(editor, AGE_FIELD);
    const settings = () =>
      screen.getByRole('group', { name: 'Field settings' });
    const focusInSettings = () =>
      expect(settings().contains(document.activeElement)).toBe(true);
    expect(editor).toHaveFocus();

    await harness.user.keyboard('{Enter}');
    await waitFor(focusInSettings);

    // Escape closes them, and focus goes back to the settings button; the
    // field stays selected.
    await harness.user.keyboard('{Escape}');
    await waitFor(() => noFieldSettings());
    await waitFor(() => expect(button).toHaveFocus());
    expect(blockFor(editor, AGE_FIELD)).toHaveAttribute('data-selected');

    // And Enter on the button opens them again.
    await harness.user.keyboard('{Enter}');
    await waitFor(focusInSettings);
  });

  it('show validation hints on the field when the toggle is on', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);

    const toggle = settings.getByRole('switch', {
      name: 'Show validation hints',
    });
    expect(toggle).toHaveAccessibleDescription(
      'When this is on, the rules that the answer must follow are shown under the question before the participant answers.',
    );
    await harness.user.click(toggle);

    const form = savedForm(await harness.submit());
    expect(form?.fields.find((field) => field.id === AGE_FIELD)).toEqual({
      ...FIELDS[1],
      showValidationHints: true,
    });
    expect(
      form?.fields.find((field) => field.id === RELATIONSHIP_FIELD),
    ).toEqual(FIELDS[0]);
  });

  it('show the field’s question beside its answer when the toggle is on, and above it when it is turned off', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);

    const toggle = settings.getByRole('switch', {
      name: 'Show the question beside the answer',
    });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(
      'Where there is not enough room, such as on a narrow screen, the question is shown above the answer.',
    );
    await harness.user.click(toggle);
    expect(toggle).toBeChecked();

    const form = savedForm(await harness.submit());
    expect(form?.fields.find((field) => field.id === AGE_FIELD)).toEqual({
      ...FIELDS[1],
      inline: true,
    });
    expect(
      form?.fields.find((field) => field.id === RELATIONSHIP_FIELD),
    ).toEqual(FIELDS[0]);

    await closeFieldSettings(harness);
    const again = (
      await openFieldSettings(harness, editor, AGE_FIELD)
    ).getByRole('switch', { name: 'Show the question beside the answer' });
    expect(again).toBeChecked();
    await harness.user.click(again);
    expect(again).not.toBeChecked();
    const turnedOff = savedForm(await harness.submit());
    expect(turnedOff?.fields.find((field) => field.id === AGE_FIELD)).toEqual(
      FIELDS[1],
    );
  });

  it('do not delete the field: the button beside their own does', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);
    expect(settings.queryByRole('button', { name: /Delete/ })).toBeNull();
    expect(await deleteButtonOf(editor, AGE_FIELD)).toBeInTheDocument();
  });
});

describe('a field whose question is beside its answer', () => {
  const NAME = fixtureVariableId(
    { entity: 'node', typeName: 'person' },
    'name',
  );
  const NAME_FIELD = testId('field/name');

  // The field is laid out as the interview lays it out (`BaseField`). jsdom
  // lays nothing out, so the layout is read from the classes that place the
  // question beside the answer where the field is wide enough.
  const besideRow = (block: HTMLElement) =>
    block.querySelector<HTMLElement>('[class*="@min-2xs:flex-row"]');

  it('is drawn with its question beside its control, and its validation hints under the question', async () => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: {
              'en-US': `Intro\n\n${fieldBlockMarkdown(NAME_FIELD)}`,
            },
            fields: [
              {
                id: NAME_FIELD,
                variable: NAME,
                prompt: { 'en-US': 'What is their name?' },
                showValidationHints: true,
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
    });
    await harness.opened();
    // A rule whose hint is shown before the participant answers.
    const section =
      harness.protocolSections()[
        sectionId({ kind: 'codebookNode', typeId: PERSON })
      ];
    const variables = isRecord(section?.variables) ? section.variables : {};
    const held = variables[NAME];
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...section,
          variables: {
            ...variables,
            [NAME]: {
              ...(isRecord(held) ? held : {}),
              validation: { minLength: 4 },
            },
          },
        },
      },
    });
    const editor = await formEditor();
    const block = blockFor(editor, NAME_FIELD);
    const control = await waitFor(() => {
      const found = block.querySelector<HTMLElement>('[data-field-control]');
      expect(found?.querySelector('input')).toBeTruthy();
      return found;
    });

    // Above the answer: the validation hints are under the question, outside
    // the control and the button that covers it.
    expect(besideRow(block)).toBeNull();
    expect(
      block.querySelector('[data-protocol-field-validation-hints]')
        ?.textContent,
    ).toMatch(/at least 4 characters/);
    expect(control?.textContent ?? '').not.toMatch(/at least 4 characters/);

    const settings = await openFieldSettings(harness, editor, NAME_FIELD);
    await harness.user.click(
      settings.getByRole('switch', {
        name: 'Show the question beside the answer',
      }),
    );

    await waitFor(() => expect(besideRow(block)).not.toBeNull());
    const row = besideRow(block);
    const [questionColumn, controlColumn] = Array.from(row?.children ?? []);
    expect(questionColumn).toHaveTextContent('What is their name?');
    expect(
      controlColumn?.querySelector('[data-field-control] input'),
    ).toBeTruthy();
    // Beside the answer: they are still under the question.
    const hints = questionColumn?.querySelector(
      '[data-protocol-field-validation-hints]',
    );
    expect(hints?.textContent).toMatch(/at least 4 characters/);
    expect(controlColumn?.textContent ?? '').not.toMatch(
      /at least 4 characters/,
    );
  });
});

describe('a field pointed at an attribute that has no input control', () => {
  // The fixture collects `age` on no form, so it is stored with no input
  // control, which a form needs. The field that takes it gives it the only
  // control its type offers, as a new field's list does.
  it('gives the attribute its type’s control, which the save writes', async () => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: {
              'en-US': `Intro\n\n${fieldBlockMarkdown(RELATIONSHIP_FIELD)}`,
            },
            fields: [FIELDS[0]],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
    });
    await harness.opened();
    const editor = await formEditor();
    const componentOfAge = (
      codebook: ReturnType<typeof harness.hostCodebook>,
    ): unknown =>
      Reflect.get(codebook.node?.[PERSON]?.variables?.[AGE] ?? {}, 'component');
    expect(componentOfAge(harness.hostCodebook())).toBeUndefined();

    await chooseInSettings(
      harness,
      await openAttributeList(harness, editor, RELATIONSHIP_FIELD),
      AGE,
    );

    await waitFor(() =>
      expect(componentOfAge(harness.editorCodebook())).toBe('Number'),
    );
    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
      'Input control: Number Input',
    );
    expect(
      blockFor(editor, RELATIONSHIP_FIELD).querySelector(
        '[data-field-invalid]',
      ),
    ).toBeNull();
    const form = savedForm(await harness.submit());
    expect(form?.fields).toEqual([{ ...FIELDS[0], variable: AGE }]);
    expect(componentOfAge(harness.hostCodebook())).toBe('Number');
  });
});

describe('the attribute in the settings of a field that has one', () => {
  it('is marked in its list, and points the field at the one chosen, with the settings still open', async () => {
    const { harness, editor } = await openForm();
    const NAME = fixtureVariableId(
      { entity: 'node', typeName: 'person' },
      'name',
    );

    const picker = await openAttributeList(harness, editor, AGE_FIELD);

    expect(
      picker.querySelector(`[role="option"][data-attribute-id="${AGE}"]`),
    ).toHaveAttribute('aria-selected', 'true');
    await chooseInSettings(harness, picker, NAME);

    // The settings are now those of the attribute chosen, and the keyboard
    // is on it.
    const settings = await fieldSettings();
    const chosen = settings.getByRole('combobox', { name: /^Attribute/ });
    expect(chosen).toHaveTextContent('name');
    await waitFor(() => expect(chosen).toHaveFocus());
    expect(await attributePillOf(editor, AGE_FIELD)).toHaveTextContent(
      'Attribute: name',
    );
    const form = savedForm(await harness.submit());
    expect(form?.fields.find((field) => field.id === AGE_FIELD)).toEqual({
      ...FIELDS[1],
      variable: NAME,
    });
  });

  it('stays as it was when the list, and then the settings, are closed with Escape', async () => {
    const { harness, editor } = await openForm();
    await openAttributeList(harness, editor, AGE_FIELD);

    await harness.user.keyboard('{Escape}');
    await waitFor(() => noAttributeList());
    // Only the list has closed.
    expect(
      (await fieldSettings()).getByRole('combobox', { name: /^Attribute/ }),
    ).toHaveFocus();
    await harness.user.keyboard('{Escape}');
    await waitFor(() => noFieldSettings());

    expect(await settingsButtonOf(editor, AGE_FIELD)).toHaveFocus();
    expect(await attributePillOf(editor, AGE_FIELD)).toHaveTextContent(
      'Attribute: age',
    );
  });

  // As every attribute list does (`VariablePickerList`): an attribute that
  // cannot be chosen is disabled in its place, and says why only once it is
  // chosen.
  it('shows why an attribute cannot be chosen only once it is chosen', async () => {
    const { harness, editor } = await openForm();
    const picker = await openAttributeList(harness, editor, AGE_FIELD);
    const reason = 'Another field on this stage already uses this attribute.';
    expect(picker).not.toHaveTextContent(reason);

    // The other field of this form collects relationship_to_ego.
    expect(await reasonIn(harness, picker, RELATIONSHIP)).toBe(reason);
  });

  it('creates a new attribute from a name typed in its search box, then its type', async () => {
    const { harness, editor } = await openForm();
    const picker = await openAttributeList(harness, editor, AGE_FIELD);

    await harness.user.type(
      within(picker).getByRole('combobox'),
      'years_known',
    );
    await harness.user.click(
      await within(picker).findByRole('option', {
        name: /Create “years_known”/,
      }),
    );
    await harness.user.click(
      await (await fieldSettings()).findByRole('menuitem', { name: /^Number/ }),
    );

    await waitFor(async () =>
      expect(await attributePillOf(editor, AGE_FIELD)).toHaveTextContent(
        'years_known',
      ),
    );
    // Collected with its type's first control, which the field shows.
    expect(controlTriggerOf(editor, AGE_FIELD)).toHaveAccessibleName(
      'Input control: Number Input',
    );
    const saved = await harness.submit();
    const variable = savedForm(saved)?.fields.find(
      (field) => field.id === AGE_FIELD,
    )?.variable;
    expect(variable).not.toBe(AGE);
    expect(typeof variable).toBe('string');
  });
});

describe('the delete button in the tab of a field', () => {
  it('deletes the field from the form and from the fields it saves', async () => {
    const { harness, editor } = await openForm();
    await selectField(harness, editor, AGE_FIELD);

    await harness.user.click(await deleteButtonOf(editor, AGE_FIELD));

    await waitFor(() =>
      expect(editor.querySelector(`[data-field-id="${AGE_FIELD}"]`)).toBeNull(),
    );
    const form = savedForm(await harness.submit());
    expect(form?.fields).toEqual([FIELDS[0]]);
    expect(form?.content['en-US']).not.toContain(AGE_FIELD);
    expect(form?.content['en-US']).toContain(RELATIONSHIP_FIELD);
  });

  it('is reached with Tab after the settings button, and deletes only that field, which undo puts back', async () => {
    const { harness, editor } = await openForm();
    await selectField(harness, editor, AGE_FIELD);
    const settingsButton = await settingsButtonOf(editor, AGE_FIELD);

    await harness.user.tab();
    expect(settingsButton).toHaveFocus();
    await harness.user.tab();
    const remove = await deleteButtonOf(editor, AGE_FIELD);
    expect(remove).toHaveFocus();
    await harness.user.keyboard('{Enter}');

    await waitFor(() =>
      expect(editor.querySelector(`[data-field-id="${AGE_FIELD}"]`)).toBeNull(),
    );
    expect(blockFor(editor, RELATIONSHIP_FIELD)).toBeInTheDocument();
    // Focus goes back to the text, from which undo puts the field back.
    await waitFor(() => expect(editor).toHaveFocus());
    await harness.user.keyboard(withMod('z'));
    await waitFor(() =>
      expect(blockFor(editor, AGE_FIELD)).toBeInTheDocument(),
    );
    const form = savedForm(await harness.submit());
    expect(form?.fields).toEqual(FIELDS);
  });
});

describe('the settings of a field whose attribute has options', () => {
  const FLAGGED = fixtureVariableId(
    { entity: 'node', typeName: 'person' },
    'flagged',
  );
  const CONTACT_TYPE = fixtureVariableId(
    { entity: 'node', typeName: 'person' },
    'contactType',
  );
  const FLAGGED_FIELD = testId('field/flagged');
  const CONTACT_FIELD = testId('field/contact');
  const AS_STORED = ['in_person', 'call', 'text'];

  const openWith = async () => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: {
              'en-US': `${fieldBlockMarkdown(FLAGGED_FIELD)}\n\n${fieldBlockMarkdown(CONTACT_FIELD)}`,
            },
            fields: [
              {
                id: FLAGGED_FIELD,
                variable: FLAGGED,
                prompt: { 'en-US': 'Flagged?' },
              },
              {
                id: CONTACT_FIELD,
                variable: CONTACT_TYPE,
                prompt: { 'en-US': 'How do you keep in touch?' },
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
    });
    await harness.opened();
    return { harness, editor: await formEditor() };
  };

  /** The values of contactType's options in `codebook`. */
  const optionValues = (codebook: Readonly<Codebook>) => {
    const options: unknown = Reflect.get(
      codebook.node?.[PERSON]?.variables?.[CONTACT_TYPE] ?? {},
      'options',
    );
    if (!Array.isArray(options)) {
      throw new Error('The attribute has no options.');
    }
    return options.map((option: unknown) =>
      typeof option === 'object' && option !== null
        ? Reflect.get(option, 'value')
        : option,
    );
  };

  /**
   * Lets a write that a change started reach the stage's codebook. Only for
   * an assertion that nothing was written, where there is no event to wait
   * for: the write runs after the draft is judged, a few turns of the event
   * loop later.
   */
  const settleWrites = () => new Promise((settle) => setTimeout(settle, 50));

  it('edit the options of a categorical attribute in place, written to the stage as each is complete', async () => {
    const { harness, editor } = await openWith();
    const settings = await openFieldSettings(harness, editor, CONTACT_FIELD);

    // In the settings themselves: no button that opens them elsewhere.
    expect(
      settings.getByRole('heading', { name: 'Options' }),
    ).toBeInTheDocument();
    expect(settings.queryByRole('button', { name: 'Edit options' })).toBeNull();

    await harness.user.click(
      settings.getByRole('button', { name: 'Create new option' }),
    );
    const label = await settings.findByRole('textbox', { name: 'Label' });
    await harness.user.click(label);
    await harness.user.keyboard('By letter');

    // Half written, a label without a value: kept on the screen with focus
    // in it, and not written.
    await settleWrites();
    expect(optionValues(harness.editorCodebook())).toEqual(AS_STORED);
    expect(label).toHaveFocus();
    expect(label).toHaveTextContent('By letter');
    expect(editor).not.toHaveFocus();

    await harness.user.click(settings.getByRole('textbox', { name: 'Value' }));
    await harness.user.keyboard('letter');

    // Written to the stage's codebook without a save, and drawn by the field.
    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual([
        ...AS_STORED,
        'letter',
      ]),
    );
    expect(optionValues(harness.hostCodebook())).toEqual(AS_STORED);
    await waitFor(() =>
      expect(
        blockFor(editor, CONTACT_FIELD).querySelector('[data-field-control]'),
      ).toHaveTextContent('By letter'),
    );

    // And to the protocol when the stage is saved.
    await harness.submit();
    expect(optionValues(harness.hostCodebook())).toEqual([
      ...AS_STORED,
      'letter',
    ]);
  });

  it('show an option that a collaborator adds while they are open, and keep it when an option is added in them', async () => {
    const { harness, editor } = await openWith();
    const settings = await openFieldSettings(harness, editor, CONTACT_FIELD);

    // A collaborator adds an option to the attribute.
    const section =
      harness.protocolSections()[
        sectionId({ kind: 'codebookNode', typeId: PERSON })
      ];
    const variables = isRecord(section?.variables) ? section.variables : {};
    const contactType = isRecord(variables[CONTACT_TYPE])
      ? variables[CONTACT_TYPE]
      : {};
    const options = Array.isArray(contactType.options)
      ? contactType.options
      : [];
    act(() =>
      harness.receiveCodebookUpdate({
        node: {
          [PERSON]: {
            ...section,
            variables: {
              ...variables,
              [CONTACT_TYPE]: {
                ...contactType,
                options: [
                  ...options,
                  {
                    id: testId('option/pigeon'),
                    label: { 'en-US': 'By pigeon' },
                    value: 'pigeon',
                  },
                ],
              },
            },
          },
        },
      }),
    );
    expect(await settings.findByText('By pigeon')).toBeInTheDocument();

    await harness.user.click(
      settings.getByRole('button', { name: 'Create new option' }),
    );
    const labels = await settings.findAllByRole('textbox', { name: 'Label' });
    const label = labels.at(-1);
    if (label === undefined) throw new Error('No label box.');
    await harness.user.click(label);
    await harness.user.keyboard('By letter');
    const value = settings.getByRole('textbox', { name: 'Value' });
    await harness.user.click(value);
    await harness.user.keyboard('letter');
    await waitFor(() =>
      expect(optionValues(harness.editorCodebook())).toEqual([
        ...AS_STORED,
        'pigeon',
        'letter',
      ]),
    );
    // Its own write does not seed it again: the value keeps focus.
    expect(value).toHaveFocus();

    await harness.submit();
    expect(optionValues(harness.hostCodebook())).toEqual([
      ...AS_STORED,
      'pigeon',
      'letter',
    ]);
  });

  // The two answers of a Boolean attribute belong to its control (Boolean
  // Choice), and are edited with the control's other settings.
  // A Boolean Choice has exactly two answers, so only their labels change.
  it('contain the two answers of a Boolean Choice, with no way to add another', async () => {
    const { harness, editor } = await openWith();

    const settings = await openFieldSettings(harness, editor, FLAGGED_FIELD);
    await waitFor(() =>
      expect(settings.getAllByRole('textbox')).toHaveLength(2),
    );
    expect(settings.queryByRole('heading', { name: 'Options' })).toBeNull();
    expect(
      settings.queryByRole('button', { name: 'Create new option' }),
    ).toBeNull();
  });
});

describe('the settings of a field whose control has settings', () => {
  const MET_ON = testId('variable/met-on');
  const MET_ON_FIELD = testId('field/met-on');
  const CLOSENESS = testId('variable/closeness');
  const CLOSENESS_FIELD = testId('field/closeness');

  /**
   * The fixture's person type, with the attributes given: those that the
   * fixture does not have.
   */
  const personWith = (added: Readonly<Record<string, unknown>>): SectionDoc => {
    const person = (
      allInterfaces as unknown as {
        codebook: {
          node: Record<
            string,
            { variables: Record<string, unknown> } & Record<string, unknown>
          >;
        };
      }
    ).codebook.node[PERSON];
    if (person === undefined) throw new Error('The fixture has no person.');
    return {
      ...person,
      variables: { ...person.variables, ...added },
    } as SectionDoc;
  };

  /** A form with one field, for `variable`, which the codebook gets as `definition`. */
  const openFieldFor = async (
    fieldId: string,
    variable: string,
    definition: Readonly<Record<string, unknown>>,
  ) => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: { 'en-US': fieldBlockMarkdown(fieldId) },
            fields: [
              { id: fieldId, variable, prompt: { 'en-US': 'A question' } },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
    });
    await harness.opened();
    act(() =>
      harness.receiveCodebookUpdate({
        node: { [PERSON]: personWith({ [variable]: definition }) },
      }),
    );
    const editor = await formEditor();
    // The field draws its control once the codebook has its attribute.
    await waitFor(() =>
      expect(
        controlTriggerOf(editor, fieldId).getAttribute('aria-label') ??
          controlTriggerOf(editor, fieldId).textContent,
      ).toMatch(/^Input control/),
    );
    return { harness, editor };
  };

  /** The attribute `variableId` of the person type in `codebook`. */
  const personVariable = (
    codebook: Readonly<Codebook>,
    variableId: string,
  ): Readonly<Record<string, unknown>> => {
    const variable: unknown = codebook.node?.[PERSON]?.variables?.[variableId];
    if (typeof variable !== 'object' || variable === null) {
      throw new Error(`The codebook has no ${variableId}.`);
    }
    return variable as Readonly<Record<string, unknown>>;
  };

  /** The date box of the "Earliest date" or "Latest date" row in `settings`. */
  const boundBox = (
    settings: HTMLElement,
    name: 'earliestDate' | 'latestDate',
  ) => {
    const box = settings.querySelector<HTMLInputElement>(
      `input[name="validation-value-${name}"]`,
    );
    if (box === null) throw new Error(`No ${name} box.`);
    return box;
  };

  // The end labels of a scale are settings of its control, edited here.
  it('contain the settings of a Visual Analog Scale', async () => {
    const { harness, editor } = await openFieldFor(CLOSENESS_FIELD, CLOSENESS, {
      name: 'closeness',
      type: 'scalar',
      component: 'VisualAnalogScale',
      parameters: {
        minLabel: { 'en-US': 'Not close' },
        maxLabel: { 'en-US': 'Very close' },
      },
    });

    const settings = await openFieldSettings(harness, editor, CLOSENESS_FIELD);
    expect(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    ).toBeInTheDocument();
    expect(
      settings.getByRole('textbox', { name: 'Minimum label' }),
    ).toHaveTextContent('Not close');
    expect(
      settings.getByRole('textbox', { name: 'Maximum label' }),
    ).toHaveTextContent('Very close');
  });

  // The earliest and latest dates of a Date Picker are rules to the
  // participant, drawn with the validation; the protocol stores them in the
  // attribute's settings, where the interview reads them.
  it('set the earliest date of a Date Picker under Validation, saved with the attribute’s settings', async () => {
    const { harness, editor } = await openFieldFor(MET_ON_FIELD, MET_ON, {
      name: 'met_on',
      type: 'datetime',
      component: 'DatePicker',
      validation: { required: true },
    });
    const settings = await openFieldSettings(harness, editor, MET_ON_FIELD);
    const shelf = screen.getByRole('group', { name: 'Field settings' });

    await harness.user.click(
      settings.getByRole('checkbox', { name: 'Earliest date' }),
    );
    fireEvent.change(boundBox(shelf, 'earliestDate'), {
      target: { value: '2020-01-01' },
    });

    await harness.submit();
    const saved = personVariable(harness.hostCodebook(), MET_ON);
    expect(saved.parameters).toEqual({ min: '2020-01-01' });
    expect(saved.validation).toEqual({ required: true });
  });

  it('keep the dates of a Date Picker as they were while the earliest is after the latest', async () => {
    const { harness, editor } = await openFieldFor(MET_ON_FIELD, MET_ON, {
      name: 'met_on',
      type: 'datetime',
      component: 'DatePicker',
      parameters: { max: '2000-01-01' },
    });
    const settings = await openFieldSettings(harness, editor, MET_ON_FIELD);
    const shelf = screen.getByRole('group', { name: 'Field settings' });

    await harness.user.click(
      settings.getByRole('checkbox', { name: 'Earliest date' }),
    );
    fireEvent.change(boundBox(shelf, 'earliestDate'), {
      target: { value: '2020-01-01' },
    });

    // Kept on the screen, with the error on the latest date's row.
    expect(boundBox(shelf, 'earliestDate')).toHaveValue('2020-01-01');
    await waitFor(() =>
      expect(boundBox(shelf, 'latestDate')).toHaveAttribute(
        'aria-invalid',
        'true',
      ),
    );
    expect(personVariable(harness.editorCodebook(), MET_ON).parameters).toEqual(
      { max: '2000-01-01' },
    );
  });

  it('have no earliest or latest date for a Relative Date Picker', async () => {
    const { harness, editor } = await openFieldFor(MET_ON_FIELD, MET_ON, {
      name: 'met_on',
      type: 'datetime',
      component: 'RelativeDatePicker',
    });
    const settings = await openFieldSettings(harness, editor, MET_ON_FIELD);

    await switchOnValidation(harness.user, settings);
    expect(
      settings.getByRole('checkbox', { name: 'Required' }),
    ).toBeInTheDocument();
    expect(
      settings.queryByRole('checkbox', { name: 'Earliest date' }),
    ).toBeNull();
    expect(
      settings.queryByRole('checkbox', { name: 'Latest date' }),
    ).toBeNull();
  });
});
