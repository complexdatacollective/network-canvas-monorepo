import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CATEGORICAL_BIN_MAX_BINS } from '@codaco/protocol-validation';

import {
  attributeField,
  chooseAttributeById,
  offeredAttributes,
} from '../../../../testing/attributePicker.ts';
import {
  fixtureTypeId,
  fixtureVariableId,
} from '../../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../../testing/renderStageEditor.tsx';
import {
  testId,
  testOptionId,
  testVariableId,
} from '../../../../testing/testId.ts';
import { switchOnValidation } from '../../../../testing/validationSection.ts';
import { writeInto } from '../../../__tests__/writeInto.ts';
import CategoricalBinPromptsSection from '../CategoricalBinPromptsSection.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const familyMemberVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'family member' }, name);
const CONTACT_TYPE = personVariable('contactType');
const RELATIONSHIP = personVariable('relationship_to_ego');

/** The label of the field the bins' own attribute is chosen in. */
const BINS_LABEL = 'Attribute';

/** The two names the picker's trigger goes by, held or not. */
const TRIGGER = /^(Select|Change) attribute$/u;

/**
 * The field the bins' attribute is chosen in, once the prompt has drawn it.
 *
 * A scope rather than a control: the attribute is picked in a window the
 * field's trigger opens, so everything a test does to it, it does through
 * here.
 */
const findBinsField = async (): Promise<HTMLElement> => {
  await screen.findByText(BINS_LABEL, { selector: 'label' });
  return attributeField(BINS_LABEL);
};

const openSection = () => ({
  stageId: 'categorical-bin-1' as const,
  sections: <CategoricalBinPromptsSection />,
});

/** The same section over a stage built for the case, rather than the fixture's. */
const openStage = (fields: Record<string, unknown>) => ({
  stage: {
    id: testId('CategoricalBin-stage'),
    type: 'CategoricalBin' as const,
    fields,
  },
  sections: <CategoricalBinPromptsSection />,
});

const binningPeople = (prompt: Record<string, unknown>) =>
  openStage({
    label: { 'en-US': 'Categorical Bin' },
    subject: { entity: 'node', types: [PERSON] },
    prompts: [prompt],
  });

const prompts = (stage: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(stage.prompts)
    ? stage.prompts.filter(
        (row: unknown): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];

describe('the questions a categorical bin asks', () => {
  it('offers only the categorical attributes of the type the stage is about', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    const picker = await findBinsField();
    expect(await offeredAttributes(harness.user, picker)).toEqual([
      CONTACT_TYPE,
    ]);
    await waitFor(() =>
      expect(within(picker).getByText('contactType')).toBeVisible(),
    );
  });

  /**
   * A stage whose STORED subject names the wrong part of the network.
   *
   * This interface is node-based — the schema pins its subject to
   * `NodeStageSubjectSchema`, and the subject section offers node types alone
   * — so a subject saying `edge` is something only a tolerant import or a
   * half-written draft can hold. Read as written, it would point the picker
   * and the codebook edits behind it at a connection type's codebook, and the
   * researcher would be binning people by an attribute their connections
   * carry.
   */
  it('reads only the TYPE of a subject that says it is a connection', async () => {
    const harness = renderStageEditor(
      openStage({
        label: { 'en-US': 'Categorical Bin' },
        subject: { entity: 'edge', type: KNOWS },
        prompts: [
          {
            id: testId('prompt-a'),
            text: { 'en-US': 'What kind of contact?' },
          },
        ],
      }),
    );
    // An attribute the connection type has and nothing else claims, so what
    // the picker would offer if it read the stored entity is on the table.
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: {
          name: 'knows',
          color: 'edge-color-seq-2',
          variables: {
            [testVariableId('contactStyle')]: {
              name: 'contactStyle',
              type: 'categorical',
              options: [
                {
                  id: testId('option/contactStyle/person'),
                  label: { 'en-US': 'In person' },
                  value: 'person',
                },
                {
                  id: testId('option/contactStyle/online'),
                  label: { 'en-US': 'Online' },
                  value: 'online',
                },
              ],
            },
          },
        },
      },
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    // Nothing to bin by, said in the family's own words — rather than the
    // connection type's `contactStyle`, which is what reading the stored
    // entity would have put on offer.
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      await dialog.findByText(
        'This type has no categorical attributes yet. Create one to say what the bins are.',
      ),
    ).toBeInTheDocument();
    // Nothing to open a window over, either: with nothing to choose and no way
    // to create one here, the field says so in place of its trigger.
    expect(dialog.queryByRole('button', { name: TRIGGER })).toBeNull();
    expect(dialog.queryByText('contactStyle')).toBeNull();
  });

  it('refuses a prompt that names no attribute, and says which one', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who most?',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText(
        'Choose the attribute whose values become the bins.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * The schema's own rule about the follow-up bin is that a prompt carries all
   * three of the fields describing it or none of them, so a prompt that never
   * switched the group on has to reach the stage carrying none.
   */
  it('leaves the follow-up bin out of a prompt that does not use one', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'Who most?',
    );
    await chooseAttributeById(
      harness.user,
      await findBinsField(),
      CONTACT_TYPE,
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const added = prompts(request?.stageDocument ?? {}).at(-1);
    expect(added).toEqual({
      id: expect.any(String) as unknown as string,
      text: { 'en-US': 'Who most?' },
      variable: CONTACT_TYPE,
    });
    for (const key of [
      'otherVariable',
      'otherOptionLabel',
      'otherVariablePrompt',
      'binSortOrder',
      'bucketSortOrder',
    ]) {
      expect(Object.hasOwn(added as object, key)).toBe(false);
    }
  });

  /** A prompt with no bins has nothing for a follow-up bin to be beside. */
  it('withholds the follow-up bin until the bins are chosen', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await findBinsField();
    expect(
      screen.getByRole('switch', { name: 'Follow-up other option' }),
    ).toBeDisabled();

    await chooseAttributeById(
      harness.user,
      attributeField(BINS_LABEL),
      CONTACT_TYPE,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Follow-up other option' }),
      ).toBeEnabled(),
    );
  });

  /**
   * A group the researcher already used opens switched on, holding what they
   * put in it.
   *
   * The other direction — a group that cannot be switched on until the bins
   * are chosen — is the test above, and it is the direction that fails loudly.
   * This one fails silently: a follow-up bin that opened switched off would
   * look exactly like a prompt that never had one, and closing a `Section`
   * clears the fields inside it, so a researcher who opened the prompt to
   * change its wording and pressed Save would lose the bin, its label and its
   * question without being told.
   */
  it('opens a prompt’s follow-up bin switched on, holding what it was saved with', async () => {
    const harness = renderStageEditor(
      binningPeople({
        id: testId('prompt-a'),
        text: { 'en-US': 'What kind of contact?' },
        variable: CONTACT_TYPE,
        otherVariable: RELATIONSHIP,
        otherOptionLabel: { 'en-US': 'Other' },
        otherVariablePrompt: { 'en-US': 'Which?' },
      }),
    );

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('dialog');

    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Follow-up other option' }),
      ).toBeChecked(),
    );
    await waitFor(() =>
      expect(
        within(attributeField('Other attribute')).getByText(
          'relationship_to_ego',
        ),
      ).toBeVisible(),
    );
    expect(
      screen.getByRole('textbox', { name: 'Other bin label' }),
    ).toHaveTextContent('Other');
    expect(
      screen.getByRole('textbox', { name: 'Follow-up question' }),
    ).toHaveTextContent('Which?');
  });

  /**
   * And switching it back off takes all three of its fields with it.
   *
   * The schema holds the three as one variant: a prompt carries the follow-up
   * attribute, its bin label and its question, or none of them — half of each
   * is a prompt it refuses. Saving a row MERGES what the dialog collected over
   * the row it opened on, so a field the closed group merely stopped
   * rendering would keep its old value through that merge and leave a prompt
   * naming a bin the researcher had just taken away.
   */
  it('drops the follow-up bin’s three fields together when it is switched off', async () => {
    const harness = renderStageEditor(
      binningPeople({
        id: testId('prompt-a'),
        text: { 'en-US': 'What kind of contact?' },
        variable: CONTACT_TYPE,
        otherVariable: RELATIONSHIP,
        otherOptionLabel: { 'en-US': 'Other' },
        otherVariablePrompt: { 'en-US': 'Which?' },
      }),
    );

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('dialog');
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Follow-up other option' }),
      ).toBeChecked(),
    );

    await harness.user.click(
      screen.getByRole('switch', { name: 'Follow-up other option' }),
    );
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {}).at(0)).toEqual({
      id: testId('prompt-a'),
      text: { 'en-US': 'What kind of contact?' },
      variable: CONTACT_TYPE,
    });
  });
});

/**
 * The rules the follow-up answer has to satisfy belong to the attribute it is
 * stored in, and are reached from the control that picked that attribute.
 *
 * This bin is the one place in the interface where the participant TYPES an
 * answer, so those rules are all that stand between them and an answer the
 * study cannot use. Architect mounts a validation section here for the same
 * reason.
 *
 * It is also the one prompt in the package binding TWO attributes in one row,
 * so it is what proves the shared controls follow the field they were given
 * rather than the row's `variable`: the editor opened from the follow-up bin
 * has to be about the follow-up attribute.
 */
describe('the attribute the follow-up bin’s answers are stored in', () => {
  const openFollowUp = async (harness: StageEditorHarness): Promise<void> => {
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('dialog');
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Follow-up other option' }),
      ).toBeChecked(),
    );
  };

  const followUpGroup = (): HTMLElement =>
    screen.getByRole('region', { name: 'Follow-up other option' });

  it('rules the follow-up’s answer rather than the bins’ own', async () => {
    const harness = renderStageEditor(
      binningPeople({
        id: testId('prompt-a'),
        text: { 'en-US': 'What kind of contact?' },
        variable: CONTACT_TYPE,
        otherVariable: RELATIONSHIP,
        otherOptionLabel: { 'en-US': 'Other' },
        otherVariablePrompt: { 'en-US': 'Which?' },
      }),
    );
    await openFollowUp(harness);

    const followUp = within(followUpGroup());
    await switchOnValidation(harness.user, followUp);

    // Both attributes are picked in this one dialog, and only the field each
    // control was given tells them apart — so the evidence is the rule
    // catalogue on offer. `relationship_to_ego` is typed text; `contactType`
    // is chosen from a list, and the rules about how many are chosen belong to
    // it alone.
    expect(
      await followUp.findByRole('checkbox', { name: 'Minimum text length' }),
    ).toBeInTheDocument();
    expect(
      followUp.queryByRole('checkbox', { name: 'Minimum selection' }),
    ).toBeNull();
  });

  /**
   * And no values control, because a text attribute has no values: what the
   * participant types is the answer.
   */
  it('offers no values control for an attribute that has no values', async () => {
    const harness = renderStageEditor(
      binningPeople({
        id: testId('prompt-a'),
        text: { 'en-US': 'What kind of contact?' },
        variable: CONTACT_TYPE,
        otherVariable: RELATIONSHIP,
        otherOptionLabel: { 'en-US': 'Other' },
        otherVariablePrompt: { 'en-US': 'Which?' },
      }),
    );
    await openFollowUp(harness);

    const group = within(followUpGroup());
    await switchOnValidation(harness.user, group);
    expect(
      group.getByRole('checkbox', { name: 'Required answer' }),
    ).toBeInTheDocument();
    expect(group.queryByRole('region', { name: 'Choice values' })).toBeNull();
  });

  /**
   * And the bins' own attribute is offered no rules at all.
   *
   * A bin is filled by dragging, which writes the attribute as it stands
   * without asking the participant anything a form could check — the schema
   * says so by declaring that reference `unvalidatedAttribute`, and its writer
   * exclusivity then keeps a form elsewhere from collecting the same
   * attribute. Rules authored there would never run, so offering them under a
   * button reading "for this answer" would promise a check nothing performs.
   * Architect offers them on the follow-up alone, for the same reason.
   */
  it('offers no rules on the attribute the bins are, only on the typed answer', async () => {
    const harness = renderStageEditor(
      binningPeople({
        id: testId('prompt-a'),
        text: { 'en-US': 'What kind of contact?' },
        variable: CONTACT_TYPE,
        otherVariable: RELATIONSHIP,
        otherOptionLabel: { 'en-US': 'Other' },
        otherVariablePrompt: { 'en-US': 'Which?' },
      }),
    );
    await openFollowUp(harness);

    const bins = within(
      screen.getByRole('region', { name: 'Categorical response' }),
    );
    await switchOnValidation(harness.user, within(followUpGroup()));
    // The values behind the bins stay editable: those the interview does read.
    expect(
      bins.getByRole('region', { name: 'Choice values' }),
    ).toBeInTheDocument();
    expect(
      bins.queryByRole('checkbox', { name: 'Required answer' }),
    ).toBeNull();
    // Both attributes are picked in this one dialog, so counting is what says
    // the remaining section belongs to the follow-up rather than to the bins —
    // and that the dialog offers ONE way to reach an attribute's rules rather
    // than a section and a button that both claim to.
    expect(
      within(screen.getByRole('dialog')).getAllByRole('checkbox', {
        name: 'Required answer',
      }),
    ).toHaveLength(1);
  });
});

/**
 * A bin prompt naming an attribute this interface cannot draw as bins, or one
 * whose follow-up answer cannot be typed into, is refused rather than saved.
 *
 * The picker keeps a stored pick on offer so reopening a prompt never loses
 * it, and all it can say of one it was not given is that it is not available
 * here. This is the other half: the save that would otherwise commit it, in
 * words that say what has to change.
 */
describe('a categorical bin prompt whose attributes are not the kind it needs', () => {
  it('refuses a prompt binned by an attribute with no named values', async () => {
    const harness = renderStageEditor(
      binningPeople({
        id: testId('prompt-a'),
        text: { 'en-US': 'What kind of contact?' },
        // Ordinal: its values run in an order this interface does not draw.
        variable: personVariable('contactFreq'),
      }),
    );

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await findBinsField();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The attribute whose values become the bins is no longer available on this type. Choose another one.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * The bins are asked about first: with no attribute behind them the
   * follow-up is a bin added to a set that does not exist, and a sentence
   * about where its answers are stored would say nothing the researcher can
   * act on yet.
   */
  it('refuses a follow-up bin the participant could not type into, once the bins are sound', async () => {
    const harness = renderStageEditor(
      binningPeople({
        id: testId('prompt-a'),
        text: { 'en-US': 'What kind of contact?' },
        variable: CONTACT_TYPE,
        // A number, which the follow-up input cannot collect free text into.
        otherVariable: personVariable('age'),
        otherOptionLabel: { 'en-US': 'Other' },
        otherVariablePrompt: { 'en-US': 'Which?' },
      }),
    );

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('dialog');
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        "The attribute this bin's answers are stored in is no longer available on this type. Choose another one.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

/**
 * A bin prompt whose attribute offers more values than the interview screen
 * can draw.
 */
describe('a categorical bin with more bins than fit on one screen', () => {
  const WARNING = 'Too many bins';

  /** Opens a prompt over an attribute with `count` values. */
  async function openWith(count: number, followUpBin: boolean) {
    const harness = renderStageEditor(
      openStage({
        label: { 'en-US': 'Categorical Bin' },
        subject: { entity: 'node', types: [PERSON] },
        prompts: [
          {
            id: testId('prompt-a'),
            text: { 'en-US': 'What kind of contact?' },
            variable: CONTACT_TYPE,
            ...(followUpBin
              ? {
                  otherVariable: RELATIONSHIP,
                  otherOptionLabel: { 'en-US': 'Other' },
                  otherVariablePrompt: { 'en-US': 'Which?' },
                }
              : {}),
          },
        ],
      }),
    );
    const person = harness.hostCodebook().node?.[PERSON];
    if (person === undefined) throw new Error('the fixture has no person type');
    harness.receiveCodebookUpdate({
      node: {
        [PERSON]: {
          ...person,
          variables: {
            ...person.variables,
            [CONTACT_TYPE]: {
              name: 'contactType',
              type: 'categorical',
              options: Array.from({ length: count }, (_unused, index) => ({
                id: testOptionId(CONTACT_TYPE, `option_${index + 1}`),
                label: { 'en-US': `Option ${index + 1}` },
                value: `option_${index + 1}`,
              })),
            },
          },
        },
      },
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await findBinsField();
    if (followUpBin) {
      await waitFor(() =>
        expect(
          screen.getByRole('switch', { name: 'Follow-up other option' }),
        ).toBeChecked(),
      );
    }
    return harness;
  }

  async function warnsWith(count: number, followUpBin: boolean) {
    await openWith(count, followUpBin);
    return screen.queryByText(WARNING) !== null;
  }

  it('refuses more values than the interface can show', async () => {
    expect(await warnsWith(CATEGORICAL_BIN_MAX_BINS + 1, false)).toBe(true);
  });

  it('counts the follow-up bin towards the limit', async () => {
    expect(await warnsWith(CATEGORICAL_BIN_MAX_BINS, true)).toBe(true);
  });

  it('says nothing at the limit itself', async () => {
    expect(await warnsWith(CATEGORICAL_BIN_MAX_BINS, false)).toBe(false);
  });

  it('keeps the prompt open when it is saved over the limit', async () => {
    const harness = await openWith(CATEGORICAL_BIN_MAX_BINS + 1, false);
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        `This prompt would show ${CATEGORICAL_BIN_MAX_BINS + 1} bins, but at most ${CATEGORICAL_BIN_MAX_BINS} fit, including the follow-up other bin if it is turned on. Remove values before saving.`,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

/**
 * A prompt binned by an attribute whose values another interface owns.
 *
 * The interview branches on those exact values, so the list belongs to that
 * interface however the attribute is reached — but binning family members by
 * their sex assigned at birth is legitimate authoring, so the attribute stays
 * on offer and only its values are fixed.
 */
describe('a prompt whose attribute’s values an interface owns', () => {
  /** The canonical set the pedigree schema fixes, written out. */
  const SEX_ASSIGNED_AT_BIRTH_OPTIONS = [
    { value: 'female', label: 'Female' },
    { value: 'male', label: 'Male' },
    { value: 'intersex', label: 'Intersex' },
    { value: 'unknown', label: 'Don’t know' },
    { value: 'preferNotToSay', label: 'Prefer not to say' },
  ] as const;

  /** The sentence over the read-only list, which names its table. */
  const LOCKED_VALUES =
    'These values are set by the interface that uses this attribute, so they cannot be changed here.';

  /** The label/value pairs one read-only list shows, in the order it shows them. */
  const lockedRows = (table: HTMLElement): string[][] =>
    within(table)
      .getAllByRole('row')
      .map((row) =>
        within(row)
          .queryAllByRole('cell')
          .map((cell) => cell.textContent ?? ''),
      )
      .filter((cells) => cells.length > 0);

  it('shows the values the prompt will offer, not only the reason they are fixed', async () => {
    const harness = renderStageEditor(
      openStage({
        label: { 'en-US': 'Categorical Bin' },
        // The type the pedigree describes, which is where the claim is made.
        subject: { entity: 'node', types: [FAMILY_MEMBER] },
        prompts: [
          {
            id: testId('prompt-a'),
            text: { 'en-US': 'Which of these are they?' },
            variable: familyMemberVariable('sexAssignedAtBirth'),
          },
        ],
      }),
    );

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    // The bins themselves: a researcher who cannot read them cannot tell what
    // this prompt asks, and the explanation alone says only that they are not
    // theirs to change.
    const locked = await screen.findByRole('table', { name: LOCKED_VALUES });
    expect(lockedRows(locked)).toEqual(
      SEX_ASSIGNED_AT_BIRTH_OPTIONS.map(({ label, value }) => [label, value]),
    );
    // And still read-only: the list is shown INSTEAD of the control that would
    // edit it, rather than beside it.
    expect(
      screen.queryByRole('button', { name: 'Create new option' }),
    ).not.toBeInTheDocument();
  });
});

/**
 * A prompt binned by an attribute whose OPTIONS a stage manages.
 *
 * The Family Pedigree decides which kinship words each gender identity option
 * takes, so the options are its to change. A categorical bin may still assign
 * the attribute (the attribute stays on offer, and writing it is not
 * restricted), but the bins are shown rather than edited, under a note naming
 * the stage that manages them.
 */
describe('a prompt whose attribute’s options a stage manages', () => {
  const MANAGED_NOTE =
    'These options are managed by the "Family Pedigree" stage, which decides the kinship words each one takes. Edit them there.';

  it('offers the attribute, and shows its options read-only under a note naming the stage', async () => {
    const harness = renderStageEditor(
      openStage({
        label: 'Categorical Bin',
        subject: { entity: 'node', types: [FAMILY_MEMBER] },
        prompts: [
          {
            id: testId('prompt-a'),
            text: 'Which of these are they?',
            variable: familyMemberVariable('genderIdentity'),
          },
        ],
      }),
    );

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    const managed = await screen.findByRole('table', { name: MANAGED_NOTE });
    expect(
      within(managed)
        .getAllByRole('row')
        .map((row) =>
          within(row)
            .queryAllByRole('cell')
            .map((cell) => cell.textContent ?? ''),
        )
        .filter((cells) => cells.length > 0),
    ).toEqual([
      ['Woman', 'woman'],
      ['Man', 'man'],
      ['Non-binary', 'nonBinary'],
      ['A different identity', 'differentIdentity'],
      ['Don’t know', 'unknown'],
      ['Prefer not to say', 'preferNotToSay'],
    ]);
    expect(
      screen.queryByRole('button', { name: 'Create new option' }),
    ).not.toBeInTheDocument();
  });
});

/**
 * The follow-up bin is the one place in this interface where the participant
 * TYPES an answer, so the attribute's own rules are all that stand between
 * them and an answer the study cannot use. Architect edits them right there,
 * under its own description
 * (`sections/CategoricalBinPrompts/PromptFields.tsx:399-410`).
 */
describe('the rules the follow-up attribute’s answers have to satisfy', () => {
  const followUpRow = () =>
    binningPeople({
      id: testId('prompt-a'),
      text: { 'en-US': 'What kind of contact?' },
      variable: CONTACT_TYPE,
      otherVariable: RELATIONSHIP,
      otherOptionLabel: { 'en-US': 'Other' },
      otherVariablePrompt: { 'en-US': 'Which?' },
    });

  const switchRequiredOn = async (
    harness: StageEditorHarness,
  ): Promise<ReturnType<typeof within>> => {
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const dialog = within(await screen.findByRole('dialog'));

    // The section's own description says which attribute it rules.
    expect(
      dialog.getByText('Enable validation of the other attribute.'),
    ).toBeInTheDocument();
    await switchOnValidation(harness.user, dialog);
    await harness.user.click(
      await dialog.findByRole('checkbox', { name: 'Required answer' }),
    );
    return dialog;
  };

  const followUpValidation = (codebook: StageEditorHarness['hostCodebook']) =>
    Reflect.get(
      codebook().node?.[PERSON]?.variables?.[RELATIONSHIP] ?? {},
      'validation',
    );

  /**
   * A rule changed in the row dialog is part of the stage's draft at once —
   * so the section behind the dialog reads it — stays there when the row is
   * saved, and reaches the protocol only when the stage is.
   */
  it('edits them under the follow-up picker, and keeps them with the stage draft when the row is saved', async () => {
    const harness = renderStageEditor(followUpRow());

    await switchRequiredOn(harness);
    expect(Object.keys(harness.stagedCodebook())).toEqual([
      `codebook:node:${PERSON}`,
    ]);

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    expect(
      Reflect.get(
        harness.editorCodebook().node?.[PERSON]?.variables?.[RELATIONSHIP] ??
          {},
        'validation',
      ),
    ).toEqual({ required: true });
    expect(followUpValidation(harness.hostCodebook)).toBeUndefined();

    expect(await harness.submit()).not.toBeNull();
    expect(followUpValidation(harness.hostCodebook)).toEqual({
      required: true,
    });
  });

  /**
   * Cancelling the row takes the rule back out of the stage's draft, so
   * neither the editor nor, after saving the stage, the protocol holds it.
   */
  it('drops them when the row is cancelled', async () => {
    const harness = renderStageEditor(followUpRow());

    const dialog = await switchRequiredOn(harness);
    await harness.user.click(dialog.getByRole('button', { name: 'Cancel' }));
    // Unsaved changes in the row ask before they are discarded.
    await harness.user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );

    expect(harness.stagedCodebook()).toEqual({});
    expect(
      Reflect.get(
        harness.editorCodebook().node?.[PERSON]?.variables?.[RELATIONSHIP] ??
          {},
        'validation',
      ),
    ).toBeUndefined();

    expect(await harness.submit()).not.toBeNull();
    expect(followUpValidation(harness.hostCodebook)).toBeUndefined();
  });
});
