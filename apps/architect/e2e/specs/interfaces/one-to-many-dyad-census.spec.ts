import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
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
  // two `SortOrderRows` groups ("Bucket order" / "Bin order", the bins' own
  // two sections, which Architect mounts here unchanged), both disabled until a
  // connection type is chosen and entirely optional
  // (`NodeTypeSortOrderSchema.optional()` in protocol-validation), so left untouched
  // here.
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
// which way each edge points. Choosing "From each selected node to the focal
// node" saves the focal role `target`. The control is absent for an
// undirected type, and the edge type picker leaves out `lives_with`, whose
// allowed connections do not include person.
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
    const direction = dialog.getByRole('radiogroup', {
      name: 'Direction of each edge',
    });
    const edgeTypes = editor.field('createEdge');
    for (const name of ['family_edge', 'knows', 'asks_for_advice']) {
      await expect(
        edgeTypes.getByRole('radio', { name, exact: true }),
      ).toHaveCount(1);
    }
    await expect(edgeTypes.getByRole('radio')).toHaveCount(3);

    await edgeTypes
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(direction).toHaveCount(0);

    await edgeTypes
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(
      direction.getByRole('radio', {
        name: 'From the focal node to each selected node',
      }),
    ).toBeChecked();
    await direction
      .getByRole('radio', { name: 'From each selected node to the focal node' })
      .locator('xpath=ancestor::label[1]')
      .click();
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
