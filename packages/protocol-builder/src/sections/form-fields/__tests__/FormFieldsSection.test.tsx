import {
  type BoundFunctions,
  type queries,
  act,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { Effect } from 'effect';
import { useEffect, useMemo } from 'react';
import { describe, expect, it, vi } from 'vitest';

import Field from '@codaco/fresco-ui/form/Field/Field';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { isVariableId } from '@codaco/protocol-validation';

import {
  buildVariableRoleMap,
  hasUnvalidatedUse,
  variableRoleConflicts,
} from '../../../codebook/variableRoles.ts';
import { draftAdditionalAttributeVariableIds } from '../../../codebook/variableValidation.ts';
import { useStageValue } from '../../../form/stageFormHooks.ts';
import { protocolContextFromSections } from '../../../protocol-context.ts';
import {
  attributeField,
  chooseAttributeById,
  inventAttribute,
  offeredAttributes,
  unavailableReason,
  openAttributePicker,
} from '../../../testing/attributePicker.ts';
import { fixtureMessage } from '../../../testing/i18n.ts';
import { MINTED_ID } from '../../../testing/mintedId.ts';
import {
  loadFixtureStage,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../testing/renderStageEditor.tsx';
import { testId, testVariableId } from '../../../testing/testId.ts';
import { exactlyText } from '../../../testing/text.ts';
import type { SectionCapability } from '../../BuilderSection.tsx';
import FormFieldsSection from '../FormFieldsSection.tsx';

const NOTES = testVariableId('notes');
const NICKNAME = testVariableId('nickname');
const PERSON = fixtureTypeId('node', 'person');
const SEAT = testVariableId('seat');
const RELATIONSHIP_TO_EGO = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'relationship_to_ego',
);
const COMPOSER_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'composerName',
);
const FLAGGED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'flagged',
);
const HIGHLIGHTED = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'highlighted',
);
const AGE = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'age');
const FM_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'fm_name',
);
const EDGE_NOTES = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'edgeNotes',
);
const EGO_NAME = fixtureVariableId('ego', 'ego_name');
const NAME = fixtureVariableId({ entity: 'node', typeName: 'person' }, 'name');
const LOCATION = fixtureVariableId(
  { entity: 'node', typeName: 'person' },
  'location',
);

/** The ids of the objects an array in a fixture stage holds, in order. */
const idsIn = (rows: unknown): string[] =>
  Array.isArray(rows)
    ? rows.flatMap((row: unknown) => {
        const id: unknown =
          typeof row === 'object' && row !== null
            ? Reflect.get(row, 'id')
            : undefined;
        return typeof id === 'string' ? [id] : [];
      })
    : [];

const fixtureFormFieldIds = (handle: 'alter-form-1'): string[] => {
  const { form } = loadFixtureStage(handle).fields;
  return idsIn(
    typeof form === 'object' && form !== null
      ? Reflect.get(form, 'fields')
      : undefined,
  );
};

const ALTER_FORM_FIELD_IDS = fixtureFormFieldIds('alter-form-1');
/**
 * The question and hint are rich-text editors, and their editing surface
 * cannot be driven in jsdom: ProseMirror places the caret through
 * `elementFromPoint` and `getClientRects`, neither of which jsdom implements,
 * so typing throws rather than producing text. A plain input carrying the same
 * value keeps these tests about what they are for — the list, the attribute
 * binding, and what reaches the stage — and the editor has its own test.
 */
vi.mock('../../fields/RichTextField.tsx', () => ({
  default: ({
    id,
    name,
    value,
    onChange,
  }: Readonly<{
    id?: string;
    name?: string;
    value?: unknown;
    onChange?: (next: string) => void;
  }>) => (
    <input
      id={id}
      name={name}
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
}));

/** Copy in the fixture protocol's only language, as schema 9 holds it. */
const en = (text: string) => ({ 'en-US': text });

/**
 * A row's open editor: the queries scoped to it, and the element itself.
 *
 * The element is carried because the row editor is a `dialog` and the
 * attribute picker opens a SECOND one on top of it — Base UI leaves the row's
 * own popup in the accessibility tree underneath, so "the dialog on screen"
 * names two things from the moment the window opens. A test that reaches back
 * into the row names the element it captured instead, and the window is
 * reached through the shared picker helpers, which find it by the mark the
 * spotlight puts on its own popup.
 */
type RowDialog = BoundFunctions<typeof queries> & { element: HTMLElement };

const rowDialog = (element: HTMLElement): RowDialog =>
  Object.assign(within(element), { element });

/** Opens a row's editor. Several rows carry the same affordance, so which. */
const openField = async (
  harness: ReturnType<typeof renderStageEditor>,
  name: string,
  index = 0,
) => {
  const trigger = screen.getAllByRole('button', { name })[index];
  if (trigger === undefined) throw new Error(`There is no "${name}" ${index}.`);
  await harness.user.click(trigger);
  return rowDialog(await screen.findByRole('dialog'));
};

/**
 * The row's Attribute picker, as the field the shared helpers work from.
 *
 * The control is a button that opens a window of attributes, not a select, so
 * what a test holds is the FIELD around it — scoped to this row's dialog,
 * because more than one of them can be on screen.
 */
const attributePicker = (dialog: RowDialog): HTMLElement =>
  attributeField('Attribute', dialog.element);

/** The name the picker shows for whatever the row currently collects. */
const collectedAttributeName = (dialog: RowDialog, name: string) =>
  within(attributePicker(dialog)).getByText(name);

/**
 * The notice under the input control, which is the only place an invention's
 * kind of answer is stated. It bolds the kind inside itself, so the sentence
 * lives in no single text node — hence `exactlyText`.
 */
const saysTheTypeWillBe = (variableType: string) =>
  exactlyText(
    `The selected input control will cause this attribute to be defined as type ${variableType}. Once set, this cannot be changed (although you may change the input control within this type).`,
  );

/**
 * Starts this row off inventing an attribute of this name, the way a
 * researcher does: searches the window for it, finds that it does not exist,
 * and takes the create row.
 *
 * Waits for the picker to be showing the name, which is what the window
 * closing leaves behind — and, because the window covers the dialog while it
 * is open, what makes the controls underneath reachable again.
 */
const inventThroughThePicker = async (
  harness: ReturnType<typeof renderStageEditor>,
  dialog: RowDialog,
  attributeName: string,
) => {
  await inventAttribute(harness.user, attributePicker(dialog), attributeName);
  await within(attributePicker(dialog)).findByText(attributeName);
};

/**
 * Fills in a field that collects an attribute nobody has declared yet, and
 * submits the row. The dialog is answered with, because whether it closes is
 * the whole question when the codebook write it depends on can be refused.
 */
const addInventedAttribute = async (
  harness: ReturnType<typeof renderStageEditor>,
  attributeName: string,
) => {
  const dialog = await openField(harness, 'Create new form field');
  await inventThroughThePicker(harness, dialog, attributeName);
  await harness.user.selectOptions(
    await dialog.findByRole('combobox', { name: 'Input control' }),
    'Text',
  );
  await harness.user.type(
    dialog.getByRole('textbox', { name: 'Question text' }),
    'What do people call them?',
  );
  await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
  return dialog;
};

const addInventedNickname = (harness: ReturnType<typeof renderStageEditor>) =>
  addInventedAttribute(harness, 'nickname');

/** The same invention, where the codebook write is expected to be accepted. */
const inventNickname = async (
  harness: ReturnType<typeof renderStageEditor>,
) => {
  await addInventedNickname(harness);
  await waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0));
};

/** The attribute the invention above should have written, and its record id. */
const inventedNickname = (harness: ReturnType<typeof renderStageEditor>) =>
  savedAttribute(harness, 'nickname');

const fieldsOf = (
  request: Awaited<ReturnType<ReturnType<typeof renderStageEditor>['submit']>>,
): Record<string, unknown>[] => {
  const form = request?.stageDocument.form;
  const fields =
    typeof form === 'object' && form !== null
      ? Reflect.get(form, 'fields')
      : [];
  return Array.isArray(fields) ? (fields as Record<string, unknown>[]) : [];
};

/**
 * A saved form collecting an attribute that is answered on a map rather than
 * in a form. Nothing in the editor can author this — the picker filters those
 * attributes out — so it stands for the protocol that arrives already holding
 * one.
 */
const COLLECTS_A_POSITION = {
  id: testId('collects-a-position'),
  type: 'AlterForm',
  fields: {
    ...loadFixtureStage('alter-form-1').fields,
    label: en('Where everyone sits'),
    form: {
      fields: [
        {
          id: testId('field-1'),
          variable: LOCATION,
          prompt: en('Where do they sit?'),
        },
      ],
    },
  },
} as const;

/** Written out, so a catalog that lost the sentence cannot pass. */
const NOT_A_FIELD =
  'This form holds an entry that is not a field, so its fields cannot be shown or changed here. That entry has to be taken out of the protocol before this stage can be saved.';

const NO_WAY_TO_ANSWER =
  'This field’s attribute gives the participant no way to answer. Choose a different attribute, or remove this field.';

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/**
 * The person type as the EDITOR shows it right now: the protocol's, with the
 * stage's own unsaved codebook changes laid over it. Everything a researcher
 * changes inside a stage editor is part of that stage's draft, so this is where
 * an edit is seen before the stage is saved.
 */
const personDocument = (harness: ReturnType<typeof renderStageEditor>) =>
  asRecord(harness.editorCodebook().node?.[PERSON]);

const personVariables = (harness: ReturnType<typeof renderStageEditor>) =>
  asRecord(personDocument(harness).variables);

/**
 * The person type's attributes as the PROTOCOL holds them: what a stage save
 * has written, and what a collaborator's change is made from.
 */
const protocolPersonVariables = (
  harness: ReturnType<typeof renderStageEditor>,
) => asRecord(asRecord(harness.hostCodebook().node?.[PERSON]).variables);

/** The attribute the protocol holds under this researcher-facing name. */
const savedAttribute = (
  harness: ReturnType<typeof renderStageEditor>,
  name: string,
) =>
  Object.entries(personVariables(harness)).find(
    ([, variable]) => asRecord(variable).name === name,
  );

describe('the fields a form collects', () => {
  it('shows what an alter form collects, and saves it unchanged', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    expect(
      await screen.findByText("What is this person's relationship to you?", {
        exact: false,
      }),
    ).toBeInTheDocument();
    // The stage's name and the type it collects about belong to sections
    // this mount does not include.
    await harness.roundTrip({
      unowned: ['subject'],
    });
  });

  it('records the question the researcher rewrote', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    const question = dialog.getByRole('textbox', { name: 'Question text' });
    await harness.user.clear(question);
    await harness.user.type(question, 'How do you know this person?');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const fields = fieldsOf(await harness.submit());
    expect(fields[0]).toEqual({
      id: ALTER_FORM_FIELD_IDS[0],
      variable: RELATIONSHIP_TO_EGO,
      prompt: en('How do you know this person?'),
    });
    // The field the researcher did not touch is still exactly as it was.
    expect(fields[1]).toEqual({
      id: ALTER_FORM_FIELD_IDS[1],
      variable: FLAGGED,
      prompt: en('Does this person have this attribute?'),
    });
  });

  it('binds a new field to the attribute the researcher chose', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(harness.user, attributePicker(dialog), AGE);
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'How old are they?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    // The id is the row's own identity, minted on add so a reorder or a
    // removal is committed as the operation it was.
    expect(fieldsOf(await harness.submit()).at(-1)).toEqual({
      id: expect.any(String) as unknown as string,
      variable: AGE,
      prompt: en('How old are they?'),
    });
  });

  it('refuses to save a stage holding a field whose question is only spaces', async () => {
    const harness = renderStageEditor({
      stage: {
        id: fixtureStageId('alter-form-1'),
        type: 'AlterForm',
        fields: {
          ...loadFixtureStage('alter-form-1').fields,
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: RELATIONSHIP_TO_EGO,
                prompt: { en: '   ' },
              },
            ],
          },
        },
      },
      sections: <FormFieldsSection subject="node" />,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'Every field needs both an attribute and a question. Open the incomplete field and finish it.',
      ),
    ).toBeInTheDocument();
  });

  describe('a question of nothing but spaces', () => {
    const REFUSAL = 'Write the question this field asks.';

    it('is refused when a new field is added, and the dialog stays open', async () => {
      const harness = renderStageEditor({
        stageId: fixtureStageId('alter-form-1'),
        sections: <FormFieldsSection subject="node" />,
      });

      const dialog = await openField(harness, 'Create new form field');
      await chooseAttributeById(harness.user, attributePicker(dialog), AGE);
      await harness.user.type(
        dialog.getByRole('textbox', { name: 'Question text' }),
        '   ',
      );
      await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

      expect(await dialog.findByText(REFUSAL)).toBeVisible();
      expect(screen.getAllByRole('dialog')).toHaveLength(1);

      await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
      await harness.user.click(
        await screen.findByRole('button', { name: 'Discard changes' }),
      );
      await waitFor(() =>
        expect(screen.queryAllByRole('dialog')).toHaveLength(0),
      );
      expect(fieldsOf(await harness.submit())).toHaveLength(2);
    });

    it('is refused when a field is rewritten, and the field keeps its question', async () => {
      const harness = renderStageEditor({
        stageId: fixtureStageId('alter-form-1'),
        sections: <FormFieldsSection subject="node" />,
      });

      const asSeeded = fieldsOf(await harness.submit())[0];
      const dialog = await openField(harness, 'Edit field');
      const question = dialog.getByRole('textbox', { name: 'Question text' });
      await harness.user.clear(question);
      await harness.user.type(question, '   ');
      await harness.user.click(dialog.getByRole('button', { name: 'Save' }));

      expect(await dialog.findByText(REFUSAL)).toBeVisible();
      expect(screen.getAllByRole('dialog')).toHaveLength(1);

      await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
      await harness.user.click(
        await screen.findByRole('button', { name: 'Discard changes' }),
      );
      await waitFor(() =>
        expect(screen.queryAllByRole('dialog')).toHaveLength(0),
      );
      expect(fieldsOf(await harness.submit())[0]).toEqual(asSeeded);
    });
  });

  /**
   * A form is a VALIDATED writer: the participant's answer is checked against
   * the attribute's own rules. `highlighted` is written unvalidated elsewhere
   * in this protocol — a prompt stamps it — so collecting it here too would mix
   * checked and unchecked answers under one name in the export. `flagged` is
   * this form's own second field, and one form may not collect an attribute
   * twice.
   */
  it('does not offer an attribute this form or another stage already writes', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    const offered = await offeredAttributes(
      harness.user,
      attributePicker(dialog),
    );

    expect(offered).toContain(AGE);
    expect(offered).not.toContain(HIGHLIGHTED);
    expect(offered).not.toContain(FLAGGED);
    expect(
      await unavailableReason(
        harness.user,
        attributePicker(dialog),
        HIGHLIGHTED,
      ),
    ).toBe(
      'The “Sociogram” stage sets this attribute without validation, so it cannot also be collected here.',
    );
    expect(
      await unavailableReason(harness.user, attributePicker(dialog), FLAGGED),
    ).toBe('Another field on this stage already uses this attribute.');
  });

  /**
   * The picker hides a sibling's attribute, so this is the backstop for a
   * protocol that arrives already repeating one — an import, or a draft that
   * was legal when it was authored. Every field renders under its attribute's
   * name, so the second registration silently replaces the first: two
   * questions, one answer, and no sign of which was kept.
   */
  it('refuses to save a form that collects one attribute twice', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('repeats-an-attribute'),
        type: 'AlterForm',
        fields: {
          label: en('Alter form'),
          subject: { entity: 'node', types: [PERSON] },
          form: {
            fields: [
              {
                id: testId('field-1'),
                variable: RELATIONSHIP_TO_EGO,
                prompt: en('How do you know them?'),
              },
              {
                id: testId('field-2'),
                variable: RELATIONSHIP_TO_EGO,
                prompt: en('And how else?'),
              },
            ],
          },
        },
      },
      sections: <FormFieldsSection subject="node" />,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText(
        'Two fields collect the same attribute. Each attribute may be collected once per form.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * A form with no fields collects nothing, and the schema says so too — as
   * "Too small: expected array to have >=1 items" against a path, long after
   * the researcher has moved on.
   */
  it('refuses to save a form with no fields left', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('ego-form-1'),
      sections: <FormFieldsSection subject="ego" />,
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Delete field' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete field' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Edit field' }),
      ).not.toBeInTheDocument(),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText('You must create at least one item.'),
    ).toBeInTheDocument();
  });

  it("collects the participant's own attributes on an ego form, with no title to author", async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('ego-form-1'),
      sections: <FormFieldsSection subject="ego" />,
    });

    const dialog = await openField(harness, 'Edit field');
    expect(
      await offeredAttributes(harness.user, attributePicker(dialog)),
    ).toContain(EGO_NAME);
    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(
      screen.queryByRole('textbox', { name: 'Form title' }),
    ).not.toBeInTheDocument();
    // An ego form has no subject to own; its name and its introduction panel
    // belong to sections this mount does not include.
    await harness.roundTrip({ unowned: ['introductionPanel'] });
  });

  it('offers to invent the first attribute the participant has', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('ego-form-1'),
      sections: <FormFieldsSection subject="ego" />,
    });
    await harness.opened();
    act(() => {
      harness.receiveCodebookUpdate({ ego: null });
    });

    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'contact_setting');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'CheckboxGroup',
    );

    const values = within(
      await dialog.findByRole('region', { name: 'Choice values' }),
    );
    expect(
      values.getByRole('button', { name: 'Create new option' }),
    ).toBeInTheDocument();
  });

  it("collects a relationship's attributes on an alter edge form", async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-edge-form-1'),
      sections: <FormFieldsSection subject="edge" />,
    });

    const dialog = await openField(harness, 'Edit field');
    // The relationship's own attributes, and none of a person's: which
    // codebook a form reads is the whole of what `subject` decides.
    const offered = await offeredAttributes(
      harness.user,
      attributePicker(dialog),
    );
    expect(offered).toContain(EDGE_NOTES);
    expect(offered).not.toContain(NAME);
    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    // The stage's name and the relationship it collects about belong to
    // sections this mount does not include.
    await harness.roundTrip({
      unowned: ['subject'],
    });
  });

  it("authors the heading shown above a name generator's form, and needs one", async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('name-generator-1'),
      sections: <FormFieldsSection subject="node" hasTitle />,
    });

    // A rich-text editor rather than an input: it shows its text.
    const title = await screen.findByRole('textbox', { name: 'Form title' });
    expect(title.textContent).toBe('Add a person');

    await harness.user.clear(title);
    expect(await harness.submit()).toBeNull();

    await harness.user.type(title, 'Add someone you know');
    const request = await harness.submit();
    expect(request?.stageDocument.form).toMatchObject({
      title: en('Add someone you know'),
    });
  });

  /**
   * Reordering is committed as the move it actually was, so both rows survive
   * it whole — a list rewritten wholesale would lose whichever key the section
   * happened not to render.
   */
  it('keeps both fields whole when they are reordered', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const handle = await screen.findByRole('button', {
      name: 'Reorder field 1 of 2',
    });
    handle.focus();
    await harness.user.keyboard('{ArrowDown}');

    const fields = fieldsOf(await harness.submit());
    expect(fields.map((field) => field.variable)).toEqual([
      FLAGGED,
      RELATIONSHIP_TO_EGO,
    ]);
    expect(fields[1]).toEqual({
      id: ALTER_FORM_FIELD_IDS[0],
      variable: RELATIONSHIP_TO_EGO,
      prompt: en("What is this person's relationship to you?"),
    });
  });

  /**
   * A codebook change made in another session reaches this editor's picker
   * over the revision channel, and the stage's own save leaves it alone: the
   * two are separate sections, and a stage editor writes only its own.
   */
  it('offers an attribute another session added, and does not save over it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          name: 'person',
          color: 'node-color-seq-1',
          icon: 'add-a-person',
          shape: { default: 'circle' },
          variables: {
            [RELATIONSHIP_TO_EGO]: {
              name: 'relationship_to_ego',
              type: 'text',
              component: 'Text',
            },
            [FLAGGED]: {
              name: 'flagged',
              type: 'boolean',
              component: 'Boolean',
            },
            [NICKNAME]: {
              name: 'nickname',
              type: 'text',
              component: 'Text',
            },
          },
        },
      },
    });

    const dialog = await openField(harness, 'Create new form field');
    expect(
      await offeredAttributes(harness.user, attributePicker(dialog)),
    ).toContain(NICKNAME);

    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(await harness.submit()).not.toBeNull();
    expect(asRecord(personVariables(harness)[NICKNAME])).toEqual({
      name: 'nickname',
      type: 'text',
      component: 'Text',
    });
  });

  /**
   * An attribute nobody has declared yet needs two writes — one to the
   * codebook, one to the stage — and the codebook half goes first, because it
   * is the one that can be refused. Both must land, or a field would reference
   * an attribute that was never written.
   */
  it('creates the attribute a field invents, and binds the field to it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    await inventNickname(harness);

    const created = inventedNickname(harness);
    expect(created?.[1]).toMatchObject({ name: 'nickname', type: 'text' });
    // The stage's draft holds it; the protocol does not until the stage is
    // saved.
    expect(
      protocolPersonVariables(harness)[created?.[0] ?? ''],
    ).toBeUndefined();

    expect(fieldsOf(await harness.submit()).at(-1)).toEqual({
      id: expect.any(String) as unknown as string,
      variable: created?.[0],
      prompt: en('What do people call them?'),
    });
    // Saved in the same revision as the field that names it.
    expect(protocolPersonVariables(harness)[created?.[0] ?? '']).toMatchObject({
      name: 'nickname',
      type: 'text',
    });
  });

  /**
   * Cancelling the stage drops the attribute the stage was holding: the
   * protocol never hears of it.
   */
  it('discards the attribute a field invents when the stage is cancelled', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    await inventNickname(harness);
    expect(inventedNickname(harness)).toBeDefined();

    await harness.cancel();
    expect(
      Object.values(protocolPersonVariables(harness)).some(
        (variable) => asRecord(variable).name === 'nickname',
      ),
    ).toBe(false);
  });

  /**
   * The same invention, from a stage the researcher is still CREATING.
   *
   * The codebook change is part of the stage's draft and knows nothing about
   * whether the interview holds the stage yet — so it is made whether or not
   * it does, and the create that finally writes the stage writes it in the
   * same revision as the row that names it.
   */
  it('creates the attribute a field invents while the stage itself is being created', async () => {
    const harness = renderStageEditor({
      create: {
        type: 'AlterForm',
        position: 0,
        // Everything a saved alter form needs except the fields themselves,
        // because this journey ends in a save. `AlterForm`'s own template has
        // no authored defaults, so a stage built from it alone is one no
        // researcher could finish yet.
        fields: {
          ...loadFixtureStage('alter-form-1').fields,
          label: en('New alter form'),
          form: { fields: [] },
        },
      },
      sections: <FormFieldsSection subject="node" />,
    });

    await inventNickname(harness);

    const created = inventedNickname(harness);
    expect(created?.[1]).toMatchObject({ name: 'nickname', type: 'text' });
    expect(fieldsOf(await harness.submit()).at(-1)).toEqual({
      id: expect.any(String) as unknown as string,
      variable: created?.[0],
      prompt: en('What do people call them?'),
    });
    expect(protocolPersonVariables(harness)[created?.[0] ?? '']).toMatchObject({
      name: 'nickname',
      type: 'text',
    });
  });

  /**
   * A field bound to an attribute no form control can collect — `location`
   * is answered on a map rather than in a form. The picker never offers
   * one, so this is the protocol that arrives already holding one: an import,
   * a hand-edited file, an attribute a collaborator retyped.
   *
   * The input-control field is not on screen, because there is nothing for it
   * to offer. Before this, the save was refused against that absent field and
   * the researcher was left with a dialog that would not close, nothing said,
   * and `focusFirstError(): no element found in DOM for
   * [data-field-name="_component"]` in the console.
   */
  it('says why a field bound to an uncollectable attribute cannot be saved', async () => {
    const harness = renderStageEditor({
      stage: COLLECTS_A_POSITION,
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');

    // Said as the dialog opens, rather than after a save that was never going
    // to work, and the save control says it is unavailable and why.
    expect(await dialog.findByText(NO_WAY_TO_ANSWER)).toBeInTheDocument();
    const save = dialog.getByRole('button', { name: 'Save' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription(
      /This field\u2019s attribute gives the participant no way to answer\./,
    );

    // Pressed anyway — `aria-disabled` announces that a dialog cannot be
    // submitted, it does not prevent it — and the draft is still on screen
    // with the reason above it rather than committed.
    await harness.user.click(save);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(dialog.getByText(NO_WAY_TO_ANSWER)).toBeInTheDocument();
  });

  /**
   * The way out the sentence names, taken. The refusal is held for exactly as
   * long as the attribute it is about is the one bound, so binding the field
   * to something a participant can answer gives the save back.
   */
  it('gives the save back when the field is bound to something collectable', async () => {
    const harness = renderStageEditor({
      stage: COLLECTS_A_POSITION,
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    expect(await dialog.findByText(NO_WAY_TO_ANSWER)).toBeInTheDocument();

    // Already collected with a text box, so the codebook has nothing to write:
    // this is about the dialog letting go, not about a control being recorded.
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      RELATIONSHIP_TO_EGO,
    );

    expect(dialog.queryByText(NO_WAY_TO_ANSWER)).toBeNull();
    const save = dialog.getByRole('button', { name: 'Save' });
    expect(save).not.toHaveAttribute('aria-disabled');

    await harness.user.click(save);
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(fieldsOf(await harness.submit())).toEqual([
      {
        id: testId('field-1'),
        variable: RELATIONSHIP_TO_EGO,
        prompt: en('Where do they sit?'),
      },
    ]);
  });
});

/**
 * What a spectator can do to the list: look at it. Every affordance that would
 * write is unavailable, and pressing one does nothing.
 */
describe('a spectator and the fields a form collects', () => {
  it('offers no way to add, edit or remove a field', async () => {
    renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      readOnly: true,
      sections: <FormFieldsSection subject="node" />,
    });

    const add = await screen.findByRole('button', {
      name: 'Create new form field',
    });
    const edit = screen.getAllByRole('button', { name: 'Edit field' })[0]!;
    const remove = screen.getAllByRole('button', { name: 'Delete field' })[0];

    expect({
      add: add.hasAttribute('disabled') || add.ariaDisabled === 'true',
      edit: edit.hasAttribute('disabled') || edit.ariaDisabled === 'true',
      remove:
        remove === undefined ||
        remove.hasAttribute('disabled') ||
        remove.ariaDisabled === 'true',
    }).toEqual({ add: true, edit: true, remove: true });
  });

  /**
   * The other half of the rule above: the affordance is not merely styled as
   * unavailable, it does nothing.
   */
  it('does not open a row dialog when a spectator clicks Edit', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      readOnly: true,
      sections: <FormFieldsSection subject="node" />,
    });

    // Awaited, because nothing tells the editor the stage is somebody else's
    // until the host answers its acquire.
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Edit field' })[0],
      ).toBeDisabled(),
    );
    await harness.user.click(
      screen.getAllByRole('button', { name: 'Edit field' })[0]!,
    );

    expect(screen.queryAllByRole('dialog')).toHaveLength(0);
  });
});

/**
 * What a refusal READS like on the control the researcher was using.
 *
 * What a host answers a refused write with is written for whoever reads a log
 * — the protocol schema's words about a path — and it names neither what the
 * researcher did nor what they can do next. So the words on the field are the
 * authored ones, exactly as they are in the codebook's own editors.
 */
describe('a codebook change a field needs, refused', () => {
  /**
   * Nothing is locked while the stage is edited: the codebook changes a field
   * makes are the stage's own draft. A colleague holding the type is met when
   * the stage is SAVED, which is refused naming them — and the draft, the
   * attribute included, is kept so the save can be asked for again.
   */
  it('refuses the stage save naming the colleague who is holding the type, and keeps the draft', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      heldSections: [
        {
          sectionId: sectionId({ kind: 'codebookNode', typeId: PERSON }),
          displayName: 'Priya Raman',
        },
      ],
      sections: <FormFieldsSection subject="node" />,
    });

    await inventNickname(harness);
    // The attribute is created in the draft at once, the colleague
    // notwithstanding: there is nothing to refuse until the stage is saved.
    expect(inventedNickname(harness)).toBeDefined();

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'Priya Raman is currently editing a section needed for this change.',
      ),
    ).toBeInTheDocument();
    // Kept, and still the stage's alone: the protocol holds nothing of it.
    expect(inventedNickname(harness)).toBeDefined();
    expect(
      Object.values(
        asRecord(asRecord(harness.hostCodebook().node?.[PERSON]).variables),
      ).some((variable) => asRecord(variable).name === 'nickname'),
    ).toBe(false);
  });

  /**
   * A name the codebook could not store, refused where it was typed.
   *
   * The codebook's own refusal for this is `InvalidCodebookDraftError`, whose
   * message is the module-internal "the variable draft is invalid" and whose
   * issues are the schema's own, written for whoever reads a log — so the row
   * used to spend a round trip to the host to say something neither it nor the
   * researcher could use. The create row asks the schema's name rule itself,
   * before anything is asked of the codebook, and says what is wrong with the
   * name while the researcher is still looking at it.
   */
  it('refuses a name that would write an export column another attribute writes before asking for it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    const pickerWindow = await openAttributePicker(
      harness.user,
      attributePicker(dialog),
    );
    await harness.user.type(
      within(pickerWindow).getByRole('combobox', {
        name: 'Find or create an attribute',
      }),
      'contactType_call',
    );

    // `contactType` is a categorical attribute with an option `call`, which
    // the export writes to a column of exactly this name.
    const refused = within(pickerWindow).getByRole('option', {
      name: 'An attribute cannot be named “contactType_call”',
    });
    expect(refused).toHaveAttribute('aria-disabled', 'true');
    expect(refused).toHaveAccessibleDescription(
      'The export already has a column called “contactType_call” for option “call” of the attribute “contactType”. Choose a different name.',
    );

    await harness.user.click(refused);

    // The window stays open on the name, the row is not inventing anything,
    // and nothing was asked of the codebook — so nothing was answered in the
    // schema's own words either.
    expect(
      within(pickerWindow).getByRole('combobox', {
        name: 'Find or create an attribute',
      }),
    ).toHaveValue('contactType_call');
    expect(
      Object.values(personVariables(harness)).some(
        (variable) =>
          Reflect.get(asRecord(variable), 'name') === 'contactType_call',
      ),
    ).toBe(false);
    expect(screen.queryByText('the variable draft is invalid')).toBeNull();
  });

  it.each([
    ['seating', 'the codebook already has a layout called that'],
    [
      'seating_x',
      'The export already has a column called “seating_x” for the positions in the layout “seating”. Choose a different name.',
    ],
  ])(
    'refuses a new node attribute named %s beside the layout “seating”',
    async (name, reason) => {
      const harness = renderStageEditor({
        stageId: fixtureStageId('alter-form-1'),
        sections: <FormFieldsSection subject="node" />,
      });
      harness.receiveCodebookUpdate({
        layouts: { [testVariableId('seating layout')]: { name: 'seating' } },
      });

      const dialog = await openField(harness, 'Create new form field');
      const pickerWindow = await openAttributePicker(
        harness.user,
        attributePicker(dialog),
      );
      await harness.user.type(
        within(pickerWindow).getByRole('combobox', {
          name: 'Find or create an attribute',
        }),
        name,
      );

      const refused = within(pickerWindow).getByRole('option', {
        name: `An attribute cannot be named “${name}”`,
      });
      expect(refused).toHaveAttribute('aria-disabled', 'true');
      expect(refused).toHaveAccessibleDescription(reason);
    },
  );

  it('refuses an option value whose column is a position column of a layout', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    harness.receiveCodebookUpdate({
      layouts: { [testVariableId('seat_ing layout')]: { name: 'seat_ing' } },
    });

    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'seat');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'CheckboxGroup',
    );
    await addInlineValue(harness, 'Ing', 'ing_x');
    await addInlineValue(harness, 'Row', 'row');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you sit?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    // Said on the answers, by the inline rule: a create the codebook refuses
    // is filed on the attribute picker instead.
    const refusal =
      'Option “ing_x” of “seat” would be exported to a column called “seat_ing_x”, but the export already has a column called “seat_ing_x” for the positions in the layout “seat_ing”. Change the option value or the attribute name.';
    expect(
      await within(attributeField('Choice values', dialog.element)).findByText(
        refusal,
      ),
    ).toBeInTheDocument();
    expect(
      within(attributePicker(dialog)).queryByText(refusal),
    ).not.toBeInTheDocument();
    expect(savedAttribute(harness, 'seat')).toBeUndefined();
  });

  it('refuses an option value of a chosen attribute whose column is a position column of a layout', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const person = asRecord(
      harness.protocolSections()[`codebook:node:${PERSON}`],
    );
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...person,
          variables: {
            ...asRecord(person.variables),
            [SEAT]: {
              name: 'seat',
              type: 'categorical',
              component: 'CheckboxGroup',
              options: [
                { id: testId('seat-row'), label: en('Row'), value: 'row' },
                {
                  id: testId('seat-aisle'),
                  label: en('Aisle'),
                  value: 'aisle',
                },
              ],
            },
          },
        },
      },
      layouts: { [testVariableId('seat_ing layout')]: { name: 'seat_ing' } },
    });

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(harness.user, attributePicker(dialog), SEAT);
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new option' }),
    );
    await harness.user.type(
      await screen.findByRole('textbox', { name: 'Label' }),
      'Ing',
    );
    await harness.user.type(
      screen.getByRole('textbox', { name: 'Value' }),
      'ing_x',
    );

    // Said on the value while it is typed, so the attribute's own name and the
    // layout's columns are what the row is judged against.
    expect(
      within(attributeField('Choice values', dialog.element)).getByText(
        'Option “ing_x” of “seat” would be exported to a column called “seat_ing_x”, but the export already has a column called “seat_ing_x” for the positions in the layout “seat_ing”. Change the option value or the attribute name.',
      ),
    ).toBeInTheDocument();
  });

  it('control: a name that clashes with no export column is created', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    await addInventedAttribute(harness, 'first_name');

    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(
      Object.values(personVariables(harness)).some(
        (variable) => Reflect.get(asRecord(variable), 'name') === 'first_name',
      ),
    ).toBe(true);
  });

  /**
   * The other codebook change a field makes: recording the control an EXISTING
   * attribute is collected with. It is held in the draft like the first, and
   * refused the same way — by the stage save, naming the holder.
   */
  it('refuses the stage save naming the colleague who is holding the type when a control is chosen', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      heldSections: [
        {
          sectionId: sectionId({ kind: 'codebookNode', typeId: PERSON }),
          displayName: 'Priya Raman',
        },
      ],
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    // An attribute the codebook records no control for, so settling one here
    // is a codebook change rather than a repeat of what it already says.
    await chooseAttributeById(harness.user, attributePicker(dialog), AGE);
    await dialog.findByRole('combobox', { name: 'Input control' });
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'How old are they?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    // Held: the row is saved, and nothing has been asked of the colleague's
    // section yet.
    expect(Object.keys(harness.stagedCodebook())).not.toHaveLength(0);

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'Priya Raman is currently editing a section needed for this change.',
      ),
    ).toBeInTheDocument();
    expect(Object.keys(harness.stagedCodebook())).not.toHaveLength(0);
  });
});

/**
 * A stage whose prompt stamps an attribute onto every node it adds, and which
 * also asks about that subject in a form.
 *
 * Written out rather than taken from the fixture because no fixture stage does
 * both yet, and the two together are the whole point: `flagged` is written
 * unvalidated HERE, in the stage the editor has open, and nowhere else in the
 * protocol.
 */
const STAMPING_NAME_GENERATOR = {
  id: testId('stamps-an-attribute-it-also-asks-about'),
  type: 'NameGenerator' as const,
  fields: {
    label: en('Name generator'),
    subject: { entity: 'node', types: [PERSON] },
    form: {
      title: en('Add a person'),
      fields: [
        {
          id: testId('field-1'),
          variable: NAME,
          prompt: en("What is this person's name?"),
        },
      ],
    },
    prompts: [
      {
        id: testId('name-generator-prompt-1'),
        text: en('Who are the people you know?'),
        additionalAttributes: [
          {
            id: testId('stamps-flagged'),
            variable: FLAGGED,
            value: true,
          },
        ],
      },
    ],
  },
};

const PERSON_SUBJECT = { entity: 'node', type: PERSON } as const;

/**
 * What the picker asks the role map, in the role map's own terms.
 *
 * `AttributePicker` marks its pool through exactly this question, so one
 * attribute answers "would this attribute have been offered?" without standing
 * anything in for the section.
 */
const offeredByRoleMap = (
  sections: Readonly<Record<string, Record<string, unknown>>>,
  variableId: string,
  excludedStageId?: string,
): string[] =>
  hasUnvalidatedUse(
    buildVariableRoleMap(
      protocolContextFromSections(sections),
      excludedStageId,
    ),
    PERSON_SUBJECT,
    variableId,
  )
    ? []
    : [variableId];

/**
 * The stage being edited is part of the protocol its form is checked against.
 *
 * A form field is a VALIDATED writer, so a stage's own form contributes
 * nothing the role map is read for — but a stage may write the same subject
 * UNVALIDATED somewhere else in itself, and a name generator's prompt stamps
 * are exactly that. The schema's role-conflict rule refuses such a pairing
 * wherever the two writers sit, so a role map that excluded the open stage
 * would offer the researcher a field the protocol cannot hold.
 */
describe('an attribute the open stage itself writes unvalidated', () => {
  it('is not offered to a field of that stage’s own form', async () => {
    const harness = renderStageEditor({
      stage: STAMPING_NAME_GENERATOR,
      sections: <FormFieldsSection subject="node" hasTitle />,
    });

    const dialog = await openField(harness, 'Create new form field');
    const offered = await offeredAttributes(
      harness.user,
      attributePicker(dialog),
    );

    // Not the empty picker: everything else about this subject is still there.
    expect(offered).toContain(AGE);
    expect(offered).not.toContain(FLAGGED);
  });

  it('would have been offered while the role map excluded the open stage', async () => {
    const harness = renderStageEditor({
      stage: STAMPING_NAME_GENERATOR,
      sections: <FormFieldsSection subject="node" hasTitle />,
    });
    await screen.findByRole('button', { name: 'Create new form field' });

    // The protocol the mounted section reads, exactly as the host holds it.
    const sections = harness.protocolSections();

    expect(offeredByRoleMap(sections, FLAGGED)).toEqual([]);
    // The stamp is the only unvalidated write of `flagged` in the protocol, so
    // excluding the stage it lives in leaves the attribute looking free — and
    // the researcher would have authored a stage the schema refuses to save.
    expect(offeredByRoleMap(sections, FLAGGED, harness.seeded.id)).toEqual([
      FLAGGED,
    ]);
  });
});

/** The same name generator, with nothing stamped on the nodes it adds yet. */
const UNSTAMPED_NAME_GENERATOR = {
  id: testId('binds-a-slot-while-the-form-is-open'),
  type: 'NameGenerator' as const,
  fields: {
    ...STAMPING_NAME_GENERATOR.fields,
    prompts: [
      {
        id: testId('name-generator-prompt-1'),
        text: en('Who are the people you know?'),
      },
    ],
  },
};

/** What that prompt looks like once the researcher has bound the slot. */
const STAMPED_PROMPTS = STAMPING_NAME_GENERATOR.fields.prompts;

/** The same prompt with the stamp taken off it again. */
const UNSTAMPED_PROMPTS = UNSTAMPED_NAME_GENERATOR.fields.prompts;

/** Lets a test bind or unbind the slot from outside, past the row dialog. */
type SlotBinder = {
  /** The control reports how to bind and unbind, once it is mounted. */
  offer: (binds: { bind: () => void; unbind: () => void }) => void;
  bind: () => void;
  unbind: () => void;
};

const makeSlotBinder = (): SlotBinder => {
  let held: { bind: () => void; unbind: () => void } = {
    bind: () => undefined,
    unbind: () => undefined,
  };
  return {
    offer: (binds) => {
      held = binds;
    },
    bind: () => held.bind(),
    unbind: () => held.unbind(),
  };
};

/**
 * The stage's prompts, as a control of the stage form.
 *
 * A name generator's prompts are a field like any other, so binding a slot is
 * a change to that field's value — which is what the prompts section itself
 * makes. Driven through a handle rather than through the control, because the
 * moment these tests are about is one where a row dialog stands open over the
 * editor and a modal takes every pointer event.
 */
function PromptsControl({
  onChange,
  handle,
}: Readonly<{
  /** Declared so `Field` can read the control's value type; never rendered. */
  value?: unknown[];
  onChange?: (next: unknown[]) => void;
  handle: SlotBinder;
}>) {
  useEffect(() => {
    handle.offer({
      bind: () => onChange?.(STAMPED_PROMPTS),
      unbind: () => onChange?.(UNSTAMPED_PROMPTS),
    });
  }, [handle, onChange]);

  return null;
}

function SlotBinder({ handle }: Readonly<{ handle: SlotBinder }>) {
  return (
    <Field
      name="prompts"
      label="Prompts"
      labelHidden
      component={PromptsControl}
      handle={handle}
    />
  );
}

/**
 * The form as an interface that owns unvalidated slots mounts it: reading its
 * own live prompts, and telling the section what they now write.
 *
 * Exactly what Architect's own Form section does
 * (`draftAdditionalAttributeVariableIds(promptDrafts)`), which is the point —
 * the two hosts must refuse the same picks.
 */
function FormBesideItsSlots({ handle }: Readonly<{ handle: SlotBinder }>) {
  const prompts = useStageValue('prompts');
  const draftUnvalidatedVariables = useMemo(
    () => [...draftAdditionalAttributeVariableIds(prompts)],
    [prompts],
  );

  return (
    <>
      <SlotBinder handle={handle} />
      <FormFieldsSection
        subject="node"
        hasTitle
        draftUnvalidatedVariables={draftUnvalidatedVariables}
      />
    </>
  );
}

/**
 * A slot the researcher binds in THIS session, which no saved section holds.
 *
 * The role map is built from the authoritative protocol, so it describes the
 * open stage as it was last saved: a prompt stamp bound a minute ago is
 * invisible to it. Without the draft, the picker goes on offering that
 * attribute and the row dialog goes on accepting it, and the contradiction
 * arrives at stage submit — against the prompt, which is not what the
 * researcher was working on.
 */
describe('an attribute the open stage’s DRAFT writes unvalidated', () => {
  it('stops being offered the moment the slot is bound', async () => {
    const handle = makeSlotBinder();
    const harness = renderStageEditor({
      stage: UNSTAMPED_NAME_GENERATOR,
      sections: <FormBesideItsSlots handle={handle} />,
    });

    // Nothing writes `flagged` unvalidated yet, here or anywhere else.
    const before = await openField(harness, 'Create new form field');
    expect(
      await offeredAttributes(harness.user, attributePicker(before)),
    ).toContain(FLAGGED);
    await harness.user.click(before.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    act(() => handle.bind());

    const after = await openField(harness, 'Create new form field');
    const offered = await offeredAttributes(
      harness.user,
      attributePicker(after),
    );
    // Not the empty picker: everything else about this subject is still there.
    expect(offered).toContain(AGE);
    expect(offered).not.toContain(FLAGGED);
    expect(
      await unavailableReason(harness.user, attributePicker(after), FLAGGED),
    ).toBe(
      'Another field on this stage sets this attribute without validation, so it cannot also be collected here.',
    );
  });

  /**
   * And the other direction, which is the same fact: the draft is the account
   * of what THIS stage writes unvalidated, so a slot the stage saved and the
   * researcher has since unbound writes nothing any more.
   *
   * The saved protocol still says the stamp is there — it is what the stage
   * was last saved holding — and the draft cannot subtract from it. So an
   * attribute the researcher has just freed stayed hidden from the picker and
   * refused at save, and the only way to collect it was to save the stage,
   * close it and open it again.
   */
  it('is offered again once the slot the stage saved is unbound', async () => {
    const handle = makeSlotBinder();
    const harness = renderStageEditor({
      stage: STAMPING_NAME_GENERATOR,
      sections: <FormBesideItsSlots handle={handle} />,
    });

    const before = await openField(harness, 'Create new form field');
    expect(
      await offeredAttributes(harness.user, attributePicker(before)),
    ).not.toContain(FLAGGED);
    await harness.user.click(before.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    act(() => handle.unbind());

    const after = await openField(harness, 'Create new form field');
    expect(
      await offeredAttributes(harness.user, attributePicker(after)),
    ).toContain(FLAGGED);

    // And the save-time gate asks the same question of the same two sources,
    // so the row it now offers is a row that commits.
    await chooseAttributeById(harness.user, attributePicker(after), FLAGGED);
    await harness.user.type(
      after.getByRole('textbox', { name: 'Question text' }),
      'Are they flagged?',
    );
    await harness.user.click(after.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
  });

  /**
   * The backstop, for the pick that was legal when it was made. The picker
   * cannot offer what is already bound, so the only way to reach this refusal
   * is to bind the slot while the dialog stands open — and the researcher has
   * to be told which of their own two edits contradicts the other.
   */
  it('refuses a row that was picked before the slot was bound, and says where', async () => {
    const handle = makeSlotBinder();
    const harness = renderStageEditor({
      stage: UNSTAMPED_NAME_GENERATOR,
      sections: <FormBesideItsSlots handle={handle} />,
    });

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(harness.user, attributePicker(dialog), FLAGGED);
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Are they flagged?',
    );

    act(() => handle.bind());
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    expect(
      await dialog.findByText(
        '"flagged" is assigned without validation by a prompt in this stage, so it cannot be used as a form field',
      ),
    ).toBeInTheDocument();
    // The dialog stays open on the refusal, so the pick can be changed.
    expect(screen.queryAllByRole('dialog')).toHaveLength(1);
  });

  /**
   * Without the draft the section has only the saved protocol, which still
   * says `flagged` is free — so the same journey ends with the pick accepted
   * and the stage saved holding both writers of one attribute, which is the
   * contradiction the picker exists to prevent.
   */
  it('is offered and accepted while the section reads only the saved protocol', async () => {
    const handle = makeSlotBinder();
    const harness = renderStageEditor({
      stage: UNSTAMPED_NAME_GENERATOR,
      sections: (
        <>
          <SlotBinder handle={handle} />
          <FormFieldsSection subject="node" hasTitle />
        </>
      ),
    });
    await screen.findByRole('button', { name: 'Create new form field' });

    act(() => handle.bind());

    const dialog = await openField(harness, 'Create new form field');
    expect(
      await offeredAttributes(harness.user, attributePicker(dialog)),
    ).toContain(FLAGGED);
    await chooseAttributeById(harness.user, attributePicker(dialog), FLAGGED);
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Are they flagged?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const request = await harness.submit();
    if (request === null) throw new Error('the stage did not save');
    // Saved, holding both writers of `flagged` in the one stage: a form field
    // that checks the participant's answer, and a prompt that stamps one
    // unchecked. Nothing refuses that at save, so the picker is where it has
    // to be caught — and what does report it names the prompt as loudly as the
    // field, which is not what the researcher was working on.
    const saved = protocolContextFromSections({
      ...harness.protocolSections(),
      [sectionId({ kind: 'stage', stageId: harness.seeded.id })]:
        request.stageDocument,
    });
    const here = saved.orderedStages.findIndex(
      (stage) => stage.id === harness.seeded.id,
    );
    const conflict = variableRoleConflicts(saved).find(
      (candidate) => candidate.variableId === FLAGGED,
    );

    expect(conflict?.validated.map((hit) => hit.stageIndex)).toContain(here);
    expect(conflict?.unvalidated.map((hit) => hit.stageIndex)).toContain(here);
  });
});

/**
 * A form the researcher may switch off: a Family Pedigree's additional person
 * fields. The schema accepts a pedigree with no `form` at all, but not one
 * holding an empty list, so switching the capability off removes the whole
 * `form`, and while it is on the form still needs a field.
 */
const pedigreeHoldingForm = (fields: unknown) => {
  const pedigree = loadFixtureStage('family-pedigree-1');
  return {
    id: pedigree.id,
    type: pedigree.type,
    fields: { ...pedigree.fields, form: { fields } },
  };
};

const PERSON_FORM: SectionCapability = {
  fields: ['form'],
  confirmClear: {
    title: fixtureMessage('Ask nothing more about each family member?'),
    description: fixtureMessage(
      'The extra questions this pedigree asks about each family member will be forgotten.',
    ),
    confirmLabel: fixtureMessage('Ask nothing more'),
  },
};

const personForm = (
  <FormFieldsSection subject="node" capability={PERSON_FORM} />
);

describe('a form the researcher may switch off', () => {
  it('opens switched off on a stage with no form, and saves it without one', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('family-pedigree-1'),
      sections: personForm,
    });

    await waitFor(() =>
      expect(
        harness
          .outline()
          .find((section) => section.title === 'Form configuration')?.state,
      ).toBe('Switched off'),
    );
    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(Object.hasOwn(request?.stageDocument ?? {}, 'form')).toBe(false);
  });

  it('asks in the owning interface’s words before switching the form off', async () => {
    const harness = renderStageEditor({
      stage: pedigreeHoldingForm([
        { variable: FM_NAME, prompt: en('What is their name?') },
      ]),
      sections: personForm,
    });

    // Seeded with a form, so the capability opens switched on.
    const toggle = await screen.findByRole('switch', {
      name: 'Form configuration',
    });
    expect(toggle).toBeChecked();

    await harness.user.click(toggle);
    expect(
      await screen.findByText('Ask nothing more about each family member?'),
    ).toBeInTheDocument();
    await harness.user.click(
      screen.getByRole('button', { name: 'Ask nothing more' }),
    );

    await waitFor(() =>
      expect(
        harness
          .outline()
          .find((section) => section.title === 'Form configuration')?.state,
      ).toBe('Switched off'),
    );

    // Absent, which is how the schema spells "this pedigree asks nothing more
    // about each family member" — not an empty list left behind.
    const request = await harness.submit();
    expect(Object.hasOwn(request?.stageDocument ?? {}, 'form')).toBe(false);
  });

  it('asks for a first field while it is switched on', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('family-pedigree-1'),
      sections: personForm,
    });

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Form configuration' }),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText('You must create at least one item.'),
    ).toBeInTheDocument();
  });
});

/**
 * Adds one answer to the inline list under the row's attribute picker.
 *
 * A new row opens straight into its own editor, so its two cells are the only
 * ones on screen while it is being written — which is what lets them be
 * reached by their plain names.
 */
const addInlineValue = async (
  harness: ReturnType<typeof renderStageEditor>,
  label: string,
  value: string,
) => {
  await harness.user.click(
    screen.getByRole('button', { name: 'Create new option' }),
  );
  await harness.user.type(
    await screen.findByRole('textbox', { name: 'Label' }),
    label,
  );
  await harness.user.type(
    screen.getByRole('textbox', { name: 'Value' }),
    value,
  );
  await harness.user.click(
    screen.getByRole('button', { name: 'Finish editing option' }),
  );
};

/**
 * Writes both answers of the boolean the open row collects, in the inline
 * section under its attribute picker.
 *
 * Nothing is written yet when this returns: the answers belong to the codebook
 * attribute and this row's own save is what puts them there, which is
 * Architect's write model (`Form/fieldCommit.ts` writes `options` with the
 * row).
 */
const nameBothAnswers = async (
  harness: ReturnType<typeof renderStageEditor>,
  dialog: ReturnType<typeof within>,
) => {
  const answers = within(
    await dialog.findByRole('region', { name: 'Boolean values' }),
  );
  await harness.user.type(
    answers.getByRole('textbox', { name: 'Label for “true”' }),
    'Yes, definitely',
  );
  await harness.user.type(
    answers.getByRole('textbox', { name: 'Label for “false”' }),
    'No, not at all',
  );
};

/**
 * Invents the categorical attribute a field collects, with its first two
 * values, through the control the row dialog offers for it.
 *
 * The fixture's own categorical and ordinal attributes are both written
 * unvalidated by a bin stage, so a form may collect neither — which is why
 * every journey here starts by making one.
 *
 * The name is a parameter because a row that is REBOUND from an attribute
 * that already exists to one it invents needs both at once, and a codebook
 * refuses a name it already holds.
 */
const createContactSetting = async (
  harness: ReturnType<typeof renderStageEditor>,
  dialog: RowDialog,
  name = 'contact_setting',
) => {
  await inventThroughThePicker(harness, dialog, name);
  await harness.user.selectOptions(
    await dialog.findByRole('combobox', { name: 'Input control' }),
    'CheckboxGroup',
  );
  await addInlineValue(harness, 'At home', 'home');
  await addInlineValue(harness, 'At work', 'work');
  await harness.user.type(
    dialog.getByRole('textbox', { name: 'Question text' }),
    'Where do you usually meet?',
  );
  await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

  return waitFor(() => {
    const entry = savedAttribute(harness, name);
    if (entry === undefined) throw new Error('the attribute was not created');
    return entry;
  });
};

/**
 * A second text attribute, collected with the OTHER text control.
 *
 * The fixture collects every one of a person's text attributes with a plain
 * text box, so nothing in it can tell a control that followed the rebinding
 * from one that was simply never reset.
 */
const collectNotesInATextArea = (
  harness: ReturnType<typeof renderStageEditor>,
) => {
  harness.receiveCodebookUpdate({
    node: {
      [PERSON]: {
        ...personDocument(harness),
        variables: {
          ...protocolPersonVariables(harness),
          [NOTES]: {
            name: 'notes',
            type: 'text',
            component: 'TextArea',
          },
        },
      },
    },
  });
};

/** The id the seeded categorical attribute below is filed under. */
const SEEDED_CONTACT_SETTING = testVariableId('seeded-contact-setting');

/** What a collaborator adds to the same type while an editor is open on it. */
const COLLABORATORS_ATTRIBUTE = testVariableId('collaborators-attribute');

/** What a collaborator renames an open editor's attribute to, mid-save. */
const COLLABORATORS_RENAME = 'renamedByACollaborator';

/**
 * The same categorical attribute, already in the protocol.
 *
 * `createContactSetting` above authors one through the create dialog, which is
 * a journey of its own — roughly fifteen simulated interactions and forty
 * keystrokes, each one a render of the open dialog. That journey is the
 * SUBJECT of the test that asserts it, and only setup for a test about an
 * attribute that already offers values: paid for twice, it was the slowest
 * test in this file and the one that exceeded the 20s timeout on CI, where a
 * runner is tens of times slower than a developer's machine.
 *
 * Seeded through the host rather than written onto the fixture, so it arrives
 * the way a collaborator's own change does — see `receiveCodebookUpdate` — and
 * the editor reads it over the revision channel every other change travels.
 *
 * It is unused by any stage, which is what makes it collectable: the fixture's
 * own categorical and ordinal attributes are written unvalidated by a bin
 * stage, so the picker offers neither.
 */
const seedContactSetting = (
  harness: ReturnType<typeof renderStageEditor>,
): string => {
  harness.receiveCodebookUpdate({
    node: {
      [PERSON]: {
        ...personDocument(harness),
        variables: {
          ...protocolPersonVariables(harness),
          [SEEDED_CONTACT_SETTING]: {
            name: 'contact_setting',
            type: 'categorical',
            // One of the two controls the schema lets a categorical be
            // collected with. A control belonging to another type — `RadioGroup`
            // is the ordinal one — makes this variable invalid, and an entity
            // definition is parsed whole, so the picker would then offer NONE of
            // the person's attributes rather than complain about this one.
            component: 'CheckboxGroup',
            options: [
              {
                id: testId('option/contact_setting/home'),
                label: en('At home'),
                value: 'home',
              },
              {
                id: testId('option/contact_setting/work'),
                label: en('At work'),
                value: 'work',
              },
            ],
          },
        },
      },
    },
  });
  return SEEDED_CONTACT_SETTING;
};

/** The id the seeded date attribute below is filed under. */
const SEEDED_MET_ON = testVariableId('seeded-met-on');

/**
 * A date attribute already in the protocol, collected with the plain picker.
 *
 * The same bargain `seedContactSetting` makes, for the date family: inventing
 * one through the row dialog is four interactions and a name before a test
 * about date SETTINGS can start, and the tests below are about what the
 * settings editor does with an attribute that exists, not about inventing one
 * — which `creates a categorical attribute with the values it will offer` and
 * `creates the attribute a field invents, and binds the field to it` are.
 *
 * `parameters` is what a picker's settings were already authored as, for the
 * tests whose subject is what happens to settings that are already there.
 */
const seedDateAttribute = (
  harness: ReturnType<typeof renderStageEditor>,
  parameters?: Readonly<Record<string, unknown>>,
): string => {
  harness.receiveCodebookUpdate({
    node: {
      [PERSON]: {
        ...personDocument(harness),
        variables: {
          ...protocolPersonVariables(harness),
          [SEEDED_MET_ON]: {
            name: 'met_on',
            type: 'datetime',
            component: 'DatePicker',
            ...(parameters === undefined ? {} : { parameters }),
          },
        },
      },
    },
  });
  return SEEDED_MET_ON;
};

/**
 * Adds a form field collecting `variableId`, and closes the row it was
 * authored in.
 *
 * The row lands third in the fixture's form, which is why the tests below
 * reopen it as `openField(harness, 'Edit field', 2)`.
 */
const addFieldCollecting = async (
  harness: ReturnType<typeof renderStageEditor>,
  variableId: string,
  prompt: string,
) => {
  const creating = await openField(harness, 'Create new form field');
  await chooseAttributeById(
    harness.user,
    attributePicker(creating),
    variableId,
  );
  await harness.user.type(
    creating.getByRole('textbox', { name: 'Question text' }),
    prompt,
  );
  await harness.user.click(creating.getByRole('button', { name: 'Add' }));
  await waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0));
};

/**
 * Everything about a form field that lives on the codebook attribute rather
 * than on the field.
 *
 * A field binds a question to an attribute, and what that attribute is called,
 * what values it offers and which answers it accepts are all the codebook's.
 * Architect authors them inline in this same dialog and writes the whole set
 * through the field's save (`Form/fieldCommit.ts`); here each is a codebook
 * write that commits on its own, so the dialog opens the codebook's own
 * editors on them and the field's save writes only the field.
 */
describe('the codebook an attribute a form field collects lives in', () => {
  it('creates a categorical attribute with the values it will offer', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    const created = await createContactSetting(harness, dialog);

    expect(created[1]).toMatchObject({
      type: 'categorical',
      options: [
        { id: MINTED_ID, label: en('At home'), value: 'home' },
        { id: MINTED_ID, label: en('At work'), value: 'work' },
      ],
    });

    expect(fieldsOf(await harness.submit()).at(-1)).toMatchObject({
      variable: created[0],
      prompt: en('Where do you usually meet?'),
    });
  });

  /**
   * The row's save, from a row collecting an attribute that already exists.
   *
   * Split from the journey above rather than run after it, because the two are
   * separate subjects and the create journey is not cheap: fifteen simulated
   * interactions and forty keystrokes, each one a render of the open dialog.
   * Paying for it again to reach the save put the pair within sight of the 20s
   * per-test timeout on a CI runner tens of times slower than a developer's
   * machine — and the attribute this half needs is one the host can simply
   * hand over.
   *
   * The control is the OTHER one a categorical may be collected with, so this
   * writes something: seeded as `CheckboxGroup`, a row that chose it would
   * have asserted the value the codebook already held.
   */
  it('writes the control the row chose onto what it collects, with the field', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const variableId = seedContactSetting(harness);

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      variableId,
    );
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'ToggleButtonGroup',
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(asRecord(personVariables(harness)[variableId])).toMatchObject({
      component: 'ToggleButtonGroup',
    });
    expect(fieldsOf(await harness.submit()).at(-1)).toEqual({
      id: expect.any(String) as unknown as string,
      variable: variableId,
      prompt: en('Where do you usually meet?'),
    });
  });

  /**
   * And the other side of that write: a save the researcher made about the
   * question alone leaves the codebook exactly where it was.
   *
   * A row shows the control the codebook already records, so a save that wrote
   * it back would put a revision on a section nobody changed — one a
   * collaborator holding that type has to take, out of an edit to a question.
   * The revision is what says so: the document would be identical either way.
   */
  it('leaves the codebook untouched when only the question changed', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const person = sectionId({ kind: 'codebookNode', typeId: PERSON });
    const before = harness.host.store.read(person);

    const dialog = await openField(harness, 'Edit field');
    const question = dialog.getByRole('textbox', { name: 'Question text' });
    // Replace the question in one edit rather than clearing it first: the
    // emptied value can come back to the editor after the next keystroke has
    // landed and take that keystroke with it.
    await harness.user.click(question);
    await harness.user.keyboard('{Control>}a{/Control}How do you know them?');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(fieldsOf(await harness.submit())[0]).toEqual({
      id: ALTER_FORM_FIELD_IDS[0],
      variable: RELATIONSHIP_TO_EGO,
      prompt: en('How do you know them?'),
    });
    expect(harness.host.store.read(person)).toEqual(before);
  });

  /**
   * The values a participant chooses between are the researcher's to change
   * from where they are looking at them. Without this the field editor could
   * bind a question to a list of answers and offer no way to author the list —
   * and a value thought of a moment later would mean leaving the form, finding
   * the attribute in the codebook, and coming back.
   */
  /**
   * The sections of this dialog, and which of them each control belongs to.
   *
   * Architect's own order (`sections/Form/FieldFields.tsx`): the attribute the
   * answer is recorded under; then the question, in words the participant
   * reads, ending with how they answer it; then what the answer may be — the
   * values it is chosen from, and the rules it must satisfy. The input control
   * had been filed with the attribute, where it read as a fact about the
   * attribute rather than as part of asking the question.
   */
  it('puts the dialog’s controls in Architect’s own sections, in order', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const variableId = seedContactSetting(harness);

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      variableId,
    );
    await waitFor(() =>
      expect(
        dialog.getByRole('region', { name: 'Choice values' }),
      ).toBeInTheDocument(),
    );

    expect(
      dialog
        .getAllByRole('region')
        .map(
          (region: HTMLElement) =>
            within(region).getAllByRole('heading')[0]?.textContent,
        )
        .filter((heading: string | null | undefined) => heading !== undefined),
    ).toEqual([
      'Attribute selection',
      'Field configuration',
      'Choice values',
      'Validation',
      // The preview beside the fields, which is the dialog's aside rather than
      // one of its sections.
      'Interactive preview',
    ]);

    // And the control the participant answers with is part of asking the
    // question, not part of naming the attribute.
    const configuration = within(
      dialog.getByRole('region', { name: 'Field configuration' }),
    );
    expect(
      configuration.getByRole('combobox', { name: 'Input control' }),
    ).toBeInTheDocument();
    expect(
      within(
        dialog.getByRole('region', { name: 'Attribute selection' }),
      ).queryByRole('combobox', { name: 'Input control' }),
    ).toBeNull();
    // Last in its section, after the toggle: how the answer is given follows
    // what is being asked.
    const inSection = configuration
      .getAllByRole('textbox')
      .concat(configuration.getAllByRole('switch'))
      .concat(configuration.getAllByRole('combobox'));
    expect(
      inSection.indexOf(
        configuration.getByRole('combobox', { name: 'Input control' }),
      ),
    ).toBe(inSection.length - 1);
  });

  /**
   * A list an interface owns is shown rather than offered.
   *
   * Architect drew the same read-only table for the same reason
   * (`Options/LockedOptions.tsx`): an interface that both writes an attribute
   * and branches on its exact values owns that list however the attribute is
   * reached, and so does an attribute the protocol marks read-only.
   */
  it('shows a read-only attribute’s values instead of offering them', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...personDocument(harness),
          variables: {
            ...protocolPersonVariables(harness),
            [SEEDED_CONTACT_SETTING]: {
              name: 'contact_setting',
              type: 'categorical',
              //  is one of the two a categorical may be
              // collected with; a control belonging to another kind makes the
              // whole entity definition invalid.
              component: 'CheckboxGroup',
              readOnly: true,
              options: [
                {
                  id: testId('option/contact_setting/home'),
                  label: en('At home'),
                  value: 'home',
                },
                {
                  id: testId('option/contact_setting/work'),
                  label: en('At work'),
                  value: 'work',
                },
              ],
            },
          },
        },
      },
    });

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      SEEDED_CONTACT_SETTING,
    );

    const values = within(
      await dialog.findByRole('region', { name: 'Choice values' }),
    );
    expect(
      values.getByRole('table', {
        name: 'These values are set by the interface that uses this attribute, so they cannot be changed here.',
      }),
    ).toBeInTheDocument();
    expect(
      values.queryByRole('button', { name: 'Create new option' }),
    ).toBeNull();
  });

  /**
   * Values typed into the row are the stage's draft once the row is saved; a
   * colleague holding the type stops the STAGE save, naming them, and nothing
   * is lost: the values stay in the draft for the next attempt.
   */
  it('keeps the values in the draft when the stage save is refused for the type being held', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      heldSections: [
        {
          sectionId: sectionId({ kind: 'codebookNode', typeId: PERSON }),
          displayName: 'Priya Raman',
        },
      ],
      sections: <FormFieldsSection subject="node" />,
    });

    const variableId = seedContactSetting(harness);

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      variableId,
    );
    await addInlineValue(harness, 'Somewhere else', 'elsewhere');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(asRecord(personVariables(harness)[variableId]).options).toHaveLength(
      3,
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'Priya Raman is currently editing a section needed for this change.',
      ),
    ).toBeInTheDocument();
    // Kept in the draft, and out of the protocol.
    expect(asRecord(personVariables(harness)[variableId]).options).toHaveLength(
      3,
    );
    expect(
      asRecord(protocolPersonVariables(harness)[variableId]).options,
    ).toHaveLength(2);
  });

  /**
   * A save that changed nothing about the values writes no revision: an
   * unchanged list must not be a change a collaborator has to merge.
   */
  it('writes nothing when the values were left alone', async () => {
    const person = sectionId({ kind: 'codebookNode', typeId: PERSON });
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const variableId = seedContactSetting(harness);
    const before = harness.host.store.read(person);

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      variableId,
    );
    // The list is on screen and untouched, which is the whole of the case:
    // a row that registered it still has a draft to compare.
    expect(
      await dialog.findByRole('region', { name: 'Choice values' }),
    ).toBeInTheDocument();
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(harness.host.store.read(person)).toEqual(before);
  });

  it('changes the values an attribute already offers', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const variableId = seedContactSetting(harness);

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      variableId,
    );
    // Inline under the picker, as Architect had it, and written by the row's
    // own save: the values ARE what the question offers, so they are typed
    // beside it rather than in a dialog over this one.
    await addInlineValue(harness, 'Somewhere else', 'elsewhere');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(
        asRecord(personVariables(harness)[variableId]).options,
      ).toHaveLength(3),
    );
    expect(asRecord(personVariables(harness)[variableId]).options).toEqual([
      {
        id: testId('option/contact_setting/home'),
        label: en('At home'),
        value: 'home',
      },
      {
        id: testId('option/contact_setting/work'),
        label: en('At work'),
        value: 'work',
      },
      { id: MINTED_ID, label: en('Somewhere else'), value: 'elsewhere' },
    ]);
  });

  /**
   * And a stage save writes the attribute the editor changed, not the codebook
   * as this tab last saw it.
   *
   * The stage holds the whole section as of the render the researcher edited
   * in, while the save takes the section's lock only afterwards. A
   * collaborator who wrote in between is in the document the lock hands back
   * and not in the held copy, so submitting that copy whole would delete their
   * attribute with nothing on either screen to say it happened.
   */
  it('keeps an attribute a collaborator added while the values editor was open', async () => {
    const person = sectionId({ kind: 'codebookNode', typeId: PERSON });
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
      adapter: (host) => {
        let raced = false;
        const acquireLock = (
          input: Parameters<typeof host.handle.AcquireLock>[0],
        ) => {
          if (!raced && input.sectionId === person) {
            raced = true;
            // Between the editor's last render and the lock it is asking for
            // here, which is the whole of the window this is about.
            const current = host.store.read(person).document;
            host.store.applyAsCollaborator(person, {
              ...current,
              variables: {
                ...asRecord(current.variables),
                [COLLABORATORS_ATTRIBUTE]: {
                  name: 'metThrough',
                  type: 'text',
                  component: 'Text',
                },
              },
            });
          }
          return host.handle.AcquireLock(input);
        };
        return host.adapterWith({
          AcquireLock: (input) => Effect.suspend(() => acquireLock(input)),
        });
      },
    });

    const variableId = seedContactSetting(harness);

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      variableId,
    );
    await addInlineValue(harness, 'Somewhere else', 'elsewhere');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    await waitFor(() =>
      expect(
        asRecord(personVariables(harness)[variableId]).options,
      ).toHaveLength(3),
    );
    // The researcher's change is the stage's draft until the stage is saved,
    // and the save merges it over the codebook AS IT STANDS THEN. A
    // collaborator who wrote in between is not in the draft, and must not be
    // deleted by it.
    expect(
      protocolPersonVariables(harness)[COLLABORATORS_ATTRIBUTE],
    ).toBeUndefined();
    expect(await harness.submit()).not.toBeNull();
    // The researcher's own change landed, and the collaborator's is still
    // there beside it.
    expect(
      asRecord(protocolPersonVariables(harness)[variableId]).options,
    ).toHaveLength(3);
    expect(
      asRecord(protocolPersonVariables(harness)[COLLABORATORS_ATTRIBUTE]).name,
    ).toBe('metThrough');
  });

  /**
   * And a stage save writes the properties the editor set, not the whole
   * attribute as it read it.
   *
   * An attribute is one record changed through three surfaces — its values,
   * its input control, its rules — and the stage holds what each of them set
   * before the save takes the section's lock. So a save carrying the whole
   * record would put back the name the attribute had when the rules editor
   * last rendered, undoing a rename a collaborator made in between from a
   * surface that offers no name field at all.
   */
  it('keeps a rename a collaborator made while the rules editor was open', async () => {
    const person = sectionId({ kind: 'codebookNode', typeId: PERSON });
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
      adapter: (host) => {
        let raced = false;
        const acquireLock = (
          input: Parameters<typeof host.handle.AcquireLock>[0],
        ) => {
          if (!raced && input.sectionId === person) {
            raced = true;
            // Between the rules editor's last render and the lock its save is
            // asking for here, which is the whole of the window this is about.
            const current = host.store.read(person).document;
            const variables = asRecord(current.variables);
            host.store.applyAsCollaborator(person, {
              ...current,
              variables: {
                ...variables,
                [RELATIONSHIP_TO_EGO]: {
                  ...asRecord(variables[RELATIONSHIP_TO_EGO]),
                  name: COLLABORATORS_RENAME,
                },
              },
            });
          }
          return host.handle.AcquireLock(input);
        };
        return host.adapterWith({
          AcquireLock: (input) => Effect.suspend(() => acquireLock(input)),
        });
      },
    });

    const dialog = await openField(harness, 'Edit field');
    await harness.user.click(
      dialog.getByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Required answer' }),
    );

    await waitFor(() =>
      expect(
        asRecord(
          asRecord(personVariables(harness)[RELATIONSHIP_TO_EGO]).validation,
        ).required,
      ).toBe(true),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    // The rename arrives while the stage is saving: the draft is the
    // researcher's rule alone, laid over whatever the attribute is by then.
    expect(await harness.submit()).not.toBeNull();
    // The rules the researcher set are there, and the attribute is still
    // called what the collaborator renamed it to.
    expect(
      asRecord(
        asRecord(protocolPersonVariables(harness)[RELATIONSHIP_TO_EGO])
          .validation,
      ).required,
    ).toBe(true);
    expect(
      asRecord(protocolPersonVariables(harness)[RELATIONSHIP_TO_EGO]).name,
    ).toBe(COLLABORATORS_RENAME);
  });

  /**
   * A date field accepts dates between two bounds, at a precision the study
   * decides — and none of that is a list of values, so until now the field
   * that collects it could choose a date picker and then say nothing about
   * what it would accept. Architect authors the same settings inline in this
   * same dialog and writes them through the field's save.
   *
   * The settings belong to an attribute, so there is nothing to configure
   * until one exists. That the row's save can create it is the subject of the
   * invention tests above; here the attribute is seeded and the field simply
   * collects it, so what this test pays for is the settings editor alone.
   */
  it('sets what a date field accepts, on the attribute it collects', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const variableId = seedDateAttribute(harness);
    await addFieldCollecting(harness, variableId, 'When did you first meet?');

    const editing = await openField(harness, 'Edit field', 2);
    const settings = within(
      await editing.findByRole('region', { name: 'Control settings' }),
    );
    await harness.user.selectOptions(
      settings.getByRole('combobox', { name: 'Date resolution' }),
      'year',
    );
    await harness.user.click(editing.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(asRecord(personVariables(harness)[variableId]).parameters).toEqual(
        { type: 'year' },
      ),
    );
    // Written on the attribute, beside the control they were authored for —
    // not on the form field, which holds only its question.
    expect(asRecord(personVariables(harness)[variableId])).toMatchObject({
      name: 'met_on',
      type: 'datetime',
      component: 'DatePicker',
    });
  });

  /**
   * The control the settings are authored FOR is the one the row is showing,
   * not the one the codebook still records.
   *
   * The input control is chosen here and only written when the row is saved,
   * so a researcher who switches a date field from one picker to the other and
   * goes straight to its settings would otherwise be shown the settings of the
   * picker they have just left — and what they authored would be written
   * beside a control that cannot take it, which the schema refuses outright.
   */
  it('offers the settings of the control the row is showing, not the saved one', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const variableId = seedDateAttribute(harness);
    await addFieldCollecting(harness, variableId, 'When did you first meet?');

    // The picker the codebook holds, and the one the row therefore opens on:
    // the premise this test switches away from.
    expect(asRecord(personVariables(harness)[variableId]).component).toBe(
      'DatePicker',
    );

    const editing = await openField(harness, 'Edit field', 2);
    await harness.user.selectOptions(
      await editing.findByRole('combobox', { name: 'Input control' }),
      'RelativeDatePicker',
    );
    const settings = within(
      await editing.findByRole('region', { name: 'Control settings' }),
    );

    expect(
      settings.queryByRole('combobox', { name: 'Date resolution' }),
    ).toBeNull();
    expect(settings.getByLabelText('Anchor date')).toBeInTheDocument();
    expect(settings.getByLabelText('Days after')).toBeInTheDocument();
    await harness.user.type(settings.getByLabelText('Days before'), '30');
    await harness.user.click(editing.getByRole('button', { name: 'Save' }));

    // The control is written with the settings that depend on it, so the two
    // can never be committed out of step.
    await waitFor(() =>
      expect(asRecord(personVariables(harness)[variableId])).toMatchObject({
        component: 'RelativeDatePicker',
        parameters: { before: 30 },
      }),
    );
  });

  /**
   * The rules are the only thing standing between a participant typing an
   * answer and one the study cannot use, and a form field is the writer that
   * honours them — so the field that collects the attribute is where a
   * researcher expects to set them.
   */
  it('sets the rules an answer to this field must satisfy', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    await harness.user.click(
      dialog.getByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Required answer' }),
    );

    await waitFor(() =>
      expect(
        asRecord(
          asRecord(personVariables(harness)[RELATIONSHIP_TO_EGO]).validation,
        ).required,
      ).toBe(true),
    );
  });

  /**
   * A boolean field asks a yes-or-no question, and the words on those two
   * answers are the researcher's — the schema holds them under the same
   * `options` key a categorical attribute uses, in a shape of its own. So the
   * field that collects a boolean reaches the same surface its neighbours do,
   * named for what is actually being changed.
   */
  it('changes what the two answers of a boolean field say', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const editing = await openField(harness, 'Edit field', 1);
    await nameBothAnswers(harness, editing);
    await harness.user.click(editing.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(asRecord(personVariables(harness)[FLAGGED])).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: en('Yes, definitely'), value: true },
        { label: en('No, not at all'), value: false },
      ],
    });
  });

  /**
   * A toggle is a switch that is on or off, and its variable schema has no
   * `options` key at all — so the answers the choice control showed are not
   * settings that stop applying, they are a variable the codebook refuses.
   * The row is where the control is chosen, so the row's save is what has to
   * take them away; Architect does the same through
   * `clearInapplicableCodebookProperties`.
   */
  it('drops the answers a toggle cannot show when the field changes control', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const editing = await openField(harness, 'Edit field', 1);
    await nameBothAnswers(harness, editing);

    await harness.user.selectOptions(
      editing.getByRole('combobox', { name: 'Input control' }),
      'Toggle',
    );
    // The words go off the screen with the control that showed them, because a
    // toggle's variable schema has no `options` key to hold them.
    expect(
      editing.queryByRole('region', { name: 'Boolean values' }),
    ).toBeNull();
    await harness.user.click(editing.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(asRecord(personVariables(harness)[FLAGGED])).toEqual({
      name: 'flagged',
      type: 'boolean',
      component: 'Toggle',
    });
  });

  it('keeps the values typed for an invented attribute when the control moves to another list', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'meeting_place');
    const control = await dialog.findByRole('combobox', {
      name: 'Input control',
    });
    await harness.user.selectOptions(control, 'CheckboxGroup');
    await addInlineValue(harness, 'At home', 'home');
    await addInlineValue(harness, 'At work', 'work');
    await harness.user.selectOptions(control, 'RadioGroup');

    const values = within(
      await dialog.findByRole('region', { name: 'Choice values' }),
    );
    expect(values.getByRole('button', { name: 'Edit option 1' })).toBeVisible();
    expect(values.getByRole('button', { name: 'Edit option 2' })).toBeVisible();

    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    const [, created] = await waitFor(() => {
      const entry = savedAttribute(harness, 'meeting_place');
      if (entry === undefined) throw new Error('the attribute was not created');
      return entry;
    });
    expect(created).toMatchObject({
      type: 'ordinal',
      options: [
        { id: MINTED_ID, label: en('At home'), value: 'home' },
        { id: MINTED_ID, label: en('At work'), value: 'work' },
      ],
    });
  });

  it('refuses a row that invents a categorical attribute without its values', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'meeting_place');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'CheckboxGroup',
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    expect(
      await dialog.findByText(
        'Requires a minimum of two options. If you need fewer options, consider using a boolean attribute.',
      ),
    ).toBeInTheDocument();
    // Nothing was written, and the row is still open to be finished.
    expect(savedAttribute(harness, '')).toBeUndefined();
    expect(screen.queryAllByRole('dialog').length).toBeGreaterThan(0);
  });

  /**
   * There is deliberately no test for a field whose attribute HAS fewer than
   * two values, because a picker can never offer one: `NodeDefinitionSchema`
   * is parsed whole, so a codebook holding a one-value categorical attribute
   * drops the entity type out of the protocol context and the field editor
   * offers no attributes at all. A refusal written for that case could only
   * ever be dead.
   */
});

/**
 * Switching the input control an attribute is collected with, from the row.
 *
 * Datetime is the case that makes it more than a name change: the protocol
 * splits it into two variable schemas keyed on `component`, each a
 * `strictObject`, so what a `DatePicker` was configured with is not a key a
 * `RelativeDatePicker` may hold. The row's save has to move the settings block
 * with the control, exactly as the codebook editor's own save does.
 */
describe('switching the input control on a configured attribute', () => {
  const collectADateField = async (
    harness: ReturnType<typeof renderStageEditor>,
    parameters?: Readonly<Record<string, unknown>>,
  ) => {
    const variableId = seedDateAttribute(harness, parameters);
    // The premise, checked: a settings block that never arrived would leave
    // `takes the old control’s settings with it` asserting that nothing was
    // carried over from nothing.
    if (parameters !== undefined) {
      expect(asRecord(personVariables(harness)[variableId]).parameters).toEqual(
        parameters,
      );
    }
    await addFieldCollecting(harness, variableId, 'When did you first meet?');
    return variableId;
  };

  const switchToRelative = async (
    harness: ReturnType<typeof renderStageEditor>,
  ) => {
    const editing = await openField(harness, 'Edit field', 2);
    await harness.user.selectOptions(
      await editing.findByRole('combobox', { name: 'Input control' }),
      'RelativeDatePicker',
    );
    await harness.user.click(editing.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
  };

  it('control: switches while the attribute has no settings', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const variableId = await collectADateField(harness);

    await switchToRelative(harness);

    expect(asRecord(personVariables(harness)[variableId]).component).toBe(
      'RelativeDatePicker',
    );
  });

  it('takes the old control’s settings with it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const variableId = await collectADateField(harness, { type: 'year' });

    await switchToRelative(harness);

    const saved = asRecord(personVariables(harness)[variableId]);
    expect(saved.component).toBe('RelativeDatePicker');
    // The resolution belonged to the date picker: a relative picker's schema
    // is a `strictObject` of `anchor`/`before`/`after` and would refuse it.
    expect(Object.hasOwn(saved, 'parameters')).toBe(false);
  });

  it('shows the settings the attribute holds, and keeps them when the row is saved untouched', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const variableId = await collectADateField(harness, { type: 'year' });

    const editing = await openField(harness, 'Edit field', 2);
    const settings = within(
      await editing.findByRole('region', { name: 'Control settings' }),
    );
    expect(
      settings.getByRole('combobox', { name: 'Date resolution' }),
    ).toHaveValue('year');
    await harness.user.click(editing.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(asRecord(personVariables(harness)[variableId])).toMatchObject({
      component: 'DatePicker',
      parameters: { type: 'year' },
    });
  });
});

/**
 * Rebinding a row to a different attribute, and what happens to the control.
 *
 * The input control belongs to the ATTRIBUTE, so the answer to "how is this
 * collected?" changes the moment the row is pointed somewhere else. The row's
 * save writes that control back to whichever attribute is bound when it runs,
 * so a control left over from the previous binding is not a stale label: it is
 * a codebook write against an attribute the researcher never touched, and it
 * changes how that attribute is collected in every form that asks for it.
 */
describe('rebinding a form field to another attribute', () => {
  const inputControl = (dialog: ReturnType<typeof within>) =>
    dialog.getByRole('combobox', { name: 'Input control' });

  it('shows the newly chosen attribute’s own control, in both directions', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    collectNotesInATextArea(harness);

    const dialog = await openField(harness, 'Create new form field');

    await chooseAttributeById(harness.user, attributePicker(dialog), NOTES);
    expect(
      await dialog.findByRole('combobox', { name: 'Input control' }),
    ).toHaveValue('TextArea');

    // Both attributes are text, so both offer the same two controls and the
    // field is never unmounted between them: whatever the control says now is
    // what the row will write to `name`.
    await chooseAttributeById(harness.user, attributePicker(dialog), NAME);
    await waitFor(() => expect(inputControl(dialog)).toHaveValue('Text'));

    await chooseAttributeById(harness.user, attributePicker(dialog), NOTES);
    await waitFor(() => expect(inputControl(dialog)).toHaveValue('TextArea'));
  });

  it('does not rewrite the newly chosen attribute’s control in the codebook', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    collectNotesInATextArea(harness);

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(harness.user, attributePicker(dialog), NOTES);
    await dialog.findByRole('combobox', { name: 'Input control' });
    await chooseAttributeById(harness.user, attributePicker(dialog), NAME);
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'What are they called?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    // The researcher never touched the control, so nothing about how either
    // attribute is collected may have changed.
    expect(asRecord(personVariables(harness)[NAME]).component).toBe('Text');
    expect(asRecord(personVariables(harness)[NOTES]).component).toBe(
      'TextArea',
    );
  });

  /**
   * The same rule where there is no attribute yet: the last control chosen is
   * the one the create writes, because keeping the kind of a control the
   * researcher left behind would create a `number` collected with a `Text`
   * box, which the variable schema refuses outright.
   */
  it('makes the invented attribute the kind its input control collects, whichever control it ends on', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'household_size');
    const control = await dialog.findByRole('combobox', {
      name: 'Input control',
    });
    await harness.user.selectOptions(control, 'Text');
    await waitFor(() =>
      expect(dialog.getByText(saysTheTypeWillBe('Text'))).toBeVisible(),
    );

    await harness.user.selectOptions(control, 'Number');
    await waitFor(() =>
      expect(dialog.getByText(saysTheTypeWillBe('Number'))).toBeVisible(),
    );
    expect(inputControl(dialog)).toHaveValue('Number');

    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'How many people live there?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(savedAttribute(harness, 'household_size')?.[1]).toMatchObject({
      type: 'number',
      component: 'Number',
    });
  });
});

/**
 * A collaborator changing how the bound attribute is collected, under an open
 * row.
 *
 * The other half of the rebinding rule, and the same write either way: the row
 * saves its control to the CODEBOOK, so a control the row is still showing
 * after the codebook has moved is not a stale label — saving anything else in
 * the row puts it back, and the collaborator's change is undone in every form
 * that asks for the attribute, by a researcher who only rewrote a question.
 *
 * The row is not rebound, so nothing about which attribute this is has
 * changed: what changed is the codebook's own answer to a question the row is
 * showing on its behalf.
 */
describe('a control the collaborator changed under an open row', () => {
  const collectItWith = (
    harness: ReturnType<typeof renderStageEditor>,
    component: string,
  ) => {
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...personDocument(harness),
          variables: {
            ...protocolPersonVariables(harness),
            [RELATIONSHIP_TO_EGO]: {
              ...asRecord(
                protocolPersonVariables(harness)[RELATIONSHIP_TO_EGO],
              ),
              component,
            },
          },
        },
      },
    });
  };

  const inputControl = (dialog: ReturnType<typeof within>) =>
    dialog.getByRole('combobox', { name: 'Input control' });

  it('shows the new control, and saving the row leaves it alone', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    expect(
      await dialog.findByRole('combobox', { name: 'Input control' }),
    ).toHaveValue('Text');

    collectItWith(harness, 'TextArea');
    await waitFor(() => expect(inputControl(dialog)).toHaveValue('TextArea'));

    // An edit about the QUESTION, which is the whole point: the researcher
    // never went near the control.
    const question = dialog.getByRole('textbox', { name: 'Question text' });
    await harness.user.clear(question);
    await harness.user.type(question, 'How do you know this person?');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(
      asRecord(personVariables(harness)[RELATIONSHIP_TO_EGO]).component,
    ).toBe('TextArea');
  });

  /**
   * And the answer the researcher DID give stands, however the codebook moves
   * afterwards. The control the row shows is only the codebook's until they
   * answer it; from then on it is theirs, and a codebook that later happens to
   * agree with them does not turn it back into a value that may be overwritten.
   */
  it('keeps the control the researcher chose, whatever the codebook does next', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'TextArea',
    );

    // The collaborator arrives at the researcher's answer, and then leaves it.
    collectItWith(harness, 'TextArea');
    await waitFor(() => expect(inputControl(dialog)).toHaveValue('TextArea'));
    collectItWith(harness, 'Text');

    await waitFor(() => expect(inputControl(dialog)).toHaveValue('TextArea'));
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(
      asRecord(personVariables(harness)[RELATIONSHIP_TO_EGO]).component,
    ).toBe('TextArea');
  });
});

describe('a row whose codebook section goes', () => {
  const deleteThePersonType = (
    harness: ReturnType<typeof renderStageEditor>,
  ) => {
    harness.receiveCodebookUpdate({ node: { [PERSON]: null } });
  };

  it('takes the validation section down with the codebook it writes to', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    await harness.user.click(
      dialog.getByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Required answer' }),
    );

    deleteThePersonType(harness);

    // The rules belong to an attribute of a type that is no longer there, so
    // there is nothing left for the section to be about...
    await waitFor(() =>
      expect(dialog.queryByRole('switch', { name: 'Validation' })).toBeNull(),
    );
    // ...and the row dialog itself stays open, holding what the researcher was
    // writing, exactly as it does for the editors beside it.
    expect(
      dialog.getByRole('textbox', { name: 'Question text' }),
    ).toBeVisible();
  });

  /** And the other half: nothing new may be started. */
});

/**
 * An attribute offered beside the picker's create option.
 *
 * Attribute record keys are UUIDs (`VariableIdSchema`), whoever wrote the
 * protocol. The create option's value is deliberately not one, so the picker
 * never offers two options with one value, and choosing the real attribute
 * can never read as a request to invent one.
 */
describe('an attribute offered beside the create option', () => {
  const COLLIDING_ID = testVariableId('given_name_attribute');

  const giveThePersonThatAttribute = (
    harness: ReturnType<typeof renderStageEditor>,
  ) => {
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...personDocument(harness),
          variables: {
            ...protocolPersonVariables(harness),
            [COLLIDING_ID]: {
              name: 'nickname',
              type: 'text',
              component: 'Text',
            },
          },
        },
      },
    });
  };

  it('offers it once, as itself', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    giveThePersonThatAttribute(harness);

    const dialog = await openField(harness, 'Create new form field');

    const offered = await offeredAttributes(
      harness.user,
      attributePicker(dialog),
    );
    expect(offered.filter((value) => value === COLLIDING_ID)).toEqual([
      COLLIDING_ID,
    ]);
    // And an attribute the row is INVENTING is held under a value the codebook
    // could not have given an attribute even if a researcher had tried — so
    // choosing the real one above can never read as a request to invent one.
    await inventThroughThePicker(harness, dialog, 'given_name');
    const whileInventing = await offeredAttributes(
      harness.user,
      attributePicker(dialog),
    );
    expect(whileInventing.filter((value) => !isVariableId(value))).toHaveLength(
      1,
    );
    expect(whileInventing).toContain(COLLIDING_ID);
  });

  it('binds the field to it rather than inventing a second one', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    giveThePersonThatAttribute(harness);
    const before = Object.keys(personVariables(harness)).length;

    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(
      harness.user,
      attributePicker(dialog),
      COLLIDING_ID,
    );
    // The attribute exists, so its kind is settled: the control narrows to
    // the two a `text` attribute allows, where a row still inventing would be
    // offered the whole list.
    const control = await dialog.findByRole('combobox', {
      name: 'Input control',
    });
    expect(control).toHaveValue('Text');
    expect(
      within(control)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Text Input', 'Text Area']);
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'What do people call them?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(fieldsOf(await harness.submit()).at(-1)).toEqual({
      id: expect.any(String) as unknown as string,
      variable: COLLIDING_ID,
      prompt: en('What do people call them?'),
    });
    expect(Object.keys(personVariables(harness))).toHaveLength(before);
  });
});

/**
 * A row whose attribute stops being renderable while the researcher is in it.
 *
 * `COLLECTS_A_POSITION` above is the same rule met on arrival — a protocol
 * that already held an uncollectable attribute. These are the two ways a row
 * can arrive at it from a state that was fine: a collaborator deleting the
 * attribute, and a collaborator changing what kind of answer it holds. Both
 * leave the picker naming an id and no control to offer for it, which is where
 * a refusal used to be filed against `_component` — a field with nothing
 * mounted, no error region, and a dialog that would not close.
 */
describe('an attribute that stops being collectable under an open row', () => {
  /** The person type as it is now, minus one attribute. */
  const deleteFromTheCodebook = (
    harness: ReturnType<typeof renderStageEditor>,
    variableId: string,
  ) => {
    const { [variableId]: _removed, ...variables } =
      protocolPersonVariables(harness);
    harness.receiveCodebookUpdate({
      node: { [PERSON]: { ...personDocument(harness), variables } },
    });
  };

  const expectTheSaveWithheld = async (dialog: ReturnType<typeof within>) => {
    expect(await dialog.findByText(NO_WAY_TO_ANSWER)).toBeInTheDocument();
    const save = dialog.getByRole('button', { name: 'Save' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription(
      /This field’s attribute gives the participant no way to answer\./,
    );
  };

  it('says so when a collaborator deletes it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    // Nothing wrong yet: the attribute is a text box, and the row says so.
    expect(
      await dialog.findByRole('combobox', { name: 'Input control' }),
    ).toBeInTheDocument();

    deleteFromTheCodebook(harness, RELATIONSHIP_TO_EGO);

    await expectTheSaveWithheld(dialog);
    // Pressed anyway — `aria-disabled` announces, it does not prevent — and
    // the draft is still on screen with the reason above it.
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(dialog.getByText(NO_WAY_TO_ANSWER)).toBeInTheDocument();
  });

  it('says so when a collaborator changes what it records', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    await dialog.findByRole('combobox', { name: 'Input control' });

    // Answered on a map rather than in a form, so no form control can
    // collect it.
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...personDocument(harness),
          variables: {
            ...protocolPersonVariables(harness),
            [RELATIONSHIP_TO_EGO]: {
              name: 'relationship_to_ego',
              type: 'location',
            },
          },
        },
      },
    });

    await expectTheSaveWithheld(dialog);
  });

  /**
   * And the way out, from the deleted case: the id the row still names is the
   * only thing keeping the refusal, so choosing another attribute lifts it and
   * the row commits.
   *
   * Bound to an attribute the codebook already collects with a text box, so
   * the row's save asks the host for nothing.
   */
  it('gives the save back when the row is bound somewhere else', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    await dialog.findByRole('combobox', { name: 'Input control' });
    deleteFromTheCodebook(harness, RELATIONSHIP_TO_EGO);
    await dialog.findByText(NO_WAY_TO_ANSWER);

    await chooseAttributeById(harness.user, attributePicker(dialog), NAME);
    await waitFor(() =>
      expect(dialog.queryByText(NO_WAY_TO_ANSWER)).toBeNull(),
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(fieldsOf(await harness.submit())).toEqual([
      {
        id: ALTER_FORM_FIELD_IDS[0],
        variable: NAME,
        prompt: en("What is this person's relationship to you?"),
      },
      {
        id: ALTER_FORM_FIELD_IDS[1],
        variable: FLAGGED,
        prompt: en('Does this person have this attribute?'),
      },
    ]);
  });
});

/**
 * A list entry that is not a field at all.
 *
 * Nothing in the editor can author one — every route through this section
 * writes a record — so it stands for the protocol that arrives holding one: an
 * import, a migration, or another session. The schema refuses such a stage
 * (`FormFieldSchema`), so the save fails whatever this section says; what the
 * section owes the researcher is the reason, in the place they are looking,
 * rather than a list that reports itself complete while the save is refused
 * somewhere else.
 */
describe('a form whose list holds something that is not a field', () => {
  const WITH_A_MALFORMED_ENTRY = {
    id: fixtureStageId('alter-form-1'),
    type: 'AlterForm',
    fields: {
      ...loadFixtureStage('alter-form-1').fields,
      form: {
        fields: [
          {
            id: testId('field-1'),
            variable: RELATIONSHIP_TO_EGO,
            prompt: en('How do you know them?'),
          },
          null,
        ],
      },
    },
  } as const;

  it('says so above the list, and refuses the save', async () => {
    const harness = renderStageEditor({
      stage: WITH_A_MALFORMED_ENTRY,
      sections: <FormFieldsSection subject="node" />,
    });

    expect(await harness.submit()).toBeNull();
    expect(screen.getByText(NOT_A_FIELD)).toBeInTheDocument();
  });
});

/**
 * A whole list that is not a list.
 *
 * Worse than a single unshowable entry, and from the same protocols: the
 * shared list has no entries at all to turn into rows, so the researcher is
 * looking at a form that reports itself finished while the schema refuses the
 * stage. A string or an object left where the list belongs is malformed, and
 * gets the sentence a `null` row gets.
 */
describe('a form whose list is not a list', () => {
  it('says so of a required form too, rather than asking for a first field', async () => {
    const harness = renderStageEditor({
      stage: {
        id: fixtureStageId('alter-form-1'),
        type: 'AlterForm',
        fields: {
          ...loadFixtureStage('alter-form-1').fields,
          form: { fields: RELATIONSHIP_TO_EGO },
        },
      },
      sections: <FormFieldsSection subject="node" />,
    });

    expect(await harness.submit()).toBeNull();
    expect(screen.getByText(NOT_A_FIELD)).toBeInTheDocument();
    // Adding a field would not repair this stage — the value the protocol
    // holds has to come out first — so the sentence that asks for one would
    // send the researcher somewhere that cannot help.
    expect(
      screen.queryByText('You must create at least one item.'),
    ).not.toBeInTheDocument();
  });
});

/**
 * A field the list CAN show and the schema still refuses.
 *
 * The rule above is about an entry the section cannot turn into a row at all.
 * This is the other half: a record carrying a key `FormFieldSchema` does not
 * have, or an `id` that is not a string — the same protocols leave both, and
 * `isRecord` admits them on purpose. They become rows, they can be read, and
 * they can be taken out, so the section says nothing of its own about them:
 * the schema is what a form field means, and its refusal arrives on this
 * section when the researcher saves, in the editor's own words rather than in
 * the schema's.
 *
 * Written down because the alternatives are both worse than they look. A
 * permitted-key check here would be a second copy of `FormFieldSchema` that
 * drifts the day an optional key is added to it — the editor would refuse a
 * field the protocol accepts. And stripping the key in `normalizeFormField`
 * would throw away stored protocol data on a save the researcher asked for
 * something else, on exactly the rows they happen to open, while leaving every
 * row they do not touch refused.
 */
describe('a stored field the schema refuses for its own shape', () => {
  const outlineEntry = (harness: ReturnType<typeof renderStageEditor>) =>
    harness.outline().map(({ title, state }) => `${title}${state}`);

  const alterFormHolding = (fields: readonly Record<string, unknown>[]) => ({
    id: fixtureStageId('alter-form-1'),
    type: 'AlterForm' as const,
    fields: {
      ...loadFixtureStage('alter-form-1').fields,
      form: { fields },
    },
  });

  /** A field of the fixture's own form, plus a key no form field has. */
  const CARRIES_AN_UNKNOWN_KEY = {
    id: testId('field-2'),
    variable: FLAGGED,
    prompt: en('Does this person have this attribute?'),
    notAThing: 'left behind by a half-applied migration',
  };

  const RELATIONSHIP = {
    id: testId('field-1'),
    variable: RELATIONSHIP_TO_EGO,
    prompt: en('What is this person’s relationship to you?'),
  };

  it('names the fault on this section rather than on the stage', async () => {
    const harness = renderStageEditor({
      stage: alterFormHolding([CARRIES_AN_UNKNOWN_KEY]),
      sections: <FormFieldsSection subject="node" />,
    });

    expect(await harness.submit()).toBeNull();
    await waitFor(() =>
      expect(outlineEntry(harness)).toEqual([
        'Form configurationHas a problem. Form fields holds settings this stage does not have.',
      ]),
    );
  });

  it('says the same of an id that is not a string', async () => {
    const harness = renderStageEditor({
      stage: alterFormHolding([{ ...RELATIONSHIP, id: 42 }]),
      sections: <FormFieldsSection subject="node" />,
    });

    expect(await harness.submit()).toBeNull();
    await waitFor(() =>
      expect(outlineEntry(harness)).toEqual([
        'Form configurationHas a problem. Form fields holds the wrong kind of value.',
      ]),
    );
  });

  it('shows the row, and refuses the save the schema refuses', async () => {
    const harness = renderStageEditor({
      stage: alterFormHolding([CARRIES_AN_UNKNOWN_KEY]),
      sections: <FormFieldsSection subject="node" />,
    });

    expect(
      await screen.findByRole('button', { name: 'Edit field' }),
    ).toBeInTheDocument();
    expect(await harness.submit()).toBeNull();
    // Not the sentence for an entry that cannot be shown: there is a row here,
    // and it is the researcher's to remove.
    expect(screen.queryByText(NOT_A_FIELD)).not.toBeInTheDocument();
  });

  it('is repaired by removing the field, which the researcher can do', async () => {
    const harness = renderStageEditor({
      stage: alterFormHolding([RELATIONSHIP, CARRIES_AN_UNKNOWN_KEY]),
      sections: <FormFieldsSection subject="node" />,
    });

    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Delete field' }),
      ).toHaveLength(2),
    );
    const remove = screen.getAllByRole('button', { name: 'Delete field' })[1];
    if (remove === undefined) throw new Error('There is no second field.');
    await harness.user.click(remove);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Delete field' }),
    );

    expect(fieldsOf(await harness.submit())).toEqual([RELATIONSHIP]);
    await waitFor(() =>
      expect(outlineEntry(harness)).toEqual(['Form configurationFinished']),
    );
  });

  it('does not silently strip the key when the row itself is saved', async () => {
    const harness = renderStageEditor({
      stage: alterFormHolding([CARRIES_AN_UNKNOWN_KEY]),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field');
    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    // The protocol still holds what it held: a row editor is not the place a
    // researcher agrees to lose stored data.
    expect(await harness.submit()).toBeNull();
    await waitFor(() =>
      expect(outlineEntry(harness)).toEqual([
        'Form configurationHas a problem. Form fields holds settings this stage does not have.',
      ]),
    );
  });
});

/**
 * An attribute answered on a scale is its two end labels.
 *
 * `REQUIRED_PARAMETERS` makes both of them settings the codebook editor
 * refuses to save without, for the reason a categorical attribute needs two
 * values: a slider with nothing written at either end asks the participant to
 * place themselves on a line that means nothing. Invented from a name and the
 * slider alone, that is exactly what the interview would render — the schema
 * takes a scalar with no `parameters` at all — so the row sends the researcher
 * to the editor that authors both, as it already does for a list of values.
 */
/**
 * The two words a yes-or-no answer offers, for an attribute the row is still
 * inventing.
 *
 * Architect rendered its "Boolean values" section for an attribute being
 * invented as well as for one that exists
 * (`Form/VariableDefinitionFields.tsx` is the same component either way), and
 * "edited where the question is asked, except immediately after you invent
 * it" is a rule with a hole in it. There is no record to write them against
 * while they are being authored, so they are held on the row and go into the
 * create — the same shape the rules beside them take.
 */
describe('the answers a boolean a field is inventing offers', () => {
  const inventBoolean = async (
    harness: ReturnType<typeof renderStageEditor>,
    control = 'Boolean',
  ) => {
    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'nickname');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      control,
    );
    return dialog;
  };

  const addTheRow = async (
    harness: ReturnType<typeof renderStageEditor>,
    dialog: RowDialog,
  ) => {
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Do they live nearby?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
  };

  it('writes both answers with the create, from the row that asked for them', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await inventBoolean(harness);
    const answers = within(
      await dialog.findByRole('region', { name: 'Boolean values' }),
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “true”' }),
      'Nearby',
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “false”' }),
      'Further away',
    );

    // Nothing written yet: the row's own save is what creates the attribute,
    // and the answers go with it rather than in a second write afterwards.
    expect(inventedNickname(harness)).toBeUndefined();

    await addTheRow(harness, dialog);

    const created = await waitFor(() => {
      const entry = inventedNickname(harness);
      if (entry === undefined) throw new Error('the attribute was not created');
      return entry;
    });
    expect(created[1]).toMatchObject({
      name: 'nickname',
      type: 'boolean',
      component: 'Boolean',
      options: [
        { label: en('Nearby'), value: true },
        { label: en('Further away'), value: false },
      ],
    });
  });

  /**
   * Which of the two answers is drawn in red is part of what the pair says,
   * and the switch that decides it is beside the words that name it — so it
   * has to reach the attribute the same way the words do. Read back off the
   * create rather than off the switch, because a switch that shows itself on
   * while the list behind it holds nothing is exactly the failure.
   */
  it('writes which answer is styled as the negative one', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await inventBoolean(harness);
    const answers = within(
      await dialog.findByRole('region', { name: 'Boolean values' }),
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “true”' }),
      'Nearby',
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “false”' }),
      'Further away',
    );
    const negative = answers.getByRole('switch', {
      name: 'Style “false” as negative',
    });
    await harness.user.click(negative);
    await waitFor(() => expect(negative).toBeChecked());

    await addTheRow(harness, dialog);

    const created = await waitFor(() => {
      const entry = inventedNickname(harness);
      if (entry === undefined) throw new Error('the attribute was not created');
      return entry;
    });
    expect(created[1]).toMatchObject({
      options: [
        { label: en('Nearby'), value: true },
        { label: en('Further away'), value: false, negative: true },
      ],
    });
  });

  /**
   * Naming neither answer is a real answer: an attribute that names none is
   * offered to the participant as Yes and No, which the schema spells as no
   * `options` key at all — so the create must not stamp a blank pair on it.
   */
  it('writes no answers at all when the researcher named neither', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await inventBoolean(harness);
    const answers = within(
      await dialog.findByRole('region', { name: 'Boolean values' }),
    );
    // Written and then cleared, which is what makes this about the rule rather
    // than about a control nobody touched: the row is now holding a pair of
    // blank answers, and a blank pair stamped on the attribute is a control
    // with two buttons the participant cannot read.
    const positive = answers.getByRole('textbox', {
      name: 'Label for “true”',
    });
    await harness.user.type(positive, 'Nearby');
    await harness.user.clear(positive);

    await addTheRow(harness, dialog);

    const created = await waitFor(() => {
      const entry = inventedNickname(harness);
      if (entry === undefined) throw new Error('the attribute was not created');
      return entry;
    });
    expect(Object.hasOwn(asRecord(created[1]), 'options')).toBe(false);
  });

  /**
   * And only a yes-or-no answer: an attribute that IS a list of answers is
   * authored in the codebook's own editor, which creates it whole, so a second
   * list beside it would be a second place to write the same values.
   */
  it('offers no answers for a kind that is not a yes-or-no question', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await inventBoolean(harness, 'Text');

    await dialog.findByRole('textbox', { name: 'Question text' });
    expect(dialog.queryByRole('region', { name: 'Boolean values' })).toBeNull();
    expect(dialog.queryByRole('region', { name: 'Choice values' })).toBeNull();
  });

  /**
   * A toggle is a switch that is on or off, and its variable schema has no
   * `options` key at all — so the words go off the screen with the control
   * that would have shown them.
   */
  it('offers no answers once the control is a toggle', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await inventBoolean(harness);
    await dialog.findByRole('region', { name: 'Boolean values' });

    await harness.user.selectOptions(
      dialog.getByRole('combobox', { name: 'Input control' }),
      'Toggle',
    );

    await waitFor(() =>
      expect(
        dialog.queryByRole('region', { name: 'Boolean values' }),
      ).toBeNull(),
    );
  });
});

/**
 * The rules for an attribute the row is still inventing.
 *
 * Architect authors them in this same dialog and writes them with the create
 * (`Form/fieldCommit.ts:168-172`). The package offered them only once the
 * attribute existed — `canEditRules` asked whether the picker named anything
 * the codebook holds — so a researcher who had just said this answer is a
 * person's name had to save the row, reopen it, and find the rules in a second
 * dialog to say the answer is required. The row's create is deferred, so there
 * is no id to write rules against while they are being authored: they are held
 * on the row and go into the create.
 */
describe('rules for the attribute a field is inventing', () => {
  const startInventing = async (
    harness: ReturnType<typeof renderStageEditor>,
    control: string,
  ) => {
    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'nickname');
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      control,
    );
    return dialog;
  };

  it('offers them before the attribute exists, and writes them with it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'Text');
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Required answer' }),
    );

    // Nothing has been written: there is no attribute to write to yet, and
    // the row is what creates it. The rule stays on screen where it was made.
    expect(
      screen.getByRole('switch', { name: 'Required answer' }),
    ).toBeChecked();
    expect(inventedNickname(harness)).toBeUndefined();

    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'What do people call them?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const created = inventedNickname(harness);
    expect(created?.[1]).toMatchObject({
      name: 'nickname',
      type: 'text',
      validation: { required: true },
    });

    // And the rules were the CODEBOOK's the whole time: what the row carried
    // them in is working state of the dialog, and the form field holds the
    // three things a form field holds.
    expect(fieldsOf(await harness.submit()).at(-1)).toEqual({
      id: expect.any(String) as unknown as string,
      variable: created?.[0],
      prompt: en('What do people call them?'),
    });
  });

  it('offers rules for an attribute whose answers are a list', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'CheckboxGroup');

    expect(
      await dialog.findByRole('switch', { name: 'Validation' }),
    ).toBeInTheDocument();
    expect(
      dialog.queryByRole('button', { name: /Create this attribute/ }),
    ).toBeNull();
  });

  /**
   * The input control is one the researcher can go back to, and the kind of
   * answer goes with it. The rules are held on the row rather than on an
   * attribute, so they outlive the kind they were written about unless
   * something moves them.
   *
   * Every variable schema's `validation` is picked from its own kind's rule
   * set, so a rule the new kind does not accept is refused by the create; and
   * a rules editor opened on the new kind lists that kind's rules alone, so
   * the researcher cannot switch the offending one off either. Left on the
   * row, it is a field that can neither be added nor corrected. The draft
   * follows the kind instead, by the same reading the codebook editor's own
   * type control makes.
   */
  it('drops a rule the new kind of answer cannot take, and says which', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'Text');
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Required answer' }),
    );
    await harness.user.click(
      screen.getByRole('switch', { name: 'Minimum text length' }),
    );

    await harness.user.selectOptions(
      dialog.getByRole('combobox', { name: 'Input control' }),
      'Number',
    );

    // Said, because the researcher wrote it: a rule that disappeared between
    // one control and the next is a change to their work.
    expect(
      await dialog.findByText(
        'Changing the kind of answer removed a rule that does not carry over: Minimum text length.',
      ),
    ).toBeInTheDocument();

    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'How many people live there?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    // The row saved, and what it wrote is the rule a number answer does take.
    expect(inventedNickname(harness)?.[1]).toEqual({
      name: 'nickname',
      type: 'number',
      component: 'Number',
      validation: { required: true },
    });
  });

  /**
   * A comparison rule names another attribute rather than a value, and none of
   * them carries across a change of kind: the attribute a rule points at was
   * comparable with the kind the rule was written for, and may not be with the
   * next one. That is an answer about a kind that MOVED — asked of a draft the
   * researcher has just written against the kind the row holds now, it would
   * take the rule away the moment it landed, leaving a control that offers
   * `sameAs` and a row that deletes it.
   */
  it('writes a comparison rule the row has just been given', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'Text');
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', {
        name: 'Same as another attribute',
      }),
    );
    await harness.user.selectOptions(
      screen.getByRole('combobox', { name: 'Same as another attribute' }),
      COMPOSER_NAME,
    );

    // And nothing is said about a change of kind the researcher never made.
    expect(
      dialog.queryByText(/Changing the kind of answer removed/),
    ).toBeNull();

    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'What do people call them?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(inventedNickname(harness)?.[1]).toEqual({
      name: 'nickname',
      type: 'text',
      component: 'Text',
      validation: { sameAs: COMPOSER_NAME },
    });
  });

  /**
   * The notice ends at the act that answers it: a save of the rules editor,
   * which is the researcher looking at the draft the row holds now. Left
   * standing past that it would report a loss that has been made good — a rule
   * sitting in the editor under a sentence saying it was removed. A change of
   * kind that takes MORE away is not an end but the same report about a new
   * loss, so it replaces what the notice names.
   */
  it('takes the notice down once the rules editor has saved, and names the newest loss', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'Text');
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Minimum text length' }),
    );

    await harness.user.selectOptions(
      dialog.getByRole('combobox', { name: 'Input control' }),
      'Number',
    );
    expect(
      await dialog.findByText(
        'Changing the kind of answer removed a rule that does not carry over: Minimum text length.',
      ),
    ).toBeInTheDocument();

    // Written again, under the kind that takes it: the researcher has now seen
    // the draft the row holds, so there is nothing left to report. The section
    // stays open across the change of kind — only the rules on offer change —
    // so the rule for a number is already in front of them.
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Minimum value' }),
    );
    await waitFor(() =>
      expect(
        dialog.queryByText(/Changing the kind of answer removed/),
      ).toBeNull(),
    );

    // The kind moves again, and the rule written for a number goes with it —
    // which is the notice's own subject, said again about this change.
    await harness.user.selectOptions(
      dialog.getByRole('combobox', { name: 'Input control' }),
      'Text',
    );
    expect(
      await dialog.findByText(
        'Changing the kind of answer removed a rule that does not carry over: Minimum value.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * A change of kind that takes nothing away is not an answer to the notice:
   * it has shown the researcher nothing, and the rules they wrote are still
   * gone. Ending the notice there loses the only record of the loss — a
   * mis-selection corrected straight back to the kind it started on would take
   * the rules with it and say nothing at all.
   */
  it('leaves the notice standing through a change of kind that drops nothing', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'Text');
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Minimum text length' }),
    );

    const control = dialog.getByRole('combobox', { name: 'Input control' });
    await harness.user.selectOptions(control, 'Number');
    expect(
      await dialog.findByText(
        'Changing the kind of answer removed a rule that does not carry over: Minimum text length.',
      ),
    ).toBeInTheDocument();

    // The draft is empty now, so a yes/no answer takes nothing off it — and
    // the rule the researcher wrote is still missing, which is what the
    // sentence is for.
    await harness.user.selectOptions(control, 'Boolean');
    expect(control).toHaveValue('Boolean');
    expect(
      dialog.getByText(
        'Changing the kind of answer removed a rule that does not carry over: Minimum text length.',
      ),
    ).toBeInTheDocument();

    // Including the correction back to where it started: the control is the
    // one the rule was written for, and the rule is not there.
    await harness.user.selectOptions(control, 'Text');
    expect(control).toHaveValue('Text');
    expect(
      dialog.getByText(
        'Changing the kind of answer removed a rule that does not carry over: Minimum text length.',
      ),
    ).toBeInTheDocument();

    // Written again, under the kind that takes it: the researcher has looked
    // at the draft the row holds, so there is nothing left to report.
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Minimum text length' }),
    );
    await waitFor(() =>
      expect(
        dialog.queryByText(/Changing the kind of answer removed/),
      ).toBeNull(),
    );
  });

  /**
   * The other end of the notice: the row leaving the invention. The draft it
   * reports on belongs to an attribute that is no longer being invented, so
   * the sentence has nothing left to be about — and an attribute the codebook
   * already holds carries its own rules, which this never described.
   */
  it('takes the notice down when the row picks an attribute instead', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'Text');
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Minimum text length' }),
    );

    await harness.user.selectOptions(
      dialog.getByRole('combobox', { name: 'Input control' }),
      'Number',
    );
    expect(
      await dialog.findByText(
        'Changing the kind of answer removed a rule that does not carry over: Minimum text length.',
      ),
    ).toBeInTheDocument();

    await chooseAttributeById(harness.user, attributePicker(dialog), AGE);
    expect(collectedAttributeName(dialog, 'age')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        dialog.queryByText(/Changing the kind of answer removed/),
      ).toBeNull(),
    );
  });

  it('carries the rules written for a list of answers into its create', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventing(harness, 'CheckboxGroup');
    await harness.user.click(
      await dialog.findByRole('switch', { name: 'Validation' }),
    );
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Required answer' }),
    );
    await addInlineValue(harness, 'At home', 'home');
    await addInlineValue(harness, 'At work', 'work');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    const created = await waitFor(() => {
      const entry = savedAttribute(harness, 'nickname');
      if (entry === undefined) throw new Error('the attribute was not created');
      return entry;
    });
    expect(created[1]).toMatchObject({
      type: 'categorical',
      component: 'CheckboxGroup',
      validation: { required: true },
      options: [
        { id: MINTED_ID, label: en('At home'), value: 'home' },
        { id: MINTED_ID, label: en('At work'), value: 'work' },
      ],
    });
  });

  /** And a row that has not chosen a control has no kind, so it has no rules. */
  it('offers none until the input control is chosen', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'nickname');

    expect(
      await dialog.findByRole('combobox', { name: 'Input control' }),
    ).toHaveValue('');
    expect(dialog.queryByRole('switch', { name: 'Validation' })).toBeNull();
  });
});

describe('inventing an attribute whose control takes settings', () => {
  const startInventingWith = async (
    harness: ReturnType<typeof renderStageEditor>,
    name: string,
    control: string,
  ) => {
    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, name);
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      control,
    );
    return dialog;
  };

  it('shows a visual analog scale’s end labels inline', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventingWith(
      harness,
      'closeness',
      'VisualAnalogScale',
    );
    const settings = within(
      await dialog.findByRole('region', { name: 'Control settings' }),
    );

    expect(
      settings.getByRole('textbox', { name: 'Minimum label' }),
    ).toBeInTheDocument();
    expect(
      settings.getByRole('textbox', { name: 'Maximum label' }),
    ).toBeInTheDocument();
    expect(
      dialog.queryByRole('button', { name: /Create this attribute/ }),
    ).toBeNull();
  });

  it('writes both labels onto the attribute, and binds the field to it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventingWith(
      harness,
      'closeness',
      'VisualAnalogScale',
    );
    const settings = within(
      await dialog.findByRole('region', { name: 'Control settings' }),
    );
    await harness.user.type(
      settings.getByRole('textbox', { name: 'Minimum label' }),
      'Not at all close',
    );
    await harness.user.type(
      settings.getByRole('textbox', { name: 'Maximum label' }),
      'As close as can be',
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'How close are you?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const created = savedAttribute(harness, 'closeness');
    expect(created?.[1]).toEqual({
      name: 'closeness',
      type: 'scalar',
      component: 'VisualAnalogScale',
      parameters: {
        minLabel: en('Not at all close'),
        maxLabel: en('As close as can be'),
      },
    });
    expect(fieldsOf(await harness.submit()).at(-1)).toEqual({
      id: expect.any(String) as unknown as string,
      variable: created?.[0],
      prompt: en('How close are you?'),
    });
  });

  it('refuses a scale whose end labels are missing', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventingWith(
      harness,
      'closeness',
      'VisualAnalogScale',
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'How close are you?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));

    expect(
      (await dialog.findAllByText('Write what the low end of the scale means.'))
        .length,
    ).toBeGreaterThan(0);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(savedAttribute(harness, 'closeness')).toBeUndefined();
  });

  it('shows a relative date picker’s anchor and window inline, and creates the attribute with them', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await startInventingWith(
      harness,
      'last_contact',
      'RelativeDatePicker',
    );
    const settings = within(
      await dialog.findByRole('region', { name: 'Control settings' }),
    );
    expect(settings.getByLabelText('Anchor date')).toBeInTheDocument();
    expect(
      settings.queryByRole('combobox', { name: 'Date resolution' }),
    ).toBeNull();
    await harness.user.type(settings.getByLabelText('Days before'), '30');
    await harness.user.type(settings.getByLabelText('Days after'), '7');
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'When did you last speak?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(savedAttribute(harness, 'last_contact')?.[1]).toEqual({
      name: 'last_contact',
      type: 'datetime',
      component: 'RelativeDatePicker',
      parameters: { before: 30, after: 7 },
    });
  });
});

describe('a row whose attribute is deleted', () => {
  const deleteFlagged = (harness: ReturnType<typeof renderStageEditor>) => {
    const { [FLAGGED]: _removed, ...variables } =
      protocolPersonVariables(harness);
    harness.receiveCodebookUpdate({
      node: { [PERSON]: { ...personDocument(harness), variables } },
    });
  };

  /**
   * The rules are the attribute's own, so an attribute that is gone has no
   * rules to show: the section goes with it rather than standing over nothing.
   * And the row says nothing about it either — the sentence about a deleted
   * attribute belongs to an editor that is still open on one.
   */
  it('takes the validation section down with the attribute it rules', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Edit field', 1);
    expect(dialog.getByRole('switch', { name: 'Validation' })).toBeVisible();

    deleteFlagged(harness);

    await waitFor(() =>
      expect(dialog.queryByRole('switch', { name: 'Validation' })).toBeNull(),
    );
    expect(
      screen.queryByText(
        'This attribute is no longer in the codebook, so these changes cannot be saved.',
      ),
    ).toBeNull();
  });
});

/**
 * What the row's save writes onto the attribute it finally collects, over
 * every route its binding can take to get there.
 *
 * One rule, which is why these are one table rather than a test per route: the
 * control a row saves is the one the researcher chose while it was collecting
 * THAT attribute, and otherwise the attribute's own — the first control its
 * kind of answer offers, where it has none yet. The row's save writes to the
 * CODEBOOK, so a control carried in from an earlier binding is not a stale
 * label on screen: it changes how that attribute is collected in every form
 * that asks for it, out of a save the researcher made about a question.
 *
 * A field's value survives a rebinding and even an unmount (`registerField`
 * prefers a dormant value over the initial one it is handed), so every route
 * here that passes through the sentinel is a route where whatever remembers
 * the binding has to outlive whatever the field is showing.
 */
describe('the control a row saves for the attribute it finally collects', () => {
  /** Resolves the attribute the row ended up collecting, after the save. */
  type Collected = () => string;

  type Route = (
    harness: ReturnType<typeof renderStageEditor>,
    dialog: RowDialog,
  ) => Promise<Collected>;

  const chooseAttribute = (
    harness: ReturnType<typeof renderStageEditor>,
    dialog: RowDialog,
    value: string,
  ) => chooseAttributeById(harness.user, attributePicker(dialog), value);

  const chooseControl = async (
    harness: ReturnType<typeof renderStageEditor>,
    dialog: RowDialog,
    value: string,
  ) =>
    harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      value,
    );

  const created = (
    harness: ReturnType<typeof renderStageEditor>,
    name: string,
  ): Collected => {
    return () => {
      const entry = savedAttribute(harness, name);
      if (entry === undefined) {
        throw new Error(`“${name}” was never created`);
      }
      return entry[0];
    };
  };

  /**
   * The answer every route below has to leave behind: a control chosen for the
   * attribute the row starts on, and the OTHER one that attribute offers, so a
   * control that was simply never reset cannot pass as one that followed the
   * binding.
   */
  const chooseAControlForTheSeededAttribute = async (
    harness: ReturnType<typeof renderStageEditor>,
    dialog: RowDialog,
  ) => {
    await chooseAttribute(harness, dialog, SEEDED_CONTACT_SETTING);
    await chooseControl(harness, dialog, 'ToggleButtonGroup');
  };

  /** Invents an attribute of this name, collected with this control. */
  const inventCollectedWith = async (
    harness: ReturnType<typeof renderStageEditor>,
    dialog: RowDialog,
    attributeName: string,
    control: string,
  ) => {
    await inventThroughThePicker(harness, dialog, attributeName);
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      control,
    );
  };

  const ROUTES: readonly Readonly<{
    name: string;
    route: Route;
    /** What the codebook must hold for the attribute the row collects. */
    saves: string;
  }>[] = [
    {
      name: 'the attribute’s own, where the researcher chose nothing',
      route: async (harness, dialog) => {
        await chooseAttribute(harness, dialog, SEEDED_CONTACT_SETTING);
        await dialog.findByRole('combobox', { name: 'Input control' });
        return () => SEEDED_CONTACT_SETTING;
      },
      saves: 'CheckboxGroup',
    },
    {
      name: 'the researcher’s own choice, on the attribute they chose it for',
      route: async (harness, dialog) => {
        await chooseAControlForTheSeededAttribute(harness, dialog);
        return () => SEEDED_CONTACT_SETTING;
      },
      saves: 'ToggleButtonGroup',
    },
    {
      name: 'the newly bound attribute’s own, after a rebinding',
      route: async (harness, dialog) => {
        await chooseAControlForTheSeededAttribute(harness, dialog);
        await chooseAttribute(harness, dialog, NOTES);
        return () => NOTES;
      },
      saves: 'TextArea',
    },
    {
      name: 'the control chosen for an attribute invented from a name',
      route: async (harness, dialog) => {
        await chooseAControlForTheSeededAttribute(harness, dialog);
        await inventCollectedWith(harness, dialog, 'nickname', 'Text');
        return created(harness, 'nickname');
      },
      saves: 'Text',
    },
    {
      name: 'the control chosen for an attribute invented with its values',
      route: async (harness, dialog) => {
        await chooseAControlForTheSeededAttribute(harness, dialog);
        await inventCollectedWith(
          harness,
          dialog,
          'meeting_place',
          'CheckboxGroup',
        );
        await addInlineValue(harness, 'At home', 'home');
        await addInlineValue(harness, 'At work', 'work');
        return created(harness, 'meeting_place');
      },
      saves: 'CheckboxGroup',
    },
    {
      name: 'the choice made again for that invention, within its kind',
      route: async (harness, dialog) => {
        await chooseAControlForTheSeededAttribute(harness, dialog);
        await inventCollectedWith(
          harness,
          dialog,
          'meeting_place',
          'CheckboxGroup',
        );
        await addInlineValue(harness, 'At home', 'home');
        await addInlineValue(harness, 'At work', 'work');
        await chooseControl(harness, dialog, 'ToggleButtonGroup');
        return created(harness, 'meeting_place');
      },
      saves: 'ToggleButtonGroup',
    },
    {
      name: 'the only control a scale offers, which is not the one carried in',
      route: async (harness, dialog) => {
        await chooseAControlForTheSeededAttribute(harness, dialog);
        await inventCollectedWith(
          harness,
          dialog,
          'closeness',
          'VisualAnalogScale',
        );
        const settings = within(
          await dialog.findByRole('region', { name: 'Control settings' }),
        );
        await harness.user.type(
          settings.getByRole('textbox', { name: 'Minimum label' }),
          'Not at all close',
        );
        await harness.user.type(
          settings.getByRole('textbox', { name: 'Maximum label' }),
          'As close as can be',
        );
        return created(harness, 'closeness');
      },
      saves: 'VisualAnalogScale',
    },
    {
      name: 'the next binding’s own, after an invention the researcher abandoned',
      route: async (harness, dialog) => {
        await chooseAControlForTheSeededAttribute(harness, dialog);
        await inventCollectedWith(
          harness,
          dialog,
          'meeting_place',
          'CheckboxGroup',
        );
        await addInlineValue(harness, 'At home', 'home');
        await chooseAttribute(harness, dialog, NOTES);
        return () => NOTES;
      },
      saves: 'TextArea',
    },
  ];

  /** How the two seeded attributes are collected before any of this runs. */
  const SEEDED = {
    [SEEDED_CONTACT_SETTING]: 'CheckboxGroup',
    [NOTES]: 'TextArea',
  } as const;

  it.each(ROUTES)('$name', async ({ route, saves }) => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    seedContactSetting(harness);
    collectNotesInATextArea(harness);

    const dialog = await openField(harness, 'Create new form field');
    const collected = await route(harness, dialog);

    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      'Where do you usually meet?',
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    const variableId = collected();
    // The premise of every assertion below: this is the attribute the row
    // ended up collecting, so this is the one its save may write to.
    expect(fieldsOf(await harness.submit()).at(-1)).toMatchObject({
      variable: variableId,
    });
    expect(asRecord(personVariables(harness)[variableId]).component).toBe(
      saves,
    );

    // And nothing the row stopped collecting was written to on the way: a
    // control carried out of an abandoned binding is a change to how another
    // form asks for that attribute.
    Object.entries(SEEDED)
      .filter(([id]) => id !== variableId)
      .forEach(([id, component]) => {
        expect(asRecord(personVariables(harness)[id]).component).toBe(
          component,
        );
      });
  });
});

/**
 * The preview beside the fields, as the researcher meets it.
 *
 * `FieldPreviewPane.test.tsx` holds the pane to what it renders from a draft
 * it is handed; these are about the dialog it is mounted in — the two regions
 * a researcher moves between, the draft reaching it without the row reporting
 * anything, and the trial answer going nowhere near what the row commits.
 */
describe('the live preview beside a form field’s settings', () => {
  const FOLLOW_UP = testVariableId('seeded-follow-up');
  const QUESTION = 'Should we follow up?';

  /**
   * A boolean attribute a form may collect, handed over by the host.
   *
   * The fixture's own two booleans are written unvalidated by a sociogram, so
   * the picker offers neither — and a boolean is what these tests want,
   * because its two controls are the pair whose rendered roles differ most
   * plainly (a Yes/No group against a switch) and its answers are authored in
   * the codebook's own editor rather than the row's.
   */
  const seedFollowUp = (harness: ReturnType<typeof renderStageEditor>) => {
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...personDocument(harness),
          variables: {
            ...protocolPersonVariables(harness),
            [FOLLOW_UP]: {
              name: 'follow_up',
              type: 'boolean',
              component: 'Boolean',
            },
          },
        },
      },
    });
  };

  const collectFollowUp = async (
    harness: ReturnType<typeof renderStageEditor>,
  ) => {
    seedFollowUp(harness);
    await addFieldCollecting(harness, FOLLOW_UP, QUESTION);
    return openField(harness, 'Edit field', 2);
  };

  it('offers the fields and the preview as two named regions', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    await openField(harness, 'Create new form field');
    const dialog = within(
      screen.getByRole('dialog', { name: 'Create form field' }),
    );

    expect(dialog.getByRole('form', { name: 'Configuration' })).toBeVisible();
    expect(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    ).toBeVisible();
  });

  it('shows the question in the preview as it is typed, and commits nothing', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    seedFollowUp(harness);
    const dialog = await openField(harness, 'Create new form field');
    await chooseAttributeById(harness.user, attributePicker(dialog), FOLLOW_UP);
    const preview = within(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      QUESTION,
    );

    await waitFor(() =>
      expect(preview.getByRole('radiogroup', { name: QUESTION })).toBeVisible(),
    );

    // Nothing typed in an open dialog is part of the stage until the row is
    // committed, and a preview is not a commit.
    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await harness.user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(fieldsOf(await harness.submit())).not.toContainEqual(
      expect.objectContaining({ prompt: en(QUESTION) }),
    );
  });

  it('previews the control the researcher chooses, as they choose it', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const dialog = await collectFollowUp(harness);
    const preview = within(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    );

    expect(preview.getByRole('radiogroup', { name: QUESTION })).toBeVisible();

    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'Toggle',
    );

    await waitFor(() =>
      expect(preview.getByRole('switch', { name: QUESTION })).toBeVisible(),
    );
    expect(preview.queryByRole('radiogroup')).toBeNull();
  });

  it('follows the answers the row is authoring for the attribute', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const dialog = await collectFollowUp(harness);
    const preview = within(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    );
    expect(preview.getByRole('radio', { name: 'Yes' })).toBeVisible();

    // The answers belong to the attribute, and are authored in the section
    // under the picker — so the preview beside them has to follow the draft
    // as it is typed, without anything reopening.
    const answers = within(
      await dialog.findByRole('region', { name: 'Boolean values' }),
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “true”' }),
      'Yes, definitely',
    );
    await harness.user.type(
      answers.getByRole('textbox', { name: 'Label for “false”' }),
      'No, not at all',
    );

    await waitFor(() =>
      expect(
        preview.getByRole('radio', { name: 'Yes, definitely' }),
      ).toBeVisible(),
    );
    expect(
      preview.getByRole('radio', { name: 'No, not at all' }),
    ).toBeVisible();
  });

  it('keeps a trial answer out of the row it commits', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });
    const dialog = await collectFollowUp(harness);
    const preview = within(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    );

    await harness.user.click(preview.getByRole('radio', { name: 'Yes' }));
    await harness.user.click(
      preview.getByRole('button', { name: 'Check response' }),
    );
    expect(preview.getByRole('radio', { name: 'Yes' })).toBeChecked();
    // The dialog is still open: the preview's submit is the preview's own.
    expect(
      screen.getByRole('dialog', { name: 'Edit form field' }),
    ).toBeVisible();

    await harness.user.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    // The whole key set, not a subset: `preview-value` reaching the row is
    // exactly the failure this is here to catch, and `toMatchObject` alone
    // would not see it.
    const saved = fieldsOf(await harness.submit()).at(-1) ?? {};
    expect(Object.keys(saved).toSorted()).toEqual(['id', 'prompt', 'variable']);
    expect(saved).toMatchObject({ variable: FOLLOW_UP, prompt: en(QUESTION) });
  });

  /**
   * The invention the picker's create row starts, with the preview mounted
   * beside it.
   *
   * This row defers its codebook write to its own save, so while the
   * researcher is authoring there is no attribute for the pane to read — it
   * follows the row's draft instead. Both halves are asserted, because they
   * are answered by different readings: the draft is previewed as the input
   * control is chosen, and the row that saved it, reopened, is previewed from
   * the attribute the create really wrote.
   */
  it('previews an attribute the picker’s create row is inventing, and then the one it created', async () => {
    const harness = renderStageEditor({
      stageId: fixtureStageId('alter-form-1'),
      sections: <FormFieldsSection subject="node" />,
    });

    const dialog = await openField(harness, 'Create new form field');
    await inventThroughThePicker(harness, dialog, 'nickname');
    const preview = within(
      dialog.getByRole('region', { name: 'Interactive preview' }),
    );
    await harness.user.selectOptions(
      await dialog.findByRole('combobox', { name: 'Input control' }),
      'Boolean',
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Question text' }),
      QUESTION,
    );

    await waitFor(() =>
      expect(preview.getByRole('radiogroup', { name: QUESTION })).toBeVisible(),
    );

    await harness.user.click(dialog.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(savedAttribute(harness, 'nickname')?.[1]).toMatchObject({
      name: 'nickname',
      type: 'boolean',
      component: 'Boolean',
    });

    const reopened = await openField(harness, 'Edit field', 2);
    expect(
      within(
        reopened.getByRole('region', { name: 'Interactive preview' }),
      ).getByRole('radiogroup', { name: QUESTION }),
    ).toBeVisible();
  });
});
