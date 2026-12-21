import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import {
  attributeField,
  chooseAttributeById,
  inventAttribute,
  offeredAttributes,
  openAttributePicker,
  unavailableAttributes,
  unavailableReason,
} from '../../../../testing/attributePicker.ts';
import {
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../../testing/protocolFixture.ts';
import {
  renderStageEditor,
  type StageEditorHarness,
} from '../../../../testing/renderStageEditor.tsx';
import { writeInto } from '../../../__tests__/writeInto.ts';
import TieStrengthCensusPromptsSection from '../TieStrengthCensusPromptsSection.tsx';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const CLOSENESS = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'closeness',
);

/** The label of the field a prompt's scale is chosen in. */
const SCALE_LABEL = 'Ordinal attribute';

/**
 * The field the scale is chosen in, once the prompt has drawn it.
 *
 * A scope rather than a control: the scale is picked in a window the field's
 * trigger opens, so everything a test does to it, it does through here.
 */
const findScaleField = async (): Promise<HTMLElement> => {
  await screen.findByText(SCALE_LABEL, { selector: 'label' });
  return attributeField(SCALE_LABEL);
};

/** The id the fixture gives its one prompt, read from the fixture itself. */
const fixturePromptId = (): unknown => {
  const [first] = [
    loadFixtureStage('tie-strength-census-1').fields.prompts,
  ].flat();
  return typeof first === 'object' && first !== null && 'id' in first
    ? first.id
    : undefined;
};

const openSection = () => ({
  stageId: 'tie-strength-census-1' as const,
  sections: <TieStrengthCensusPromptsSection />,
});

const prompts = (stage: Record<string, unknown>): Record<string, unknown>[] =>
  Array.isArray(stage.prompts)
    ? stage.prompts.filter(
        (row: unknown): row is Record<string, unknown> =>
          typeof row === 'object' && row !== null,
      )
    : [];

/** Adds one value to the attribute editor that is open. */
async function addOption(
  harness: StageEditorHarness,
  position: number,
  label: string,
  value: number,
) {
  await harness.user.click(
    screen.getByRole('button', { name: 'Create new option' }),
  );
  await harness.user.type(
    await screen.findByRole('textbox', { name: `Option ${position} label` }),
    label,
  );
  await harness.user.type(
    screen.getByRole('textbox', { name: `Option ${position} value` }),
    String(value),
  );
}

/**
 * Adds a point to the scale where the prompt itself edits it: the inline list
 * under the picker, which opens each new row for editing and closes it again.
 */
async function addInlinePoint(
  harness: StageEditorHarness,
  values: ReturnType<typeof within>,
  label: string,
  value: number,
) {
  await harness.user.click(
    values.getByRole('button', { name: 'Create new option' }),
  );
  // Pasted rather than typed: the keystrokes prove nothing here and each one
  // re-renders the prompt around the list, which is what made this the
  // slowest test in the file.
  await writeInto(
    harness,
    await screen.findByRole('textbox', { name: 'Label' }),
    label,
  );
  await writeInto(
    harness,
    screen.getByRole('textbox', { name: 'Value' }),
    String(value),
  );
  await harness.user.click(
    screen.getByRole('button', { name: 'Finish editing option' }),
  );
}

describe('the questions a tie-strength census asks about a pair', () => {
  it('opens a prompt holding everything it was saved with', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    expect(await screen.findByRole('radio', { name: 'knows' })).toBeChecked();
    // The scale is the CONNECTION's attribute, not the person's.
    const picker = await findScaleField();
    expect(await offeredAttributes(harness.user, picker)).toEqual([CLOSENESS]);
    await waitFor(() =>
      expect(within(picker).getByText('closeness')).toBeVisible(),
    );
    expect(
      screen.getByRole('textbox', { name: 'Decline option' }),
    ).toHaveTextContent("Don't know each other");
  });

  /**
   * Everything an affirmative answer creates sits in one titled group, as
   * released Architect had it
   * (`sections/TieStrengthCensusPrompts/PromptFields.tsx:364-476`): the
   * connection, the strength recorded on it, and the way out for a pair with
   * no connection are one decision with three parts. The question itself is
   * outside it.
   */
  it('wraps the three response decisions in Architect’s own group', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    const response = await screen.findByRole('region', {
      name: 'Tie-strength response',
    });
    expect(response).toHaveAccessibleDescription(
      'Configure the edge and ordinal value created by an affirmative response.',
    );
    for (const name of [
      'Edge creation',
      'Response attribute',
      'Decline response',
    ]) {
      expect(
        within(response).getByRole('region', { name }),
      ).toBeInTheDocument();
    }
    // The prompt text is asked outside the group, as Architect asked it.
    expect(
      within(response).queryByRole('textbox', { name: 'Prompt text' }),
    ).toBeNull();
  });

  /**
   * Architect puts this sentence under the prompt box itself (a `hint` on the
   * "Prompt text" field), not in the notice above it: it is about how to
   * phrase the question, which is what a researcher is doing while the box
   * has focus.
   */
  it('says under the prompt box what the question has to name', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    expect(
      await screen.findByRole('textbox', { name: 'Prompt text' }),
    ).toHaveAccessibleDescription(
      // The field's required marker is read out first, so the hint is matched
      // as the end of the description rather than the whole of it.
      /Refer clearly to the two nodes shown\. Phrase the prompt so that every point of the scale is a sensible answer, and so is the decline response, which participants choose to say that the two nodes are not connected\. To show the two nodes’ labels in the prompt, choose “First node: label” and “Second node: label” from the Attribute menu in the toolbar\.\s*$/,
    );
  });

  /**
   * And says it only once. Architect raises no notice above the prompt box in
   * this family — the two dyad censuses are the ones that do — so a second
   * sentence here would be this package's own, sitting above a hint that
   * already covers the same ground: the notice this package used to raise
   * asked for a question every point of the scale could answer, while
   * Architect's hint asks for one answered yes or no, and a researcher read
   * both and could satisfy neither.
   *
   * Scoped to the prompt group and asked by ROLE rather than by the sentence
   * the notice used to carry: an `Alert` is a live region wherever it is
   * raised, so this fails for any notice put back here, not only for the one
   * that was taken away. The scale's own over-five warning lives in a
   * different group and is out of scope by construction.
   */
  it('raises no notice above the prompt box', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const promptGroup = within(
      await screen.findByRole('region', { name: 'Participant prompt' }),
    );

    // The box itself has to be there, or an emptied group would pass this.
    expect(
      promptGroup.getByRole('textbox', { name: 'Prompt text' }),
    ).toBeInTheDocument();
    expect([
      ...promptGroup.queryAllByRole('status'),
      ...promptGroup.queryAllByRole('alert'),
    ]).toEqual([]);
  });

  /**
   * The scale belongs to the connection, so there is nothing to choose from
   * until the connection type is known.
   */
  it('offers no scale until the connection type is chosen', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });
    expect(
      screen.queryByText(SCALE_LABEL, { selector: 'label' }),
    ).not.toBeInTheDocument();

    await harness.user.click(
      screen.getByRole('radio', { name: 'family_edge' }),
    );

    // And it lists that connection type's own attributes; a `family_edge`
    // has no ordinal one, so none can be chosen, and the person's are not
    // listed at all.
    const scale = await findScaleField();
    expect(
      await within(scale).findByText(
        'None of the existing attributes can be used here. Open the list to see why.',
      ),
    ).toBeInTheDocument();
    expect(await offeredAttributes(harness.user, scale)).toEqual([]);
    const listed = await unavailableAttributes(harness.user, scale);
    expect(listed).not.toContain(CLOSENESS);
    const [first] = listed;
    if (first === undefined) throw new Error('family_edge lists no attributes');
    expect(await unavailableReason(harness.user, scale, first)).toBe(
      'Only Ordinal attributes can be used here.',
    );
  });

  /**
   * The scale names an attribute OF the connection type, so changing the
   * connection type leaves the prompt naming an attribute the new one does not
   * have.
   *
   * Left in place it is unsaveable and unexplained: the picker keeps the stale
   * pick on offer as one that is not available here — all it can say, and it
   * does not say where the attribute went, which is nowhere: it belongs to the
   * other connection type. Cleared, the prompt says what it needs, in the
   * dialog the researcher is still in.
   */
  it('clears the scale when the connection type changes under it', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const scale = await findScaleField();
    await waitFor(() =>
      expect(within(scale).getByText('closeness')).toBeVisible(),
    );

    await harness.user.click(
      screen.getByRole('radio', { name: 'family_edge' }),
    );

    // The new connection type has no ordinal attributes at all, so the picker
    // has nothing to offer and nothing left over from the old one — it says so
    // under the control, rather than holding the scale it was opened on.
    await waitFor(() =>
      expect(
        within(attributeField(SCALE_LABEL)).queryByText('closeness'),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(attributeField(SCALE_LABEL)).getByText(
        'None of the existing attributes can be used here. Open the list to see why.',
      ),
    ).toBeVisible();

    // And the prompt refuses here, naming the pick it is missing, rather than
    // being accepted and refused by the stage save.
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'Choose the attribute the participant answers on.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * The other side of the same rule: reopening a prompt is not a change of
   * connection type, so the scale it was saved with survives being looked at.
   */
  it('keeps the scale when the connection type is left alone', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await findScaleField();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    expect(prompts(request?.stageDocument ?? {})[0]).toMatchObject({
      createEdge: KNOWS,
      edgeVariable: CLOSENESS,
    });
  });

  /**
   * The points ARE the stage: a tie-strength census asks one question and
   * records the answer as one of the scale's values, so a researcher reading
   * the prompt has to be able to see what those values say — and change them.
   * Architect showed the list under this very picker; without it the points
   * were reachable only from the codebook screen.
   *
   * They belong to the codebook attribute rather than to the prompt, so the
   * change is made to the connection type's own section — held with the stage
   * when the prompt is saved, and written to the protocol with the stage.
   */
  it('shows the scale’s points beside the prompt and holds an edit to them with the stage', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await findScaleField();

    // Inline under the picker, as Architect had it: the list is part of the
    // prompt being written rather than something behind a button.
    const values = within(
      await screen.findByRole('region', { name: 'Choice values' }),
    );
    await harness.user.click(
      values.getByRole('button', { name: 'Edit option 1' }),
    );
    const label = await screen.findByRole('textbox', { name: 'Label' });
    expect(label).toHaveTextContent('Very close');
    await harness.user.clear(label);
    await harness.user.type(label, 'Inseparable');
    await harness.user.click(
      screen.getByRole('button', { name: 'Finish editing option' }),
    );
    // The row's own save is what carries it: the list belongs to the codebook
    // attribute, so saving the prompt writes it to the stage's draft of that
    // section, from the prompt the researcher was writing.
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    const edited = {
      options: [
        { label: { 'en-US': 'Inseparable' }, value: 3 },
        { label: { 'en-US': 'Somewhat close' }, value: 2 },
        { label: { 'en-US': 'Not close' }, value: 1 },
      ],
    };
    await waitFor(() =>
      expect(
        harness.editorCodebook().edge?.[KNOWS]?.variables?.[CLOSENESS],
      ).toMatchObject(edited),
    );
    // The protocol keeps the old points until the stage is saved.
    expect(
      harness.hostCodebook().edge?.[KNOWS]?.variables?.[CLOSENESS],
    ).not.toMatchObject(edited);

    await harness.submit();
    expect(
      harness.hostCodebook().edge?.[KNOWS]?.variables?.[CLOSENESS],
    ).toMatchObject(edited);
  });

  /**
   * The warning about a scale too long to read is about the list the
   * researcher is LOOKING at, not the one the codebook last stored.
   *
   * The points are edited inline in this very dialog, and saving closes it —
   * so a warning drawn from the stored list appears only after the researcher
   * can no longer see it, which is after the decision it exists to inform.
   */
  it('warns about a scale grown past what fits, before it is saved', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    const values = within(
      await screen.findByRole('region', { name: 'Choice values' }),
    );
    // The fixture's scale has three points, so five is still within what the
    // screen draws and nothing is said yet.
    await addInlinePoint(harness, values, 'Very distant', 4);
    await addInlinePoint(harness, values, 'Distant', 5);
    expect(
      screen.queryByText('More answers than fit on one screen'),
    ).toBeNull();

    await addInlinePoint(harness, values, 'Not at all', 6);

    expect(
      await screen.findByText('More answers than fit on one screen'),
    ).toBeInTheDocument();
    // Said while the dialog is still open holding the list it is about, which
    // is the whole point of saying it now.
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('refuses a prompt with no way to decline, and says which one', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'How much trust?',
    );
    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));
    await chooseAttributeById(harness.user, await findScaleField(), CLOSENESS);
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));

    expect(
      await screen.findByText(
        'Write how the participant says there is no connection.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('saves a whole new prompt with its own identity', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Prompt text' }),
      'How much trust?',
    );
    await harness.user.click(screen.getByRole('radio', { name: 'knows' }));
    await chooseAttributeById(harness.user, await findScaleField(), CLOSENESS);
    await writeInto(
      harness,
      screen.getByRole('textbox', { name: 'Decline option' }),
      'Not at all',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const request = await harness.submit();
    const rows = prompts(request?.stageDocument ?? {});
    expect(rows).toHaveLength(2);
    expect(rows[0]?.id).toBe(fixturePromptId());
    expect(rows[1]).toEqual({
      id: expect.any(String) as unknown as string,
      text: { 'en-US': 'How much trust?' },
      createEdge: KNOWS,
      nodeTypes: [PERSON],
      edgeVariable: CLOSENESS,
      negativeLabel: { 'en-US': 'Not at all' },
    });
  });

  it('discards an edit the researcher cancelled', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await writeInto(
      harness,
      await screen.findByRole('textbox', { name: 'Decline option' }),
      'Never met',
    );
    await harness.user.click(screen.getByRole('button', { name: 'Cancel' }));
    await harness.user.click(
      await screen.findByRole('button', { name: 'Discard changes' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    await harness.roundTrip();
  });
});

/**
 * Both of this prompt's codebook picks can be invented from inside it, and
 * each is held with the prompt before the prompt is pointed at it, reaching the
 * codebook with the stage's save.
 */
/**
 * A Tie-Strength Census asks about the same pairs of nodes as a Dyad Census,
 * so its prompt dialog shows the same diagram and refuses the same edge types.
 */
describe('the pairs that a tie-strength census prompt asks about', () => {
  /** `knows`, with allowed connections that include no pair of people. */
  const knowsOnlyBetweenFamilyMembers = (harness: StageEditorHarness) => {
    const knows = harness.hostCodebook().edge?.[KNOWS];
    if (knows === undefined) throw new Error('The fixture has no knows type.');
    return {
      ...knows,
      endpointRules: [{ sourceType: FAMILY_MEMBER, targetType: FAMILY_MEMBER }],
    };
  };

  it('shows the pairs that the edge type asks about', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    const edgeGroup = within(
      screen.getByRole('region', { name: 'Edge creation' }),
    );
    expect(
      within(
        edgeGroup.getByRole('list', {
          name: 'Pairs that the participant is asked about',
        }),
      ).getByText('Each pair of nodes of type person is asked about once.'),
    ).toBeInTheDocument();
  });

  it('draws the pairs that a prompt asks about in the list of prompts', async () => {
    renderStageEditor(openSection());

    expect(
      await screen.findByText(
        'Each pair of nodes of type person is asked about once.',
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText('knows')).toHaveLength(1);
    expect(screen.getAllByText('person')).toHaveLength(2);
  });

  it('refuses an edge type whose allowed connections change to include no pair of the prompt’s node types', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: knowsOnlyBetweenFamilyMembers(harness),
      },
    });
    expect(
      await screen.findByText(
        'A pair of nodes of type person is not asked about, because the allowed connections of knows do not include this pair of node types.',
      ),
    ).toBeInTheDocument();
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'The edge type knows cannot connect two nodes of type person, so the participant would not be asked about any pair of nodes. Choose another edge type, change the node types of this prompt, or change the allowed connections of knows.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows every edge type in the codebook, and says why one that cannot connect the prompt’s node types cannot be chosen', async () => {
    const harness = renderStageEditor(openSection());
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: knowsOnlyBetweenFamilyMembers(harness),
      },
    });

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );

    expect(
      await screen.findByRole('radio', { name: 'lives_with' }),
    ).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between family member and family member. Its allowed connections do not include an edge between two nodes of type person. Press Tab to edit this edge type.',
    );
    expect(screen.getByRole('radio', { name: 'knows' })).toBeInTheDocument();
  });
});

const nodeTypesField = () =>
  within(screen.getByRole('group', { name: 'Node types' }));

describe('the node types of a tie-strength census prompt', () => {
  it('start as the types of the previous prompt, offered from every node type in the codebook', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    await screen.findByRole('radio', { name: 'knows' });

    expect(
      nodeTypesField().getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    expect(
      nodeTypesField().getByRole('checkbox', { name: 'family member' }),
    ).not.toBeChecked();
  });

  it('cannot include a node type that the edge type cannot connect, and say why', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    const person = nodeTypesField().getByRole('checkbox', { name: 'person' });
    // With person ticked, lives_with cannot be chosen, so person is unticked
    // first.
    await harness.user.click(person);
    await harness.user.click(
      await screen.findByRole('radio', { name: 'lives_with' }),
    );

    await waitFor(() =>
      expect(person).toHaveAccessibleDescription(
        'The “lives_with” edge type does not allow connections to or from this node type.',
      ),
    );
    expect(person).toHaveAttribute('aria-disabled', 'true');
    await harness.user.click(person);
    expect(person).not.toBeChecked();
  });
});

describe('creating a scale from inside a tie-strength prompt', () => {
  /**
   * The scale hangs off the connection, so it is created on the CONNECTION
   * TYPE's own section — not the stage's and not the person's.
   *
   * A nested codebook dialog is also a form INSIDE the prompt's form, so
   * saving it would submit the prompt around it and close the row. What stops
   * that is the `stopPropagation` each codebook editor puts on its own submit,
   * and this is one of the cases that says the fix is still in place.
   */
  it('holds it on the connection type’s own section, and leaves the prompt open', async () => {
    const harness = renderStageEditor(openSection());

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await findScaleField();
    expect(screen.queryAllByRole('dialog')).toHaveLength(1);

    await inventAttribute(harness.user, await findScaleField(), 'trust');
    expect(
      await screen.findByRole('textbox', { name: 'Attribute name' }),
    ).toHaveValue('trust');
    await addOption(harness, 1, 'Some', 1);
    await addOption(harness, 2, 'Lots', 2);
    await harness.user.click(
      screen.getByRole('button', { name: 'Create attribute' }),
    );

    const picker = await findScaleField();
    // The prompt is pointing at it rather than at the scale it opened on, and
    // the row dialog it was created from is still the only dialog on screen.
    await waitFor(() =>
      expect(within(picker).getByText('trust')).toBeVisible(),
    );
    expect(screen.queryAllByRole('dialog')).toHaveLength(1);
    // And it is on OFFER, not merely held: the attribute reached the list the
    // picker builds out of the codebook.
    const spotlight = await openAttributePicker(harness.user, picker);
    expect(
      within(spotlight).getByRole('option', { name: 'trust' }),
    ).toBeVisible();

    // Not in the protocol: nothing is written until the stage is saved.
    expect(
      Object.values(harness.hostCodebook().edge?.[KNOWS]?.variables ?? {}).map(
        (variable) => variable.name,
      ),
    ).not.toContain('trust');

    // Saving the prompt hands it to the stage, on the connection type — not
    // the person and not the stage's own document.
    await harness.user.keyboard('{Escape}');
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(
      Object.values(
        harness.editorCodebook().edge?.[KNOWS]?.variables ?? {},
      ).map((variable) => variable.name),
    ).toContain('trust');
    expect(
      Object.values(
        harness.editorCodebook().node?.[PERSON]?.variables ?? {},
      ).map((variable) => variable.name),
    ).not.toContain('trust');
    await harness.submit();
    expect(
      Object.values(harness.hostCodebook().edge?.[KNOWS]?.variables ?? {}).map(
        (variable) => variable.name,
      ),
    ).toContain('trust');
  });
});

describe('a scale created on a connection type created in the same prompt', () => {
  async function inventScaleOnNewConnection(
    harness: StageEditorHarness,
    options: readonly Readonly<{ label: string; value: number }>[],
  ) {
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await harness.user.click(
      await screen.findByRole('button', { name: 'Create new edge type' }),
    );
    await harness.user.type(
      await screen.findByRole('textbox', { name: 'Edge type name' }),
      'Edge',
    );
    await harness.user.click(
      screen.getByRole('button', { name: 'Save entity' }),
    );
    expect(await screen.findByRole('radio', { name: 'Edge' })).toBeChecked();
    expect(
      await screen.findByText(
        'This connection type has no ordinal attributes yet. Create one to say what the scale is.',
      ),
    ).toBeInTheDocument();

    await inventAttribute(harness.user, await findScaleField(), 'f');
    expect(
      await screen.findByRole('textbox', { name: 'Attribute name' }),
    ).toHaveValue('f');
    for (const [index, option] of options.entries()) {
      await addOption(harness, index + 1, option.label, option.value);
    }
    await harness.user.click(
      screen.getByRole('button', { name: 'Create attribute' }),
    );
  }

  const newEdgeVariables = (
    harness: StageEditorHarness,
    codebook: 'host' | 'editor' = 'host',
  ) =>
    Object.values(
      (codebook === 'host' ? harness.hostCodebook() : harness.editorCodebook())
        .edge ?? {},
    )
      .filter((definition) => definition.name === 'Edge')
      .flatMap((definition) =>
        Object.values(definition.variables ?? {}).map(
          (variable) => variable.name,
        ),
      );

  it('creates the scale and points the prompt at it', async () => {
    const harness = renderStageEditor(openSection());

    await inventScaleOnNewConnection(harness, [
      { label: 'Some', value: 1 },
      { label: 'Lots', value: 2 },
    ]);

    const picker = await findScaleField();
    await waitFor(() => expect(within(picker).getByText('f')).toBeVisible());
    // The new connection type and its scale are the stage's once the prompt is
    // saved, and the protocol's once the stage is.
    await harness.user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryAllByRole('dialog')).toHaveLength(0),
    );
    expect(newEdgeVariables(harness, 'editor')).toEqual(['f']);
    expect(newEdgeVariables(harness)).toEqual([]);
  });

  it.each([
    { count: 'no values', options: [] },
    { count: 'one value', options: [{ label: 'Some', value: 1 }] },
  ])(
    'refuses a scale with $count on its values, and says what it needs',
    async ({ options }) => {
      const harness = renderStageEditor(openSection());

      await inventScaleOnNewConnection(harness, options);

      const editor = await screen.findByRole('dialog', {
        name: 'Create a new attribute',
      });
      const values = within(editor).getByRole('group', {
        name: /Choice values/,
      });
      expect(
        await within(values).findByText(
          'Requires a minimum of two options. If you need fewer options, consider using a boolean attribute.',
        ),
      ).toBeVisible();
      expect(values).toHaveAttribute('aria-invalid', 'true');
      expect(
        within(editor).queryByText(
          'This change could not be saved, and nothing was altered. Wait a moment and try again.',
        ),
      ).toBeNull();
      expect(newEdgeVariables(harness)).toEqual([]);
      expect(newEdgeVariables(harness, 'editor')).toEqual([]);
    },
  );
});

/**
 * A prompt saved over a scale the codebook no longer offers.
 *
 * The picker keeps a stored pick on offer whatever becomes of it, so that
 * reopening a prompt never loses the reference the researcher has to repair —
 * which means the only thing that can refuse a deleted or retyped attribute is
 * a save.
 */
describe('a tie-strength prompt whose scale has gone', () => {
  it('refuses the save, and says so on the picker', async () => {
    const harness = renderStageEditor(openSection());
    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );
    await findScaleField();

    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: {
          name: 'knows',
          color: 'edge-color-seq-1',
          variables: {},
        },
      },
    });
    expect(
      await screen.findByText(
        `${CLOSENESS} — this attribute is not available here`,
      ),
    ).toBeInTheDocument();

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'This attribute can no longer be the scale for this connection. Choose another one.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

const PEDIGREE_SECTION = sectionId({
  kind: 'stage',
  stageId: fixtureStageId('family-pedigree-1'),
});
const CENSUS_EDGE = KNOWS;
const CENSUS_EDGE_SECTION = sectionId({
  kind: 'codebookEdge',
  typeId: CENSUS_EDGE,
});
const PEDIGREE_EDGE_SECTION = sectionId({
  kind: 'codebookEdge',
  typeId: fixtureTypeId('edge', 'family_edge'),
});
const SCALE_VARIABLE = CLOSENESS;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const variablesOf = (section: Readonly<SectionDoc> | undefined): SectionDoc =>
  isRecord(section?.variables) ? section.variables : {};

/**
 * The protocol's Family Pedigree, recording its relationships as the
 * connection type this census asks about, and taking this prompt's scale as
 * the attribute that says whether a partnership is current.
 *
 * A pedigree slot is claimed OUTRIGHT: the interface derives that attribute
 * from the tree the participant draws, so a second writer would go on
 * overwriting it. The claim is made whatever the attribute's type, so a
 * protocol that hands an ordinal scale to the pedigree and leaves a census
 * prompt pointing at the same attribute is refused here too.
 *
 * The pedigree's own attributes travel with it onto the connection type it now
 * records, so the slots it keeps name attributes that exist.
 */
function pedigreeClaimsTheScale(harness: StageEditorHarness): void {
  const sections = harness.protocolSections();
  const pedigree = sections[PEDIGREE_SECTION];
  const edgeConfiguration = isRecord(pedigree?.edgeConfiguration)
    ? pedigree.edgeConfiguration
    : undefined;
  const censusEdge = sections[CENSUS_EDGE_SECTION];
  if (pedigree === undefined || edgeConfiguration === undefined) {
    throw new Error(
      'the fixture protocol has no "family-pedigree-1" stage with an edge configuration, so nothing here can claim the scale.',
    );
  }
  if (censusEdge === undefined) {
    throw new Error(
      `the fixture protocol has no "knows" edge type, which is the one this census's prompt asks about.`,
    );
  }
  if (edgeConfiguration.type === CENSUS_EDGE) {
    throw new Error(
      `the fixture pedigree already records "knows" connections, so pointing it there proves nothing.`,
    );
  }

  harness.receiveCodebookUpdate({
    edge: {
      [CENSUS_EDGE]: {
        ...censusEdge,
        variables: {
          ...variablesOf(censusEdge),
          ...variablesOf(sections[PEDIGREE_EDGE_SECTION]),
        },
      },
    },
  });
  act(() => {
    harness.host.store.applyAsCollaborator(PEDIGREE_SECTION, {
      ...pedigree,
      edgeConfiguration: {
        ...edgeConfiguration,
        type: CENSUS_EDGE,
        currentPartnerAttribute: SCALE_VARIABLE,
      },
    });
  });
}

/**
 * A prompt whose scale another interface sets for itself.
 *
 * The picker drops such an attribute, so it can never be chosen here — but a
 * prompt saved before the claim existed still names it, and the picker keeps a
 * stored pick on offer whatever becomes of it. So the save is the only thing
 * that can refuse it, and it refuses even a pick this edit did not touch:
 * saving the prompt again would go on overwriting the value the pedigree
 * computes.
 */
describe('a tie-strength prompt whose scale a pedigree sets', () => {
  it('refuses the save, and names the interface that sets it', async () => {
    const harness = renderStageEditor(openSection());
    await harness.opened();
    pedigreeClaimsTheScale(harness);

    await harness.user.click(
      screen.getByRole('button', { name: 'Edit prompt' }),
    );

    // Still the prompt's own pick, and still shown: blanking it would hide the
    // reference the researcher has to repair.
    const scale = await findScaleField();
    await waitFor(() =>
      expect(within(scale).getByText('closeness')).toBeVisible(),
    );

    await harness.user.click(screen.getByRole('button', { name: 'Save' }));

    expect(
      await screen.findByText(
        'This attribute is set by the Family Pedigree interface, which records whether a partnership is current, so it cannot be used here. Choose a different attribute.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
