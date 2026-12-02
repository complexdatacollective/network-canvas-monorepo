import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { fieldBlockMarkdown } from '@codaco/protocol-validation';
import allInterfaces from '@codaco/protocols/e2e/all-interfaces/protocol.json';
import type { SectionDoc } from '@codaco/studio-sync/apply';

import { protocolAuthoringLinks } from '../../../interfaces/documentation.ts';
import {
  attributeField,
  chooseAttributeById,
  closeAttributePicker,
  inventAttribute,
  openAttributePicker,
} from '../../../testing/attributePicker.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId } from '../../../testing/testId.ts';
import FormDocumentSection from '../FormDocumentSection.tsx';
import {
  blockFor,
  caretInQuestion,
  fieldSettings,
  formEditor,
  openFieldSettings,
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

describe('the languages named in a field’s settings', () => {
  const BILINGUAL = { defaultLocale: 'en-US', locales: ['en-US', 'es'] };

  const openIn = async (content: Readonly<Record<string, string>>) => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: { ...FIXTURE.fields, form: { content, fields: FIELDS } },
      },
      sections: <FormDocumentSection subject="node" />,
      localization: BILINGUAL,
    });
    await harness.opened();
    const editor = await formEditor();
    return openFieldSettings(harness, editor, AGE_FIELD);
  };

  // Spanish has no document of its own, so its participants are shown the
  // English one, with this field in it.
  it('include a language that is shown another language’s form', async () => {
    const settings = await openIn({
      'en-US': `Intro\n\n${fieldBlockMarkdown(AGE_FIELD)}`,
    });
    expect(
      settings.getByText(/This field is also in the español form\./),
    ).toBeInTheDocument();
  });

  it('leave out a language whose own form does not contain the field', async () => {
    const settings = await openIn({
      'en-US': `Intro\n\n${fieldBlockMarkdown(AGE_FIELD)}`,
      'es': `Hola\n\n${fieldBlockMarkdown(RELATIONSHIP_FIELD)}`,
    });
    expect(settings.queryByText(/This field is also in/)).toBeNull();
  });
});

describe('the settings of a field', () => {
  it('open only from their button, not as the field is selected or its question typed', async () => {
    const { harness, editor } = await openForm();

    await caretInQuestion(harness, editor, AGE_FIELD, 3);
    expect(screen.queryByRole('dialog', { name: 'Field settings' })).toBeNull();

    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(blockFor(editor, AGE_FIELD)).toHaveAttribute('data-selected'),
    );
    const button = await settingsButtonOf(editor, AGE_FIELD);
    // Selected, the field shows its settings button, and not its settings.
    expect(screen.queryByRole('dialog', { name: 'Field settings' })).toBeNull();

    await harness.user.click(button);
    const settings = await fieldSettings();
    expect(settings.getAllByText('age').length).toBeGreaterThan(0);
    expect(
      settings.getByRole('combobox', { name: 'Input control' }),
    ).toHaveTextContent('Number');
  });

  it('select the field as its control is clicked, and open nothing', async () => {
    const { harness, editor } = await openForm();
    const control = blockFor(editor, AGE_FIELD).querySelector<HTMLElement>(
      '[data-field-control]',
    );
    if (control === null) throw new Error('The field draws no control.');

    await harness.user.click(control);

    await waitFor(() =>
      expect(blockFor(editor, AGE_FIELD)).toHaveAttribute('data-selected'),
    );
    await settingsButtonOf(editor, AGE_FIELD);
    expect(screen.queryByRole('dialog', { name: 'Field settings' })).toBeNull();
  });

  it('open with Enter on the field, and close with Escape, giving focus back to their button', async () => {
    const { harness, editor } = await openForm();
    await selectField(harness, editor, AGE_FIELD);
    const button = await settingsButtonOf(editor, AGE_FIELD);
    const settings = () =>
      screen.getByRole('dialog', { name: 'Field settings' });
    const focusInSettings = () =>
      expect(settings().contains(document.activeElement)).toBe(true);
    expect(editor).toHaveFocus();

    await harness.user.keyboard('{Enter}');
    await waitFor(focusInSettings);

    // Escape closes them, and focus goes back to the settings button; the
    // field stays selected.
    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Field settings' }),
      ).toBeNull(),
    );
    await waitFor(() => expect(button).toHaveFocus());
    expect(blockFor(editor, AGE_FIELD)).toHaveAttribute('data-selected');

    // And Enter on the button opens them again.
    await harness.user.keyboard('{Enter}');
    await waitFor(focusInSettings);
  });

  it('write the input control to the attribute when the stage is saved', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(
      harness,
      editor,
      RELATIONSHIP_FIELD,
    );

    await harness.user.click(
      settings.getByRole('combobox', { name: 'Input control' }),
    );
    await harness.user.click(
      await screen.findByRole('option', { name: /Text Area/ }),
    );

    expect(await harness.submit()).not.toBeNull();
    const variable: unknown =
      harness.hostCodebook().node?.[PERSON]?.variables?.[RELATIONSHIP];
    expect(variable).toMatchObject({ component: 'TextArea' });
  });

  it('show validation hints on the field when the toggle is on', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);

    await harness.user.click(
      settings.getByRole('switch', { name: 'Show validation hints' }),
    );

    const form = savedForm(await harness.submit());
    expect(form?.fields.find((field) => field.id === AGE_FIELD)).toEqual({
      ...FIELDS[1],
      showValidationHints: true,
    });
    expect(
      form?.fields.find((field) => field.id === RELATIONSHIP_FIELD),
    ).toEqual(FIELDS[0]);
  });

  it('delete the field from the form and from the fields it saves', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);

    await harness.user.click(
      settings.getByRole('button', { name: 'Delete field' }),
    );

    await waitFor(() =>
      expect(editor.querySelector(`[data-field-id="${AGE_FIELD}"]`)).toBeNull(),
    );
    const form = savedForm(await harness.submit());
    expect(form?.fields).toEqual([FIELDS[0]]);
    expect(form?.content['en-US']).not.toContain(AGE_FIELD);
    expect(form?.content['en-US']).toContain(RELATIONSHIP_FIELD);
  });

  it('point the field at another attribute', async () => {
    const { harness, editor } = await openForm();
    const NAME = fixtureVariableId(
      { entity: 'node', typeName: 'person' },
      'name',
    );
    await openFieldSettings(harness, editor, AGE_FIELD);

    await chooseAttributeById(
      harness.user,
      attributeField(
        'Attribute',
        await screen.findByRole('dialog', { name: 'Field settings' }),
      ),
      NAME,
    );

    await waitFor(() =>
      expect(blockFor(editor, AGE_FIELD)).toHaveTextContent('name'),
    );
    const form = savedForm(await harness.submit());
    expect(form?.fields.find((field) => field.id === AGE_FIELD)).toEqual({
      ...FIELDS[1],
      variable: NAME,
    });
  });
});

describe('the attribute picker in the settings of a field', () => {
  const pickerIn = async () =>
    attributeField(
      'Attribute',
      await screen.findByRole('dialog', { name: 'Field settings' }),
    );

  // As every attribute picker does (`VariablePickerField`): an attribute that
  // cannot be chosen is listed under "Not available here", and says why only
  // once it is chosen.
  it('shows why an attribute cannot be chosen only once it is chosen', async () => {
    const { harness, editor } = await openForm();
    await openFieldSettings(harness, editor, AGE_FIELD);
    const popup = await openAttributePicker(harness.user, await pickerIn());
    // The other field of this form collects relationship_to_ego.
    const row = popup.querySelector<HTMLElement>(
      `[role="option"][data-attribute-id="${RELATIONSHIP}"]`,
    );
    expect(row).not.toBeNull();
    expect(row).toHaveAttribute('data-unavailable');
    expect(row?.closest('[role="group"]')).toHaveTextContent(
      'Not available here',
    );
    const reason = 'Another field on this stage already uses this attribute.';
    expect(row).not.toHaveTextContent(reason);

    if (row !== null) await harness.user.click(row);
    await waitFor(() => expect(row).toHaveTextContent(reason));
    await closeAttributePicker(harness.user);
  });

  // As the Field button's list does (`FIELD_PICKER_UNAVAILABLE_DISPLAY`):
  // under the entity that the form is about, with the Insert attribute
  // menu's words.
  it('heads its attributes as the Field button’s list does: the node, then Attributes', async () => {
    const { harness, editor } = await openForm();
    await openFieldSettings(harness, editor, AGE_FIELD);
    const popup = await openAttributePicker(harness.user, await pickerIn());

    const heading = popup.querySelector<HTMLElement>(
      '[data-entity-heading="node"]',
    );
    expect(heading).toHaveTextContent(/^Node$/);
    expect(within(popup).getByText('Attributes')).toBeInTheDocument();
    // The attributes that can be chosen come before the heading of those
    // that cannot.
    const age = popup.querySelector<HTMLElement>(
      `[role="option"][data-attribute-id="${AGE}"]`,
    );
    const unavailable = within(popup).getByText('Not available here');
    expect(
      age !== null &&
        Boolean(
          age.compareDocumentPosition(unavailable) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        ),
    ).toBe(true);
    await closeAttributePicker(harness.user);
  });

  it('creates a new attribute from a name typed in its search box, then its type', async () => {
    const { harness, editor } = await openForm();
    await openFieldSettings(harness, editor, AGE_FIELD);

    await inventAttribute(harness.user, await pickerIn(), 'years_known');
    // The settings ask for the type of the new attribute.
    const settings = await fieldSettings();
    await settings.findByText(/New attribute:/);
    await harness.user.click(
      settings.getByRole('menuitem', { name: /^Number/ }),
    );

    // Back to the settings, with the field collecting the new attribute.
    await waitFor(() =>
      expect(blockFor(editor, AGE_FIELD)).toHaveTextContent('years_known'),
    );
    expect(
      (await fieldSettings()).getByRole('combobox', { name: 'Input control' }),
    ).toBeInTheDocument();
    const saved = await harness.submit();
    const variable = savedForm(saved)?.fields.find(
      (field) => field.id === AGE_FIELD,
    )?.variable;
    expect(variable).not.toBe(AGE);
    expect(typeof variable).toBe('string');
  });
});

describe('the keyboard in the settings of a field', () => {
  it('goes back to the field with Tab after Delete field', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);
    const remove = settings.getByRole('button', { name: 'Delete field' });
    act(() => remove.focus());

    await harness.user.tab();

    await waitFor(() => expect(editor).toHaveFocus());
    expect(blockFor(editor, AGE_FIELD)).toHaveAttribute('data-selected');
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

  // The dialog of a Boolean attribute edits the labels of its two answers,
  // which are its options, whether or not it has stored labels.
  it('call the answers of a Boolean attribute its options', async () => {
    const { harness, editor } = await openWith();

    const settings = await openFieldSettings(harness, editor, FLAGGED_FIELD);
    expect(
      settings.getByRole('heading', { name: 'Options' }),
    ).toBeInTheDocument();
    expect(
      settings.queryByRole('heading', { name: 'Control settings' }),
    ).toBeNull();
    expect(
      settings.getByRole('button', { name: 'Edit options' }),
    ).toBeInTheDocument();

    const options = await openFieldSettings(harness, editor, CONTACT_FIELD);
    expect(
      options.getByRole('heading', { name: 'Options' }),
    ).toBeInTheDocument();
  });

  /** Opens the dialog from the button in the field's settings. */
  const openDialog = async (
    harness: Awaited<ReturnType<typeof openWith>>['harness'],
    settings: Awaited<ReturnType<typeof openFieldSettings>>,
    button: string,
    title: string,
  ) => {
    await harness.user.click(settings.getByRole('button', { name: button }));
    return screen.findByRole('dialog', { name: title });
  };

  // The button that opens the dialog, the dialog's title and its section
  // use one name for what the dialog edits.
  it('name the dialog that edits them as their button does', async () => {
    const { harness, editor } = await openWith();

    const choices = await openFieldSettings(harness, editor, CONTACT_FIELD);
    const choicesDialog = within(
      await openDialog(
        harness,
        choices,
        'Edit options',
        'Options for contactType',
      ),
    );
    expect(
      choicesDialog.getByRole('heading', { name: 'Options' }),
    ).toBeInTheDocument();
    expect(choicesDialog.queryByText('Choice values')).toBeNull();
    await harness.user.click(
      choicesDialog.getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Options for contactType' }),
      ).toBeNull(),
    );

    const answers = await openFieldSettings(harness, editor, FLAGGED_FIELD);
    const answersDialog = within(
      await openDialog(harness, answers, 'Edit options', 'Options for flagged'),
    );
    expect(
      answersDialog.getByRole('heading', { name: 'Options' }),
    ).toBeInTheDocument();
    expect(answersDialog.queryByText('Boolean values')).toBeNull();
  });

  // A click in the dialog reaches the field's block through React, as the
  // dialog is opened from the block's settings. It must not select the field
  // and take focus to the form behind the dialog.
  it('keep focus in the dialog while an option’s label is typed', async () => {
    const { harness, editor } = await openWith();
    const settings = await openFieldSettings(harness, editor, CONTACT_FIELD);
    const dialog = await openDialog(
      harness,
      settings,
      'Edit options',
      'Options for contactType',
    );

    await harness.user.click(
      within(dialog).getByRole('button', { name: 'Create new option' }),
    );
    const label = await within(dialog).findByRole('textbox', {
      name: 'Label',
    });
    await harness.user.click(label);
    await harness.user.keyboard('Games');

    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(label).toHaveTextContent('Games');
    expect(editor).not.toHaveFocus();
  });
});

describe('the settings of a field whose control has settings', () => {
  const MET_ON = testId('variable/met-on');
  const MET_ON_FIELD = testId('field/met-on');

  /** The fixture's person type, with a date attribute collected by a date picker. */
  const personWithDate = (): SectionDoc => {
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
      variables: {
        ...person.variables,
        [MET_ON]: { name: 'met_on', type: 'datetime', component: 'DatePicker' },
      },
    } as SectionDoc;
  };

  it('name their dialog as their button does', async () => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: { 'en-US': fieldBlockMarkdown(MET_ON_FIELD) },
            fields: [
              {
                id: MET_ON_FIELD,
                variable: MET_ON,
                prompt: { 'en-US': 'When did you meet?' },
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
    });
    await harness.opened();
    act(() =>
      harness.receiveCodebookUpdate({ node: { [PERSON]: personWithDate() } }),
    );
    const editor = await formEditor();

    const settings = await openFieldSettings(harness, editor, MET_ON_FIELD);
    expect(
      settings.getByRole('heading', { name: 'Control settings' }),
    ).toBeInTheDocument();
    expect(settings.queryByRole('heading', { name: 'Options' })).toBeNull();
    await harness.user.click(
      settings.getByRole('button', { name: 'Edit control settings' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', {
        name: 'Control settings for met_on',
      }),
    );
    expect(
      dialog.getByRole('heading', { name: 'Control settings' }),
    ).toBeInTheDocument();
    expect(dialog.queryByText(/Options/)).toBeNull();
  });
});

describe('the guidance in the settings of a field', () => {
  it('say which input controls are listed, and link to their documentation', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);

    const link = settings.getByRole('link', { name: 'documentation' });
    expect(link).toHaveAttribute('href', protocolAuthoringLinks.inputControls);
    expect(link.closest('p, div')).toHaveTextContent(
      'How the participant answers this question. The list contains only the input controls for Number attributes, because the type of an attribute cannot be changed after it is created. For more about each input control, see the documentation.',
    );
  });

  // The rules of a number are not the rules of a list of options.
  it('describe validation hints without the example of another control', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);

    expect(
      settings.getByText(
        'Shows the participant the rules that their answer must follow. The rules appear under the question.',
      ),
    ).toBeInTheDocument();
    expect(settings.queryByText(/Must choose at least 1 option/)).toBeNull();
  });
});

describe('the interactive preview in the settings of a field', () => {
  it('checks an answer against the attribute’s validation as it is set here', async () => {
    const { harness, editor } = await openForm();
    const settings = await openFieldSettings(harness, editor, AGE_FIELD);
    const preview = within(
      settings.getByRole('region', { name: 'Interactive preview' }),
    );
    const check = preview.getByRole('button', { name: 'Check response' });
    const answer = preview.getByRole('spinbutton', {
      name: 'How old are they?',
    });

    // No rules yet: an empty answer passes.
    await harness.user.click(check);
    expect(answer).not.toHaveAttribute('aria-invalid', 'true');

    // Requiring an answer here is what the preview checks next.
    await harness.user.click(
      settings.getByRole('switch', { name: /^Validation/ }),
    );
    await harness.user.click(
      await settings.findByRole('switch', { name: 'Required answer' }),
    );
    await harness.user.click(check);
    await waitFor(() =>
      expect(
        preview.getByRole('spinbutton', { name: 'How old are they?' }),
      ).toHaveAttribute('aria-invalid', 'true'),
    );

    await harness.user.type(
      preview.getByRole('spinbutton', { name: 'How old are they?' }),
      '42',
    );
    await harness.user.click(check);
    await waitFor(() =>
      expect(
        preview.getByRole('spinbutton', { name: 'How old are they?' }),
      ).not.toHaveAttribute('aria-invalid', 'true'),
    );
  });
});
