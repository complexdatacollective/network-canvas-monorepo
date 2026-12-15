import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { protocolWithNodeType } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import {
  expectCensusPairs,
  promptNodeTypes,
  setPromptNodeTypes,
} from '../../pageobjects/editor-sections/dyad-census-prompts.js';
import { addPrompt } from '../../pageobjects/editor-sections/prompts.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

test('creates a valid DyadCensus stage from scratch', async ({
  architectPage,
  seed,
}) => {
  // A Dyad Census stage has no node type of its own: each prompt chooses its
  // node types from the codebook, so the codebook needs one first.
  await seed(protocolWithNodeType('person'));
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('DyadCensus');
  await editor.setStageName('Do They Know Each Other?');

  // The shared prompts section's row dialog, filled with what a Dyad Census
  // prompt is made of (DyadCensusPromptsSection.tsx): the family's
  // `PromptTextField` (`label: 'Prompt text'`), the prompt's "Node types",
  // and an `EdgeTypeSection`. The codebook has one node type, so the first
  // prompt starts with it. The section contains a "Created edge type" picker
  // over the codebook's edge types. The picker itself offers "Create new edge
  // type", which opens the codebook entity editor: its only field a
  // researcher must supply is "Edge type name" (its colour is seeded from the
  // shared new-type draft), and it commits with "Save entity".
  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Do they know each other?');
    await expect(
      promptNodeTypes(architectPage.getByRole('dialog')).getByRole('checkbox', {
        name: 'person',
        exact: true,
      }),
    ).toBeChecked();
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
    // The new edge type is undirected and has no allowed connections, so the
    // one pair of node types is asked about once.
    await expectCensusPairs(architectPage.getByRole('dialog'), [
      'Each pair of nodes of type person is asked about once.',
    ]);
  });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0);
  expect(stage.type).toBe('DyadCensus');
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'dyad-census-stage.json',
  );
});

// A prompt with two node types: the diagram shows each pair of node types and
// how many questions it gets. The codebook has two node types, so the first
// prompt starts with neither. `lives_with` connects only family members, so
// it disables person. `knows` connects any two node types, so every pair is
// asked about once. The directed `asks_for_advice` goes from a person to a
// person or to a family member: a pair of people is asked about in both
// directions, a person and a family member only from the person, and two
// family members not at all.
test('shows the pairs that a prompt with two node types asks about', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const advice = typeIdNamed(protocol, 'edge', 'asks_for_advice');
  const person = typeIdNamed(protocol, 'node', 'person');
  const familyMember = typeIdNamed(protocol, 'node', 'family member');
  await seed(protocol, { assets });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('DyadCensus');
  await editor.setStageName('Who asks whom for advice?');

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText(
      'Prompt text',
      'Does the first person ask the second for advice?',
    );
    const dialog = architectPage.getByRole('dialog');
    const edgeTypes = editor.field('createEdge');
    const nodeTypes = promptNodeTypes(dialog);
    const personBox = nodeTypes.getByRole('checkbox', {
      name: 'person',
      exact: true,
    });
    for (const name of ['person', 'family member']) {
      await expect(
        nodeTypes.getByRole('checkbox', { name, exact: true }),
      ).not.toBeChecked();
    }

    await edgeTypes
      .getByRole('radio', { name: 'lives_with', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expect(personBox).toHaveAttribute('aria-disabled', 'true');
    await expect(personBox).toHaveAccessibleDescription(/lives_with/);

    await edgeTypes
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await setPromptNodeTypes(dialog, ['person', 'family member']);
    await expectCensusPairs(dialog, [
      'Each pair of nodes of type person is asked about once.',
      'Each pair of a node of type person and a node of type family member is asked about once.',
      'Each pair of nodes of type family member is asked about once.',
    ]);

    await edgeTypes
      .getByRole('radio', { name: 'asks_for_advice', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
    await expectCensusPairs(dialog, [
      'Each pair of nodes of type person is asked about twice, once for each direction of the edge.',
      'Each pair of a node of type person and a node of type family member is asked about once, about an edge from the node of type person to the node of type family member.',
      'A pair of nodes of type family member is not asked about, because the allowed connections of asks_for_advice do not include this pair of node types.',
    ]);
    await expect(dialog).toContainText(
      'A pair of nodes is shown once for each direction that the allowed connections of asks_for_advice include',
    );
  });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (candidate) =>
    JSON.stringify(candidate.label).includes('for advice'),
  );
  if (stage.type !== 'DyadCensus') {
    throw new Error('expected a Dyad Census');
  }
  expect(stage.prompts).toHaveLength(1);
  expect(stage.prompts[0]).toMatchObject({ createEdge: advice });
  expect(stage.prompts[0]?.nodeTypes.toSorted()).toEqual(
    [person, familyMember].toSorted(),
  );
});
