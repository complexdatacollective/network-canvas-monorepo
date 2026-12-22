import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import useFormStore from '@codaco/fresco-ui/form/hooks/useFormStore';
import { selectIsFormDirty } from '@codaco/fresco-ui/form/store/formStoreProvider';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';

import {
  attributeField,
  awaitOfferedAttributes,
  chooseAttributeById,
  offeredAttributes,
  openAttributePicker,
} from '../../../../testing/attributePicker.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../../testing/renderStageEditor.tsx';
import { testVariableId } from '../../../../testing/testId.ts';
import QuickAddSection from '../QuickAddSection.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const NAME = personVariable('name');
const RELATIONSHIP_TO_EGO = personVariable('relationship_to_ego');
const FM_NAME = fixtureVariableId(
  { entity: 'node', typeName: 'family member' },
  'fm_name',
);

const quickAdd = <QuickAddSection />;

/**
 * Whether the stage form holds unsaved work, read from inside it with the
 * selector the host's "Finished Editing" button reads.
 */
function DirtyFlag() {
  const dirty = useFormStore(selectIsFormDirty);
  return <p data-testid="form-dirty">{dirty ? 'dirty' : 'clean'}</p>;
}

const formIsDirty = () =>
  screen.getByTestId('form-dirty').textContent === 'dirty';

const quickAddWithDirtyFlag = (
  <>
    <QuickAddSection />
    <DirtyFlag />
  </>
);

/** The rules the EDITOR shows for one of the person type's attributes. */
const editorValidation = (
  harness: StageEditorHarness,
  variableId: string,
): Record<string, unknown> | undefined => {
  const variable =
    harness.editorCodebook().node?.[PERSON]?.variables?.[variableId];
  const validation =
    variable === undefined ? undefined : Reflect.get(variable, 'validation');
  return typeof validation === 'object' && validation !== null
    ? (validation as Record<string, unknown>)
    : undefined;
};

/** The label of the field the quick-add attribute is chosen in. */
const LABEL = 'Select an attribute';

/**
 * The field the attribute is chosen in.
 *
 * A scope rather than a control: the choice is made in a window the field's
 * trigger opens, so everything a test does to the picker it does through here.
 */
const picker = (): HTMLElement => attributeField(LABEL);

/** The same, once the section has drawn it. */
const findPicker = async (): Promise<HTMLElement> => {
  await screen.findByText(LABEL, { selector: 'label' });
  return picker();
};

/** The rules the protocol records for one of the person type's attributes. */
const personValidation = (
  harness: StageEditorHarness,
  variableId: string,
): Record<string, unknown> | undefined => {
  const variable =
    harness.hostCodebook().node?.[PERSON]?.variables?.[variableId];
  const validation =
    variable === undefined ? undefined : Reflect.get(variable, 'validation');
  return typeof validation === 'object' && validation !== null
    ? (validation as Record<string, unknown>)
    : undefined;
};

describe('what a quick-add name generator records', () => {
  it('shows the attribute the stage fills in, and saves it unchanged', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    // Waited for: the field is drawn before the stage's own value reaches it,
    // so a synchronous read can catch the picker holding nothing.
    const field = await findPicker();
    await waitFor(() => expect(within(field).getByText('name')).toBeVisible());
    // The stage's name, the type it nominates and what it asks belong to
    // sections this mount does not include, and so does the line beside the
    // field, which the messages section owns.
    await harness.roundTrip({
      unowned: ['subject', 'prompts', 'addNamePlaceholder'],
    });
  });

  /**
   * One box, one thing typed into it: only a text attribute can hold what the
   * participant types, and `layout` or a categorical would be asked for with a
   * control quick add does not have.
   */
  it('offers only attributes a single box could fill in', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    const offered = await offeredAttributes(harness.user, await findPicker());
    expect(offered).toContain(NAME);
    expect(offered).not.toContain(personVariable('age'));
    expect(offered).not.toContain(personVariable('contactType'));
    expect(offered).not.toContain(personVariable('location'));
  });

  /**
   * Quick add honours the attribute's own rules as the participant types, so
   * it is a VALIDATED writer: an attribute something else stamps a fixed value
   * onto would mix checked and unchecked answers under one name in the export.
   */
  it('does not offer an attribute another stage writes unvalidated', async () => {
    const harness = renderStageEditor({
      stage: {
        id: 'quick-add-without-a-choice',
        // The family type rather than the person one, because the exclusion
        // can only be SEEN where an unvalidated writer and this control are
        // asking for the same kind of attribute. Every text attribute the
        // person type has is written validated, so a person-typed quick add
        // would prove no more than that a boolean is not offered — which the
        // single-box rule above already refuses on type alone.
        type: 'NameGeneratorQuickAdd',
        fields: {
          label: { 'en-US': 'Quick add' },
          subject: { entity: 'node', types: [FAMILY_MEMBER] },
          quickAdd: FM_NAME,
          prompts: [
            {
              id: 'prompt-1',
              text: { 'en-US': 'Quickly add people you know' },
            },
          ],
        },
      },
      sections: quickAdd,
    });

    const offered = await offeredAttributes(harness.user, await findPicker());
    // `fm_name` is collected by a form elsewhere in the protocol, which is a
    // validated use and therefore allowed; `fm_relationship_to_ego` is text as
    // well, and is stamped by the family pedigree — so the same list must not
    // hold it.
    expect(offered).toContain(FM_NAME);
    expect(offered).not.toContain(testVariableId('fm_relationship_to_ego'));
  });

  /**
   * A quick-add stage with nothing to fill in creates people with no name at
   * all, and the schema refuses it — as a path, long after the researcher has
   * moved on.
   */
  it('refuses to save a stage with nothing to fill in', async () => {
    const harness = renderStageEditor({
      stage: {
        id: 'quick-add-with-no-attribute',
        type: 'NameGeneratorQuickAdd',
        fields: {
          label: { 'en-US': 'Quick add' },
          subject: { entity: 'node', types: [PERSON] },
          prompts: [
            {
              id: 'prompt-1',
              text: { 'en-US': 'Quickly add people you know' },
            },
          ],
        },
      },
      sections: quickAdd,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      screen.getByText('Choose the attribute quick add fills in.'),
    ).toBeInTheDocument();
  });

  it('records the attribute the researcher chose', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    await chooseAttributeById(
      harness.user,
      await findPicker(),
      RELATIONSHIP_TO_EGO,
    );

    const request = await harness.submit();
    expect(request?.stageDocument.quickAdd).toBe(RELATIONSHIP_TO_EGO);
  });

  /**
   * The attribute exists for the editor the moment it is created, and the
   * stage that names it is then pointed at it — which is the point of
   * inventing one here rather than sending the researcher to the codebook and
   * back. It belongs to the stage's draft: the protocol learns of it when the
   * stage is saved, and not before.
   */
  it('creates an attribute for the stage to fill in, selects it, and saves it with the stage', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    const dialog = await openAttributePicker(harness.user, await findPicker());
    await harness.user.type(
      within(dialog).getByRole('combobox', {
        name: 'Find or create an attribute',
      }),
      'nickname',
    );
    await harness.user.click(
      within(dialog).getByRole('option', {
        name: 'Create “nickname”',
      }),
    );

    const created = await waitFor(() => {
      const variables =
        harness.editorCodebook().node?.[PERSON]?.variables ?? {};
      const entry = Object.entries(variables).find(
        ([, variable]) => variable.name === 'nickname',
      );
      if (entry === undefined) throw new Error('nothing was created yet');
      return entry;
    });
    // Born required, as Architect creates it: what the participant types into
    // the quick-add box is the only thing they gave, and a node created
    // without it has no name at all. The validation section below mounts open
    // with the rule on, where the researcher can take it off deliberately.
    expect(created[1]).toEqual({
      name: 'nickname',
      type: 'text',
      validation: { required: true },
    });
    // Not in the protocol yet: it is the stage's draft.
    expect(
      Object.values(harness.hostCodebook().node?.[PERSON]?.variables ?? {}).map(
        (variable) => variable.name,
      ),
    ).not.toContain('nickname');

    // What the field shows is the researcher's NAME for the attribute; that it
    // is the one just created — rather than another attribute of that name —
    // is what the id the save records below says.
    await waitFor(() =>
      expect(within(picker()).getByText('nickname')).toBeVisible(),
    );
    const request = await harness.submit();
    expect(request?.stageDocument.quickAdd).toBe(created[0]);
    expect(
      harness.hostCodebook().node?.[PERSON]?.variables?.[created[0]],
    ).toEqual(created[1]);
  });

  /**
   * A quick-add name generator adds whatever node type its stage is about —
   * the repository's own development protocol uses this interface for a venue
   * — so copy calling what the participant adds "someone", and the attribute
   * "a person's name", was wrong for every study that is not about people.
   * Every sentence naming what the stage adds says it in the researcher's own
   * word for the type.
   */
  it('names what the stage adds in the researcher’s own words', async () => {
    renderStageEditor({
      stage: {
        id: 'quick-add-family-members',
        type: 'NameGeneratorQuickAdd',
        fields: {
          label: { 'en-US': 'Quick add' },
          subject: { entity: 'node', types: [FAMILY_MEMBER] },
          quickAdd: FM_NAME,
          prompts: [
            { id: 'prompt-1', text: { 'en-US': 'Add your relatives' } },
          ],
        },
      },
      sections: quickAdd,
    });

    expect(
      await screen.findByText(
        'Choose the attribute populated when a participant creates a node with Quick Add.',
      ),
    ).toBeInTheDocument();
    // Shown before a type has been chosen as well, so this one names nothing.
    expect(
      screen.getByText(
        "Select the attribute that is assigned a value when creating a new node using the Quick Add button. Use an attribute called 'name' here, unless you have a good reason not to. Interviewer will then automatically use this attribute as the label for the node in the interview.",
      ),
    ).toBeInTheDocument();
  });

  /** A collaborator adding an attribute has to reach the picker. */
  it('offers an attribute another session added', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    const field = await findPicker();
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: withDefaultNodeLabel({
          name: 'person',
          color: 'node-color-seq-1',
          icon: 'add-a-person',
          shape: { default: 'circle' },
          variables: {
            [NAME]: {
              name: 'name',
              type: 'text',
              component: 'Text',
            },
            [testVariableId('alias')]: {
              name: 'alias',
              type: 'text',
              component: 'Text',
            },
          },
        }),
      },
    });

    await awaitOfferedAttributes(harness.user, field, (offered) =>
      expect(offered).toContain(testVariableId('alias')),
    );
  });
});

/**
 * Architect renders the chosen attribute's own validation editor beneath the
 * picker, as a nested section the researcher switches on
 * (`sections/QuickAdd/QuickAdd.tsx:109-116`), because quick add's whole
 * bargain is that the attribute's rules are honoured as the participant types.
 * All six of the rules a text attribute can carry are reachable there, in both
 * directions; the package offered one of them, once, behind an Alert.
 */
describe('the rules the quick-add attribute’s answers have to satisfy', () => {
  it('offers them as a nested section rather than a one-way offer', async () => {
    renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    expect(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('This attribute can be left empty'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Require an answer' }),
    ).not.toBeInTheDocument();
  });

  /**
   * Quick add can only ever have chosen a text attribute, so the rules on
   * offer are the schema's for text, in one list, in the schema's order.
   */
  it('offers every rule a text attribute can carry, in one list', async () => {
    renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    await screen.findByRole('checkbox', { name: 'Required answer' });
    const rules = [
      'Required answer',
      'Minimum text length',
      'Maximum text length',
      'Email address',
      'Text pattern',
      'Unique value',
      'Different from another attribute',
      'Same as another attribute',
    ].map((rule) => screen.getByRole('checkbox', { name: rule }));
    // In document order, each after the one before it.
    for (const [index, rule] of rules.entries()) {
      const next = rules[index + 1];
      if (next === undefined) continue;
      expect(
        rule.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    for (const heading of [
      'Requirements',
      'Limits',
      'Compare to another attribute',
    ]) {
      expect(screen.queryByRole('group', { name: heading })).toBeNull();
    }
  });

  it('keeps a rule switched on, and a rule switched off, with the stage', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );
    // Merged over the rules the attribute already had rather than replacing
    // them: the researcher added one rule, not a rule map.
    await waitFor(() =>
      expect(editorValidation(harness, NAME)).toEqual({
        unique: true,
        required: true,
      }),
    );
    expect(personValidation(harness, NAME)).toEqual({ unique: true });

    await harness.user.click(
      screen.getByRole('checkbox', { name: 'Required answer' }),
    );
    await waitFor(() =>
      expect(editorValidation(harness, NAME)).toEqual({ unique: true }),
    );
  });

  /**
   * A rule switched on with no number yet is kept on screen to be corrected
   * rather than written half-set, and the row says what is missing.
   */
  it('keeps a number rule once it has a number, and not before', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    // Switching the rule on writes a length the attribute can satisfy, so the
    // map is never half-set by the act of switching it on.
    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Minimum text length' }),
    );
    await waitFor(() =>
      expect(editorValidation(harness, NAME)).toEqual({
        unique: true,
        minLength: 1,
      }),
    );

    const value = screen.getByRole('spinbutton', {
      name: 'Minimum text length',
    });
    await harness.user.clear(value);
    await harness.user.tab();

    expect(
      await screen.findByText(
        'Enter a value for "Minimum text length", or uncheck the rule.',
      ),
    ).toBeInTheDocument();
    // Nothing was kept for the empty box: a rule with no value stays on
    // screen to be corrected, and the draft still holds what it last had.
    expect(editorValidation(harness, NAME)).toEqual({
      unique: true,
      minLength: 1,
    });

    await harness.user.type(value, '2');
    await harness.user.tab();
    await waitFor(() =>
      expect(editorValidation(harness, NAME)).toEqual({
        unique: true,
        minLength: 2,
      }),
    );
  });

  it('is switched off for an attribute carrying no rules, and draws every rule off once switched on', async () => {
    const { user } = renderStageEditor({
      stage: {
        id: 'quick-add-without-rules',
        type: 'NameGeneratorQuickAdd',
        fields: {
          label: { 'en-US': 'Quick add' },
          subject: { entity: 'node', types: [PERSON] },
          quickAdd: RELATIONSHIP_TO_EGO,
          prompts: [
            {
              id: 'prompt-1',
              text: { 'en-US': 'Quickly add people you know' },
            },
          ],
        },
      },
      sections: quickAdd,
    });

    const toggle = await screen.findByRole('switch', { name: 'Validation' });
    expect(toggle).not.toBeChecked();
    expect(
      screen.queryByRole('checkbox', { name: 'Required answer' }),
    ).not.toBeInTheDocument();

    await user.click(toggle);
    expect(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Unique value' }),
    ).not.toBeChecked();
  });

  it('removes the rules when it is switched off, after asking', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
    });

    const toggle = await screen.findByRole('switch', { name: 'Validation' });
    expect(toggle).toBeChecked();

    await harness.user.click(toggle);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(toggle).toBeEnabled());
    expect(toggle).toBeChecked();
    expect(editorValidation(harness, NAME)).toEqual({ unique: true });

    await harness.user.click(toggle);
    await harness.user.click(
      await screen.findByRole('button', { name: 'Remove the rules' }),
    );
    await waitFor(() => expect(toggle).not.toBeChecked());
    expect(editorValidation(harness, NAME)).toBeUndefined();
    expect(
      screen.queryByRole('checkbox', { name: 'Unique value' }),
    ).not.toBeInTheDocument();
  });

  /**
   * The rules belong to the codebook, but changing them inside a stage editor
   * is part of editing the stage: the stage form becomes dirty (so the host
   * offers "Finished Editing" and asks before discarding), the stage document
   * itself never carries them, and saving writes them to the protocol.
   */
  it('makes the stage form dirty, and saving the stage writes the rule to the codebook', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAddWithDirtyFlag,
    });

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );
    expect(editorValidation(harness, NAME)).toEqual({
      unique: true,
      required: true,
    });
    expect(formIsDirty()).toBe(true);
    // The change is the stage's, not the protocol's, until the stage is saved.
    expect(personValidation(harness, NAME)).toEqual({ unique: true });

    const request = await harness.submit();
    expect(request?.stageDocument).not.toHaveProperty('validation');
    expect(personValidation(harness, NAME)).toEqual({
      unique: true,
      required: true,
    });
  });

  /**
   * The reported bug: changing the attribute's validation left the stage
   * looking unchanged, and cancelling kept the change. Cancelling now throws
   * the rule away, and a fresh editor over the same protocol does not see it.
   */
  it('discards the rule when the stage is cancelled, and a fresh editor does not show it', async () => {
    const first = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAddWithDirtyFlag,
    });

    expect(formIsDirty()).toBe(false);
    await first.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );
    expect(formIsDirty()).toBe(true);

    await first.cancel();
    expect(personValidation(first, NAME)).toEqual({ unique: true });

    // Reopened on a fresh host: the rule was never part of the protocol.
    const second = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAddWithDirtyFlag,
    });
    await screen.findByRole('checkbox', { name: 'Required answer' });
    expect(editorValidation(second, NAME)).toEqual({ unique: true });
    expect(
      screen.getByRole('checkbox', { name: 'Required answer' }),
    ).not.toBeChecked();
    expect(formIsDirty()).toBe(false);
  });

  /**
   * Nothing is locked while the researcher edits, so a colleague holding the
   * codebook cannot refuse a choice or a rule at that moment. The stage save
   * is refused naming them, and the rule stays in the draft.
   */
  it('refuses the stage save naming the colleague holding the codebook, and keeps the rule', async () => {
    const harness = renderStageEditor({
      stageId: 'name-generator-quick-add-1',
      sections: quickAdd,
      heldSections: [
        {
          sectionId: sectionId({ kind: 'codebookNode', typeId: PERSON }),
          displayName: 'Robin',
        },
      ],
    });

    await harness.user.click(
      await screen.findByRole('checkbox', { name: 'Required answer' }),
    );
    expect(editorValidation(harness, NAME)).toEqual({
      unique: true,
      required: true,
    });

    expect(await harness.submit()).toBeNull();
    expect(
      await screen.findByText(
        'Robin is currently editing a section needed for this change.',
      ),
    ).toBeInTheDocument();
    expect(personValidation(harness, NAME)).toEqual({ unique: true });
    expect(editorValidation(harness, NAME)).toEqual({
      unique: true,
      required: true,
    });
  });
});
