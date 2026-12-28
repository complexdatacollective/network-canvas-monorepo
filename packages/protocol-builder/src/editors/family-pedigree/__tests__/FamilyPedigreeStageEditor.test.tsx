import { screen, waitFor, within } from '@testing-library/react';
import { get } from 'es-toolkit/compat';
import { describe, expect, it, vi } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  createOptionId,
  createVariableId,
  dynamicValueNameFor,
  familyPedigreeStage,
  isProtocolObjectId,
  optionCaseKey,
  PEDIGREE_DEFAULT_GENDER_IDENTITIES,
  PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT,
  PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS,
  PEDIGREE_SEX_ASSIGNED_AT_BIRTH,
  suppliedOptionLabel,
} from '@codaco/protocol-validation';
import { formOf } from '@codaco/protocol-validation/testing';

import {
  chooseIn,
  deleteButtonOf,
  formEditor,
  newFieldPicker,
  offeredIn,
  openFieldSettings,
  reasonIn,
  selectField,
} from '../../../sections/form-document/__tests__/formDocumentTesting.ts';
import { stageFieldsForEditing } from '../../../stageDocument.ts';
import {
  attributeField,
  awaitOfferedAttributes,
  chooseAttributeById,
  FIELD_LABEL,
  inventAttribute,
  offeredAttributes,
  unavailableReason,
} from '../../../testing/attributePicker.ts';
import { chooseSelectOption } from '../../../testing/chooseSelectOption.ts';
import {
  MINTED_OPTION_ID,
  stubbedOptionId,
} from '../../../testing/mintedId.ts';
import {
  fixtureOptionId,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../testing/renderStageEditor.tsx';
import { switchOnValidation } from '../../../testing/validationSection.ts';
import { writeInto } from '../../__tests__/writeInto.ts';
import { familyPedigreeStageEditor } from '../FamilyPedigreeStageEditor.ts';
import {
  familyPedigreeEditor,
  openStageWording,
  shimMarkdownEditorMeasurement,
} from './editorFixtures.ts';
import {
  EVERY_PEDIGREE_WORD,
  FAMILY_MEMBER_SECTION,
  FIXTURE_NAME_FIELD,
  RELATIVES_NOT_RECORDED_VARIABLE,
  addFamilyMemberVariable,
  addFamilyMemberVariables,
  familyPedigreeStageWith,
  familyPedigreeStageWithout,
} from './pedigreeFixtures.ts';

/** The words of a rich text field, exactly. */
const wordsOf = (field: HTMLElement | null) => field?.textContent ?? '';

shimMarkdownEditorMeasurement();

// Option rows take their ids from the function made for option ids. A test
// that writes text about an attribute or option before the editor creates it
// names the id the next one is given.
vi.mock('@codaco/protocol-validation', async (importActual) => {
  const actual =
    await importActual<typeof import('@codaco/protocol-validation')>();
  let made = 0;
  return {
    ...actual,
    createOptionId: vi.fn(() => stubbedOptionId((made += 1))),
    createVariableId: vi.fn(actual.createVariableId),
  };
});

const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const KNOWS = fixtureTypeId('edge', 'knows');
const familyMemberVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'family member' }, name);
const familyEdgeVariable = (name: string) =>
  fixtureVariableId({ entity: 'edge', typeName: 'family_edge' }, name);
const FM_NAME = familyMemberVariable('fm_name');
const SEX_ASSIGNED_AT_BIRTH = familyMemberVariable('sexAssignedAtBirth');
const IS_EGO = familyMemberVariable('is_ego');
const GENDER_IDENTITY = familyMemberVariable('genderIdentity');
const RELATIONSHIP_KIND = familyEdgeVariable('relationshipKind');
const GESTATIONAL_CARRIER = familyEdgeVariable('isGestationalCarrier');
const CURRENT_PARTNER = familyEdgeVariable('isCurrentPartner');

/** Attributes the tests add to the fixture's family member type. */
const OCCUPATION = testVariableId('fm_occupation');
const OTHER_GENDER_ID = testVariableId('fm_otherGender');
const RELATIVES_NOT_RECORDED = testVariableId('relativesNotRecorded');
const HAS_PETS = testVariableId('has_pets');
const NICKNAME = testVariableId('fm_nickname');
const RELATIONSHIP = testVariableId('fm_relationship');
const SOME_RELATIONSHIPS = testVariableId('fm_someRelationships');
const CUSTOM_GENDER_ID = testVariableId('customGender');
const OTHER_GENDER_VARIABLE_ID = testVariableId('otherGender');

const openFixture = () =>
  renderStageEditor({
    stageId: 'family-pedigree-1',
    editor: familyPedigreeEditor,
  });

/** A stage of this interface that does not exist yet, as a host creates one. */
const openNewStage = () =>
  renderStageEditor({
    create: { type: 'FamilyPedigree', position: 0 },
    editor: familyPedigreeEditor,
  });

/**
 * A gender identity attribute no stage manages yet, carrying the interface's
 * default options. The fixture's own gender identity attribute is managed by
 * its pedigree stage, so a new stage may not take it.
 */
const FRESH_GENDER = 'fm_gender';
const FRESH_GENDER_ID = testVariableId(FRESH_GENDER);
const addFreshGenderAttribute = (harness: StageEditorHarness): void => {
  addFamilyMemberVariable(harness, FRESH_GENDER_ID, {
    name: FRESH_GENDER,
    type: 'categorical',
    options: PEDIGREE_DEFAULT_GENDER_IDENTITIES.map(({ value }) => ({
      id: testOptionId(FRESH_GENDER_ID, value),
      value,
      label: { 'en-US': value },
    })),
  });
};

const PROMPT_TEXT =
  'Add the people in your family. Select someone to add more.';

/** Writes the prompt a new stage starts without. */
const writePrompt = async (harness: StageEditorHarness): Promise<void> => {
  await writeInto(
    harness,
    await screen.findByRole('textbox', { name: 'Prompt text' }),
    PROMPT_TEXT,
  );
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Binds one attribute slot, once its control is on screen. */
const bindSlot = async (
  harness: StageEditorHarness,
  label: string,
  variableId: string,
): Promise<void> => {
  await screen.findByText(label, { selector: FIELD_LABEL });
  await chooseAttributeById(harness.user, attributeField(label), variableId);
};

/**
 * The person attributes as the EDITOR shows them: the protocol's, plus the
 * ones this stage has created and not yet saved. An attribute created from a
 * picker belongs to the stage's draft, so the protocol holds it only after
 * `harness.submit()`.
 */
const editorPersonVariables = (
  harness: StageEditorHarness,
): Readonly<Record<string, unknown>> | undefined =>
  harness.editorCodebook().node?.[FAMILY_MEMBER]?.variables;

/** The id the codebook files a person attribute of this name under. */
function variableIdByName(
  harness: StageEditorHarness,
  name: string,
): string | undefined {
  const variables = editorPersonVariables(harness);
  if (!isRecord(variables)) return undefined;
  return Object.entries(variables).find(
    ([, variable]) => isRecord(variable) && variable.name === name,
  )?.[0];
}

const nodeConfigurationOf = (document: SectionDoc | undefined) =>
  isRecord(document?.nodeConfiguration) ? document.nodeConfiguration : {};

/** Switches on the question that asks each family member's gender identity. */
const switchOnGenderIdentity = async (
  harness: StageEditorHarness,
): Promise<void> => {
  await harness.user.click(
    await screen.findByRole('switch', { name: 'Ask about gender identity' }),
  );
};

/** What each kind of kinship words is called where the researcher reads it. */
const WORDS = {
  feminine: 'Feminine words (mother, sister)',
  masculine: 'Masculine words (father, brother)',
  neutral: 'Neutral words (parent, sibling)',
  unknown:
    'Not known (neutral words; biological mother or father for a biological parent)',
} as const;

/**
 * The stage's read-only summary of the gender identity words, one
 * `[option label, words]` pair per row.
 */
const summaryRows = async (): Promise<(string | null)[][]> => {
  const table = await screen.findByRole('table', {
    name: 'Gender identity option values',
  });
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );
};

/** Opens the dialog that edits the gender identity options and their words. */
const openGenderOptions = async (harness: StageEditorHarness) => {
  await harness.user.click(
    await screen.findByRole('button', { name: 'Edit options' }),
  );
  return screen.findByRole('dialog', { name: 'Edit gender identity options' });
};

/** One option of the list in the attribute editor, counted from one. */
const optionRow = (editor: HTMLElement, position: number): HTMLElement => {
  const row = within(editor)
    .getByRole('button', { name: `Edit option ${position}` })
    .closest<HTMLElement>('li');
  if (row === null) throw new Error(`option ${position} is in no list`);
  return row;
};

/** Removes one option of the attribute editor's list, and confirms it. */
const removeOption = async (harness: StageEditorHarness, position: number) => {
  await harness.user.click(
    screen.getByRole('button', { name: `Remove option ${position}` }),
  );
  await harness.user.click(
    await screen.findByRole('button', { name: 'Delete option' }),
  );
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Delete option' })).toBeNull(),
  );
};

describe('the family pedigree stage editor', () => {
  it('claims exactly this interface', () => {
    expect(Object.keys(familyPedigreeStageEditor)).toEqual(['FamilyPedigree']);
  });

  it('owns every key the configured stage holds, and round-trips it', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        form: formOf(
          [
            {
              id: testId('field-1'),
              variable: OCCUPATION,
              prompt: { 'en-US': 'What do they do?' },
            },
          ],
          { locale: 'en-US' },
        ),
      }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariable(harness, OCCUPATION, {
      name: 'fm_occupation',
      type: 'text',
      component: 'Text',
    });
    // The wording's fields mount with the stage's own part of it.
    await openStageWording(harness);

    await harness.roundTrip({ unowned: [] });
  });

  it('opens a new stage with no prompt and every slot empty', async () => {
    openNewStage();

    expect(
      await screen.findByRole('textbox', { name: 'Prompt text' }),
    ).toHaveTextContent('');
    // No person type yet, so there is nothing to bind attributes of.
    expect(screen.queryByText('Name', { selector: FIELD_LABEL })).toBeNull();
  });

  /**
   * The researcher binds every slot themselves, and the document that results
   * is one the protocol schema accepts as a Family Pedigree stage.
   */
  it('saves a new stage the schema accepts once its slots are bound', async () => {
    const harness = openNewStage();

    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );
    addFreshGenderAttribute(harness);
    await bindSlot(harness, 'Name', FM_NAME);
    await bindSlot(harness, 'Gender identity attribute', FRESH_GENDER_ID);
    await bindSlot(harness, 'Sex assigned at birth', SEX_ASSIGNED_AT_BIRTH);
    await bindSlot(harness, 'Participant marker', IS_EGO);

    await harness.user.click(
      screen.getByRole('radio', { name: 'family_edge' }),
    );
    await bindSlot(harness, 'Relationship kind attribute', RELATIONSHIP_KIND);
    await bindSlot(harness, 'Gestational carrier', GESTATIONAL_CARRIER);
    await bindSlot(harness, 'Current partner', CURRENT_PARTNER);

    await writePrompt(harness);

    const request = await harness.submit();
    expect(request?.stageDocument).toEqual({
      id: expect.any(String),
      type: 'FamilyPedigree',
      // Named for the person type and the interface until the researcher says otherwise.
      label: expect.any(String),
      subject: { entity: 'node', types: [FAMILY_MEMBER] },
      prompt: { 'en-US': PROMPT_TEXT },
      // None of the words Network Canvas supplies for the stage (the wording
      // group, the name question): the interview shows them, and the stage
      // holds only what the researcher wrote.
      nodeConfiguration: {
        nameAttribute: FM_NAME,
        genderIdentity: {
          attribute: FRESH_GENDER_ID,
          // The attribute's options are the interface's defaults, so binding
          // it maps each to the words its default takes.
          terms: PEDIGREE_DEFAULT_GENDER_IDENTITIES.map(({ value, words }) => ({
            value,
            words,
          })),
        },
        sexAssignedAtBirthAttribute: SEX_ASSIGNED_AT_BIRTH,
        egoAttribute: IS_EGO,
      },
      edgeConfiguration: {
        type: FAMILY_EDGE,
        kindAttribute: RELATIONSHIP_KIND,
        gestationalCarrierAttribute: GESTATIONAL_CARRIER,
        currentPartnerAttribute: CURRENT_PARTNER,
      },
    });
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('lets the researcher choose only undirected relationship types that may join two people of the stage’s type', async () => {
    const harness = openNewStage();
    const PERSON = fixtureTypeId('node', 'person');
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: { ...harness.hostCodebook().edge?.[KNOWS], directed: true },
        [testTypeId('colleague-edge')]: {
          name: 'colleague',
          color: 'edge-color-seq-2',
          endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
        },
        [testTypeId('kin-edge')]: {
          name: 'kin',
          color: 'edge-color-seq-3',
          endpointRules: [
            { sourceType: FAMILY_MEMBER, targetType: FAMILY_MEMBER },
          ],
        },
      },
    });

    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );

    const relationships = within(
      screen.getByRole('radiogroup', { name: /Relationship edge type/ }),
    );
    const choosable = relationships
      .getAllByRole('radio')
      .filter((radio) => radio.getAttribute('aria-disabled') !== 'true')
      .map((radio) => radio.getAttribute('aria-label'));
    expect(choosable).toEqual(['family_edge', 'lives_with', 'kin']);
    expect(
      relationships.getByRole('radio', { name: 'knows' }),
    ).toHaveAccessibleDescription(
      'Directed. Connects any two node types. This edge type is directed. Family relationships have no direction, so a Family Pedigree stage needs an undirected edge type. Press Tab to edit this edge type.',
    );
    expect(
      relationships.getByRole('radio', { name: 'colleague' }),
    ).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between person and person. Its allowed connections do not include an edge between two nodes of type family member. Press Tab to edit this edge type.',
    );
  });

  it('keeps a relationship type made from its picker undirected', async () => {
    const harness = openFixture();
    await harness.opened();

    await harness.user.click(
      await screen.findByRole('button', { name: 'Create new edge type' }),
    );
    const editor = within(
      await screen.findByRole('dialog', { name: 'Create new edge type' }),
    );

    await waitFor(() =>
      expect(editor.getByRole('switch', { name: 'Directed' })).toBeDisabled(),
    );
    expect(
      editor.getByText(
        'A Family Pedigree stage uses this edge type, so it must stay undirected.',
      ),
    ).toBeInTheDocument();
  });

  it('does not make a relationship type from its picker that cannot join two people of the stage’s type', async () => {
    const harness = openFixture();
    await harness.opened();
    const before = Object.keys(harness.editorCodebook().edge ?? {});

    await harness.user.click(
      await screen.findByRole('button', { name: 'Create new edge type' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Create new edge type',
    });
    const editor = within(dialog);
    await harness.user.type(
      editor.getByRole('textbox', { name: 'Edge type name' }),
      'Workmate',
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Add connection' }),
    );
    await chooseSelectOption(
      harness.user,
      editor.getByRole('combobox', { name: 'Between' }),
      'person',
    );
    await chooseSelectOption(
      harness.user,
      editor.getByRole('combobox', { name: 'and' }),
      'person',
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Save entity' }),
    );

    expect(await editor.findByText(/Nothing was saved\./)).toBeInTheDocument();
    expect(dialog).toBeInTheDocument();
    expect(Object.keys(harness.editorCodebook().edge ?? {})).toEqual(before);
  });

  it('locks the direction of its relationship type while its draft is incomplete', async () => {
    const harness = openFixture();
    await harness.opened();

    // A prompt with no text: a draft that is not a valid stage yet.
    await harness.user.clear(
      await screen.findByRole('textbox', { name: 'Prompt text' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit this edge type' }),
    );
    const editor = within(
      await screen.findByRole('dialog', { name: 'Edit this edge type' }),
    );

    await waitFor(() =>
      expect(editor.getByRole('switch', { name: 'Directed' })).toBeDisabled(),
    );
    expect(
      editor.getByText(
        'A Family Pedigree stage uses this edge type, so it must stay undirected.',
      ),
    ).toBeInTheDocument();
  });

  it('refuses a stage with no prompt', async () => {
    const harness = openFixture();

    await harness.user.clear(
      await screen.findByRole('textbox', { name: 'Prompt text' }),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      harness.outline().find((section) => section.title === 'Prompt')?.state,
    ).toBe('Has a problem');
  });

  it('refuses a stage with an unbound slot', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        nodeConfiguration: {
          nameAttribute: FM_NAME,
          genderIdentity: { attribute: GENDER_IDENTITY, terms: [] },
          sexAssignedAtBirthAttribute: SEX_ASSIGNED_AT_BIRTH,
        },
      }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();

    expect(await harness.submit()).toBeNull();
    expect(
      harness
        .outline()
        .find((section) => section.title === 'Person configuration')?.state,
    ).toBe('Has a problem');
  });
});

describe('the attribute slots', () => {
  /**
   * The interface gives every family member a name — the one typed, or a
   * label generated from the relationship — so requiring one could never stop
   * a participant, and the rule is not offered on the name attribute.
   */
  it('does not offer the required rule on the name attribute', async () => {
    const harness = openFixture();
    await harness.opened();

    const rules = within(
      await screen.findByRole('region', { name: 'Name validation' }),
    );
    await switchOnValidation(harness.user, rules);
    const required = rules.getByRole('checkbox', { name: 'Required' });
    expect(required).toHaveAttribute('aria-disabled', 'true');
    expect(required).toHaveAccessibleDescription(
      'Not available for this stage. Participants can leave a name blank. A description of the family member’s relationship to the participant is stored as their name when the participant leaves the stage.',
    );
  });

  /**
   * The settings of a person form's field have a Validation section of
   * their own, in the page itself, so both sections are in a screen reader's
   * list of landmarks. The name attribute's section is named
   * after its setting, so that no two regions there have the same name.
   */
  it('names the name attribute’s Validation section apart from a field’s settings', async () => {
    const field = testId('field-1');
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        form: formOf(
          [
            {
              id: field,
              variable: OCCUPATION,
              prompt: { 'en-US': 'What do they do?' },
            },
          ],
          { locale: 'en-US' },
        ),
      }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariable(harness, OCCUPATION, {
      name: 'fm_occupation',
      type: 'text',
      component: 'Text',
    });
    await harness.opened();
    const nameRules = await screen.findByRole('region', {
      name: 'Name validation',
    });
    // The heading on screen is unchanged.
    expect(
      within(nameRules).getByRole('heading', { name: 'Validation' }),
    ).toBeVisible();

    const settings = await openFieldSettings(
      harness,
      await formEditor(),
      field,
    );
    const fieldRules = await settings.findByRole('region', {
      name: 'Validation',
    });
    expect(screen.getAllByRole('region', { name: 'Validation' })).toEqual([
      fieldRules,
    ]);
    expect(screen.getAllByRole('region', { name: 'Name validation' })).toEqual([
      nameRules,
    ]);
  });

  /**
   * Gender identity is the researcher's own list. A new attribute starts from
   * the six options the interface suggests, in the researcher's language, the
   * researcher may keep editing them, and the stage is given the words each
   * suggestion takes.
   */
  it('seeds a new gender identity attribute with editable options, and the words each takes', async () => {
    const harness = openFixture();
    await harness.opened();

    await inventAttribute(
      harness.user,
      attributeField('Gender identity attribute'),
      'gender_new',
    );

    const editor = await screen.findByRole('dialog', {
      name: 'Create a new gender identity attribute',
    });
    expect(
      within(editor).getByRole('textbox', { name: 'Attribute name' }),
    ).toHaveValue('gender_new');
    // The type is shown, not offered: the slot only takes a categorical one.
    expect(
      within(editor).getByRole('textbox', { name: 'Attribute type' }),
    ).toHaveAttribute('readonly');
    expect(
      within(editor).getByRole('textbox', { name: 'Attribute type' }),
    ).toHaveValue('Categorical');
    expect(
      within(editor).queryByRole('combobox', { name: 'Attribute type' }),
    ).toBeNull();
    // Each suggested option starts on the words its default takes, and offers
    // all four kinds once it is opened.
    for (const [index, words] of [
      [1, 'feminine'],
      [2, 'masculine'],
      [3, 'neutral'],
      [4, 'neutral'],
      [5, 'unknown'],
      [6, 'neutral'],
    ] as const) {
      expect(optionRow(editor, index)).toHaveTextContent(WORDS[words]);
    }
    await harness.user.click(
      within(editor).getByRole('button', { name: 'Edit option 1' }),
    );
    await harness.user.click(
      within(editor).getByRole('combobox', { name: 'Kinship words' }),
    );
    expect(
      within(await screen.findByRole('listbox'))
        .getAllByRole('option')
        .map((choice) => choice.textContent),
    ).toEqual(Object.values(WORDS));
    await harness.user.keyboard('{Escape}');
    // Chosen here, before the attribute exists.
    await harness.user.click(
      within(editor).getByRole('button', { name: 'Edit option 6' }),
    );
    await chooseSelectOption(
      harness.user,
      within(editor).getByRole('combobox', { name: 'Kinship words' }),
      WORDS.unknown,
    );
    // Not locked: the options can be added to.
    expect(
      within(editor).getByRole('button', { name: 'Create new option' }),
    ).toBeEnabled();
    expect(
      within(editor).queryByRole('table', {
        name: /set by the interface/i,
      }),
    ).toBeNull();
    await harness.user.click(
      within(editor).getByRole('button', { name: 'Create attribute' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const created = variableIdByName(harness, 'gender_new');
    expect(created).toEqual(expect.any(String));
    const variable = editorPersonVariables(harness);
    // The attribute is the stage's draft until the stage is saved.
    expect(
      harness.hostCodebook().node?.[FAMILY_MEMBER]?.variables?.[created ?? ''],
    ).toBeUndefined();
    expect(
      isRecord(variable) ? variable[created ?? ''] : undefined,
    ).toMatchObject({
      type: 'categorical',
      options: [
        {
          id: MINTED_OPTION_ID,
          value: 'woman',
          label: { 'en-US': 'Woman' },
        },
        {
          id: MINTED_OPTION_ID,
          value: 'man',
          label: { 'en-US': 'Man' },
        },
        {
          id: MINTED_OPTION_ID,
          value: 'nonBinary',
          label: { 'en-US': 'Non-binary' },
        },
        {
          id: MINTED_OPTION_ID,
          value: 'differentIdentity',
          label: { 'en-US': 'A different identity' },
        },
        {
          id: MINTED_OPTION_ID,
          value: 'unknown',
          label: { 'en-US': 'Don’t know' },
        },
        {
          id: MINTED_OPTION_ID,
          value: 'preferNotToSay',
          label: { 'en-US': 'Prefer not to say' },
        },
      ],
    });
    expect(
      (isRecord(variable) ? variable[created ?? ''] : undefined) ?? {},
    ).not.toHaveProperty('readOnly');

    // The stage shows the words chosen in the dialog, read-only.
    await waitFor(async () =>
      expect(await summaryRows()).toEqual([
        ['Woman', WORDS.feminine],
        ['Man', WORDS.masculine],
        ['Non-binary', WORDS.neutral],
        ['A different identity', WORDS.neutral],
        ['Don’t know', WORDS.unknown],
        ['Prefer not to say', WORDS.unknown],
      ]),
    );
    expect(
      screen.queryByRole('combobox', { name: /kinship words/ }),
    ).toBeNull();

    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument)).toMatchObject({
      genderIdentity: {
        attribute: created,
        terms: [
          { value: 'woman', words: 'feminine' },
          { value: 'man', words: 'masculine' },
          { value: 'nonBinary', words: 'neutral' },
          { value: 'differentIdentity', words: 'neutral' },
          { value: 'unknown', words: 'unknown' },
          { value: 'preferNotToSay', words: 'unknown' },
        ],
      },
    });
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('seeds a new sex assigned at birth attribute with the supplied labels, in each protocol language that has them', async () => {
    const harness = renderStageEditor({
      stageId: 'family-pedigree-1',
      editor: familyPedigreeEditor,
      localization: { defaultLocale: 'en-US', locales: ['en-US', 'es', 'hu'] },
    });
    await harness.opened();

    await inventAttribute(
      harness.user,
      attributeField('Sex assigned at birth'),
      'sex_new',
    );
    const editor = await screen.findByRole('dialog');
    await harness.user.click(
      within(editor).getByRole('button', { name: 'Create attribute' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const variables = editorPersonVariables(harness);
    const created = isRecord(variables)
      ? variables[variableIdByName(harness, 'sex_new') ?? '']
      : undefined;
    expect(isRecord(created) ? created.options : undefined).toEqual(
      PEDIGREE_SEX_ASSIGNED_AT_BIRTH.map((value) => ({
        id: MINTED_OPTION_ID,
        value,
        label: {
          'en-US': suppliedOptionLabel(
            'pedigreeSexAssignedAtBirth',
            value,
            'en',
          ),
          'es': suppliedOptionLabel('pedigreeSexAssignedAtBirth', value, 'es'),
        },
      })),
    );
  });

  it('creates a text attribute for the name from its picker, and binds it', async () => {
    const harness = openFixture();
    await harness.opened();

    await inventAttribute(harness.user, attributeField('Name'), 'nickname');

    await waitFor(() =>
      expect(
        within(attributeField('Name')).getByText('nickname'),
      ).toBeVisible(),
    );
    const created = variableIdByName(harness, 'nickname');
    expect(created).toEqual(expect.any(String));
    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument).nameAttribute).toBe(
      created,
    );
    expect(
      harness.hostCodebook().node?.[FAMILY_MEMBER]?.variables?.[created ?? ''],
    ).toMatchObject({ name: 'nickname', type: 'text' });
  });

  it('offers only attributes of the slot’s type', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(
      await offeredAttributes(harness.user, attributeField('Name')),
    ).toEqual([FM_NAME]);
  });

  /**
   * The gestational carrier and current partner slots both take a boolean of
   * the relationship type, and each is exclusive: an attribute one has taken
   * in this edit is withheld from the other before anything is saved.
   */
  it('withholds an attribute another exclusive slot has just taken', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        edgeConfiguration: {
          type: FAMILY_EDGE,
          kindAttribute: RELATIONSHIP_KIND,
        },
      }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();

    await bindSlot(harness, 'Gestational carrier', GESTATIONAL_CARRIER);

    expect(
      await offeredAttributes(harness.user, attributeField('Current partner')),
    ).toEqual([CURRENT_PARTNER]);
    expect(
      await unavailableReason(
        harness.user,
        attributeField('Current partner'),
        GESTATIONAL_CARRIER,
      ),
    ).toBe('Another field on this stage already uses this attribute.');
  });

  /**
   * Gender identity and sex assigned at birth are both categorical attributes
   * the interface writes itself, and neither slot is exclusive: only this
   * rule keeps one stage from recording both answers in one attribute.
   */
  it('withholds the attribute another of the stage’s answers holds', async () => {
    const harness = openFixture();
    await harness.opened();

    const offered = await offeredAttributes(
      harness.user,
      attributeField('Gender identity attribute'),
    );
    expect(offered).toContain(GENDER_IDENTITY);
    expect(offered).not.toContain(SEX_ASSIGNED_AT_BIRTH);
    expect(
      await unavailableReason(
        harness.user,
        attributeField('Gender identity attribute'),
        SEX_ASSIGNED_AT_BIRTH,
      ),
    ).toBe('Another field on this stage already uses this attribute.');
  });

  it('keeps the person attributes out of the additional fields', async () => {
    const harness = openFixture();
    await harness.opened();
    addFamilyMemberVariable(harness, OCCUPATION, {
      name: 'fm_occupation',
      type: 'text',
      component: 'Text',
    });

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Additional form fields' }),
    );
    const picker = await newFieldPicker(harness);
    const offered = offeredIn(picker);

    expect(offered).toContain(OCCUPATION);
    for (const bound of [
      FM_NAME,
      GENDER_IDENTITY,
      SEX_ASSIGNED_AT_BIRTH,
      IS_EGO,
    ]) {
      expect(offered).not.toContain(bound);
    }
    expect(await reasonIn(harness, picker, FM_NAME)).toBe(
      'This Family Pedigree stage already uses this attribute, so a form field cannot also collect it.',
    );
  });
});

describe('the person attributes section', () => {
  it('says that the shape of a person can follow their sex assigned at birth or gender identity', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(
      await screen.findByText(
        /you can automatically map node shape to either sex assigned at birth/,
      ),
    ).toHaveTextContent(
      'node shape is displayed consistently throughout the interview',
    );
  });
});

describe('asking about gender identity', () => {
  const genderIdentitySwitch = () =>
    screen.findByRole('switch', { name: 'Ask about gender identity' });

  it('is on for a stage that holds a gender identity attribute, and says what off means', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(await genderIdentitySwitch()).toBeChecked();
    expect(
      screen.getByText(
        "Choose whether to capture the gender identity of each family member. When off, gendered kinship terms such as 'mother' or 'brother' follow each person’s sex assigned at birth.",
      ),
    ).toBeVisible();
    expect(
      await screen.findByText('Gender identity attribute', {
        selector: FIELD_LABEL,
      }),
    ).toBeVisible();
  });

  it('is on for a new stage, which waits for the attribute like any other slot', async () => {
    const harness = openNewStage();
    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );

    expect(await genderIdentitySwitch()).toBeChecked();
    expect(
      await screen.findByText('Gender identity attribute', {
        selector: FIELD_LABEL,
      }),
    ).toBeVisible();
  });

  it('is off for a stage that exists without it, and opening the stage does not add it', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        nodeConfiguration: {
          nameAttribute: FM_NAME,
          nameField: FIXTURE_NAME_FIELD,
          sexAssignedAtBirthAttribute: SEX_ASSIGNED_AT_BIRTH,
          egoAttribute: IS_EGO,
        },
      }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();

    expect(await genderIdentitySwitch()).not.toBeChecked();
    expect(
      screen.queryByText('Gender identity attribute', {
        selector: FIELD_LABEL,
      }),
    ).toBeNull();

    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument)).toEqual({
      nameAttribute: FM_NAME,
      sexAssignedAtBirthAttribute: SEX_ASSIGNED_AT_BIRTH,
      egoAttribute: IS_EGO,
    });
  });

  it('sits inside the person attributes, after sex assigned at birth', async () => {
    const harness = openNewStage();
    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );
    const sex = await screen.findByText('Sex assigned at birth', {
      selector: FIELD_LABEL,
    });
    const gender = await screen.findByText('Gender identity attribute', {
      selector: FIELD_LABEL,
    });
    const section = screen.getByRole('region', {
      name: 'Person configuration',
    });

    expect(section).toContainElement(gender);
    expect(
      sex.compareDocumentPosition(gender) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(section).getByRole('region', {
        name: 'Ask about gender identity',
      }),
    ).toContainElement(gender);
    // A subsection is not listed: the section around it reports its problems.
    const listed = harness.outline().map((entry) => entry.title);
    expect(listed).toContain('Person configuration');
    expect(listed).not.toContain('Ask about gender identity');
  });

  it('saves a stage the schema accepts with no gender identity at all', async () => {
    const harness = openNewStage();

    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );
    // Switched on for a new stage; switching it off leaves nothing behind.
    await harness.user.click(await genderIdentitySwitch());
    expect(screen.queryByRole('dialog')).toBeNull();
    await bindSlot(harness, 'Name', FM_NAME);
    await bindSlot(harness, 'Sex assigned at birth', SEX_ASSIGNED_AT_BIRTH);
    await bindSlot(harness, 'Participant marker', IS_EGO);
    await harness.user.click(
      screen.getByRole('radio', { name: 'family_edge' }),
    );
    await bindSlot(harness, 'Relationship kind attribute', RELATIONSHIP_KIND);
    await bindSlot(harness, 'Gestational carrier', GESTATIONAL_CARRIER);
    await bindSlot(harness, 'Current partner', CURRENT_PARTNER);
    await writePrompt(harness);
    await harness.user.type(
      screen.getByRole('textbox', { name: 'Stage name' }),
      'Family',
    );

    const request = await harness.submit();

    expect(nodeConfigurationOf(request?.stageDocument)).toEqual({
      nameAttribute: FM_NAME,
      sexAssignedAtBirthAttribute: SEX_ASSIGNED_AT_BIRTH,
      egoAttribute: IS_EGO,
    });
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('removes the attribute and the words together when switched off again', async () => {
    const harness = openFixture();
    await harness.opened();

    await harness.user.click(await genderIdentitySwitch());
    await harness.user.click(
      await screen.findByRole('button', { name: 'Stop asking' }),
    );

    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument)).not.toHaveProperty(
      'genderIdentity',
    );
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
    // The attribute stays in the codebook: only this stage stopped asking.
    expect(variableIdByName(harness, 'genderIdentity')).toEqual(
      expect.any(String),
    );
  });

  it('refuses a new stage whose gender identity attribute is not chosen yet, and says so', async () => {
    const harness = openNewStage();
    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );
    await bindSlot(harness, 'Name', FM_NAME);
    await screen.findByText('Gender identity attribute', {
      selector: FIELD_LABEL,
    });

    expect(await harness.submit()).toBeNull();
    // Once the draft has been checked with the name chosen: until then the
    // section still lists the problems of the draft before it.
    await waitFor(() =>
      expect(
        harness
          .outline()
          .find((section) => section.title === 'Person configuration')?.state,
      ).toBe('Has a problem'),
    );
    expect(
      within(attributeField('Gender identity attribute')).getByText(
        'This field is required.',
      ),
    ).toBeVisible();
  });
});

describe('the gender identity options, which this stage manages', () => {
  const OPTIONS = (harness: StageEditorHarness): unknown => {
    const variables =
      harness.protocolSections()[FAMILY_MEMBER_SECTION]?.variables;
    const gender = isRecord(variables) ? variables[GENDER_IDENTITY] : undefined;
    return isRecord(gender) ? gender.options : undefined;
  };

  const termsSaved = async (harness: StageEditorHarness) => {
    const request = await harness.submit();
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
    return (
      nodeConfigurationOf(request?.stageDocument).genderIdentity as {
        terms: unknown;
      }
    ).terms;
  };

  // One stage manages an attribute's options: a second stage would keep words
  // of its own for them, which an options edit made from the first could not
  // rewrite.
  it('is not offered to another stage, whose words would not follow an edit made here', async () => {
    const harness = openNewStage();
    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );
    addFamilyMemberVariable(harness, OTHER_GENDER_ID, {
      name: 'fm_otherGender',
      type: 'categorical',
      options: [
        {
          id: testId('option/fm_otherGender/woman'),
          value: 'woman',
          label: { 'en-US': 'Woman' },
        },
        {
          id: testId('option/fm_otherGender/man'),
          value: 'man',
          label: { 'en-US': 'Man' },
        },
      ],
    });
    await screen.findByText('Gender identity attribute', {
      selector: FIELD_LABEL,
    });

    await awaitOfferedAttributes(
      harness.user,
      attributeField('Gender identity attribute'),
      (offered) => {
        expect(offered).toContain(OTHER_GENDER_ID);
        expect(offered).not.toContain(GENDER_IDENTITY);
      },
    );
  });

  it('refuses another stage that holds it, naming the stage that manages it', async () => {
    const seeded = familyPedigreeStageWith({ label: 'Family again' });
    const harness = renderStageEditor({
      stage: { ...seeded, id: testId('family-pedigree-2') },
      editor: familyPedigreeEditor,
    });
    await harness.opened();

    expect(
      await within(attributeField('Gender identity attribute')).findByText(
        /Its options are managed by the "Family Pedigree" stage/,
      ),
    ).toBeVisible();
    expect(await harness.submit()).toBeNull();
    expect(
      harness
        .outline()
        .find((section) => section.title === 'Person configuration')?.state,
    ).toBe('Has a problem');
  });

  it('edits the options and their words together in one dialog, with the type shown read-only', async () => {
    const harness = openFixture();
    await harness.opened();
    const dialogElement = await openGenderOptions(harness);
    const dialog = within(dialogElement);

    expect(
      dialog.getByRole('textbox', { name: 'Attribute type' }),
    ).toHaveAttribute('readonly');
    expect(
      dialog.queryByRole('combobox', { name: 'Attribute type' }),
    ).toBeNull();
    // Editable here: this stage is the one that manages them.
    expect(
      dialog.getByRole('button', { name: 'Create new option' }),
    ).toBeEnabled();
    // Each row says the words this stage gives its option.
    for (const [index, words] of [
      [1, 'feminine'],
      [2, 'masculine'],
      [3, 'neutral'],
      [4, 'neutral'],
      [5, 'unknown'],
      [6, 'neutral'],
    ] as const) {
      expect(optionRow(dialogElement, index)).toHaveTextContent(WORDS[words]);
    }
    // And opens on them, to be changed.
    await harness.user.click(
      dialog.getByRole('button', { name: 'Edit option 5' }),
    );
    expect(
      dialog.getByRole('combobox', { name: 'Kinship words' }),
    ).toHaveTextContent(WORDS.unknown);
  });

  it('saves the words chosen in the dialog to the stage, and the summary follows', async () => {
    const harness = openFixture();
    await harness.opened();
    const dialog = within(await openGenderOptions(harness));

    await harness.user.click(
      dialog.getByRole('button', { name: 'Edit option 3' }),
    );
    await chooseSelectOption(
      harness.user,
      dialog.getByRole('combobox', { name: 'Kinship words' }),
      WORDS.feminine,
    );
    await harness.user.click(
      dialog.getByRole('button', { name: 'Save attribute' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // The codebook is untouched: only the words changed.
    expect(OPTIONS(harness)).toHaveLength(6);
    expect((await summaryRows())[2]).toEqual(['Non-binary', WORDS.feminine]);
    expect(await termsSaved(harness)).toEqual([
      { value: 'woman', words: 'feminine' },
      { value: 'man', words: 'masculine' },
      { value: 'nonBinary', words: 'feminine' },
      { value: 'differentIdentity', words: 'neutral' },
      { value: 'unknown', words: 'unknown' },
      { value: 'preferNotToSay', words: 'neutral' },
    ]);
  });

  it('gives a new option neutral words, and drops a removed option from the mapping', async () => {
    const harness = openFixture();
    await harness.opened();
    const dialog = within(await openGenderOptions(harness));

    await removeOption(harness, 6);
    await harness.user.click(
      dialog.getByRole('button', { name: 'Create new option' }),
    );
    expect(
      dialog.getByRole('combobox', { name: 'Kinship words' }),
    ).toHaveTextContent(WORDS.neutral);
    await writeInto(
      harness,
      dialog.getByRole('textbox', { name: 'Label' }),
      'Agender',
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Value' }),
      'agender',
    );
    await harness.user.click(
      dialog.getByRole('button', { name: 'Save attribute' }),
    );

    await waitFor(() => expect(OPTIONS(harness)).toHaveLength(6));
    await waitFor(async () =>
      expect((await summaryRows()).map(([label]) => label)).toEqual([
        'Woman',
        'Man',
        'Non-binary',
        'A different identity',
        'Don’t know',
        'Agender',
      ]),
    );
    expect(await termsSaved(harness)).toEqual([
      { value: 'woman', words: 'feminine' },
      { value: 'man', words: 'masculine' },
      { value: 'nonBinary', words: 'neutral' },
      { value: 'differentIdentity', words: 'neutral' },
      { value: 'unknown', words: 'unknown' },
      { value: 'agender', words: 'neutral' },
    ]);
  });

  // The stage-managed options dialog is the only place an existing attribute
  // is renamed from a stage, so the codebook's layouts have to reach it there.
  it('says at the name field that a renamed attribute takes the name of a layout, and writes nothing', async () => {
    const harness = openFixture();
    await harness.opened();
    harness.receiveCodebookUpdate({
      layouts: { [testVariableId('seating layout')]: { name: 'seating' } },
    });
    const before = harness.protocolSections()[FAMILY_MEMBER_SECTION];
    const dialog = within(await openGenderOptions(harness));

    const name = dialog.getByRole('textbox', { name: /attribute name/i });
    await harness.user.clear(name);
    await harness.user.type(name, 'seating');
    await harness.user.click(
      dialog.getByRole('button', { name: 'Save attribute' }),
    );

    expect(
      await dialog.findByTestId('variable-name-field-error'),
    ).toHaveTextContent('The codebook already has a layout called "seating"');
    expect(harness.protocolSections()[FAMILY_MEMBER_SECTION]).toEqual(before);
  });

  it('refuses an option value whose column is a position column of a layout, and writes nothing', async () => {
    const harness = openFixture();
    await harness.opened();
    harness.receiveCodebookUpdate({
      layouts: {
        [testVariableId('identity layout')]: { name: 'genderIdentity_ing' },
      },
    });
    const before = harness.protocolSections()[FAMILY_MEMBER_SECTION];
    const dialog = within(await openGenderOptions(harness));

    await harness.user.click(
      dialog.getByRole('button', { name: 'Create new option' }),
    );
    await writeInto(
      harness,
      dialog.getByRole('textbox', { name: 'Label' }),
      'Other',
    );
    await harness.user.type(
      dialog.getByRole('textbox', { name: 'Value' }),
      'ing_x',
    );
    await harness.user.click(
      dialog.getByRole('button', { name: 'Save attribute' }),
    );

    const refusal =
      'Option “ing_x” of “genderIdentity” would be exported to a column called “genderIdentity_ing_x”, but the export already has a column called “genderIdentity_ing_x” for the positions in the layout “genderIdentity_ing”. Change the option value or the attribute name.';
    // Shown on the options themselves, not only in the dialog's summary.
    await waitFor(() =>
      expect(
        dialog.getByRole('list', { name: 'Options' }),
      ).toHaveAccessibleDescription(refusal),
    );
    expect(harness.protocolSections()[FAMILY_MEMBER_SECTION]).toEqual(before);
  });

  // The stage's own text may choose its wording by the person's gender
  // identity, in conditional text. A version written for an option removed here
  // names an option the attribute no longer has, which the stage's check
  // refuses, so it goes with the option and the stage still saves.
  it('takes the version written for a removed option out of the stage’s text, and the stage saves', async () => {
    const gender = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: GENDER_IDENTITY,
    });
    const woman = optionCaseKey(
      fixtureOptionId(
        { entity: 'node', typeName: 'family member' },
        'genderIdentity',
        'woman',
      ),
    );
    const prompt = {
      'en-US': `{${gender}, select, missing {What is their job?} ${woman} {What is her job?} other {What is their job?}}`,
    };
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        form: formOf(
          [{ id: testId('field-1'), variable: OCCUPATION, prompt }],
          { locale: 'en-US' },
        ),
      }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariable(harness, OCCUPATION, {
      name: 'fm_occupation',
      type: 'text',
      component: 'Text',
    });
    await harness.opened();
    const dialog = within(await openGenderOptions(harness));

    await removeOption(harness, 1);
    await harness.user.click(
      dialog.getByRole('button', { name: 'Save attribute' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () =>
      expect((await summaryRows()).map(([label]) => label)).not.toContain(
        'Woman',
      ),
    );

    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(
      get(request?.stageDocument, ['form', 'fields', 0, 'prompt']),
    ).toEqual({
      'en-US': `{${gender}, select, missing {What is their job?} other {What is their job?}}`,
    });
    // Saved with the option it no longer has a version for.
    expect(get(OPTIONS(harness), [0, 'value'])).toBe('man');
  });

  // An attribute created in this edit, and its options, were never in the
  // protocol, so a version for one of its options removed before the save
  // goes too. Text about an attribute this edit did not change is kept.
  it('takes out the version for an option of an attribute created in the same edit, and the stage saves', async () => {
    const created = testVariableId('gender_created');
    const woman = testOptionId(created, 'woman');
    const createdGender = dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: created,
    });
    // A participant's attribute, in a codebook section this edit leaves alone.
    const egoMood = testVariableId('ego_mood');
    const calm = testOptionId(egoMood, 'calm');
    const mood = dynamicValueNameFor({
      kind: 'attribute',
      role: 'ego',
      variableId: egoMood,
    });
    const job = (versions: string) =>
      `{${createdGender}, select, missing {What is their job?} ${versions}other {What is their job?}}`;
    const feeling = `{${mood}, select, missing {You are not calm.} ${optionCaseKey(calm)} {You are calm.} other {You are not calm.}}`;
    const prompt = {
      'en-US': `${job(`${optionCaseKey(woman)} {What is her job?} `)} ${feeling}`,
    };
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        form: formOf(
          [{ id: testId('field-1'), variable: OCCUPATION, prompt }],
          { locale: 'en-US' },
        ),
      }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariable(harness, OCCUPATION, {
      name: 'fm_occupation',
      type: 'text',
      component: 'Text',
    });
    const ego = harness.hostCodebook().ego;
    harness.receiveCodebookUpdate({
      ego: {
        ...ego,
        variables: {
          ...ego?.variables,
          [egoMood]: {
            name: 'ego_mood',
            type: 'categorical',
            component: 'CheckboxGroup',
            options: [
              { id: calm, value: 'calm', label: { 'en-US': 'Calm' } },
              {
                id: testOptionId(egoMood, 'tense'),
                value: 'tense',
                label: { 'en-US': 'Tense' },
              },
            ],
          },
        },
      },
    });
    await harness.opened();

    // The attribute, and its first option, get the ids the text names.
    vi.mocked(createVariableId).mockReturnValueOnce(created);
    vi.mocked(createOptionId).mockReturnValueOnce(woman);
    await inventAttribute(
      harness.user,
      attributeField('Gender identity attribute'),
      'gender_created',
    );
    const editor = within(
      await screen.findByRole('dialog', {
        name: 'Create a new gender identity attribute',
      }),
    );
    await harness.user.click(
      editor.getByRole('button', { name: 'Create attribute' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(variableIdByName(harness, 'gender_created')).toBe(created);
    expect(
      get(editorPersonVariables(harness), [created, 'options', 0]),
    ).toMatchObject({ id: woman, value: 'woman' });

    const dialog = within(await openGenderOptions(harness));
    await removeOption(harness, 1);
    await harness.user.click(
      dialog.getByRole('button', { name: 'Save attribute' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () =>
      expect((await summaryRows()).map(([label]) => label)).not.toContain(
        'Woman',
      ),
    );
    // Neither the attribute nor the option was ever in the protocol.
    expect(
      harness.stagedCodebook()[FAMILY_MEMBER_SECTION]?.base?.variables,
    ).not.toHaveProperty(created);

    const request = await harness.submit();
    expect(request).not.toBeNull();
    expect(
      get(request?.stageDocument, ['form', 'fields', 0, 'prompt']),
    ).toEqual({ 'en-US': `${job('')} ${feeling}` });
    // Saved with the options the edit left it.
    expect(
      get(harness.protocolSections()[FAMILY_MEMBER_SECTION]?.variables, [
        created,
        'options',
      ]),
    ).toEqual(
      [
        'man',
        'nonBinary',
        'differentIdentity',
        'unknown',
        'preferNotToSay',
      ].map((value) => expect.objectContaining({ value })),
    );
  });

  it('keeps the words a stage gave its options when the dialog is cancelled', async () => {
    const harness = openFixture();
    await harness.opened();
    const dialog = within(await openGenderOptions(harness));

    await harness.user.click(
      dialog.getByRole('button', { name: 'Edit option 1' }),
    );
    await chooseSelectOption(
      harness.user,
      dialog.getByRole('combobox', { name: 'Kinship words' }),
      WORDS.neutral,
    );
    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect((await summaryRows())[0]).toEqual(['Woman', WORDS.feminine]);
  });

  it('offers no way to edit them to a spectator', async () => {
    const harness = renderStageEditor({
      stageId: 'family-pedigree-1',
      editor: familyPedigreeEditor,
      readOnly: true,
    });
    await harness.opened();
    expect((await summaryRows())[0]).toEqual(['Woman', WORDS.feminine]);

    expect(screen.queryByRole('button', { name: 'Edit options' })).toBeNull();
  });
});

describe('the name question', () => {
  it('shows Network Canvas’s wording, and saves none of it', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(
      await screen.findByRole('textbox', { name: 'Name question' }),
    ).toHaveValue('Name (optional)');
    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument)).not.toHaveProperty(
      'nameField',
    );
  });

  it('stays as the researcher wrote it when the person type changes', async () => {
    const harness = openNewStage();
    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );
    const question = await screen.findByRole('textbox', {
      name: 'Name question',
    });
    await harness.user.clear(question);
    await harness.user.type(question, 'What do you call them?');
    await harness.user.tab();

    await harness.user.click(screen.getByRole('radio', { name: 'person' }));

    // Nothing that describes the person type is lost, so nothing is asked.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      await screen.findByRole('textbox', { name: 'Name question' }),
    ).toHaveValue('What do you call them?');
  });

  it('shows Network Canvas’s guidance when the stage holds none, and saves none of it', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        nodeConfiguration: {
          ...nodeConfigurationOf(loadFixtureStage('family-pedigree-1').fields),
          nameField: { prompt: { 'en-US': 'Name' } },
        },
      }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();

    // The interview always shows the guidance, so the field starts on
    // Network Canvas's.
    expect(
      await screen.findByRole('textbox', { name: 'Name question guidance' }),
    ).toHaveTextContent('A first name or nickname is fine.');
    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument).nameField).toEqual({
      prompt: { 'en-US': 'Name' },
    });
  });
});

describe('the completeness requirement', () => {
  const switchOn = async (harness: StageEditorHarness) => {
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Completeness' }),
    );
  };

  it('is off by default, and a stage saved that way holds no completeness', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(
      await screen.findByRole('switch', { name: 'Completeness' }),
    ).not.toBeChecked();
    expect(screen.queryByText('Relatives to record')).toBeNull();
    const request = await harness.submit();
    expect(request?.stageDocument).not.toHaveProperty('completeness');
  });

  it('offers both biological parents, required, when switched on', async () => {
    const harness = openFixture();
    await harness.opened();
    addFamilyMemberVariables(harness, {
      [RELATIVES_NOT_RECORDED]: RELATIVES_NOT_RECORDED_VARIABLE,
    });

    await switchOn(harness);
    await bindSlot(harness, 'Relatives not recorded', RELATIVES_NOT_RECORDED);

    expect(
      await screen.findByRole('option', { name: /Both biological parents/ }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: /Required/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const request = await harness.submit();
    expect(request?.stageDocument).toMatchObject({
      completeness: {
        scope: 'parents',
        enforcement: 'required',
        relativesNotRecordedAttribute: RELATIVES_NOT_RECORDED,
      },
    });
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('shows its checklist’s words in the participant wording only while switched on', async () => {
    const harness = openFixture();
    await harness.opened();
    addFamilyMemberVariables(harness, {
      [RELATIVES_NOT_RECORDED]: RELATIVES_NOT_RECORDED_VARIABLE,
    });
    await openStageWording(harness);
    await screen.findByRole('textbox', { name: 'Carrier question' });
    expect(
      screen.queryByRole('textbox', { name: 'Missing parents item' }),
    ).toBeNull();

    await switchOn(harness);
    await bindSlot(harness, 'Relatives not recorded', RELATIVES_NOT_RECORDED);
    expect(
      await screen.findByRole('textbox', { name: 'Missing parents item' }),
    ).toBeVisible();

    await harness.user.click(
      screen.getByRole('switch', { name: 'Completeness' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove the requirement' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Missing parents item' }),
      ).toBeNull(),
    );
  });

  it('writes none of the words of its checklist, which the interview shows as Network Canvas supplies them', async () => {
    const harness = openFixture();
    await harness.opened();
    addFamilyMemberVariables(harness, {
      [RELATIVES_NOT_RECORDED]: RELATIVES_NOT_RECORDED_VARIABLE,
    });

    await switchOn(harness);
    await bindSlot(harness, 'Relatives not recorded', RELATIVES_NOT_RECORDED);
    expect(
      screen.queryByRole('textbox', { name: 'Missing parents item' }),
    ).toBeNull();

    const request = await harness.submit();
    const document = request?.stageDocument;
    for (const path of [
      'completeness.itemText.parents.listItem',
      'completeness.itemText.siblings.question',
      'completeness.itemText.children.noneButton',
      'completeness.itemText.details.listItem',
      'completeness.recommendedNote',
    ]) {
      expect(get(document, path), path).toBeUndefined();
    }
  });

  it('saves the scope and enforcement the researcher chooses', async () => {
    const harness = openFixture();
    await harness.opened();
    addFamilyMemberVariables(harness, {
      [RELATIVES_NOT_RECORDED]: RELATIVES_NOT_RECORDED_VARIABLE,
    });

    await switchOn(harness);
    await bindSlot(harness, 'Relatives not recorded', RELATIVES_NOT_RECORDED);
    await harness.user.click(
      await screen.findByRole('option', {
        name: /Three generations, to first cousins/,
      }),
    );
    await harness.user.click(
      screen.getByRole('option', { name: /Recommended/ }),
    );

    const request = await harness.submit();
    expect(request?.stageDocument).toMatchObject({
      completeness: { scope: 'thirdDegree', enforcement: 'recommended' },
    });
  });

  it('refuses a switched-on requirement with no attribute for the answers', async () => {
    const harness = openFixture();
    await harness.opened();

    await switchOn(harness);
    await screen.findByText('Relatives not recorded', {
      selector: FIELD_LABEL,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      harness.outline().find((section) => section.title === 'Completeness')
        ?.state,
    ).toBe('Has a problem');
  });

  it('seeds a new attribute with the owned options, locked', async () => {
    const harness = openFixture();
    await harness.opened();

    await switchOn(harness);
    await screen.findByText('Relatives not recorded', {
      selector: FIELD_LABEL,
    });
    await inventAttribute(
      harness.user,
      attributeField('Relatives not recorded'),
      'not_recorded',
    );

    const table = await screen.findByRole('table', {
      name: /set by the interface that uses this attribute/i,
    });
    expect(
      [...table.querySelectorAll('tbody tr')].map((row) =>
        [...row.querySelectorAll('td')].map(
          (cell) => cell.textContent?.trim() ?? '',
        ),
      ),
    ).toEqual(
      PEDIGREE_RELATIVES_NOT_RECORDED_OPTIONS.map((option) => [
        option.label,
        option.value,
      ]),
    );
  });

  it('removes the whole requirement when switched off again', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        completeness: {
          scope: 'firstDegree',
          enforcement: 'required',
          relativesNotRecordedAttribute: RELATIVES_NOT_RECORDED,
        },
      }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariables(harness, {
      [RELATIVES_NOT_RECORDED]: RELATIVES_NOT_RECORDED_VARIABLE,
    });
    await harness.opened();

    const toggle = await screen.findByRole('switch', { name: 'Completeness' });
    expect(toggle).toBeChecked();
    expect(
      await screen.findByRole('option', {
        name: /Parents, siblings and children/,
      }),
    ).toHaveAttribute('aria-selected', 'true');
    await harness.user.click(toggle);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove the requirement' }),
    );

    const request = await harness.submit();
    expect(request?.stageDocument).not.toHaveProperty('completeness');
  });
});

describe('the gender identity words', () => {
  /** The fixture pedigree with its gender identity mapped as given. */
  const withTerms = (terms: readonly Record<string, unknown>[]) => {
    const nodeConfiguration =
      loadFixtureStage('family-pedigree-1').fields.nodeConfiguration;
    const genderIdentity = isRecord(nodeConfiguration)
      ? nodeConfiguration.genderIdentity
      : undefined;
    return familyPedigreeStageWith({
      nodeConfiguration: {
        ...(isRecord(nodeConfiguration) ? nodeConfiguration : {}),
        genderIdentity: {
          ...(isRecord(genderIdentity) ? genderIdentity : {}),
          terms: [...terms],
        },
      },
    });
  };

  const termsOf = (document: SectionDoc | undefined) => {
    const genderIdentity = nodeConfigurationOf(document).genderIdentity;
    return isRecord(genderIdentity) ? genderIdentity.terms : undefined;
  };

  it('shows each option of the attribute with the words it takes, read-only', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(await summaryRows()).toEqual([
      ['Woman', WORDS.feminine],
      ['Man', WORDS.masculine],
      ['Non-binary', WORDS.neutral],
      ['A different identity', WORDS.neutral],
      ['Don’t know', WORDS.unknown],
      ['Prefer not to say', WORDS.neutral],
    ]);
    // Next to the button that edits them, and nothing to edit here.
    expect(
      await screen.findByRole('button', { name: 'Edit options' }),
    ).toBeVisible();
    expect(screen.queryByRole('combobox', { name: /words/i })).toBeNull();
  });

  it('shows neutral words for an option the stage gives none', async () => {
    const harness = renderStageEditor({
      stage: withTerms([{ value: 'woman', words: 'feminine' }]),
      editor: familyPedigreeEditor,
    });
    await harness.opened();

    const rows = await summaryRows();
    expect(rows[0]).toEqual(['Woman', WORDS.feminine]);
    expect(rows[1]).toEqual(['Man', WORDS.neutral]);
  });

  it('writes the whole mapping when one option’s words are changed in the dialog', async () => {
    const harness = renderStageEditor({
      stage: withTerms([{ value: 'woman', words: 'feminine' }]),
      editor: familyPedigreeEditor,
    });
    await harness.opened();
    const dialog = within(await openGenderOptions(harness));

    await harness.user.click(
      dialog.getByRole('button', { name: 'Edit option 2' }),
    );
    await chooseSelectOption(
      harness.user,
      dialog.getByRole('combobox', { name: 'Kinship words' }),
      WORDS.masculine,
    );
    await harness.user.click(
      dialog.getByRole('button', { name: 'Save attribute' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const request = await harness.submit();
    expect(termsOf(request?.stageDocument)).toEqual([
      { value: 'woman', words: 'feminine' },
      { value: 'man', words: 'masculine' },
      { value: 'nonBinary', words: 'neutral' },
      { value: 'differentIdentity', words: 'neutral' },
      { value: 'unknown', words: 'neutral' },
      { value: 'preferNotToSay', words: 'neutral' },
    ]);
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('drops an entry for a value the attribute does not have', async () => {
    const harness = renderStageEditor({
      stage: withTerms([
        { value: 'woman', words: 'feminine' },
        { value: 'agender', words: 'masculine' },
      ]),
      editor: familyPedigreeEditor,
    });
    await harness.opened();
    await summaryRows();

    const request = await harness.submit();
    const values = (termsOf(request?.stageDocument) as { value: string }[]).map(
      (term) => term.value,
    );
    expect(values).not.toContain('agender');
    expect(values).toContain('woman');
    expect(termsOf(request?.stageDocument)).toContainEqual({
      value: 'woman',
      words: 'feminine',
    });
  });

  it('shows each option and its words in a table with Option and Kinship words columns', async () => {
    const harness = openFixture();
    await harness.opened();
    const table = await screen.findByRole('table', {
      name: 'Gender identity option values',
    });

    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual(['Option', 'Kinship words']);
    expect((await summaryRows())[1]).toEqual(['Man', WORDS.masculine]);
  });

  it('is withheld until an attribute is chosen', async () => {
    const harness = openNewStage();
    await harness.user.click(
      await screen.findByRole('radio', { name: 'family member' }),
    );
    await screen.findByText('Gender identity attribute', {
      selector: FIELD_LABEL,
    });
    expect(
      screen.queryByRole('table', { name: 'Gender identity option values' }),
    ).toBeNull();

    addFreshGenderAttribute(harness);
    await bindSlot(harness, 'Gender identity attribute', FRESH_GENDER_ID);

    expect(
      await screen.findByRole('table', {
        name: 'Gender identity option values',
      }),
    ).toBeVisible();
  });

  describe('when an existing attribute is bound to the slot', () => {
    const CUSTOM_GENDER = {
      name: 'customGender',
      type: 'categorical',
      options: [
        {
          id: testId('option/customGender/woman'),
          value: 'woman',
          label: { 'en-US': 'Female' },
        },
        {
          id: testId('option/customGender/agender'),
          value: 'agender',
          label: { 'en-US': 'Agender' },
        },
        {
          id: testId('option/customGender/man'),
          value: 'man',
          label: { 'en-US': 'Male' },
        },
        {
          id: testId('option/customGender/unknown'),
          value: 'unknown',
          label: { 'en-US': 'Unsure' },
        },
      ],
    };
    const OTHER_GENDER = {
      name: 'otherGender',
      type: 'categorical',
      options: [
        {
          id: testId('option/otherGender/preferNotToSay'),
          value: 'preferNotToSay',
          label: { 'en-US': 'No answer' },
        },
        {
          id: testId('option/otherGender/woman'),
          value: 'woman',
          label: { 'en-US': 'W' },
        },
        {
          id: testId('option/otherGender/nonbinary'),
          value: 'nonbinary',
          label: { 'en-US': 'NB' },
        },
      ],
    };

    /** A person type with no gender identity bound yet. */
    const openUnbound = async () => {
      const harness = renderStageEditor({
        stage: familyPedigreeStageWith({
          nodeConfiguration: {
            nameAttribute: FM_NAME,
            sexAssignedAtBirthAttribute: SEX_ASSIGNED_AT_BIRTH,
            egoAttribute: IS_EGO,
          },
        }),
        editor: familyPedigreeEditor,
      });
      addFamilyMemberVariables(harness, {
        [CUSTOM_GENDER_ID]: CUSTOM_GENDER,
        [OTHER_GENDER_VARIABLE_ID]: OTHER_GENDER,
      });
      await harness.opened();
      await switchOnGenderIdentity(harness);
      return harness;
    };

    it('prefills the words of the default each option’s value names, and neutral for the rest', async () => {
      const harness = await openUnbound();

      await bindSlot(harness, 'Gender identity attribute', CUSTOM_GENDER_ID);

      expect(await summaryRows()).toEqual([
        ['Female', WORDS.feminine],
        ['Agender', WORDS.neutral],
        ['Male', WORDS.masculine],
        ['Unsure', WORDS.unknown],
      ]);

      const request = await harness.submit();
      expect(termsOf(request?.stageDocument)).toEqual([
        { value: 'woman', words: 'feminine' },
        { value: 'agender', words: 'neutral' },
        { value: 'man', words: 'masculine' },
        { value: 'unknown', words: 'unknown' },
      ]);
    });

    it('does not rewrite a saved mapping when the stage is opened', async () => {
      const harness = renderStageEditor({
        stage: withTerms([
          { value: 'woman', words: 'neutral' },
          { value: 'man', words: 'feminine' },
        ]),
        editor: familyPedigreeEditor,
      });
      await harness.opened();
      expect((await summaryRows())[0]).toEqual(['Woman', WORDS.neutral]);

      const request = await harness.submit();
      expect(termsOf(request?.stageDocument)).toEqual(
        expect.arrayContaining([
          { value: 'woman', words: 'neutral' },
          { value: 'man', words: 'feminine' },
        ]),
      );
    });

    it('replaces the mapping with one for the new options when another attribute is chosen', async () => {
      const harness = await openUnbound();
      await bindSlot(harness, 'Gender identity attribute', CUSTOM_GENDER_ID);
      const dialog = within(await openGenderOptions(harness));
      await harness.user.click(
        dialog.getByRole('button', { name: 'Edit option 2' }),
      );
      await chooseSelectOption(
        harness.user,
        dialog.getByRole('combobox', { name: 'Kinship words' }),
        WORDS.masculine,
      );
      await harness.user.click(
        dialog.getByRole('button', { name: 'Save attribute' }),
      );
      await waitFor(async () =>
        expect((await summaryRows())[1]).toEqual(['Agender', WORDS.masculine]),
      );

      await bindSlot(
        harness,
        'Gender identity attribute',
        OTHER_GENDER_VARIABLE_ID,
      );

      await waitFor(async () =>
        expect(await summaryRows()).toEqual([
          ['No answer', WORDS.neutral],
          ['W', WORDS.feminine],
          ['NB', WORDS.neutral],
        ]),
      );
      const request = await harness.submit();
      expect(termsOf(request?.stageDocument)).toEqual([
        { value: 'preferNotToSay', words: 'neutral' },
        { value: 'woman', words: 'feminine' },
        { value: 'nonbinary', words: 'neutral' },
      ]);
    });
  });
});

describe('the wording', () => {
  const choice = (name: RegExp) => screen.findByRole('option', { name });

  const framingOf = (document: SectionDoc | undefined): unknown =>
    document?.framing;

  it('is everyday kinship words for a stage that stores nothing, and saving it stores nothing', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(await choice(/^Everyday kinship words/)).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const request = await harness.submit();
    expect(request?.stageDocument).not.toHaveProperty('framing');
  });

  it('describes each choice by where the words come from', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(await choice(/^Everyday kinship words/)).toHaveTextContent(
      'A person’s words come from their gender identity when this stage asks about it, and from their sex assigned at birth when it does not.',
    );
    expect(await choice(/^Egg parent and sperm parent/)).toHaveTextContent(
      'Every other relative gets a neutral word',
    );
    expect(await choice(/^Let the participant choose/)).toHaveTextContent(
      'when they first reach the stage',
    );
  });

  it.each([
    ['Egg parent and sperm parent', 'gamete'],
    ['Let the participant choose', 'participantPreference'],
  ])('saves %s as framing "%s"', async (label, framing) => {
    const harness = openFixture();
    await harness.opened();

    await harness.user.click(await choice(new RegExp(`^${label}`)));

    const request = await harness.submit();
    expect(framingOf(request?.stageDocument)).toBe(framing);
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('removes the key again when the everyday words are chosen back', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({ framing: 'gamete' }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();
    expect(await choice(/^Egg parent and sperm parent/)).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await harness.user.click(await choice(/^Everyday kinship words/));

    const request = await harness.submit();
    expect(request?.stageDocument).not.toHaveProperty('framing');
  });

  it('keeps a saved choice when the stage is opened and saved untouched', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({ framing: 'participantPreference' }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();

    expect(await choice(/^Let the participant choose/)).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const request = await harness.submit();
    expect(framingOf(request?.stageDocument)).toBe('participantPreference');
  });
});

/** The fixture pedigree's question about the family, limited to one sex. */
const SEX_LIMITED_PROMPT = (() => {
  const { nominationPrompts } = loadFixtureStage('family-pedigree-1').fields;
  const [prompt] = Array.isArray(nominationPrompts) ? nominationPrompts : [];
  if (!isRecord(prompt)) {
    throw new Error(
      'The fixture stage "family-pedigree-1" has no nomination prompt.',
    );
  }
  return { ...prompt, onlyForSexAssignedAtBirth: 'female' };
})();

describe('the participant wording', () => {
  const part = () =>
    screen.findByRole('button', { name: 'Specific to this stage' });
  const wordingOf = (document: SectionDoc | undefined) =>
    isRecord(document?.wording) ? document.wording : {};

  it('opens with the stage’s own wording closed and none of its fields on screen', async () => {
    const harness = openFixture();
    await harness.opened();
    const section = await screen.findByRole('switch', {
      name: 'Customize built-in wording',
    });
    if (section.getAttribute('aria-checked') !== 'true') {
      await harness.user.click(section);
    }

    expect(await part()).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.queryByText('Carrier question', { selector: FIELD_LABEL }),
    ).toBeNull();
    // The closed part still owns the wording it parks.
    expect(harness.ownedKeys()).toContain('wording');
  });

  it('shows every setting, with no headings between them, once opened', async () => {
    const harness = openFixture();
    await harness.opened();

    await openStageWording(harness);

    expect(
      wordsOf(await screen.findByRole('textbox', { name: 'Carrier question' })),
    ).toBe(String(get(EVERY_PEDIGREE_WORD, ['carrierLabel', 'en-US'])));
    expect(
      await screen.findByText('Connect question', { selector: FIELD_LABEL }),
    ).toBeVisible();
    expect(
      await screen.findByText('Panel title', { selector: FIELD_LABEL }),
    ).toBeVisible();
    for (const name of [
      'Drawing the family',
      'Connecting people',
      'Adding a family member',
    ]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('says under each setting where the participant sees it', async () => {
    const harness = openFixture();
    await harness.opened();

    await openStageWording(harness);

    expect(
      await screen.findByRole('textbox', { name: 'Carrier question' }),
    ).toHaveAccessibleDescription(/Question asking who carried the pregnancy/);
  });

  /**
   * Every setting is seeded from the stage and written back unchanged. The
   * gated settings are on, so their fields are among them.
   */
  it('saves every setting unchanged through its field', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        framing: 'participantPreference',
        nominationPrompts: [SEX_LIMITED_PROMPT],
        wording: EVERY_PEDIGREE_WORD,
      }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();
    await openStageWording(harness);

    await harness.roundTrip({ unowned: [] });
  });

  it('saves every setting of the completeness checklist unchanged through its field', async () => {
    const supplied = stageFieldsForEditing(
      'FamilyPedigree',
      {
        completeness: {
          scope: 'firstDegree',
          enforcement: 'recommended',
          relativesNotRecordedAttribute: RELATIVES_NOT_RECORDED,
        },
      },
      { defaultLocale: 'en-US', locales: ['en-US'] },
    );
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({ completeness: supplied.completeness }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariables(harness, {
      [RELATIVES_NOT_RECORDED]: RELATIVES_NOT_RECORDED_VARIABLE,
    });
    await harness.opened();
    await openStageWording(harness);
    // The supplied document already holds every setting, so the round trip
    // alone would not notice a setting with no field.
    for (const name of [
      'Missing parents item',
      'Brothers and sisters item',
      'No brothers or sisters button',
      'Brothers and sisters question in the side panel',
      'Children item',
      'No children button',
      'Children question in the side panel',
      'Missing details item',
      'Note about continuing anyway',
    ]) {
      expect(await screen.findByRole('textbox', { name })).toBeVisible();
    }

    await harness.roundTrip({ unowned: [] });
  });

  it('saves the stage unchanged with its own wording closed', async () => {
    const harness = openFixture();
    await harness.opened();

    // The closed part parks the wording, and the stage keeps every word of
    // it all the same.
    await harness.roundTrip({ unowned: [] });
  });

  it('keeps what was written after the wording is closed', async () => {
    const harness = openFixture();
    await harness.opened();
    await openStageWording(harness);
    const field = await screen.findByRole('textbox', {
      name: 'Carrier question',
    });
    await harness.user.clear(field);
    await harness.user.type(field, 'Point');

    await harness.user.click(await part());
    await waitFor(() =>
      expect(
        screen.queryByRole('textbox', { name: 'Carrier question' }),
      ).toBeNull(),
    );

    const request = await harness.submit();
    expect(wordingOf(request?.stageDocument).carrierLabel).toEqual({
      'en-US': 'Point',
    });
  });

  it('refuses an emptied setting, and keeps the wording open over it', async () => {
    const harness = openFixture();
    await harness.opened();
    await openStageWording(harness);
    await harness.user.clear(
      await screen.findByRole('textbox', { name: 'Carrier question' }),
    );

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByRole('textbox', { name: 'Carrier question' }),
    ).toHaveFocus();

    // Closing it would hide the field that has to be put right.
    const trigger = await part();
    await harness.user.click(trigger);
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-expanded', 'true'),
    );
    expect(
      screen.getByRole('textbox', { name: 'Carrier question' }),
    ).toBeInTheDocument();
  });

  it('opens the stage’s own wording over a setting the protocol refuses', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        wording: {
          ...wordingOf(loadFixtureStage('family-pedigree-1').fields),
          // A placeholder this setting does not offer.
          connectQuestion: { 'en-US': 'How is {nobody} related?' },
        },
      }),
      editor: familyPedigreeEditor,
    });
    await harness.opened();
    // The stage was opened with the problem, which is reported as it opens
    // (a stage with no changes offers no save), so the stage's own part of
    // the section opens over it without a save.
    const trigger = await part();
    await waitFor(() =>
      expect(trigger).toHaveAttribute('aria-expanded', 'true'),
    );
    expect(
      await screen.findByText('Connect question', { selector: FIELD_LABEL }),
    ).toBeVisible();

    // And a save is refused for it, with the part still open over it.
    expect(await harness.submit()).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('the nomination prompts', () => {
  const HEART_DISEASE_NAME = 'has_heart_disease';
  const HEART_DISEASE = testVariableId(HEART_DISEASE_NAME);
  /** The boolean the fixture pedigree's own nomination prompt sets. */
  const FIXTURE_PROMPT_FLAG = familyMemberVariable('hasConditionX');

  const nominationPromptsOf = (
    document: SectionDoc | undefined,
  ): Record<string, unknown>[] =>
    Array.isArray(document?.nominationPrompts)
      ? document.nominationPrompts.filter(isRecord)
      : [];

  /**
   * The fixture pedigree asks one nomination prompt (the narrative pedigree's
   * disease reads it), so these start from the stage without it.
   */
  const openWithoutPrompts = () =>
    renderStageEditor({
      stage: familyPedigreeStageWithout(['nominationPrompts']),
      editor: familyPedigreeEditor,
    });

  const savedPrompt = {
    id: testId('nomination-1'),
    text: { 'en-US': 'Who in your family has had heart disease?' },
    attribute: HEART_DISEASE,
    onlyForSexAssignedAtBirth: 'female',
  };

  const fixtureWording = (): SectionDoc => {
    const { wording } = loadFixtureStage('family-pedigree-1').fields;
    return isRecord(wording) ? (wording as SectionDoc) : {};
  };

  const openWithAPrompt = async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        nominationPrompts: [savedPrompt],
        wording: fixtureWording(),
      }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariable(harness, HEART_DISEASE, {
      name: HEART_DISEASE_NAME,
      type: 'boolean',
    });
    await harness.opened();
    return harness;
  };

  /** Switches the section on, where the stage has no prompts yet. */
  const switchOnPrompts = async (harness: StageEditorHarness) => {
    const toggle = await screen.findByRole('switch', {
      name: 'Nomination prompts',
    });
    if (toggle.getAttribute('aria-checked') !== 'true') {
      await harness.user.click(toggle);
    }
  };

  const startAPrompt = async (harness: StageEditorHarness) => {
    await switchOnPrompts(harness);
    await harness.user.click(
      await screen.findByRole('button', {
        name: 'Create new nomination prompt',
      }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who has had diabetes?',
    );
    return await screen.findByRole('dialog');
  };

  const addThePrompt = async (harness: StageEditorHarness) => {
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };

  /**
   * Two prompts setting one attribute would record their answers as one, so
   * a new prompt is not offered the attribute an existing prompt sets — while
   * the existing prompt keeps it on offer for itself.
   */
  it('offers a new prompt no attribute another prompt sets', async () => {
    const harness = await openWithAPrompt();
    const dialog = await startAPrompt(harness);
    expect(
      await offeredAttributes(
        harness.user,
        attributeField('Attribute', dialog),
      ),
    ).not.toContain(HEART_DISEASE);
  });

  it('keeps a prompt’s own attribute on offer when it is edited', async () => {
    const harness = await openWithAPrompt();
    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit nomination prompt' }),
    );
    const editing = await screen.findByRole('dialog');
    expect(
      await offeredAttributes(
        harness.user,
        attributeField('Attribute', editing),
      ),
    ).toContain(HEART_DISEASE);
  });

  /**
   * The person form keeps a deleted field's entry until the stage is saved,
   * so that Undo can bring the field back whole. Only a field that the form
   * places asks anything, so a prompt may set the attribute again at once.
   */
  it('offers a prompt the attribute of a person field that has been deleted', async () => {
    const harness = openWithoutPrompts();
    addFamilyMemberVariable(harness, HEART_DISEASE, {
      name: HEART_DISEASE_NAME,
      type: 'boolean',
    });
    await harness.opened();
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Additional form fields' }),
    );
    const fieldId = await chooseIn(
      harness,
      await newFieldPicker(harness),
      HEART_DISEASE,
    );

    // While the form asks it, a prompt may not set it.
    await switchOnPrompts(harness);
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new nomination prompt' }),
    );
    const asked = await screen.findByRole('dialog');
    expect(
      await offeredAttributes(harness.user, attributeField('Attribute', asked)),
    ).not.toContain(HEART_DISEASE);
    await harness.user.click(
      within(asked).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const editor = await formEditor();
    await selectField(harness, editor, fieldId);
    await harness.user.click(await deleteButtonOf(editor, fieldId));
    await waitFor(() =>
      expect(editor.querySelector(`[data-field-id="${fieldId}"]`)).toBeNull(),
    );

    const dialog = await startAPrompt(harness);
    await chooseAttributeById(
      harness.user,
      attributeField('Attribute', dialog),
      HEART_DISEASE,
    );
    // The prompt's own check at Add accepts it too: the dialog closes.
    await addThePrompt(harness);
    expect(
      screen.getByRole('button', { name: 'Edit nomination prompt' }),
    ).toBeInTheDocument();
  });

  it('is switched off until the researcher asks for prompts, and saves no key', async () => {
    const harness = openWithoutPrompts();
    await harness.opened();

    expect(
      await screen.findByRole('switch', { name: 'Nomination prompts' }),
    ).not.toBeChecked();
    expect(
      screen.queryByRole('button', { name: 'Create new nomination prompt' }),
    ).toBeNull();
    const request = await harness.submit();
    expect(request?.stageDocument).not.toHaveProperty('nominationPrompts');
  });

  it('is switched on for a stage that has prompts', async () => {
    await openWithAPrompt();

    expect(
      await screen.findByRole('switch', { name: 'Nomination prompts' }),
    ).toBeChecked();
  });

  it('saves a schema-valid stage for a prompt with a created attribute and a sex limit', async () => {
    const harness = openWithoutPrompts();
    await harness.opened();
    const dialog = await startAPrompt(harness);

    await inventAttribute(
      harness.user,
      attributeField('Attribute', dialog),
      'has_diabetes',
    );
    await waitFor(() =>
      expect(
        within(attributeField('Attribute', dialog)).getByText('has_diabetes'),
      ).toBeVisible(),
    );
    await harness.user.click(
      within(dialog).getByRole('option', {
        name: 'Anyone except people assigned male at birth',
      }),
    );
    await addThePrompt(harness);

    const created = variableIdByName(harness, 'has_diabetes');
    expect(created).toEqual(expect.any(String));
    expect(editorPersonVariables(harness)).toMatchObject({
      [created ?? '']: { type: 'boolean' },
    });
    const request = await harness.submit();
    // Saved with the stage that names it.
    expect(
      harness.hostCodebook().node?.[FAMILY_MEMBER]?.variables?.[created ?? ''],
    ).toMatchObject({ type: 'boolean' });
    expect(nominationPromptsOf(request?.stageDocument)).toEqual([
      {
        id: expect.any(String),
        text: { 'en-US': 'Who has had diabetes?' },
        attribute: created,
        onlyForSexAssignedAtBirth: 'female',
      },
    ]);
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('writes no limit for a prompt open to anyone', async () => {
    const harness = openWithoutPrompts();
    addFamilyMemberVariable(harness, HEART_DISEASE, {
      name: HEART_DISEASE_NAME,
      type: 'boolean',
    });
    await harness.opened();
    const dialog = await startAPrompt(harness);
    expect(
      within(dialog).getByRole('option', { name: 'Anyone' }),
    ).toHaveAttribute('aria-selected', 'true');
    await chooseAttributeById(
      harness.user,
      attributeField('Attribute', dialog),
      HEART_DISEASE,
    );
    await addThePrompt(harness);

    const request = await harness.submit();
    const [prompt] = nominationPromptsOf(request?.stageDocument);
    expect(prompt).toEqual({
      id: expect.any(String),
      text: { 'en-US': 'Who has had diabetes?' },
      attribute: HEART_DISEASE,
    });
    expect(prompt).not.toHaveProperty('onlyForSexAssignedAtBirth');
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('opens a saved prompt on what it holds, including its limit, and saves it unchanged', async () => {
    const harness = await openWithAPrompt();

    await harness.user.click(
      await screen.findByRole('button', { name: 'Edit nomination prompt' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByRole('option', {
        name: 'Anyone except people assigned male at birth',
      }),
    ).toHaveAttribute('aria-selected', 'true');
    await harness.user.click(
      within(dialog).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const request = await harness.submit();
    expect(nominationPromptsOf(request?.stageDocument)).toEqual([savedPrompt]);
  });

  it('drops the key when the section is switched off, and the stage is still valid', async () => {
    const harness = await openWithAPrompt();

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Nomination prompts' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove the prompts' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByText('Who in your family has had heart disease?'),
      ).toBeNull(),
    );

    const request = await harness.submit();
    expect(request?.stageDocument).not.toHaveProperty('nominationPrompts');
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('never gives a prompt the id the interview keeps for building the family', async () => {
    const harness = openWithoutPrompts();
    await harness.opened();
    const dialog = await startAPrompt(harness);
    await inventAttribute(
      harness.user,
      attributeField('Attribute', dialog),
      'has_diabetes',
    );
    await waitFor(() =>
      expect(
        within(attributeField('Attribute', dialog)).getByText('has_diabetes'),
      ).toBeVisible(),
    );
    await addThePrompt(harness);
    const request = await harness.submit();
    const [prompt] = nominationPromptsOf(request?.stageDocument);
    expect(isProtocolObjectId(prompt?.id)).toBe(true);
    expect(prompt?.id).not.toBe('pedigree');
  });

  it('offers only boolean attributes nothing else has claimed', async () => {
    const harness = renderStageEditor({
      stage: familyPedigreeStageWith({
        form: formOf(
          [
            {
              id: testId('field-1'),
              variable: HAS_PETS,
              prompt: { 'en-US': 'Any pets?' },
            },
          ],
          { locale: 'en-US' },
        ),
      }),
      editor: familyPedigreeEditor,
    });
    addFamilyMemberVariables(harness, {
      [HEART_DISEASE]: { name: HEART_DISEASE_NAME, type: 'boolean' },
      [HAS_PETS]: { name: 'has_pets', type: 'boolean', component: 'Toggle' },
      [NICKNAME]: { name: 'fm_nickname', type: 'text', component: 'Text' },
    });
    await harness.opened();
    const dialog = await startAPrompt(harness);

    // Not the participant marker, which the interface owns; not the attribute
    // an additional field of this very stage collects, which is validated;
    // not the text one; and not the fixture's own prompt flag, since two
    // prompts setting one attribute would record their answers as one.
    expect(
      await offeredAttributes(
        harness.user,
        attributeField('Attribute', dialog),
      ),
    ).toEqual([HEART_DISEASE]);
  });

  /**
   * An exclusive slot may be written by nothing else, and a nomination prompt
   * writes its attribute onto every person it is answered for. Offering the one
   * to the other passes each picker and then fails the whole protocol's
   * validation at save.
   */
  describe('against the participant marker', () => {
    const OTHER_FLAG_NAME = 'has_asthma';
    const OTHER_FLAG = testVariableId(OTHER_FLAG_NAME);

    it('does not offer the participant marker an attribute a prompt sets', async () => {
      const harness = await openWithAPrompt();
      addFamilyMemberVariable(harness, OTHER_FLAG, {
        name: OTHER_FLAG_NAME,
        type: 'boolean',
      });

      const offered = await offeredAttributes(
        harness.user,
        attributeField('Participant marker'),
      );

      expect(offered).toContain(OTHER_FLAG);
      expect(offered).not.toContain(HEART_DISEASE);
    });

    it('counts a prompt added in this edit, before anything is saved', async () => {
      const harness = openWithoutPrompts();
      addFamilyMemberVariables(harness, {
        [HEART_DISEASE]: { name: HEART_DISEASE_NAME, type: 'boolean' },
        [OTHER_FLAG]: { name: OTHER_FLAG_NAME, type: 'boolean' },
      });
      await harness.opened();
      const dialog = await startAPrompt(harness);
      await chooseAttributeById(
        harness.user,
        attributeField('Attribute', dialog),
        HEART_DISEASE,
      );
      await addThePrompt(harness);

      const offered = await offeredAttributes(
        harness.user,
        attributeField('Participant marker'),
      );

      expect(offered).toContain(OTHER_FLAG);
      expect(offered).not.toContain(HEART_DISEASE);
    });

    it('does not offer a prompt the attribute the participant marker has just taken', async () => {
      const harness = openWithoutPrompts();
      addFamilyMemberVariables(harness, {
        [HEART_DISEASE]: { name: HEART_DISEASE_NAME, type: 'boolean' },
        [OTHER_FLAG]: { name: OTHER_FLAG_NAME, type: 'boolean' },
      });
      await harness.opened();
      await bindSlot(harness, 'Participant marker', OTHER_FLAG);
      const dialog = await startAPrompt(harness);

      expect(
        await offeredAttributes(
          harness.user,
          attributeField('Attribute', dialog),
        ),
      ).toEqual([HEART_DISEASE, FIXTURE_PROMPT_FLAG]);
    });
  });

  it('keeps a nomination attribute out of the additional fields', async () => {
    const harness = await openWithAPrompt();

    await harness.user.click(
      await screen.findByRole('switch', { name: 'Additional form fields' }),
    );
    const picker = await newFieldPicker(harness);

    expect(offeredIn(picker)).not.toContain(HEART_DISEASE);
    expect(await reasonIn(harness, picker, HEART_DISEASE)).toBe(
      'This Family Pedigree stage already uses this attribute, so a form field cannot also collect it.',
    );
  });
});

/**
 * A narrative pedigree resolves every disease it draws through its source
 * pedigree's node type, so a type change under one leaves it naming
 * attributes the new type does not have — a protocol nobody could publish,
 * and one this editor cannot repair: the stage that would have to be remapped
 * is not the stage it is editing. The fixture's `narrative-pedigree-1` reads
 * `family-pedigree-1`.
 */
describe('the node type, while a narrative pedigree reads this stage', () => {
  it('says which stages read this pedigree', async () => {
    openFixture();

    expect(
      await screen.findByText('Other stages read this pedigree'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /these stages visualize this pedigree.*"Narrative Pedigree"/i,
      ),
    ).toBeInTheDocument();
  });

  it('refuses a node type change, naming the stages in its way', async () => {
    const harness = openFixture();

    await harness.user.click(
      await screen.findByRole('radio', { name: 'person' }),
    );

    expect(
      await screen.findByText('Cannot change node type'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/"Narrative Pedigree" reads this pedigree/),
    ).toBeInTheDocument();
    // Refused rather than confirmed: no answer to the usual question would
    // let the change through.
    expect(
      screen.queryByRole('button', { name: 'Change the node type' }),
    ).not.toBeInTheDocument();

    await harness.user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(screen.queryAllByRole('dialog')).toHaveLength(0);
    });
    expect(screen.getByRole('radio', { name: 'family member' })).toBeChecked();
  });

  it('says nothing of other stages on a pedigree nothing reads', async () => {
    openNewStage();

    await screen.findByRole('radio', { name: 'person' });
    expect(
      screen.queryByText('Other stages read this pedigree'),
    ).not.toBeInTheDocument();
  });
});

describe('recording the relationship to the participant', () => {
  const TITLE = 'Record each person’s relationship to the participant';
  const LABEL = 'Select an attribute';
  const RELATIONSHIP_VARIABLE = {
    name: 'fm_relationship',
    type: 'categorical',
    options: PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT.map((value) => ({
      id: testOptionId('fm_relationship', value),
      value,
      label: { 'en-US': value },
    })),
  };
  const switchOn = async (harness: StageEditorHarness) => {
    await harness.user.click(
      await screen.findByRole('switch', { name: TITLE }),
    );
  };

  it('is off by default, and a stage saved that way records none', async () => {
    const harness = openFixture();
    await harness.opened();

    expect(
      await screen.findByRole('switch', { name: TITLE }),
    ).not.toBeChecked();
    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument)).not.toHaveProperty(
      'relationshipToParticipantAttribute',
    );
  });

  it('offers only an attribute carrying the interface’s values, and saves a stage the schema accepts', async () => {
    const harness = openFixture();
    await harness.opened();
    addFamilyMemberVariables(harness, {
      [RELATIONSHIP]: RELATIONSHIP_VARIABLE,
      [SOME_RELATIONSHIPS]: {
        name: 'fm_someRelationships',
        type: 'categorical',
        options: [
          {
            id: testId('option/fm_someRelationships/parent'),
            value: 'parent',
            label: { 'en-US': 'Parent' },
          },
          {
            id: testId('option/fm_someRelationships/sibling'),
            value: 'sibling',
            label: { 'en-US': 'Sibling' },
          },
        ],
      },
    });

    await switchOn(harness);
    await screen.findByText(LABEL, { selector: FIELD_LABEL });
    const offered = await awaitOfferedAttributes(
      harness.user,
      attributeField(LABEL),
      (ids) => {
        expect(ids).toContain(RELATIONSHIP);
      },
    );
    expect(offered).not.toContain(SEX_ASSIGNED_AT_BIRTH);
    expect(offered).not.toContain(SOME_RELATIONSHIPS);

    await bindSlot(harness, LABEL, RELATIONSHIP);
    const request = await harness.submit();
    expect(nodeConfigurationOf(request?.stageDocument)).toMatchObject({
      relationshipToParticipantAttribute: RELATIONSHIP,
    });
    expect(familyPedigreeStage.safeParse(request?.stageDocument).success).toBe(
      true,
    );
  });

  it('seeds a new attribute with the interface’s values, locked, labelled in the researcher’s language', async () => {
    const harness = openFixture();
    await harness.opened();

    await switchOn(harness);
    await screen.findByText(LABEL, { selector: FIELD_LABEL });
    await inventAttribute(
      harness.user,
      attributeField(LABEL),
      'fm_relationship',
    );

    const table = await screen.findByRole('table', {
      name: /set by the interface that uses this attribute/i,
    });
    const rows = [...table.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map(
        (cell) => cell.textContent?.trim() ?? '',
      ),
    );
    expect(rows.map(([, value]) => value)).toEqual([
      ...PEDIGREE_RELATIONSHIPS_TO_PARTICIPANT,
    ]);
    expect(rows.slice(0, 3)).toEqual([
      ['Parent', 'parent'],
      ['Adoptive parent', 'adoptiveParent'],
      ['Step-parent', 'stepParent'],
    ]);
    expect(rows.at(-1)).toEqual(['Other relative', 'otherRelative']);
  });

  it('keeps the bound attribute out of the additional fields', async () => {
    const harness = openFixture();
    await harness.opened();
    addFamilyMemberVariables(harness, {
      [RELATIONSHIP]: RELATIONSHIP_VARIABLE,
    });

    await switchOn(harness);
    await bindSlot(harness, LABEL, RELATIONSHIP);
    await harness.user.click(
      await screen.findByRole('switch', { name: 'Additional form fields' }),
    );
    const picker = await newFieldPicker(harness);
    const offered = offeredIn(picker);
    expect(offered).not.toContain(RELATIONSHIP);
  });
});
