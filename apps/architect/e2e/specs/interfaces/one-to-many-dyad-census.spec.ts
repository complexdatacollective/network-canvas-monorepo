import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
import {
  chooseFocalRole,
  chooseRepeatedPairs,
  focalRoleChoice,
  focalRoleSetting,
  nodeTypesAt,
  repeatedPairsChoice,
  repeatedPairsSetting,
  setNodeTypesAt,
} from '../../pageobjects/editor-sections/one-to-many-prompts.js';
import { addPrompt } from '../../pageobjects/editor-sections/prompts.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

test('creates a valid OneToManyDyadCensus stage from scratch', async ({
  architectPage,
  seed,
}) => {
  await seed(emptyProtocol());
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('OneToManyDyadCensus');
  await editor.setStageName('Who Knows This Person?');

  // Same subject picker as DyadCensus.
  await selectOrCreateNodeType(architectPage, 'person');

  // The shared prompts section's row dialog, filled with what a One-to-Many
  // prompt is made of (OneToManyDyadCensusPromptsSection.tsx): the family's
  // `PromptTextField` (`label: 'Prompt text'`) and the same `EdgeTypeSection`
  // DyadCensus uses, inside the "Edges created by this prompt" section, whose
  // picker offers "Create new edge type", opening the codebook entity editor
  // ("Edge type name", then "Save entity"). The dialog also renders the two
  // `SortRulesSection` groups ("Order of focal nodes" / "Order of the list"),
  // each a single list of sort rules covering every node type, both disabled
  // until an edge type is chosen and entirely optional, so left untouched
  // here. A stage with one node type has no "Focal node types" or "Listed node
  // types" field: its one type is at both ends, and the prompt saves it at
  // both. On an undirected edge type, each pair would be asked about from both
  // ends, so the dialog shows the repeated pairs setting, which a new prompt
  // starts with "Ask about each pair once".
  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Who does this person know?');
    // Scoped to the entity editor's own dialog: the prompt dialog behind it is
    // still mounted, and the stage behind that.
    const edgeTypeEditor = architectPage.getByRole('dialog', {
      name: 'Create new edge type',
      exact: true,
    });
    await architectPage
      .getByRole('button', {
        name: 'Create new edge type',
        exact: true,
      })
      .click();
    await edgeTypeEditor
      .getByRole('textbox', { name: 'Edge type name', exact: true })
      .fill('knows');
    await edgeTypeEditor
      .getByRole('button', { name: 'Save entity', exact: true })
      .click();
    // The dialog holds itself open until the codebook write lands, renaming
    // its submit while the request is in flight — so the DIALOG going is the
    // signal that the edge type exists and has been bound to this prompt, not
    // the button. Waiting matters for the reason prompts.ts gives: the prompt
    // dialog behind this one must not be driven through a modal still on
    // screen.
    await edgeTypeEditor.waitFor({ state: 'hidden' });
    await expect(
      repeatedPairsChoice(architectPage.getByRole('dialog'), 'once'),
    ).toHaveAttribute('aria-checked', 'true');
  });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0);
  expect(stage.type).toBe('OneToManyDyadCensus');
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'one-to-many-dyad-census-stage.json',
  );
});

// On the fixture's directed edge type (`asks_for_advice`), the prompt asks
// which end of each edge the focal node is at. Choosing "The target" saves the
// focal role `target`. The control is absent for an undirected type, and the
// repeated pairs setting is absent for the directed type, because the two
// turns of a pair ask about edges in opposite directions. The edge type
// picker does not offer `lives_with`, whose allowed connections do not
// include person: it is listed apart, with the reason and a way to edit it.
test('saves a prompt that makes the focal node the target of a directed edge type', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const advice = typeIdNamed(protocol, 'edge', 'asks_for_advice');
  const person = typeIdNamed(protocol, 'node', 'person');
  await seed(protocol, { assets });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('OneToManyDyadCensus');
  await editor.setStageName('Who goes to this person for advice?');
  await selectOrCreateNodeType(architectPage, 'person');

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText(
      'Prompt text',
      'Who goes to this person for advice?',
    );
    const dialog = architectPage.getByRole('dialog');
    const edgeTypes = editor.field('createEdge');
    for (const name of ['family_edge', 'knows', 'asks_for_advice']) {
      await expect(
        edgeTypes.getByRole('radio', { name, exact: true }),
      ).toHaveCount(1);
    }
    await expect(edgeTypes.getByRole('radio')).toHaveCount(3);
    const unusable = dialog.getByRole('list', {
      name: 'Cannot be used on this stage',
      exact: true,
    });
    await expect(unusable).toContainText('lives_with');
    await expect(
      unusable.getByRole('button', {
        name: 'Edit allowed connections of lives_with',
        exact: true,
      }),
    ).toBeVisible();

    await edgeTypes
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(focalRoleSetting(dialog)).toHaveCount(0);
    await expect(repeatedPairsSetting(dialog)).toHaveCount(1);
    await expect(nodeTypesAt(dialog, 'focal')).toHaveCount(0);

    await edgeTypes
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(focalRoleChoice(dialog, 'source')).toBeChecked();
    await expect(repeatedPairsSetting(dialog)).toHaveCount(0);
    await chooseFocalRole(dialog, 'target');
  });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (candidate) =>
    JSON.stringify(candidate.label).includes('for advice'),
  );
  if (stage.type !== 'OneToManyDyadCensus') {
    throw new Error('expected a One to Many Dyad Census');
  }
  expect(stage.prompts).toHaveLength(1);
  expect(stage.prompts[0]).toMatchObject({
    createEdge: advice,
    focalRole: 'target',
    focalTypes: [person],
    listedTypes: [person],
  });
  // A directed type never asks about a pair twice, so the dialog hides the
  // repeated pairs setting, but the prompt keeps the value that it had.
  expect(stage.prompts[0]).toHaveProperty('removeAfterConsideration', true);
});

// On a stage with two node types, a prompt names its focal and its listed
// node types. `lives_with` connects only family members, so choosing it leaves
// only family member at each end, and person is disabled at both ends with
// the reason.
//
// `asks_for_advice` goes from a person to a person or a family member. With
// the focal node at the source end, only a person can be the focal node. With
// the focal node at the target end, both types can be focal and only a person
// can be listed, so the family member at the listed end is dropped.
//
// `knows` connects any two node types, so a new prompt starts with both types
// at each end, and a pair can come up twice.
test('saves the focal and listed node types of prompts on a stage with two node types', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const person = typeIdNamed(protocol, 'node', 'person');
  const familyMember = typeIdNamed(protocol, 'node', 'family member');
  const livesWith = typeIdNamed(protocol, 'edge', 'lives_with');
  const advice = typeIdNamed(protocol, 'edge', 'asks_for_advice');
  const knows = typeIdNamed(protocol, 'edge', 'knows');
  await seed(protocol, { assets });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('OneToManyDyadCensus');
  await editor.setStageName('Who lives with whom?');
  await selectOrCreateNodeType(architectPage, 'person');
  await selectOrCreateNodeType(architectPage, 'family member');

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Who does this person live with?');
    const dialog = architectPage.getByRole('dialog');
    await expect(nodeTypesAt(dialog, 'focal')).toHaveCount(0);

    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'lives_with', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    for (const end of ['focal', 'listed'] as const) {
      const types = nodeTypesAt(dialog, end);
      await expect(
        types.getByRole('checkbox', { name: 'family member' }),
      ).toBeChecked();
      const personBox = types.getByRole('checkbox', { name: 'person' });
      await expect(personBox).not.toBeChecked();
      await expect(personBox).toBeDisabled();
      await expect(personBox).toHaveAccessibleDescription(
        'An edge of type lives_with cannot connect this node type to any node type on this stage.',
      );
    }
    await expect(repeatedPairsSetting(dialog)).toHaveCount(1);
  });

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText(
      'Prompt text',
      'Who goes to this person for advice?',
    );
    const dialog = architectPage.getByRole('dialog');
    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(focalRoleChoice(dialog, 'source')).toBeChecked();
    await expect(
      nodeTypesAt(dialog, 'focal').getByRole('checkbox', {
        name: 'family member',
      }),
    ).toBeDisabled();
    await expect(
      nodeTypesAt(dialog, 'listed').getByRole('checkbox', {
        name: 'family member',
      }),
    ).toBeChecked();

    await chooseFocalRole(dialog, 'target');
    await expect(
      nodeTypesAt(dialog, 'listed').getByRole('checkbox', {
        name: 'family member',
      }),
    ).toBeDisabled();
    await setNodeTypesAt(dialog, 'focal', ['person', 'family member']);
    await expect(repeatedPairsSetting(dialog)).toHaveCount(0);
  });

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Who knows whom?');
    const dialog = architectPage.getByRole('dialog');
    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    for (const end of ['focal', 'listed'] as const) {
      for (const name of ['person', 'family member']) {
        await expect(
          nodeTypesAt(dialog, end).getByRole('checkbox', { name }),
        ).toBeChecked();
      }
    }
    await expect(focalRoleSetting(dialog)).toHaveCount(0);
    await expect(repeatedPairsChoice(dialog, 'once')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await chooseRepeatedPairs(dialog, 'twice');
  });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (candidate) =>
    JSON.stringify(candidate.label).includes('lives with'),
  );
  if (stage.type !== 'OneToManyDyadCensus') {
    throw new Error('expected a One to Many Dyad Census');
  }
  expect(stage.prompts).toHaveLength(3);
  expect(stage.prompts[0]).toMatchObject({
    createEdge: livesWith,
    focalTypes: [familyMember],
    listedTypes: [familyMember],
    removeAfterConsideration: true,
  });
  expect(stage.prompts[0]).not.toHaveProperty('focalRole');
  expect(stage.prompts[1]).toMatchObject({
    createEdge: advice,
    focalRole: 'target',
    focalTypes: [person, familyMember],
    listedTypes: [person],
  });
  expect(stage.prompts[1]).toHaveProperty('removeAfterConsideration', true);
  expect(stage.prompts[2]).toMatchObject({
    createEdge: knows,
    focalTypes: [person, familyMember],
    listedTypes: [person, familyMember],
  });
  expect(stage.prompts[2]).not.toHaveProperty('focalRole');
  expect(stage.prompts[2]).not.toHaveProperty('removeAfterConsideration');
});
