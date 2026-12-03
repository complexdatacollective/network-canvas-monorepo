import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
import { addPrompt } from '../../pageobjects/editor-sections/prompts.js';
import { chooseStageLayout } from '../../pageobjects/editor-sections/sociogram-prompts.js';
import { createAttribute } from '../../pageobjects/editor-sections/variables.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

test('creates a valid NetworkComposer stage from scratch', async ({
  architectPage,
  seed,
}) => {
  await seed(emptyProtocol());
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('NetworkComposer');
  await editor.setStageName('Build Your Network');

  // The stage has no subject of its own: its node types are its node entries
  // ("Node configuration"), each added through a row dialog ("Add a node
  // type") whose "Node type" picker offers "Create new node type". The entry's
  // label is left empty, so it is written from the type's name.
  await addPrompt(
    editor.field('nodes'),
    async () => {
      await selectOrCreateNodeType(architectPage, 'person');
    },
    { addButtonLabel: 'Add a node type' },
  );

  // Each entry's quick-add attribute is chosen below the list, in a picker
  // named for the entry's type id, so it is found by its name prefix. A `text`
  // attribute is finished by its name, so the picker's create row writes the
  // codebook and binds the result without opening anything. The layout is
  // the stage's own (`layout`, in "Canvas layout"), created the same way.
  await createAttribute(
    architectPage.locator('[data-field-name^="composer-node-quick-add-"]'),
    'name',
  );
  await chooseStageLayout(editor, 'layout');

  // The Background section opens on concentric circles for this interface too
  // (a background holding no `image` key is a circles background), so the
  // number input — a native number field, hence role "spinbutton" — is on
  // screen without touching the type chooser.
  await editor
    .field('background.concentricCircles')
    .getByRole('spinbutton')
    .fill('4');

  // Deliberately untouched: the grouping attribute is optional per the stage
  // schema, the entry's form stays empty, and so does the "Edge
  // configuration" section, which is dropped on save rather than written as
  // an empty list.
  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0);
  expect(stage.type).toBe('NetworkComposer');
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'network-composer-stage.json',
  );
});
