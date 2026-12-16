import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { withMod } from '@codaco/fresco-ui/testing/modKey';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { fieldBlockMarkdown } from '@codaco/protocol-validation';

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
  chooseControl,
  controlPopup,
  controlSelectIn,
  controlTriggerOf,
  deleteButtonOf,
  openControlList,
  openControlPopup,
  formEditor,
  settingsButtonOf,
} from './formDocumentTesting.ts';

// A refusal of the control's write, which the codebook gives where the write
// cannot be kept (a section that someone else is editing, an attribute that
// is gone): set by a test, it answers every `setControl`. Every call is
// counted.
const controlWrites = vi.hoisted(() => ({
  refusal: undefined as string | undefined,
  calls: [] as [string, string][],
}));

vi.mock('../fieldCodebookWrites.ts', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../fieldCodebookWrites.ts')>();
  return {
    ...actual,
    useFieldCodebookWrites: (
      ...args: Parameters<typeof actual.useFieldCodebookWrites>
    ) => {
      const writes = actual.useFieldCodebookWrites(...args);
      return {
        ...writes,
        setControl: (variableId: string, component: string) => {
          controlWrites.calls.push([variableId, component]);
          return controlWrites.refusal === undefined
            ? writes.setControl(variableId, component)
            : Promise.resolve({
                status: 'refused' as const,
                message: controlWrites.refusal,
              });
        },
      };
    },
  };
});

afterEach(() => {
  controlWrites.refusal = undefined;
  controlWrites.calls = [];
});

type Harness = ReturnType<typeof renderStageEditor>;

const PERSON = fixtureTypeId('node', 'person');
const person = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const RELATIONSHIP = person('relationship_to_ego');
const AGE = person('age');
const LOCATION = person('location');
const FLAGGED = person('flagged');
const CONTACT_FREQ = person('contactFreq');
const BIRTH = testId('variable/birth');
const FEELING = testId('variable/feeling');

const FIXTURE = loadFixtureStage('alter-form-1');
const RELATIONSHIP_FIELD = testId('field/relationship');
const AGE_FIELD = testId('field/age');
const NEW_FIELD = testId('field/new');
const GONE_FIELD = testId('field/gone');
const LOCATION_FIELD = testId('field/location');
const FLAGGED_FIELD = testId('field/flagged');
const BIRTH_FIELD = testId('field/birth');
const FEELING_FIELD = testId('field/feeling');
const FREQ_FIELD = testId('field/frequency');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Attributes of the fixture's person, added or changed as a collaborator's
 * revision would bring them: the fixture has no date or scale attribute, and
 * its Boolean attribute has no answer labels.
 */
const reviseAttributes = (
  harness: Harness,
  revised: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
): void => {
  const section =
    harness.protocolSections()[
      sectionId({ kind: 'codebookNode', typeId: PERSON })
    ];
  const variables = isRecord(section?.variables) ? section.variables : {};
  harness.receiveCodebookUpdate({
    node: {
      [PERSON]: {
        ...section,
        variables: { ...variables, ...revised },
      },
    },
  });
};

const ANSWERS = [
  { label: { 'en-US': 'Flagged' }, value: true },
  { label: { 'en-US': 'Not flagged' }, value: false },
];

const FEELING_ATTRIBUTE = {
  name: 'feeling',
  type: 'scalar',
  component: 'VisualAnalogScale',
  parameters: {
    minLabel: { 'en-US': 'Not close' },
    maxLabel: { 'en-US': 'Very close' },
  },
};

/** The attributes a test can put on the form, beyond the fixture's own. */
const MORE_ATTRIBUTES = {
  [BIRTH]: {
    name: 'birthDate',
    type: 'datetime',
    component: 'DatePicker',
    parameters: { type: 'full' },
  },
  [FEELING]: FEELING_ATTRIBUTE,
};

const variableIn = (
  codebook: ReturnType<Harness['hostCodebook']>,
  variableId: string,
): Record<string, unknown> => {
  const variable: unknown = codebook.node?.[PERSON]?.variables?.[variableId];
  return isRecord(variable) ? variable : {};
};

const openForm = async (
  extra: readonly Readonly<Record<string, unknown>>[] = [],
  options: Readonly<{ readOnly?: boolean; locale?: string }> = {},
) => {
  const fields = [
    {
      id: RELATIONSHIP_FIELD,
      variable: RELATIONSHIP,
      prompt: { 'en-US': 'How do you know them?' },
    },
    ...extra,
  ];
  const harness = renderStageEditor({
    stage: {
      ...FIXTURE,
      fields: {
        ...FIXTURE.fields,
        form: {
          content: {
            'en-US': [
              'Intro',
              ...fields.map(({ id }) => fieldBlockMarkdown(String(id))),
            ].join('\n\n'),
          },
          fields,
        },
      },
    },
    sections: <FormDocumentSection subject="node" />,
    ...options,
  });
  const flagged = variableIn(harness.hostCodebook(), FLAGGED);
  reviseAttributes(harness, {
    ...MORE_ATTRIBUTES,
    [FLAGGED]: { ...flagged, options: ANSWERS },
  });
  await harness.opened();
  const editor = await formEditor(
    options.locale === 'es' ? 'Contenido del formulario' : undefined,
  );
  // Every field with an attribute is drawn with it.
  await waitFor(() => {
    for (const field of fields) {
      if (field.variable !== '' && field.variable !== 'gone') {
        expect(
          blockFor(editor, String(field.id)).querySelector(
            '[data-field-block]',
          ),
        ).not.toHaveAttribute('data-indeterminate');
      }
    }
  });
  return { harness, editor };
};

describe('the input control popup of a field with an attribute', () => {
  it('opens from the control with the select showing the control in use, not the field’s settings', async () => {
    const { harness, editor } = await openForm();

    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
      'Input control: Text Input',
    );
    const popup = await openControlPopup(harness, editor, RELATIONSHIP_FIELD);

    expect(controlSelectIn(popup)).toHaveTextContent('Text Input');
    await waitFor(() =>
      expect(blockFor(editor, RELATIONSHIP_FIELD)).toHaveAttribute(
        'data-selected',
      ),
    );
    expect(screen.queryByRole('dialog', { name: 'Field settings' })).toBeNull();
  });

  it('lists the controls of the attribute’s type, each described, and draws a preview of each', async () => {
    const { harness, editor } = await openForm();
    const popup = await openControlPopup(harness, editor, RELATIONSHIP_FIELD);

    const list = await openControlList(harness, popup);

    const group = list.getByRole('group', { name: 'Text' });
    const options = within(group).getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(list.getAllByRole('option')).toHaveLength(2);
    expect(
      list.getByRole('option', { name: 'Text Area' }),
    ).toHaveAccessibleDescription(
      'A larger box in which the participant types a longer answer.',
    );
    for (const option of options) {
      const preview = option.querySelector('[data-input-control-preview]');
      expect(preview).not.toBeNull();
      expect(preview?.closest('[aria-hidden="true"]')).not.toBeNull();
    }
    expect(
      list
        .getByRole('option', { name: 'Text Area' })
        .querySelector('[data-input-control-preview] textarea'),
    ).not.toBeNull();
  });

  it('writes the control chosen once, keeps the popup open, and draws the field with it', async () => {
    const { harness, editor } = await openForm();
    const popup = await openControlPopup(harness, editor, RELATIONSHIP_FIELD);

    await chooseControl(harness, popup, 'Text Area');

    expect(controlWrites.calls).toEqual([[RELATIONSHIP, 'TextArea']]);
    await waitFor(() =>
      expect(
        blockFor(editor, RELATIONSHIP_FIELD).querySelector(
          '[data-field-control] textarea',
        ),
      ).not.toBeNull(),
    );
    expect(
      screen.getByRole('dialog', { name: 'Input control' }),
    ).toBeInTheDocument();
    expect(controlSelectIn(popup)).toHaveTextContent('Text Area');
    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
      'Input control: Text Area',
    );
    expect(await harness.submit()).not.toBeNull();
    expect(variableIn(harness.hostCodebook(), RELATIONSHIP).component).toBe(
      'TextArea',
    );
  });

  it('shows a refused write under the select, which keeps the control in use', async () => {
    const { harness, editor } = await openForm();
    const popup = await openControlPopup(harness, editor, RELATIONSHIP_FIELD);
    controlWrites.refusal = 'Robin is currently editing this attribute.';

    await chooseControl(harness, popup, 'Text Area');

    expect(
      await popup.findByText('Robin is currently editing this attribute.'),
    ).toBeInTheDocument();
    expect(controlSelectIn(popup)).toHaveAttribute('aria-invalid', 'true');
    expect(controlSelectIn(popup)).toHaveTextContent('Text Input');
    expect(
      screen.getByRole('dialog', { name: 'Input control' }),
    ).toBeInTheDocument();
    expect(
      variableIn(harness.editorCodebook(), RELATIONSHIP).component,
    ).not.toBe('TextArea');
  });

  it('has nothing under the select for a control without settings', async () => {
    const { harness, editor } = await openForm();
    const popup = await openControlPopup(harness, editor, RELATIONSHIP_FIELD);

    expect(popup.getAllByRole('combobox')).toEqual([controlSelectIn(popup)]);
    expect(popup.queryAllByRole('textbox')).toEqual([]);
  });

  it('edits the end labels of a scale, writing each one that is complete', async () => {
    const { harness, editor } = await openForm([
      {
        id: FEELING_FIELD,
        variable: FEELING,
        prompt: { 'en-US': 'How close are you?' },
      },
    ]);
    const popup = await openControlPopup(harness, editor, FEELING_FIELD);

    const minimum = await popup.findByRole('textbox', {
      name: 'Minimum label',
    });
    expect(
      popup.getByRole('textbox', { name: 'Maximum label' }),
    ).toBeInTheDocument();
    await harness.user.clear(minimum);
    await harness.user.type(minimum, 'Not close at all');

    await waitFor(() =>
      expect(variableIn(harness.editorCodebook(), FEELING).parameters).toEqual({
        minLabel: { 'en-US': 'Not close at all' },
        maxLabel: { 'en-US': 'Very close' },
      }),
    );

    // An empty label is refused on screen and not written.
    await harness.user.clear(
      popup.getByRole('textbox', { name: 'Maximum label' }),
    );
    await harness.user.tab();
    expect(
      await popup.findByText('Write what the high end of the scale means.'),
    ).toBeInTheDocument();
    expect(variableIn(harness.editorCodebook(), FEELING).parameters).toEqual({
      minLabel: { 'en-US': 'Not close at all' },
      maxLabel: { 'en-US': 'Very close' },
    });
  });

  it('shows a collaborator’s change to a scale label made while it is open, and keeps it when the other label is edited', async () => {
    const { harness, editor } = await openForm([
      {
        id: FEELING_FIELD,
        variable: FEELING,
        prompt: { 'en-US': 'How close are you?' },
      },
    ]);
    const popup = await openControlPopup(harness, editor, FEELING_FIELD);
    await popup.findByRole('textbox', { name: 'Minimum label' });

    reviseAttributes(harness, {
      [FEELING]: {
        ...FEELING_ATTRIBUTE,
        parameters: {
          ...FEELING_ATTRIBUTE.parameters,
          maxLabel: { 'en-US': 'Closest of all' },
        },
      },
    });
    await waitFor(() =>
      expect(
        popup.getByRole('textbox', { name: 'Maximum label' }),
      ).toHaveTextContent('Closest of all'),
    );

    const minimum = popup.getByRole('textbox', { name: 'Minimum label' });
    await harness.user.clear(minimum);
    await harness.user.type(minimum, 'Not close at all');
    await waitFor(() =>
      expect(variableIn(harness.editorCodebook(), FEELING).parameters).toEqual({
        minLabel: { 'en-US': 'Not close at all' },
        maxLabel: { 'en-US': 'Closest of all' },
      }),
    );
    // Its own write does not seed it again: the label keeps focus.
    expect(minimum).toHaveFocus();

    await harness.submit();
    expect(variableIn(harness.hostCodebook(), FEELING).parameters).toEqual({
      minLabel: { 'en-US': 'Not close at all' },
      maxLabel: { 'en-US': 'Closest of all' },
    });
  });

  it('sets a date picker’s resolution, with the earliest and latest dates left to the validation', async () => {
    const { harness, editor } = await openForm([
      {
        id: BIRTH_FIELD,
        variable: BIRTH,
        prompt: { 'en-US': 'When were they born?' },
      },
    ]);
    const popup = await openControlPopup(harness, editor, BIRTH_FIELD);

    const resolution = await popup.findByRole('combobox', {
      name: 'Date resolution',
    });
    expect(popup.queryByText('Earliest date')).toBeNull();
    await harness.user.selectOptions(resolution, 'year');
    await waitFor(() =>
      expect(variableIn(harness.editorCodebook(), BIRTH).parameters).toEqual({
        type: 'year',
      }),
    );

    await chooseControl(harness, popup, 'Relative Date Picker');
    expect(await popup.findByText('Anchor date')).toBeInTheDocument();
    expect(popup.getByText('Days before')).toBeInTheDocument();
    expect(popup.getByText('Days after')).toBeInTheDocument();
    expect(
      popup.queryByRole('combobox', { name: 'Date resolution' }),
    ).toBeNull();
  });

  it('clears the earliest and latest dates when the resolution changes, and never writes them back', async () => {
    const { harness, editor } = await openForm([
      {
        id: BIRTH_FIELD,
        variable: BIRTH,
        prompt: { 'en-US': 'When were they born?' },
      },
    ]);
    reviseAttributes(harness, {
      [BIRTH]: {
        ...MORE_ATTRIBUTES[BIRTH],
        parameters: { type: 'full', min: '1950-01-01', max: '2000-12-31' },
      },
    });
    const popup = await openControlPopup(harness, editor, BIRTH_FIELD);

    await harness.user.selectOptions(
      await popup.findByRole('combobox', { name: 'Date resolution' }),
      'month',
    );

    await waitFor(() =>
      expect(variableIn(harness.editorCodebook(), BIRTH).parameters).toEqual({
        type: 'month',
      }),
    );
    expect(
      await popup.findByText(
        /were cleared, because they were set at the previous resolution/,
      ),
    ).toBeInTheDocument();
    await harness.user.selectOptions(
      popup.getByRole('combobox', { name: 'Date resolution' }),
      'year',
    );
    await waitFor(() =>
      expect(variableIn(harness.editorCodebook(), BIRTH).parameters).toEqual({
        type: 'year',
      }),
    );
  });

  it('edits a Boolean Choice’s two answers, which go with Toggle and come back as the attribute has them', async () => {
    const { harness, editor } = await openForm([
      {
        id: FLAGGED_FIELD,
        variable: FLAGGED,
        prompt: { 'en-US': 'Are they flagged?' },
      },
    ]);
    const popup = await openControlPopup(harness, editor, FLAGGED_FIELD);

    const answers = () =>
      popup
        .queryAllByRole('textbox')
        .map((box) => box.textContent ?? (box as HTMLInputElement).value);
    await waitFor(() => expect(answers()).toEqual(['Flagged', 'Not flagged']));

    await chooseControl(harness, popup, 'Toggle');
    await waitFor(() => expect(answers()).toEqual([]));

    // Toggle took the answers from the attribute, so the answers drawn again
    // are the attribute's own (none), never those drawn before.
    await chooseControl(harness, popup, 'Boolean Choice');
    await waitFor(() => expect(answers()).toEqual(['', '']));
    expect(
      JSON.stringify(variableIn(harness.editorCodebook(), FLAGGED)),
    ).not.toContain('Flagged');
  });

  it('closes the list on Escape first, then the popup, giving focus back to the control', async () => {
    const { harness, editor } = await openForm();
    await caretInQuestion(harness, editor, RELATIONSHIP_FIELD);
    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(blockFor(editor, RELATIONSHIP_FIELD)).toHaveAttribute(
        'data-selected',
      ),
    );

    await harness.user.tab();
    expect(await settingsButtonOf(editor, RELATIONSHIP_FIELD)).toHaveFocus();
    await harness.user.tab();
    expect(await deleteButtonOf(editor, RELATIONSHIP_FIELD)).toHaveFocus();
    await harness.user.tab();
    const trigger = controlTriggerOf(editor, RELATIONSHIP_FIELD);
    expect(trigger).toHaveFocus();

    await harness.user.keyboard('{Enter}');
    const popup = await controlPopup();
    await waitFor(() => expect(controlSelectIn(popup)).toHaveFocus());
    await harness.user.keyboard('{Enter}');
    const list = within(await screen.findByRole('listbox'));
    await waitFor(() =>
      expect(list.getByRole('option', { name: 'Text Input' })).toHaveAttribute(
        'data-highlighted',
      ),
    );
    await harness.user.keyboard('{ArrowDown}');
    await harness.user.keyboard('{Enter}');
    await waitFor(() =>
      expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
        'Input control: Text Area',
      ),
    );
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());

    await harness.user.keyboard('{Enter}');
    await screen.findByRole('listbox');
    await harness.user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(
      screen.getByRole('dialog', { name: 'Input control' }),
    ).toBeInTheDocument();

    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Input control' }),
      ).toBeNull(),
    );
    await waitFor(() =>
      expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveFocus(),
    );
  });

  it('is not a stop for Tab while the field’s actions are hidden', async () => {
    const { editor } = await openForm();

    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAttribute(
      'tabindex',
      '-1',
    );
  });

  it('cannot be chosen for an attribute that the codebook no longer has', async () => {
    const { editor } = await openForm([
      { id: GONE_FIELD, variable: 'gone', prompt: { 'en-US': 'Gone?' } },
    ]);
    expect(
      blockFor(editor, GONE_FIELD).querySelector(
        '[data-field-control-trigger]',
      ),
    ).toBeNull();
  });

  it('cannot be chosen for an attribute of a type that no input control collects', async () => {
    const { editor } = await openForm([
      { id: LOCATION_FIELD, variable: LOCATION, prompt: { 'en-US': 'Where?' } },
    ]);
    expect(
      blockFor(editor, LOCATION_FIELD).querySelector(
        '[data-field-control-trigger]',
      ),
    ).toBeNull();
    // The test's field has one, so the block above is drawn as a field.
    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toBeInTheDocument();
  });

  it('is named in English for a screen reader, whatever the interface language', async () => {
    const { harness, editor } = await openForm([], { locale: 'es' });
    const trigger = controlTriggerOf(editor, RELATIONSHIP_FIELD);

    expect(trigger).toHaveAccessibleName('Input control: Text Input');
    const popup = await openControlPopup(harness, editor, RELATIONSHIP_FIELD);
    expect(
      screen.getByRole('dialog', { name: 'Input control' }),
    ).toBeInTheDocument();
    // The select's label is shown, so it is in the interface language.
    const list = await openControlList(harness, popup, 'Control de entrada');
    expect(
      list.getByRole('option', { name: 'Área de texto' }),
    ).toBeInTheDocument();
  });

  it('cannot be chosen in a read-only editor', async () => {
    const { editor } = await openForm([], { readOnly: true });
    expect(
      blockFor(editor, RELATIONSHIP_FIELD).querySelector(
        '[data-field-control-trigger]',
      ),
    ).toBeNull();
  });
});

const AGE_FIELD_ENTRY = {
  id: AGE_FIELD,
  variable: AGE,
  prompt: { 'en-US': 'How old are they?' },
};

describe('a field whose attribute has no input control stored', () => {
  it('is drawn with none and as having a problem, until one is chosen in its popup; then the stage saves', async () => {
    const { harness, editor } = await openForm([
      AGE_FIELD_ENTRY,
      {
        id: FREQ_FIELD,
        variable: CONTACT_FREQ,
        prompt: { 'en-US': 'How often are you in touch?' },
      },
    ]);
    expect(variableIn(harness.hostCodebook(), AGE).component).toBeUndefined();
    const block = blockFor(editor, AGE_FIELD);
    expect(block.querySelector('[data-field-block]')).toHaveAttribute(
      'data-field-invalid',
    );
    expect(controlTriggerOf(editor, AGE_FIELD)).toHaveAccessibleName(
      'Choose an input control',
    );
    // Nothing stands in for a control that is not stored.
    expect(block.querySelector('[data-field-control] input')).toBeNull();

    const popup = await openControlPopup(harness, editor, AGE_FIELD);
    expect(controlSelectIn(popup)).toHaveTextContent('Choose an input control');
    await chooseControl(harness, popup, 'Number Input');

    expect(controlWrites.calls).toEqual([[AGE, 'Number']]);
    await waitFor(() =>
      expect(block.querySelector('[data-field-block]')).not.toHaveAttribute(
        'data-field-invalid',
      ),
    );
    expect(controlTriggerOf(editor, AGE_FIELD)).toHaveAccessibleName(
      'Input control: Number Input',
    );
    await harness.user.keyboard('{Escape}');

    // The ordinal attribute's field, too, until its control is chosen.
    const frequency = await openControlPopup(harness, editor, FREQ_FIELD);
    await chooseControl(harness, frequency, 'Likert Scale');
    await harness.user.keyboard('{Escape}');

    expect(await harness.submit()).not.toBeNull();
    expect(variableIn(harness.hostCodebook(), AGE).component).toBe('Number');
    expect(variableIn(harness.hostCodebook(), CONTACT_FREQ).component).toBe(
      'LikertScale',
    );
  });

  it('is refused on save while it has none', async () => {
    const { harness } = await openForm([AGE_FIELD_ENTRY]);

    expect(await harness.submit()).toBeNull();
  });
});

describe('the input control popup of a field without an attribute', () => {
  it('lists every control, by type, and keeps the one chosen on the field as one undoable edit', async () => {
    const { harness, editor } = await openForm([
      { id: NEW_FIELD, variable: '', prompt: { 'en-US': 'Where?' } },
    ]);
    const trigger = controlTriggerOf(editor, NEW_FIELD);
    expect(trigger).toHaveAccessibleName('Choose an input control');
    expect(trigger).toHaveTextContent('Choose an input control');

    const popup = await openControlPopup(harness, editor, NEW_FIELD);
    const list = await openControlList(harness, popup);
    expect(list.getAllByRole('option')).toHaveLength(12);
    for (const type of [
      'Text',
      'Number',
      'Boolean',
      'Ordinal',
      'Categorical',
      'Scalar',
      'Date',
    ]) {
      expect(list.getByRole('group', { name: type })).toBeInTheDocument();
    }
    expect(
      list
        .getAllByRole('option')
        .filter((option) => option.getAttribute('aria-selected') === 'true'),
    ).toEqual([]);
    await harness.user.click(
      list.getByRole('option', { name: 'Number Input' }),
    );

    await waitFor(() =>
      expect(controlTriggerOf(editor, NEW_FIELD)).toHaveAccessibleName(
        'Input control: Number Input',
      ),
    );
    expect(controlTriggerOf(editor, NEW_FIELD)).toHaveTextContent(
      'Number Input',
    );
    expect(controlWrites.calls).toEqual([]);
    // No settings: they belong to an attribute.
    expect(popup.getAllByRole('combobox')).toEqual([controlSelectIn(popup)]);
    await harness.user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Input control' }),
      ).toBeNull(),
    );

    await caretInQuestion(harness, editor, NEW_FIELD);
    await harness.user.keyboard(withMod('z'));
    await waitFor(() =>
      expect(controlTriggerOf(editor, NEW_FIELD)).toHaveAccessibleName(
        'Choose an input control',
      ),
    );
  });
});
