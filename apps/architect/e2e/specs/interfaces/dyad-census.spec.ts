import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { typeIdNamed } from '../../helpers/codebook-ids.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import { expectCensusPairs } from '../../pageobjects/editor-sections/dyad-census-prompts.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
import { addPrompt } from '../../pageobjects/editor-sections/prompts.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

test('creates a valid DyadCensus stage from scratch', async ({
  architectPage,
  seed,
}) => {
  await seed(emptyProtocol());
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('DyadCensus');
  await editor.setStageName('Do They Know Each Other?');

  // DyadCensus's subject is a node type (@codaco/protocol-builder's
  // `subjectPicker({ entity: 'node', filter: true })`). The shared prompts
  // section refuses to open its list until `subject.types` is set — its own
  // `requiresSubject` default.
  await selectOrCreateNodeType(architectPage, 'person');

  // The shared prompts section's row dialog, filled with what a Dyad Census
  // prompt is made of (DyadCensusPromptsSection.tsx): the family's
  // `PromptTextField` (`label: 'Prompt text'`), and an `EdgeTypeSection` —
  // both rendered bare, because the question and the connection an
  // affirmative answer records are the dialog's only topic and its own title
  // names them. It holds a "Created edge type" picker over the codebook's edge types. The
  // picker itself offers "Create new edge type", which opens the codebook
  // entity editor: its only field a researcher must supply is "Edge type name"
  // (its colour is seeded from the shared new-type draft), and it commits with
  // "Save entity".
  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText('Prompt text', 'Do they know each other?');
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

// On a stage with two node types, the diagram shows each pair of node types
// and how many questions it gets. `knows` connects any two node types, so
// every pair is asked about once. The directed `asks_for_advice` goes from a
// person to a person or to a family member: a pair of people is asked about in
// both directions, a person and a family member only from the person, and
// two family members not at all.
test('shows the pairs that a prompt asks about on a stage with two node types', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const advice = typeIdNamed(protocol, 'edge', 'asks_for_advice');
  await seed(protocol, { assets });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('DyadCensus');
  await editor.setStageName('Who asks whom for advice?');
  await selectOrCreateNodeType(architectPage, 'person');
  await selectOrCreateNodeType(architectPage, 'family member');

  await addPrompt(editor.field('prompts'), async () => {
    await editor.fillRichText(
      'Prompt text',
      'Does the first person ask the second for advice?',
    );
    const dialog = architectPage.getByRole('dialog');
    const edgeTypes = editor.field('createEdge');

    await edgeTypes
      .getByRole('radio', { name: 'knows', exact: true })
      .locator('xpath=ancestor::label[1]')
      .click();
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
});
