import { screen, waitFor, type within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { withMod } from '@codaco/fresco-ui/testing/modKey';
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
  giveAgeAControl,
  blockFor,
  caretInQuestion,
  controlMenu,
  controlTriggerOf,
  deleteButtonOf,
  formEditor,
  openControlMenu,
  settingsButtonOf,
} from './formDocumentTesting.ts';

// A refusal of the control's write, which the codebook gives where the write
// cannot be kept (a section that someone else is editing, an attribute that
// is gone): set by a test, it answers every `setControl`.
const refuseControl = vi.hoisted(() => ({
  message: undefined as string | undefined,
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
        setControl: (variableId: string, component: string) =>
          refuseControl.message === undefined
            ? writes.setControl(variableId, component)
            : Promise.resolve({
                status: 'refused' as const,
                message: refuseControl.message,
              }),
      };
    },
  };
});

afterEach(() => {
  refuseControl.message = undefined;
});

const PERSON = fixtureTypeId('node', 'person');
const RELATIONSHIP = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const LAYOUT = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'layout',
);

const FIXTURE = loadFixtureStage('alter-form-1');
const RELATIONSHIP_FIELD = testId('field/relationship');
const AGE_FIELD = testId('field/age');
const NEW_FIELD = testId('field/new');
const GONE_FIELD = testId('field/gone');
const LAYOUT_FIELD = testId('field/layout');

const openForm = async (
  extra: readonly Readonly<Record<string, unknown>>[] = [],
  options: Readonly<{ readOnly?: boolean }> = {},
) => {
  const fields = [
    {
      id: RELATIONSHIP_FIELD,
      variable: RELATIONSHIP,
      prompt: { 'en-US': 'How do you know them?' },
    },
    { id: AGE_FIELD, variable: AGE, prompt: { 'en-US': 'How old are they?' } },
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
  await harness.opened();
  giveAgeAControl(harness);
  const editor = await formEditor();
  return { harness, editor };
};

const componentOf = (
  codebook: Readonly<{
    node?: Readonly<
      Record<
        string,
        Readonly<{ variables?: Readonly<Record<string, unknown>> }> | undefined
      >
    >;
  }>,
  variableId: string,
): unknown => {
  const variable: unknown = codebook.node?.[PERSON]?.variables?.[variableId];
  return typeof variable === 'object' && variable !== null
    ? Reflect.get(variable, 'component')
    : undefined;
};

const itemNames = (menu: ReturnType<typeof within>) =>
  menu
    .getAllByRole('menuitemradio')
    .map((item: HTMLElement) => item.textContent?.trim() ?? '');

describe('the input control of a field with an attribute', () => {
  it('is named by the control it uses, for a screen reader', async () => {
    const { editor } = await openForm();

    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
      'Input control: Text Input',
    );
    expect(controlTriggerOf(editor, AGE_FIELD)).toHaveAccessibleName(
      'Input control: Number Input',
    );
  });

  it('opens a list of the controls of the attribute’s type, with the one in use checked', async () => {
    const { harness, editor } = await openForm();

    const menu = await openControlMenu(harness, editor, RELATIONSHIP_FIELD);

    expect(itemNames(menu)).toEqual(['Text Input', 'Text Area']);
    expect(
      menu.getByRole('menuitemradio', { name: 'Text Input' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(menu.getByRole('group', { name: 'Text' })).toBeInTheDocument();
    // The field is selected, and its settings stay closed.
    await waitFor(() =>
      expect(blockFor(editor, RELATIONSHIP_FIELD)).toHaveAttribute(
        'data-selected',
      ),
    );
    expect(screen.queryByRole('dialog', { name: 'Field settings' })).toBeNull();
  });

  it('writes the control chosen to the attribute, which the stage saves', async () => {
    const { harness, editor } = await openForm();
    const menu = await openControlMenu(harness, editor, RELATIONSHIP_FIELD);

    await harness.user.click(
      menu.getByRole('menuitemradio', { name: 'Text Area' }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('menu', { name: 'Input control' })).toBeNull(),
    );
    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
      'Input control: Text Area',
    );
    expect(await harness.submit()).not.toBeNull();
    expect(componentOf(harness.hostCodebook(), RELATIONSHIP)).toBe('TextArea');
  });

  it('stays open on a refused write, with the reason and the control in use still checked', async () => {
    const { harness, editor } = await openForm();
    const menu = await openControlMenu(harness, editor, RELATIONSHIP_FIELD);
    refuseControl.message = 'Robin is currently editing this attribute.';

    await harness.user.click(
      menu.getByRole('menuitemradio', { name: 'Text Area' }),
    );

    expect(await menu.findByRole('alert')).toHaveTextContent(
      'Robin is currently editing this attribute.',
    );
    expect(
      menu.getByRole('menuitemradio', { name: 'Text Input' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(componentOf(harness.editorCodebook(), RELATIONSHIP)).not.toBe(
      'TextArea',
    );
  });

  it('offers the one control of a type that has only one, checked', async () => {
    const { harness, editor } = await openForm();

    const menu = await openControlMenu(harness, editor, AGE_FIELD);

    expect(itemNames(menu)).toEqual(['Number Input']);
    expect(menu.getByRole('group', { name: 'Number' })).toBeInTheDocument();
    expect(
      menu.getByRole('menuitemradio', { name: 'Number Input' }),
    ).toHaveAttribute('aria-checked', 'true');
  });

  it('is reached with Tab after the field’s settings and Delete buttons, and chosen with the keyboard', async () => {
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
    expect(trigger).toHaveAccessibleName('Input control: Text Input');

    await harness.user.keyboard('{Enter}');
    const menu = await controlMenu();
    await waitFor(() =>
      expect(
        menu.getByRole('menuitemradio', { name: 'Text Input' }),
      ).toHaveFocus(),
    );
    await harness.user.keyboard('{ArrowDown}');
    expect(
      menu.getByRole('menuitemradio', { name: 'Text Area' }),
    ).toHaveFocus();
    await harness.user.keyboard('{Enter}');

    await waitFor(() =>
      expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
        'Input control: Text Area',
      ),
    );
    await waitFor(() =>
      expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveFocus(),
    );

    // Opened again, the list starts on the control in use, so Enter keeps it.
    await harness.user.keyboard('{Enter}');
    const reopened = await controlMenu();
    await waitFor(() =>
      expect(
        reopened.getByRole('menuitemradio', { name: 'Text Area' }),
      ).toHaveFocus(),
    );
    await harness.user.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.queryByRole('menu', { name: 'Input control' })).toBeNull(),
    );
    expect(controlTriggerOf(editor, RELATIONSHIP_FIELD)).toHaveAccessibleName(
      'Input control: Text Area',
    );
  });

  it('closes on Escape, giving focus back to the control', async () => {
    const { harness, editor } = await openForm();
    await openControlMenu(harness, editor, AGE_FIELD);

    await harness.user.keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.queryByRole('menu', { name: 'Input control' })).toBeNull(),
    );
    await waitFor(() =>
      expect(controlTriggerOf(editor, AGE_FIELD)).toHaveFocus(),
    );
  });

  it('is not a stop for Tab while the field’s tab is hidden', async () => {
    const { editor } = await openForm();

    expect(controlTriggerOf(editor, AGE_FIELD)).toHaveAttribute(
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
      { id: LAYOUT_FIELD, variable: LAYOUT, prompt: { 'en-US': 'Where?' } },
    ]);
    expect(
      blockFor(editor, LAYOUT_FIELD).querySelector(
        '[data-field-control-trigger]',
      ),
    ).toBeNull();
    // The test's field has one, so the block above is drawn as a field.
    expect(controlTriggerOf(editor, AGE_FIELD)).toBeInTheDocument();
  });

  it('is named in English for a screen reader, whatever the interface language', async () => {
    const harness = renderStageEditor({
      stage: {
        ...FIXTURE,
        fields: {
          ...FIXTURE.fields,
          form: {
            content: { 'en-US': fieldBlockMarkdown(RELATIONSHIP_FIELD) },
            fields: [
              {
                id: RELATIONSHIP_FIELD,
                variable: RELATIONSHIP,
                prompt: { 'en-US': 'How do you know them?' },
              },
            ],
          },
        },
      },
      sections: <FormDocumentSection subject="node" />,
      locale: 'es',
    });
    await harness.opened();
    giveAgeAControl(harness);
    const trigger = await waitFor(() => {
      const found = document.querySelector<HTMLElement>(
        `[data-field-id="${RELATIONSHIP_FIELD}"] [data-field-control-trigger]`,
      );
      if (found === null) throw new Error('The field has no control yet.');
      return found;
    });

    expect(trigger).toHaveAccessibleName('Input control: Text Input');
    await harness.user.click(trigger);
    const menu = await controlMenu();
    expect(itemNames(menu)).toEqual(['Entrada de texto', 'Área de texto']);
  });

  it('cannot be chosen in a read-only editor', async () => {
    const { editor } = await openForm([], { readOnly: true });
    expect(
      blockFor(editor, AGE_FIELD).querySelector('[data-field-control-trigger]'),
    ).toBeNull();
  });
});

describe('the input control of a field without an attribute', () => {
  it('can be chosen from every control, by type, and is kept on the field as one undoable edit', async () => {
    const { harness, editor } = await openForm([
      { id: NEW_FIELD, variable: '', prompt: { 'en-US': 'Where?' } },
    ]);
    const trigger = controlTriggerOf(editor, NEW_FIELD);
    expect(trigger).toHaveAccessibleName('Choose an input control');
    expect(trigger).toHaveTextContent('Choose an input control');

    const menu = await openControlMenu(harness, editor, NEW_FIELD);
    expect(menu.getAllByRole('menuitemradio')).toHaveLength(12);
    for (const type of [
      'Text',
      'Number',
      'Boolean',
      'Ordinal',
      'Categorical',
      'Scalar',
      'Date',
    ]) {
      expect(menu.getByRole('group', { name: type })).toBeInTheDocument();
    }
    expect(
      menu
        .getAllByRole('menuitemradio')
        .filter((item) => item.getAttribute('aria-checked') === 'true'),
    ).toEqual([]);

    await harness.user.click(
      menu.getByRole('menuitemradio', { name: 'Number Input' }),
    );

    await waitFor(() =>
      expect(controlTriggerOf(editor, NEW_FIELD)).toHaveAccessibleName(
        'Input control: Number Input',
      ),
    );
    expect(controlTriggerOf(editor, NEW_FIELD)).toHaveTextContent(
      'Number Input',
    );

    await caretInQuestion(harness, editor, NEW_FIELD);
    await harness.user.keyboard(withMod('z'));
    await waitFor(() =>
      expect(controlTriggerOf(editor, NEW_FIELD)).toHaveAccessibleName(
        'Choose an input control',
      ),
    );
  });

  it('is never saved: the field is refused for want of an attribute', async () => {
    const { harness } = await openForm([
      {
        id: NEW_FIELD,
        variable: '',
        component: 'Number',
        prompt: { 'en-US': 'Where?' },
      },
    ]);

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('Choose an attribute for this field.'),
    ).toBeInTheDocument();
  });
});
