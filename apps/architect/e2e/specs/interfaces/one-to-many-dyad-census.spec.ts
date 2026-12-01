import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
import {
  chooseEdgeDirection,
  chooseRemoval,
  directionChoice,
  edgeDirection,
  focalNodeTypes,
  removalChoice,
  removalSetting,
  setFocalNodeTypes,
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
  // DyadCensus uses — rendered bare inside the "Prompt configuration" group,
  // whose picker offers "Create new edge type", opening the codebook entity
  // editor ("Edge type name", then "Save entity"). The dialog also renders the
  // two `SortRulesSection` groups ("Bucket order" / "Bin order"), each a single
  // list of sort rules covering every node type, both disabled until a
  // connection type is chosen and entirely optional
  // (`NodeTypeSortOrderSchema.optional()` in protocol-validation), so left
  // untouched here. A stage with one node type has no "Focal node types"
  // field. On an undirected edge type, each pair would be asked about from
  // both ends, so the dialog shows the removal setting, which a new prompt
  // starts with "Remove them from the list".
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
      removalChoice(architectPage.getByRole('dialog'), 'remove'),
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

// On the fixture's directed edge type (`asks_for_advice`), a person can be at
// either end of an edge to another person, so the prompt asks which way each
// edge points. Choosing "From the listed nodes to the focal node" saves the
// focal role `target`. The control is absent for an undirected type, and the
// removal setting is absent for the directed type, because every turn asks
// about edges in its own direction. The edge type picker offers every edge type, including
// `lives_with`, whose allowed connections do not include person: choosing it
// shows why it does not work on this stage instead.
test('saves a prompt that makes the focal node the target of a directed edge type', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const advice = typeIdNamed(protocol, 'edge', 'asks_for_advice');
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
    await expect(focalNodeTypes(dialog)).toHaveCount(0);

    await edgeTypes
      .getByRole('radio', { name: 'lives_with', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(
      dialog.getByText(
        'The edge type lives_with cannot connect two nodes of type person. Choose another edge type, or change the allowed connections of lives_with.',
      ),
    ).toBeVisible();

    await edgeTypes
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(edgeDirection(dialog)).toHaveCount(0);
    await expect(removalSetting(dialog)).toHaveCount(1);

    await edgeTypes
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(directionChoice(dialog, 'fromFocal')).toBeChecked();
    await expect(removalSetting(dialog)).toHaveCount(0);
    await chooseEdgeDirection(dialog, 'toFocal');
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
    // A new prompt removes nodes after their turn, and keeps that setting
    // while it is hidden, so it still applies if the edge type changes.
    removeAfterConsideration: true,
  });
});

// On a stage with two node types, a prompt names its focal node types. A new
// prompt starts with both; choosing `lives_with`, which connects only family
// members, leaves only family member ticked. Ticking person again keeps it
// with an error, because `lives_with` cannot connect a person to anything,
// and the prompt is saved once it is unticked.
//
// `asks_for_advice` goes from a person to a person or a family member, so a
// family member can only be the target of an edge. A prompt about family
// members alone has nothing to choose about the direction. A prompt about
// both types is valid: a person can be at either end, so the direction is
// asked, and a family member's turn asks about edges that a person's turn
// already asked about, so the removal setting is asked too.
test('saves the focal node types of prompts on a stage with two node types', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const person = typeIdNamed(protocol, 'node', 'person');
  const familyMember = typeIdNamed(protocol, 'node', 'family member');
  const livesWith = typeIdNamed(protocol, 'edge', 'lives_with');
  const advice = typeIdNamed(protocol, 'edge', 'asks_for_advice');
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
    const focal = focalNodeTypes(dialog);
    await expect(focal.getByRole('checkbox', { name: 'person' })).toBeChecked();
    await expect(
      focal.getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
    await expect(focal.getByRole('button', { name: /edit/i })).toHaveCount(0);

    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'lives_with', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(
      focal.getByRole('checkbox', { name: 'person' }),
    ).not.toBeChecked();

    await setFocalNodeTypes(dialog, ['person', 'family member']);
    await expect(
      dialog.getByText(
        'The edge type lives_with cannot connect a node of type person to a node of any type on this stage, so the participant would have no nodes to select when a node of type person is the focal node. Remove person from the focal node types, or change the allowed connections of lives_with.',
      ),
    ).toBeVisible();
    await setFocalNodeTypes(dialog, ['family member']);
    await expect(removalSetting(dialog)).toHaveCount(1);
  });

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText(
      'Prompt text',
      'Who does this family member go to for advice?',
    );
    const dialog = architectPage.getByRole('dialog');
    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await setFocalNodeTypes(dialog, ['family member']);
    await expect(edgeDirection(dialog)).toHaveCount(0);
    await expect(removalSetting(dialog)).toHaveCount(0);
  });

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Who asks whom for advice?');
    const dialog = architectPage.getByRole('dialog');
    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await setFocalNodeTypes(dialog, ['person', 'family member']);
    await expect(edgeDirection(dialog)).toHaveCount(1);
    await expect(directionChoice(dialog, 'fromFocal')).toBeChecked();
    await chooseRemoval(dialog, 'keep');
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
    removeAfterConsideration: true,
  });
  expect(stage.prompts[0]).not.toHaveProperty('focalRole');
  expect(stage.prompts[1]).toMatchObject({
    createEdge: advice,
    focalTypes: [familyMember],
  });
  expect(stage.prompts[1]).not.toHaveProperty('focalRole');
  expect(stage.prompts[1]).toHaveProperty('removeAfterConsideration', true);
  expect(stage.prompts[2]).toMatchObject({
    createEdge: advice,
    focalTypes: [person, familyMember],
  });
  expect(stage.prompts[2]).not.toHaveProperty('focalRole');
  expect(stage.prompts[2]).not.toHaveProperty('removeAfterConsideration');
});
