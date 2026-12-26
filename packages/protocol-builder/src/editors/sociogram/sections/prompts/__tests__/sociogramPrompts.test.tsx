import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { parseFunctionRow } from '../../../../../fields/dynamicText/entityGroups.ts';
import { validatedElsewhereMessage } from '../../../../../form/arrayFields/crossClassPick.ts';
import {
  attributeField,
  chooseAttribute,
  chooseAttributeById,
  closeAttributePicker,
  inventAttribute,
  openAttributePicker,
  offeredAttributes,
  unavailableAttributes,
} from '../../../../../testing/attributePicker.ts';
import { enIntl, readMessage } from '../../../../../testing/i18n.ts';
import {
  fixtureLayoutId,
  fixtureTypeId,
  fixtureVariableId,
  loadFixtureStage,
} from '../../../../../testing/protocolFixture.ts';
import { renderStageEditor } from '../../../../../testing/renderStageEditor.tsx';
import { writeInto } from '../../../../__tests__/writeInto.ts';
import { sociogramPromptMessages } from '../sociogramPromptMessages.ts';
import {
  collectInAForm,
  openPrompt,
  promptAttributeField,
  promptsOf,
  sociogramHolding,
  sociogramSections,
} from './canvasFixtures.tsx';

const PERSON = fixtureTypeId('node', 'person');
const KNOWS = fixtureTypeId('edge', 'knows');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const personVariable = (name: string) =>
  fixtureVariableId({ entity: 'node', typeName: 'person' }, name);
const HIGHLIGHTED = personVariable('highlighted');

/** Each sort rule's “Sort by” picker, named by its label and its choice. */
const sortAttributePickers = (prompt: ReturnType<typeof within>) =>
  prompt.getAllByRole('combobox', { name: /^Sort by/u });

/** Chooses the task that a prompt sets. */
const chooseTask = async (
  harness: ReturnType<typeof renderStageEditor>,
  prompt: ReturnType<typeof within>,
  name: RegExp,
): Promise<void> => {
  await harness.user.click(await prompt.findByRole('option', { name }));
};

const POSITIONING_SWITCH = 'Allow nodes to be repositioned';

/** What a nomination prompt with a switched-on type and no attribute is told. */
const NOMINATION_ATTRIBUTE_REQUIRED =
  'Choose a Boolean attribute for each node type that has nomination turned on.';

/** Turns nomination on for one node type of a nomination prompt. */
const nominate = async (
  harness: ReturnType<typeof renderStageEditor>,
  prompt: ReturnType<typeof within>,
  nodeType: string,
): Promise<void> => {
  await harness.user.click(
    await prompt.findByRole('switch', {
      name: `Nominate nodes of type ${nodeType}`,
    }),
  );
};

const saveDialog = async (
  harness: ReturnType<typeof renderStageEditor>,
  prompt: ReturnType<typeof within>,
): Promise<void> => {
  await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
};

/** The fixture's prompts, read from the fixture itself. */
const fixturePrompts = (): Record<string, unknown>[] =>
  promptsOf({ prompts: loadFixtureStage('sociogram-1').fields.prompts });

const openEditor = () => ({
  stageId: 'sociogram-1' as const,
  sections: sociogramSections,
});

/** The id the fixture gives its first prompt, read from the fixture itself. */
const fixturePromptId = (): unknown => {
  const [first] = [loadFixtureStage('sociogram-1').fields.prompts].flat();
  return typeof first === 'object' && first !== null && 'id' in first
    ? first.id
    : undefined;
};

describe('the tasks a sociogram sets', () => {
  it('lists what the stage already holds', async () => {
    const harness = renderStageEditor(openEditor());

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(harness.outline().map((section) => section.title)).toEqual([
      'Layout',
      'Prompts',
      'Background',
    ]);
    expect(
      screen.getByText('Place the people who know each other close together'),
    ).toBeInTheDocument();
  });

  it('offers the three tasks', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness);
    const options = within(
      prompt.getByRole('listbox', { name: 'Task type' }),
    ).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Position nodes'),
      expect.stringContaining('Nominate nodes'),
      expect.stringContaining('Connect nodes'),
    ]);
    // The fixture's first prompt is a connect task.
    expect(
      prompt.getByRole('option', { name: /Connect nodes/ }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('opens a saved prompt that neither highlights nor connects nodes as a positioning task', async () => {
    const harness = renderStageEditor(
      sociogramHolding({
        id: testId('sociogram-prompt-1'),
        text: { 'en-US': 'Place the people you know' },
      }),
    );

    const prompt = await openPrompt(harness);
    expect(
      prompt.getByRole('option', { name: /Position nodes/ }),
    ).toHaveAttribute('aria-selected', 'true');
    // A positioning task always lets the participant position nodes.
    expect(
      prompt.queryByRole('switch', { name: POSITIONING_SWITCH }),
    ).not.toBeInTheDocument();
  });

  it('starts a new prompt as a positioning task, and saves no task', async () => {
    const harness = renderStageEditor(openEditor());

    await harness.user.click(
      screen.getByRole('button', { name: 'Create new prompt' }),
    );
    const prompt = within(await screen.findByRole('dialog'));
    expect(
      await prompt.findByRole('option', { name: /Position nodes/ }),
    ).toHaveAttribute('aria-selected', 'true');
    await writeInto(
      harness,
      prompt.getByRole('textbox', { name: 'Prompt text' }),
      'Place everyone you know',
    );
    await harness.user.click(prompt.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const added = promptsOf((await harness.submit())?.stageDocument ?? {}).at(
      -1,
    );
    expect(added).toEqual({
      id: expect.any(String),
      text: expect.anything(),
    });
  });

  it("switching task drops the other task's fields", async () => {
    const harness = renderStageEditor(openEditor());

    // The connect task becomes a highlight task: its created edge type goes.
    let prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Nominate nodes/);
    await chooseAttributeById(
      harness.user,
      await promptAttributeField('Boolean attribute for person'),
      HIGHLIGHTED,
    );
    await saveDialog(harness, prompt);

    // The highlight task becomes a positioning task: its highlight entry
    // goes.
    prompt = await openPrompt(harness, 1);
    await chooseTask(harness, prompt, /Position nodes/);
    await saveDialog(harness, prompt);

    const [first, second] = promptsOf(
      (await harness.submit())?.stageDocument ?? {},
    );
    expect(first).toEqual({
      id: fixturePromptId(),
      text: { 'en-US': 'Place the people who know each other close together' },
      edges: { display: [KNOWS] },
      highlight: [
        { id: expect.any(String), type: PERSON, variable: HIGHLIGHTED },
      ],
    });
    expect(second).not.toHaveProperty('task');
    expect(second).not.toHaveProperty('highlight');
    expect(second?.edges).toEqual({ display: [KNOWS] });
  });

  it.each([
    [
      'a connect task without a kind of connection',
      1,
      /Connect nodes/,
      enIntl.formatMessage(sociogramPromptMessages.promptCreateEdgeRequired),
    ],
    [
      'a nomination task without an attribute',
      0,
      /Nominate nodes/,
      NOMINATION_ATTRIBUTE_REQUIRED,
    ],
  ] as const)(
    'refuses %s and keeps the prompt it had',
    async (_name, index, task, refusal) => {
      const harness = renderStageEditor(openEditor());

      const prompt = await openPrompt(harness, index);
      await chooseTask(harness, prompt, task);
      await harness.user.click(prompt.getByRole('button', { name: 'Save' }));

      expect(await prompt.findByText(refusal)).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      await harness.user.click(prompt.getByRole('button', { name: 'Cancel' }));
      await harness.user.click(
        await screen.findByRole('button', { name: /Discard/ }),
      );
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );

      const saved = promptsOf((await harness.submit())?.stageDocument ?? {});
      expect(saved[index]).toEqual(fixturePrompts()[index]);
    },
  );

  it('starts a nomination task on a one-type stage with that type switched on', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Nominate nodes/);
    expect(
      await prompt.findByRole('switch', {
        name: 'Nominate nodes of type person',
      }),
    ).toBeChecked();
    await chooseAttributeById(
      harness.user,
      await promptAttributeField('Boolean attribute for person'),
      HIGHLIGHTED,
    );
    await saveDialog(harness, prompt);

    const saved = promptsOf((await harness.submit())?.stageDocument ?? {})[0];
    expect(saved?.highlight).toEqual([
      { id: expect.any(String), type: PERSON, variable: HIGHLIGHTED },
    ]);
  });

  it('refuses a nomination task with its only node type switched off', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness, 1);
    await nominate(harness, prompt, 'person');
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));

    expect(
      await prompt.findByText(
        enIntl.formatMessage(sociogramPromptMessages.promptNominationRequired),
      ),
    ).toBeInTheDocument();
  });

  it('keeps the id of a highlight entry it saves again', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness, 1);
    await saveDialog(harness, prompt);

    const saved = promptsOf((await harness.submit())?.stageDocument ?? {})[1];
    expect(saved?.highlight).toEqual(fixturePrompts()[1]?.highlight);
  });

  /**
   * Drawing a connection the participant cannot see is not something a
   * researcher can have meant, and the interview draws it regardless.
   */
  it('shows the kind of connection it lets the participant draw', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness, 1);
    await chooseTask(harness, prompt, /Connect nodes/);
    await harness.user.click(
      await prompt.findByRole('radio', { name: /family_edge/ }),
    );
    await saveDialog(harness, prompt);

    const saved = promptsOf((await harness.submit())?.stageDocument ?? {})[1];
    expect(saved?.edges).toEqual({
      display: [KNOWS, FAMILY_EDGE],
      create: FAMILY_EDGE,
    });
    expect(saved).not.toHaveProperty('highlight');
  });
});

/**
 * Tapping a node in a highlight task WRITES the attribute it marks, without
 * the codebook's validation rules running, so a prompt may not mark one that a
 * form collects.
 *
 * The picker never offers such an attribute, and the codebook is read live: a
 * collaborator adding the form field while the dialog is open marks the
 * attribute unavailable and leaves the pick in the form. The row's own gate
 * refuses it.
 */
describe('a highlight attribute a form starts collecting mid-edit', () => {
  it('refuses the row rather than closing on the conflict', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Nominate nodes/);
    await chooseAttributeById(
      harness.user,
      await promptAttributeField('Boolean attribute for person'),
      HIGHLIGHTED,
    );

    collectInAForm(harness, HIGHLIGHTED);
    await within(
      await promptAttributeField('Boolean attribute for person'),
    ).findByText(
      'The "Alter Form" stage collects this attribute and validates each answer, so it cannot also be set here without validation.',
    );

    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));

    await prompt.findByText(
      readMessage(validatedElsewhereMessage('highlighted')),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  /**
   * A conflict that the protocol ALREADY contains does not make the prompt
   * unsaveable. The researcher cannot be asked to fix a stage by editing a
   * form in another stage.
   */
  it('still saves a prompt whose attribute the protocol already collects', async () => {
    const harness = renderStageEditor(openEditor());
    collectInAForm(harness, HIGHLIGHTED);

    const prompt = await openPrompt(harness, 1);
    await saveDialog(harness, prompt);
  });
});

/**
 * A prompt naming an edge type this protocol does not define.
 *
 * A collaborator deleted the type, or the stage was authored against a
 * different codebook. The tick list renders from the codebook and the value
 * does not, so the id stayed in the prompt with no box to untick: the
 * researcher could not see the reference, could not remove it, and the
 * interview was left asking for a kind of connection that does not exist. The
 * schema does not refuse it — `entityTypeReference` is a tag rather than an
 * existence check — so nothing else was going to report it either.
 */
describe('a connection type this protocol does not define', () => {
  const LOST_EDGE = testTypeId('former_edge');

  const DISPLAYING_A_LOST_TYPE = {
    id: testId('sociogram-prompt-1'),
    text: { 'en-US': 'Place the people who know each other close together' },
    edges: { display: [KNOWS, LOST_EDGE] },
  };

  const LOST_EDGE_CHOICE = `${LOST_EDGE} — this edge type is no longer in the codebook`;

  const openLostEdgePrompt = async (): Promise<{
    harness: ReturnType<typeof renderStageEditor>;
    prompt: ReturnType<typeof within>;
  }> => {
    const harness = renderStageEditor(sociogramHolding(DISPLAYING_A_LOST_TYPE));
    return { harness, prompt: await openPrompt(harness) };
  };

  /**
   * Shown, and shown as CHOSEN, because it is: the value the prompt holds is
   * what the stage saves. Both halves are asserted, since a box that appeared
   * unticked would read as a type the researcher had never picked.
   */
  it('shows the lost type, named by the id nothing describes any more', async () => {
    const { harness, prompt } = await openLostEdgePrompt();

    expect(
      prompt.getByRole('checkbox', { name: LOST_EDGE_CHOICE }),
    ).toBeChecked();

    // And leaving it alone changes nothing — which is what made the missing
    // box a dead end rather than a harmless omission: the reference survives
    // every save until somebody can reach it.
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.edges).toEqual({
      display: [KNOWS, LOST_EDGE],
    });
  });

  /**
   * And the same for a type the researcher ticks HERE, which a collaborator
   * then deletes.
   *
   * Derived from the committed list alone, the repair could not see it: the
   * tick list dropped the box while the live field kept the id, so Save wrote
   * a display reference the researcher could neither see nor remove.
   */
  it('shows a type the researcher ticked and a collaborator then deleted', async () => {
    const harness = renderStageEditor(openEditor());
    // A connection type a collaborator adds while this dialog is open reaches
    // the tick list without the dialog asking for it, which is what makes it
    // tickable and then losable.
    harness.receiveCodebookUpdate({
      edge: { [LOST_EDGE]: { name: 'Former' } },
    });

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('checkbox', {
        name: 'Former',
        label: { 'en-US': 'Former' },
      }),
    );

    harness.receiveCodebookUpdate({ edge: { [LOST_EDGE]: null } });

    const lost = await prompt.findByRole('checkbox', {
      name: LOST_EDGE_CHOICE,
    });
    expect(lost).toBeChecked();

    await harness.user.click(lost);
    // Unticking must not take the box away mid-gesture: the researcher has to
    // be able to see what they have just done.
    expect(
      prompt.getByRole('checkbox', { name: LOST_EDGE_CHOICE }),
    ).not.toBeChecked();
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.edges).toEqual({
      display: [KNOWS],
      create: KNOWS,
    });
  });

  it('lets the researcher untick it, which repairs the prompt', async () => {
    const { harness, prompt } = await openLostEdgePrompt();

    await harness.user.click(
      prompt.getByRole('checkbox', { name: LOST_EDGE_CHOICE }),
    );
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.edges).toEqual({
      display: [KNOWS],
    });
  });
});

/**
 * The edge type that a connect task creates is always shown.
 *
 * The interview shows the edges of the type that a prompt creates whether or
 * not `edges.display` lists it, so the editor ticks that type and locks it,
 * and the saved prompt lists it too.
 */
describe('the edge type that a connect task creates', () => {
  const COLLECTS_WITHOUT_LISTING = {
    id: testId('sociogram-prompt-1'),
    text: { 'en-US': 'Place the people who know each other close together' },
    edges: { create: KNOWS, display: [] },
  };

  it('is ticked and locked in a stored prompt that does not list it', async () => {
    const harness = renderStageEditor(
      sociogramHolding(COLLECTS_WITHOUT_LISTING),
    );

    const prompt = await openPrompt(harness);
    expect(
      prompt.getByRole('option', { name: /Connect nodes/ }),
    ).toHaveAttribute('aria-selected', 'true');
    const box = prompt.getByRole('checkbox', { name: /knows/ });
    expect(box).toBeChecked();
    expect(box).toHaveAttribute('aria-disabled', 'true');
    await saveDialog(harness, prompt);

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.edges).toEqual({
      create: KNOWS,
      display: [KNOWS],
    });
  });

  it('is ticked and locked as soon as it is chosen', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness, 1);
    await chooseTask(harness, prompt, /Connect nodes/);
    await harness.user.click(
      await prompt.findByRole('radio', { name: /family_edge/ }),
    );
    const box = await prompt.findByRole('checkbox', { name: /family_edge/ });
    await waitFor(() => expect(box).toBeChecked());
    expect(box).toHaveAttribute('aria-disabled', 'true');
    // The type that the prompt already showed stays a free choice.
    expect(prompt.getByRole('checkbox', { name: /knows/ })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('is unlocked again when the task stops creating edges', async () => {
    const harness = renderStageEditor(
      sociogramHolding(COLLECTS_WITHOUT_LISTING),
    );

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Position nodes/);
    const box = prompt.getByRole('checkbox', { name: /knows/ });
    expect(box).toBeChecked();
    expect(box).not.toHaveAttribute('aria-disabled', 'true');
  });
});

/**
 * A positioning or nomination task's edges setting only displays edges, and the
 * schema refuses one that displays none. A connect task that creates edges
 * without showing any keeps its empty display, so changing its task must not
 * carry that empty display over.
 */
describe('a connect task that shows no connection, changed to another task', () => {
  it('saves the prompt without an edges setting', async () => {
    const harness = renderStageEditor(
      sociogramHolding({
        id: testId('sociogram-prompt-1'),
        text: {
          'en-US': 'Place the people who know each other close together',
        },
        edges: { create: KNOWS, display: [] },
      }),
    );

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Position nodes/);
    // The created type was ticked while the prompt connected nodes.
    await harness.user.click(prompt.getByRole('checkbox', { name: /knows/ }));
    await saveDialog(harness, prompt);

    const [first] = promptsOf((await harness.submit())?.stageDocument ?? {});
    expect(first).not.toHaveProperty('task');
    expect(first).not.toHaveProperty('edges');
  });
});

/**
 * A nomination or connect task also lets the participant position nodes unless
 * the researcher turns that off. The saved prompt says so only when it is
 * off, and a positioning task never says so.
 */
describe('letting participants position nodes during a nomination or connect task', () => {
  const CONNECT_PROMPT = {
    id: testId('sociogram-prompt-1'),
    text: { 'en-US': 'Link the people who know each other' },
    edges: { create: KNOWS, display: [KNOWS] },
  };

  it.each([
    ['nomination', /Nominate nodes/],
    ['connect', /Connect nodes/],
  ] as const)(
    'offers the switch, turned on, for a %s task',
    async (_name, task) => {
      const harness = renderStageEditor(
        sociogramHolding({
          id: testId('sociogram-prompt-1'),
          text: { 'en-US': 'Place the people you know' },
        }),
      );

      const prompt = await openPrompt(harness);
      expect(
        prompt.queryByRole('switch', { name: POSITIONING_SWITCH }),
      ).not.toBeInTheDocument();
      await chooseTask(harness, prompt, task);
      expect(
        await prompt.findByRole('switch', { name: POSITIONING_SWITCH }),
      ).toBeChecked();
    },
  );

  it('saves nothing about positioning while the switch is on', async () => {
    const harness = renderStageEditor(sociogramHolding(CONNECT_PROMPT));

    const prompt = await openPrompt(harness);
    expect(
      prompt.getByRole('switch', { name: POSITIONING_SWITCH }),
    ).toBeChecked();
    await saveDialog(harness, prompt);

    const [first] = promptsOf((await harness.submit())?.stageDocument ?? {});
    expect(first).toEqual(CONNECT_PROMPT);
  });

  it('saves allowPositioning: false when the switch is turned off', async () => {
    const harness = renderStageEditor(sociogramHolding(CONNECT_PROMPT));

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('switch', { name: POSITIONING_SWITCH }),
    );
    await saveDialog(harness, prompt);

    const [first] = promptsOf((await harness.submit())?.stageDocument ?? {});
    expect(first).toEqual({ ...CONNECT_PROMPT, allowPositioning: false });
  });

  it('opens a prompt that does not let participants position nodes with the switch off', async () => {
    const harness = renderStageEditor(
      sociogramHolding({ ...CONNECT_PROMPT, allowPositioning: false }),
    );

    const prompt = await openPrompt(harness);
    expect(
      prompt.getByRole('switch', { name: POSITIONING_SWITCH }),
    ).not.toBeChecked();
    await harness.user.click(
      prompt.getByRole('switch', { name: POSITIONING_SWITCH }),
    );
    await saveDialog(harness, prompt);

    const [first] = promptsOf((await harness.submit())?.stageDocument ?? {});
    expect(first).toEqual(CONNECT_PROMPT);
  });

  it('drops the setting when the task becomes a positioning task', async () => {
    const harness = renderStageEditor(
      sociogramHolding({ ...CONNECT_PROMPT, allowPositioning: false }),
    );

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Position nodes/);
    await waitFor(() =>
      expect(
        prompt.queryByRole('switch', { name: POSITIONING_SWITCH }),
      ).not.toBeInTheDocument(),
    );
    await saveDialog(harness, prompt);

    const [first] = promptsOf((await harness.submit())?.stageDocument ?? {});
    expect(first).not.toHaveProperty('allowPositioning');
    expect(first).not.toHaveProperty('task');
    expect(first?.edges).toEqual({ display: [KNOWS] });
  });
});

/**
 * No stage before this one places nodes in its layout, so a first prompt that
 * does not let participants position nodes meets only unplaced nodes, which
 * it cannot use.
 */
describe('the warning about a first prompt that places no nodes', () => {
  const FRESH_LAYOUT = testId('fresh-layout');
  const WARNING_TITLE = enIntl.formatMessage(
    sociogramPromptMessages.firstUseTitle,
  );
  const CONNECT_PROMPT = {
    id: testId('sociogram-prompt-1'),
    text: { 'en-US': 'Link the people who know each other' },
    edges: { create: KNOWS, display: [KNOWS] },
  };
  const FIXED_CONNECT_PROMPT = { ...CONNECT_PROMPT, allowPositioning: false };

  it('appears when the first prompt does not let participants position nodes', async () => {
    const harness = renderStageEditor(
      sociogramHolding(FIXED_CONNECT_PROMPT, {
        layout: FRESH_LAYOUT,
        behaviours: {},
      }),
    );

    expect(await screen.findByText(WARNING_TITLE)).toBeInTheDocument();
    expect(harness.outline()).toHaveLength(3);
  });

  it('does not appear when automatic layout is on', async () => {
    const harness = renderStageEditor(
      sociogramHolding(FIXED_CONNECT_PROMPT, {
        layout: FRESH_LAYOUT,
        behaviours: { automaticLayout: true },
      }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(
      screen.getByText('Link the people who know each other'),
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('does not appear when the first prompt connects nodes and lets participants position them', async () => {
    const harness = renderStageEditor(
      sociogramHolding(CONNECT_PROMPT, {
        layout: FRESH_LAYOUT,
        behaviours: {},
      }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(
      screen.getByText('Link the people who know each other'),
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('does not appear when an earlier stage places nodes in the layout', async () => {
    const harness = renderStageEditor(
      sociogramHolding(FIXED_CONNECT_PROMPT, {
        layout: fixtureLayoutId('layout'),
        behaviours: {},
      }),
    );

    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(
      screen.getByText('Link the people who know each other'),
    ).toBeInTheDocument();
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();
  });

  it('appears as soon as a saved stage is given a layout no earlier stage uses', async () => {
    const harness = renderStageEditor(
      sociogramHolding(FIXED_CONNECT_PROMPT, {
        layout: fixtureLayoutId('layout'),
        behaviours: {},
      }),
    );
    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();

    await inventAttribute(
      harness.user,
      await waitFor(() => attributeField('Select a layout attribute')),
      'unused_canvas',
    );

    // Judged on the unsaved layout, not on the one the stage was saved with.
    expect(await screen.findByText(WARNING_TITLE)).toBeInTheDocument();
  });

  it('judges a new stage at the position it is being created at', async () => {
    renderStageEditor({
      create: {
        type: 'Sociogram',
        position: 0,
        fields: {
          subject: { entity: 'node', types: [PERSON] },
          background: { concentricCircles: 4 },
          behaviours: {},
          layout: fixtureLayoutId('layout'),
          prompts: [FIXED_CONNECT_PROMPT],
        },
      },
      sections: sociogramSections,
    });

    expect(await screen.findByText(WARNING_TITLE)).toBeInTheDocument();
  });

  it('appears as soon as the first prompt stops letting participants position nodes', async () => {
    const harness = renderStageEditor(
      sociogramHolding(CONNECT_PROMPT, {
        layout: FRESH_LAYOUT,
        behaviours: {},
      }),
    );
    await waitFor(() => expect(harness.outline()).toHaveLength(3));
    expect(screen.queryByText(WARNING_TITLE)).not.toBeInTheDocument();

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('switch', { name: POSITIONING_SWITCH }),
    );
    await saveDialog(harness, prompt);

    expect(await screen.findByText(WARNING_TITLE)).toBeInTheDocument();
  });
});

/** Opening a prompt and cancelling it without a change asks nothing. */
describe('a prompt opened and cancelled untouched', () => {
  const DISCARD_TITLE = 'Discard your changes?';
  const FRIEND = testTypeId('friend');

  const promptSetting = (
    shape: Record<string, unknown>,
  ): Record<string, unknown> => ({
    id: testId('sociogram-prompt-1'),
    text: 'Place the people who know each other close together',
    ...shape,
  });

  it.each([
    ['a positioning task', {}],
    [
      'a nomination task',
      {
        highlight: [
          {
            id: testId('highlight-entry'),
            type: PERSON,
            variable: HIGHLIGHTED,
          },
        ],
      },
    ],
    ['a connect task', { edges: { create: FRIEND, display: [FRIEND] } }],
    [
      'a connect task that does not let participants position nodes',
      {
        allowPositioning: false,
        edges: { create: FRIEND, display: [FRIEND] },
      },
    ],
  ])('closes without asking, for %s', async (_name, shape) => {
    const harness = renderStageEditor(sociogramHolding(promptSetting(shape)));

    const prompt = await openPrompt(harness);
    await harness.user.click(prompt.getByRole('button', { name: 'Cancel' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(DISCARD_TITLE)).not.toBeInTheDocument();
  });

  // The guard that the cases above expect silence from does speak: without
  // this, a Cancel that never consulted it would pass them all.
  it('asks once the researcher has changed something', async () => {
    const harness = renderStageEditor(sociogramHolding(promptSetting({})));

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Connect nodes/);
    await harness.user.click(prompt.getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByText(DISCARD_TITLE)).toBeInTheDocument();
  });
});

/**
 * The attribute a prompt needs, invented from inside the prompt's own picker.
 *
 * A position attribute is finished the moment it is named — there is no list
 * of values and no control a participant answers it through — so the create
 * row holds it and the window closes on the new pill. No second dialog, and
 * no sibling button: looking for the attribute and finding it does not exist
 * are one act, in one control.
 */
describe('creating an attribute a prompt needs without leaving the stage', () => {
  it('stores positions in a layout created from the stage’s own picker', async () => {
    const harness = renderStageEditor(openEditor());

    await inventAttribute(
      harness.user,
      await waitFor(() => attributeField('Select a layout attribute')),
      'second_canvas',
    );

    await waitFor(() =>
      expect(
        within(attributeField('Select a layout attribute')).getByText(
          'second_canvas',
        ),
      ).toBeInTheDocument(),
    );

    // The editor has the layout, and the protocol does not until the stage
    // is saved.
    const created = Object.entries(harness.editorCodebook().layouts ?? {}).find(
      ([, layout]) => layout.name === 'second_canvas',
    )?.[0];
    expect(created).toBeDefined();
    expect(
      Object.values(harness.hostCodebook().layouts ?? {}).some(
        (layout) => layout.name === 'second_canvas',
      ),
    ).toBe(false);

    const saved = await harness.submit();
    expect(
      Object.values(harness.hostCodebook().layouts ?? {}).some(
        (layout) => layout.name === 'second_canvas',
      ),
    ).toBe(true);
    expect(saved?.stageDocument.layout).toBe(created);
    // A layout belongs to the codebook, not to a node type.
    expect(
      Object.values(
        harness.hostCodebook().node?.[PERSON]?.variables ?? {},
      ).some((variable) => variable.name === 'second_canvas'),
    ).toBe(false);
  });

  /**
   * The other slot a sociogram prompt fills, and the same act: deciding to
   * mark these people and inventing the flag to mark them with is one thought.
   *
   * A boolean is finished by a name too, so this one is held with the stage as
   * well — and it is made as the flag the tap will set rather
   * than as whatever kind of answer happened to be handy, which is the only
   * thing the slot decides on the researcher's behalf.
   */
  it('invents the flag a tap marks a node with', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Nominate nodes/);
    await inventAttribute(
      harness.user,
      await promptAttributeField('Boolean attribute for person'),
      'spoke_to_recently',
    );

    await waitFor(() =>
      expect(
        within(attributeField('Boolean attribute for person')).getByText(
          'spoke_to_recently',
        ),
      ).toBeInTheDocument(),
    );

    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    const created = Object.entries(
      harness.editorCodebook().node?.[PERSON]?.variables ?? {},
    ).find(([, variable]) => variable.name === 'spoke_to_recently');
    if (created === undefined) throw new Error('the flag was not created');
    expect(created[1].type).toBe('boolean');
    expect(harness.hostCodebook().node?.[PERSON]?.variables).not.toHaveProperty(
      created[0],
    );
    const saved = await harness.submit();
    expect(harness.hostCodebook().node?.[PERSON]?.variables).toHaveProperty(
      created[0],
    );
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.highlight).toEqual([
      { id: expect.any(String), type: PERSON, variable: created[0] },
    ]);
  });
});

/**
 * The stack of nodes the participant has not placed yet is handed to them in
 * an order, and `sociogramPromptSchema.sortOrder` is where a prompt says what
 * that order is. It is the one place in a sociogram a researcher can decide
 * who the participant is asked about first, so a stage that holds one and an
 * editor that cannot show it is an editor that quietly discards a decision.
 */
/**
 * A tick list whose choices all come from the codebook can have none, and a
 * fieldset with no boxes in it reads as an editor that failed to draw rather
 * than as a protocol with nothing to offer. The released Architect disabled
 * the whole section instead; the package says why.
 */
describe('a connections list with nothing in it', () => {
  it('says why, rather than rendering an empty fieldset', async () => {
    const harness = renderStageEditor(
      sociogramHolding({
        id: testId('sociogram-prompt-1'),
        text: {
          'en-US': 'Place the people who know each other close together',
        },
      }),
    );

    // Every edge type gone, so the prompt's own list has nothing to offer and
    // holds no reference of its own to report as lost.
    harness.receiveCodebookUpdate({
      edge: Object.fromEntries(
        Object.keys(harness.hostCodebook().edge ?? {}).map((id) => [id, null]),
      ),
    });

    const prompt = await openPrompt(harness);

    expect(
      await prompt.findByText(
        'Nothing to choose from yet. Create what this list offers in the codebook first.',
      ),
    ).toBeInTheDocument();
    expect(prompt.queryByRole('checkbox')).toBeNull();

    // Inside the field's own group, which still answers to the label. A
    // sentence rendered in place of the group instead leaves the field with
    // no accessible name at all — the `<label for>` above it can name a
    // fieldset through `aria-labelledby`, and names nothing at all when what
    // is there is a paragraph.
    const list = prompt.getByRole('group', { name: 'Edges to display' });
    expect(
      within(list).getByText(
        'Nothing to choose from yet. Create what this list offers in the codebook first.',
      ),
    ).toBeInTheDocument();
  });
});

describe('the order a sociogram hands unplaced nodes over in', () => {
  const NICKNAME = testVariableId('nickname');
  const SORTED_PROMPT = {
    id: testId('sociogram-prompt-1'),
    text: { 'en-US': 'Place the people who know each other close together' },
    sortOrder: [
      {
        id: testId('sort-name'),
        type: PERSON,
        property: personVariable('name'),
        direction: 'asc',
      },
    ],
  };

  const openWithSortOrder = () => sociogramHolding(SORTED_PROMPT);

  it('does not mention Node type rules on a stage with one node type', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('switch', { name: 'Sort unplaced nodes' }),
    );
    await prompt.findByRole('button', { name: 'Add new sort rule' });
    expect(
      prompt.queryByText(
        /A rule about an attribute or a dynamic attribute puts nodes of its node type before nodes of every other type/,
      ),
    ).not.toBeInTheDocument();
  });

  it('saves a rule the researcher added to a prompt that had none', async () => {
    const harness = renderStageEditor(openEditor());

    const prompt = await openPrompt(harness);
    expect(
      prompt.getByRole('switch', { name: 'Sort unplaced nodes' }),
    ).not.toBeChecked();
    await harness.user.click(
      prompt.getByRole('switch', { name: 'Sort unplaced nodes' }),
    );
    await harness.user.click(
      await prompt.findByRole('button', {
        name: 'Add new sort rule',
      }),
    );
    await chooseAttribute(harness.user, attributeField('Sort by'), 'age');
    await harness.user.selectOptions(
      prompt.getByRole('combobox', { name: 'Direction' }),
      'desc',
    );
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.sortOrder).toEqual([
      {
        id: expect.any(String),
        type: PERSON,
        property: personVariable('age'),
        direction: 'desc',
      },
    ]);
  });

  /**
   * Opening a prompt and saving it is not a decision about anything, so the
   * row has to come back out of the dialog exactly as it went in — key for
   * key, and no key it did not arrive with.
   *
   * Asserted as the WHOLE row rather than as the keys the dialog rendered,
   * because the failure this catches is an invention: the dialog wrote the
   * tap-behaviour flag on mount, so a prompt that had never said anything
   * about tapping came back saying it does not allow marking.
   */
  it('saves a prompt it opened and left alone exactly as it arrived', async () => {
    const harness = renderStageEditor(openWithSortOrder());

    const prompt = await openPrompt(harness);
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]).toEqual(SORTED_PROMPT);
  });

  /**
   * And the other side of the same rule: a stage that has not been told what
   * it collects reports NO rule as dangling.
   *
   * `SortRulesSection` judges "no longer in the codebook" against the
   * attributes of the stage's node types. A sociogram whose subject names no
   * type has none to judge against: marking every rule the prompt has as
   * pointing at a deleted attribute would refuse a save that the researcher
   * cannot fix, because the type they need to choose is in another section.
   */
  it('judges no sort rule while the stage has not been told what it collects', async () => {
    const harness = renderStageEditor({
      stage: {
        id: testId('Sociogram-stage'),
        type: 'Sociogram' as const,
        fields: {
          label: 'Sociogram',
          subject: { entity: 'node', types: [''] },
          prompts: [
            {
              ...SORTED_PROMPT,
              sortOrder: [
                {
                  id: testId('sort-nickname'),
                  type: PERSON,
                  property: NICKNAME,
                  direction: 'asc',
                },
              ],
            },
          ],
        },
      },
      sections: sociogramSections,
    });

    const prompt = await openPrompt(harness);

    // The contextual attributes of a node of any type, functions and nothing
    // else: no node type to draw attributes from, and no
    // orphan option manufactured out of the rule's own id.
    const field = attributeField('Sort by');
    const offered = await offeredAttributes(harness.user, field);
    expect(
      offered.filter((value) => parseFunctionRow(value) === undefined),
    ).toEqual(['existingOrder', 'nodeNumber']);
    expect(await unavailableAttributes(harness.user, field)).toEqual([]);

    // And the save is not refused for it. This is what a list of `[]` would
    // cost: the same prompt, unopenable-to-fix, over an attribute that may
    // well exist on the type the researcher is about to choose.
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });
});

describe('a sociogram that shows several node types', () => {
  const FAMILY = fixtureTypeId('node', 'family member');
  const familyVariable = (name: string) =>
    fixtureVariableId({ entity: 'node', typeName: 'family member' }, name);
  const HAS_CONDITION = familyVariable('hasConditionX');

  const severalTypes = (prompt: Record<string, unknown>) =>
    sociogramHolding(prompt, {
      subject: { entity: 'node', types: [PERSON, FAMILY] },
    });

  const HIGHLIGHT_PROMPT = {
    id: testId('several-highlight'),
    text: { 'en-US': 'Tap the people you trust' },
    highlight: [
      { id: testId('highlight-person'), type: PERSON, variable: HIGHLIGHTED },
    ],
  };

  const SORTED_PROMPT = {
    id: testId('several-sorted'),
    text: { 'en-US': 'Place everyone' },
    sortOrder: [
      {
        id: testId('sort-person'),
        type: PERSON,
        property: personVariable('name'),
        direction: 'asc',
      },
      {
        id: testId('sort-family'),
        type: FAMILY,
        property: familyVariable('fm_name'),
        direction: 'desc',
      },
      {
        id: testId('sort-by-type'),
        contextual: 'nodeType',
        order: [FAMILY, PERSON],
      },
    ],
  };

  it('saves a highlight entry for each node type the prompt nominates', async () => {
    const harness = renderStageEditor(severalTypes(HIGHLIGHT_PROMPT));

    const prompt = await openPrompt(harness);
    expect(
      prompt.getByRole('switch', { name: 'Nominate nodes of type person' }),
    ).toBeChecked();
    expect(
      prompt.getByRole('switch', {
        name: 'Nominate nodes of type family member',
      }),
    ).not.toBeChecked();
    await nominate(harness, prompt, 'family member');
    await chooseAttributeById(
      harness.user,
      await promptAttributeField('Boolean attribute for family member'),
      HAS_CONDITION,
    );
    await saveDialog(harness, within(screen.getByRole('dialog')));

    const saved = await harness.submit();
    // The whole prompt, so an order nobody chose cannot creep in.
    expect(promptsOf(saved?.stageDocument ?? {})[0]).toEqual({
      ...HIGHLIGHT_PROMPT,
      highlight: [
        { id: testId('highlight-person'), type: PERSON, variable: HIGHLIGHTED },
        { id: expect.any(String), type: FAMILY, variable: HAS_CONDITION },
      ],
    });
  });

  it('saves a highlight prompt with no sort rules exactly as it arrived', async () => {
    const harness = renderStageEditor(severalTypes(HIGHLIGHT_PROMPT));

    await openPrompt(harness);
    await saveDialog(harness, within(screen.getByRole('dialog')));

    const saved = await harness.submit();
    const [first] = promptsOf(saved?.stageDocument ?? {});
    expect(first).toEqual(HIGHLIGHT_PROMPT);
    expect(first).not.toHaveProperty('sortOrder');
  });

  it('lets the researcher stop nominating one node type', async () => {
    const harness = renderStageEditor(severalTypes(HIGHLIGHT_PROMPT));

    const prompt = await openPrompt(harness);
    await nominate(harness, prompt, 'family member');
    const family = await promptAttributeField(
      'Boolean attribute for family member',
    );
    await chooseAttributeById(harness.user, family, HAS_CONDITION);
    await nominate(harness, prompt, 'family member');
    await waitFor(() =>
      expect(() =>
        attributeField('Boolean attribute for family member'),
      ).toThrow(),
    );
    await saveDialog(harness, prompt);

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]).toEqual(HIGHLIGHT_PROMPT);
  });

  it('refuses a nomination pick for a later node type that a form collects', async () => {
    const harness = renderStageEditor(severalTypes(HIGHLIGHT_PROMPT));

    const prompt = await openPrompt(harness);
    await nominate(harness, prompt, 'family member');
    await chooseAttributeById(
      harness.user,
      await promptAttributeField('Boolean attribute for family member'),
      HAS_CONDITION,
    );
    collectInAForm(harness, HAS_CONDITION, FAMILY);
    await within(
      await promptAttributeField('Boolean attribute for family member'),
    ).findByText(
      'The "Alter Form" stage collects this attribute and validates each answer, so it cannot also be set here without validation.',
    );
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));

    await prompt.findByText(
      readMessage(validatedElsewhereMessage('hasConditionX')),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('still saves a later node type pick that the protocol already collects', async () => {
    const prompt = {
      ...HIGHLIGHT_PROMPT,
      highlight: [
        ...HIGHLIGHT_PROMPT.highlight,
        {
          id: testId('highlight-family'),
          type: FAMILY,
          variable: HAS_CONDITION,
        },
      ],
    };
    const harness = renderStageEditor(severalTypes(prompt));
    collectInAForm(harness, HAS_CONDITION, FAMILY);

    await openPrompt(harness);
    await saveDialog(harness, within(screen.getByRole('dialog')));

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]).toEqual(prompt);
  });

  it('refuses a nomination prompt that nominates no node type', async () => {
    const harness = renderStageEditor(severalTypes(SORTED_PROMPT));

    const prompt = await openPrompt(harness);
    await chooseTask(harness, prompt, /Nominate nodes/u);
    // On a stage that shows several node types, every type starts switched
    // off.
    expect(
      await prompt.findByRole('switch', {
        name: 'Nominate nodes of type family member',
      }),
    ).not.toBeChecked();
    await harness.user.click(prompt.getByRole('button', { name: 'Save' }));

    expect(
      await prompt.findByText(
        enIntl.formatMessage(sociogramPromptMessages.promptNominationRequired),
      ),
    ).toBeInTheDocument();
  });

  it('saves a prompt it opened and left alone exactly as it arrived', async () => {
    const harness = renderStageEditor(severalTypes(SORTED_PROMPT));

    const prompt = await openPrompt(harness);
    // One list for every type, opened on the prompt's rules in their order.
    expect(
      prompt.getByRole('switch', { name: 'Sort unplaced nodes' }),
    ).toBeChecked();
    expect(sortAttributePickers(prompt)).toHaveLength(3);
    const [byName, byFamilyName, byType] = sortAttributePickers(prompt);
    expect(byName).toHaveAccessibleName('Sort by name');
    expect(byFamilyName).toHaveAccessibleName('Sort by fm_name');
    expect(byType).toHaveAccessibleName('Sort by Node type');
    await saveDialog(harness, prompt);

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]).toEqual(SORTED_PROMPT);
  });

  it('groups the attributes of each node type, and offers the node type once', async () => {
    const harness = renderStageEditor(severalTypes(SORTED_PROMPT));

    const prompt = await openPrompt(harness);
    const field = sortAttributePickers(prompt)[0]?.closest('[data-field-name]');
    if (!(field instanceof HTMLElement)) {
      throw new Error('No sort rule is shown.');
    }
    const popup = await openAttributePicker(harness.user, field);
    expect(
      within(popup)
        .getAllByRole('group')
        .map((group) => group.getAttribute('aria-labelledby'))
        .flatMap((id) => (id === null ? [] : [id]))
        .map((id) => document.getElementById(id)?.textContent),
    ).toEqual([
      'All node types, Attributes',
      'person, Attributes',
      'family member, Attributes',
      'Functions',
    ]);
    await closeAttributePicker(harness.user);
    // The other two rules already sort by these. Each is listed where it
    // belongs, so the order is the list's, not this test's.
    expect(
      (await unavailableAttributes(harness.user, field)).toSorted(),
    ).toEqual(
      [
        JSON.stringify([FAMILY, familyVariable('fm_name')]),
        'nodeType',
      ].toSorted(),
    );
  });

  it('saves the order the researcher moves the node types into', async () => {
    const harness = renderStageEditor(severalTypes(SORTED_PROMPT));

    const prompt = await openPrompt(harness);
    const order = prompt.getByRole('list', { name: 'Order of node types' });
    within(order)
      .getByRole('button', { name: 'Reorder “family member” (1 of 2)' })
      .focus();
    await harness.user.keyboard('{ArrowDown}');
    await saveDialog(harness, prompt);

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.sortOrder).toEqual([
      SORTED_PROMPT.sortOrder[0],
      SORTED_PROMPT.sortOrder[1],
      {
        id: testId('sort-by-type'),
        contextual: 'nodeType',
        order: [PERSON, FAMILY],
      },
    ]);
  });

  it('saves a rule that sorts by a categorical attribute in the order of its options', async () => {
    const harness = renderStageEditor(severalTypes(HIGHLIGHT_PROMPT));

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('switch', { name: 'Sort unplaced nodes' }),
    );
    await harness.user.click(
      await prompt.findByRole('button', { name: 'Add new sort rule' }),
    );
    await chooseAttribute(
      harness.user,
      await waitFor(() => attributeField('Sort by')),
      'genderIdentity',
    );
    expect(
      prompt.queryByRole('combobox', { name: 'Direction' }),
    ).not.toBeInTheDocument();
    const order = await prompt.findByRole('list', { name: 'Order of values' });
    within(order)
      .getByRole('button', { name: 'Reorder “Man” (2 of 6)' })
      .focus();
    await harness.user.keyboard('{ArrowUp}');
    await saveDialog(harness, prompt);

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.sortOrder).toEqual([
      {
        id: expect.any(String),
        type: FAMILY,
        property: familyVariable('genderIdentity'),
        order: [
          'man',
          'woman',
          'nonBinary',
          'differentIdentity',
          'unknown',
          'preferNotToSay',
        ],
      },
    ]);
  });

  it('keeps a saved node type order that misses a type the stage shows', async () => {
    const PLACE = testTypeId('place');
    const harness = renderStageEditor(
      sociogramHolding(SORTED_PROMPT, {
        subject: { entity: 'node', types: [PERSON, FAMILY, PLACE] },
      }),
    );
    harness.receiveCodebookUpdate({
      node: {
        [PLACE]: nodeTypeFixture({
          name: 'place',
          color: 'node-color-seq-3',
          shape: { default: 'square' },
          variables: {},
        }),
      },
    });

    const prompt = await openPrompt(harness);
    // The type that the rule does not list is shown last.
    expect(
      within(prompt.getByRole('list', { name: 'Order of node types' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['family member', 'person', 'place']);
    await saveDialog(harness, prompt);

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]).toEqual(SORTED_PROMPT);
  });

  it('explains that a Node type rule only decides the order of the types when it comes first', async () => {
    const harness = renderStageEditor(severalTypes(HIGHLIGHT_PROMPT));

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('switch', { name: 'Sort unplaced nodes' }),
    );
    expect(
      await prompt.findByText(
        /A rule about an attribute or a dynamic attribute puts nodes of its node type before nodes of every other type/,
      ),
    ).toBeInTheDocument();
  });

  it('saves a rule added for one type as a rule about that type', async () => {
    const harness = renderStageEditor(severalTypes(HIGHLIGHT_PROMPT));

    const prompt = await openPrompt(harness);
    await harness.user.click(
      prompt.getByRole('switch', { name: 'Sort unplaced nodes' }),
    );
    await harness.user.click(
      await prompt.findByRole('button', { name: 'Add new sort rule' }),
    );
    await chooseAttribute(
      harness.user,
      await waitFor(() => attributeField('Sort by')),
      'fm_name',
    );
    await harness.user.selectOptions(
      prompt.getByRole('combobox', { name: 'Direction' }),
      'asc',
    );
    await saveDialog(harness, prompt);

    const saved = await harness.submit();
    expect(promptsOf(saved?.stageDocument ?? {})[0]?.sortOrder).toEqual([
      {
        id: expect.any(String),
        type: FAMILY,
        property: familyVariable('fm_name'),
        direction: 'asc',
      },
    ]);
  });

  it('keeps showing the edge type a prompt holds after its rules stop fitting the stage', async () => {
    const harness = renderStageEditor(
      sociogramHolding({
        id: testId('connect'),
        text: { 'en-US': 'Who knows whom?' },
        edges: { create: KNOWS, display: [KNOWS] },
      }),
    );
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: {
          name: 'knows',
          color: 'edge-color-seq-1',
          endpointRules: [{ sourceType: FAMILY, targetType: FAMILY }],
        },
      },
    });

    const prompt = await openPrompt(harness);
    const created = within(
      prompt.getByRole('radiogroup', { name: 'Edge type to create' }),
    );
    await waitFor(() =>
      expect(created.getByRole('radio', { name: 'knows' })).toBeChecked(),
    );
  });

  it('shows an edge type that no pair of the stage’s node types may have as one that cannot be chosen', async () => {
    const harness = renderStageEditor(
      sociogramHolding({
        id: testId('connect'),
        text: { 'en-US': 'Who knows whom?' },
        edges: { create: FAMILY_EDGE, display: [FAMILY_EDGE] },
      }),
    );
    harness.receiveCodebookUpdate({
      edge: {
        [KNOWS]: {
          name: 'knows',
          color: 'edge-color-seq-1',
          endpointRules: [{ sourceType: FAMILY, targetType: FAMILY }],
        },
      },
    });

    const prompt = await openPrompt(harness);
    const created = within(
      prompt.getByRole('radiogroup', { name: 'Edge type to create' }),
    );
    expect(created.getByRole('radio', { name: 'family_edge' })).toBeChecked();
    const knows = created.getByRole('radio', { name: 'knows' });
    await waitFor(() => expect(knows).toHaveAttribute('aria-disabled', 'true'));
    expect(knows).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between family member and family member. Its allowed connections do not include an edge between two nodes of type person. Press Tab to edit this edge type.',
    );

    await harness.user.click(knows);
    expect(knows).not.toBeChecked();
    expect(created.getByRole('radio', { name: 'family_edge' })).toBeChecked();
  });
});
