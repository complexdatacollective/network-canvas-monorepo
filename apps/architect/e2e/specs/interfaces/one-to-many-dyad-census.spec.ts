import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { protocolWithNodeType } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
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
  // Each prompt chooses its focal and listed node types from the codebook, so
  // the codebook needs a node type first.
  await seed(protocolWithNodeType('person'));
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('OneToManyDyadCensus');
  await editor.setStageName('Who Knows This Person?');

  // The shared prompts section's row dialog, filled with what a One-to-Many
  // prompt is made of (OneToManyDyadCensusPromptsSection.tsx): the family's
  // `PromptTextField` (`label: 'Prompt text'`) and the same `EdgeTypeSection`
  // DyadCensus uses, inside the "Edges created by this prompt" section, whose
  // picker offers "Create new edge type", opening the codebook entity editor
  // ("Edge type name", then "Save entity"). The dialog also renders the two
  // `SortRulesSection` groups ("Order of focal nodes" / "Order of the list"),
  // each a single list of sort rules covering every node type, both disabled
  // until an edge type is chosen and entirely optional, so left untouched
  // here. The codebook has one node type, so the first prompt starts with it
  // at both ends, and the prompt saves it at both. On an undirected edge type,
  // each pair would be asked about from both ends, so the dialog shows the
  // repeated pairs setting, which a new prompt starts with "Ask about each
  // pair once".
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
// whether the focal node is the source or the target of each edge. Choosing "The Target" saves the
// focal role `target`. The control is absent for an undirected type, and the
// repeated pairs setting is absent for the directed type, because the two
// turns of a pair ask about edges in opposite directions. The edge type
// picker offers every edge type in the codebook. The node types at each end
// appear once an edge type is chosen. The codebook has two node types, so the
// first prompt starts with none at either end, and the repeated pairs setting
// appears only when both ends have one.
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

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText(
      'Prompt text',
      'Who goes to this person for advice?',
    );
    const dialog = architectPage.getByRole('dialog');
    const edgeTypes = editor.field('createEdge');
    for (const name of [
      'family_edge',
      'knows',
      'asks_for_advice',
      'lives_with',
    ]) {
      await expect(
        edgeTypes.getByRole('radio', { name, exact: true }),
      ).toHaveCount(1);
    }
    await expect(edgeTypes.getByRole('radio')).toHaveCount(4);
    await expect(nodeTypesAt(dialog, 'focal')).toHaveCount(0);

    await edgeTypes
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(focalRoleSetting(dialog)).toHaveCount(0);
    await expect(repeatedPairsSetting(dialog)).toHaveCount(0);
    await setNodeTypesAt(dialog, 'focal', ['person']);
    await setNodeTypesAt(dialog, 'listed', ['person']);
    await expect(repeatedPairsSetting(dialog)).toHaveCount(1);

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

// Each prompt names its focal and its listed node types, chosen from the
// codebook's two node types once the prompt has an edge type. The first
// prompt starts with none.
// `lives_with` connects only family members, so person is disabled at both
// ends with the reason.
//
// A new prompt starts with the node types of the prompt before it.
// `asks_for_advice` goes from a person to a person or a family member. With
// the focal node at the source end, only a person can be the focal node, so
// the family member at the focal end is dropped. With the focal node at the
// target end, both types can be focal and only a person can be listed, so the
// family member at the listed end is dropped.
//
// `knows` connects any two node types, so with both types at each end a pair
// can come up twice.
test('saves the focal and listed node types of prompts with two node types', async ({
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

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Who does this person live with?');
    const dialog = architectPage.getByRole('dialog');
    await expect(nodeTypesAt(dialog, 'focal')).toHaveCount(0);
    await expect(nodeTypesAt(dialog, 'listed')).toHaveCount(0);

    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'lives_with', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    for (const end of ['focal', 'listed'] as const) {
      await expect(
        nodeTypesAt(dialog, end).getByRole('checkbox', {
          name: 'family member',
        }),
      ).not.toBeChecked();
    }
    for (const end of ['focal', 'listed'] as const) {
      const personBox = nodeTypesAt(dialog, end).getByRole('checkbox', {
        name: 'person',
      });
      await expect(personBox).not.toBeChecked();
      await expect(personBox).toHaveAttribute('aria-disabled', 'true');
      await expect(personBox).toHaveAccessibleDescription(/lives_with/);
      await setNodeTypesAt(dialog, end, ['family member']);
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
    const focalFamilyMember = nodeTypesAt(dialog, 'focal').getByRole(
      'checkbox',
      { name: 'family member' },
    );
    await expect(focalFamilyMember).toHaveAttribute('aria-disabled', 'true');
    await expect(focalFamilyMember).not.toBeChecked();
    await expect(
      nodeTypesAt(dialog, 'listed').getByRole('checkbox', {
        name: 'family member',
      }),
    ).toBeChecked();

    await chooseFocalRole(dialog, 'target');
    const listedFamilyMember = nodeTypesAt(dialog, 'listed').getByRole(
      'checkbox',
      { name: 'family member' },
    );
    await expect(listedFamilyMember).toHaveAttribute('aria-disabled', 'true');
    await expect(listedFamilyMember).not.toBeChecked();
    await setNodeTypesAt(dialog, 'focal', ['person', 'family member']);
    await setNodeTypesAt(dialog, 'listed', ['person']);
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
    await setNodeTypesAt(dialog, 'listed', ['person', 'family member']);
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
