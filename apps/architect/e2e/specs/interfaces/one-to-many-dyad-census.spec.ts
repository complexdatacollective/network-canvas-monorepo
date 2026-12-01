import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
import {
  chooseEdgeDirection,
  directionChoice,
  edgeDirection,
  focalNodeTypes,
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

  // Same subject picker as DyadCensus. Unlike DyadCensus/TieStrengthCensus,
  // what OneToManyDyadCensus's editor adds is
  // the "Node availability" section (`behaviours.removeAfterConsideration`),
  // placed AFTER the prompts and already pre-populated by the interface's own
  // template (`INTERFACE_TEMPLATES.OneToManyDyadCensus`), so nothing to author
  // there.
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
  // field.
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
// which way each edge points. Choosing "go from the listed nodes to the focal
// node" saves the focal role `target`. The control is absent for an
// undirected type. The edge type picker offers every edge type, including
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
        'This edge type cannot connect two nodes of type person. Choose another edge type, or change the allowed connections of this one.',
      ),
    ).toBeVisible();

    await edgeTypes
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(edgeDirection(dialog)).toHaveCount(0);

    await edgeTypes
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(directionChoice(dialog, 'fromFocal')).toBeChecked();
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
  });
});

// On a stage with two node types, a prompt names its focal node types. A new
// prompt starts with both; choosing `lives_with`, which connects only family
// members, leaves only family member ticked. Ticking person again keeps it
// with an error, because `lives_with` cannot connect a person to anything,
// and the prompt is saved once it is unticked. On `asks_for_advice`, whose
// edges can only go to a family member, a prompt about family members has
// one working direction, which is chosen for the researcher.
test('saves the focal node types of prompts on a stage with two node types', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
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

    await editor
      .field('createEdge')
      .getByRole('radio', { name: 'lives_with', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(
      focal.getByRole('checkbox', { name: 'person' }),
    ).not.toBeChecked();
    await expect(
      dialog.getByText('Each family member is asked about: family member.'),
    ).toBeVisible();

    await setFocalNodeTypes(dialog, ['person', 'family member']);
    await expect(
      dialog.getByText(
        'This edge type cannot connect person to any node type on this stage.',
      ),
    ).toBeVisible();
    await setFocalNodeTypes(dialog, ['family member']);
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
    await expect(directionChoice(dialog, 'toFocal')).toBeChecked();
  });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (candidate) =>
    JSON.stringify(candidate.label).includes('lives with'),
  );
  if (stage.type !== 'OneToManyDyadCensus') {
    throw new Error('expected a One to Many Dyad Census');
  }
  expect(stage.prompts).toHaveLength(2);
  expect(stage.prompts[0]).toMatchObject({
    createEdge: livesWith,
    focalTypes: [familyMember],
  });
  expect(stage.prompts[0]).not.toHaveProperty('focalRole');
  expect(stage.prompts[1]).toMatchObject({
    createEdge: advice,
    focalTypes: [familyMember],
    focalRole: 'target',
  });
});
