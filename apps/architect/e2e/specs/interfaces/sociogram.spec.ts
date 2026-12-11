import path from 'node:path';

import { expect, gotoProtocol, test } from '../../fixtures/architect-test.js';
import { emptyProtocol } from '../../fixtures/seed.js';
import { loadAllInterfacesFixture } from '../../helpers/load-fixture.js';
import { stageSnapshotJson } from '../../helpers/normalize-stage.js';
import { readStageJson } from '../../helpers/read-store.js';
import { setImageBackground } from '../../pageobjects/editor-sections/background.js';
import { selectOrCreateNodeType } from '../../pageobjects/editor-sections/entity-types.js';
import {
  addSociogramPrompt,
  chooseStageLayout,
} from '../../pageobjects/editor-sections/sociogram-prompts.js';
import { StageEditor } from '../../pageobjects/stage-editor.js';

const BACKGROUND_IMAGE = path.resolve(
  import.meta.dirname,
  '../../fixtures/files/background-image.svg',
);

const typeIdNamed = (
  protocol: ReturnType<typeof loadAllInterfacesFixture>['protocol'],
  entity: 'node' | 'edge',
  name: string,
): string => {
  const found = Object.entries(protocol.codebook[entity] ?? {}).find(
    ([, definition]) => definition.name === name,
  );
  if (!found) throw new Error(`all-interfaces fixture has no ${name} type`);
  return found[0];
};

const nodeVariableIdNamed = (
  protocol: ReturnType<typeof loadAllInterfacesFixture>['protocol'],
  type: string,
  name: string,
): string => {
  const found = Object.entries(
    protocol.codebook.node?.[type]?.variables ?? {},
  ).find(([, variable]) => variable.name === name);
  if (!found) throw new Error(`the fixture's node type has no ${name}`);
  return found[0];
};

// A stage being ADDED arrives with a name already proposed for it, so it holds
// something the protocol does not from its first frame and may be saved
// straight away. Opening one that already exists is the case that must report
// nothing — see the test below, which is where "merely looking is not editing"
// is pinned.
test('opens a new Sociogram already named, and offers to save it', async ({
  architectPage,
  seed,
}) => {
  await seed(emptyProtocol());
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('Sociogram');

  await expect(
    architectPage.getByRole('textbox', { name: 'Stage name' }),
  ).toHaveValue('Sociogram');
  await expect(
    architectPage.getByRole('button', { name: 'Finished Editing' }),
  ).toBeVisible();
});

test('opens an existing Sociogram without reporting unsaved changes', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const sociogram = protocol.stages.find((stage) => stage.type === 'Sociogram');
  if (!sociogram || sociogram.type !== 'Sociogram') {
    throw new Error('all-interfaces fixture has no Sociogram stage');
  }
  if (!sociogram.background || !('concentricCircles' in sociogram.background)) {
    throw new Error('fixture Sociogram does not use concentric circles');
  }

  // Older valid protocols may omit this optional property. The Background
  // section shows an absent value as skewed, which is how the interview draws
  // it, without writing anything, so opening such a stage must report nothing
  // to save.
  delete sociogram.background.skewedTowardCenter;

  await seed(protocol, { assets });
  await gotoProtocol(architectPage);
  await architectPage.goto(`/protocol/stage/${sociogram.id}`);

  const editor = new StageEditor(architectPage);
  await expect(
    editor.field('background.concentricCircles').getByRole('spinbutton'),
  ).toBeVisible();
  await expect(
    architectPage.getByRole('button', { name: 'Finished Editing' }),
  ).toHaveCount(0);
});

test('creates a valid Sociogram stage from scratch', async ({
  architectPage,
  seed,
}) => {
  await seed(emptyProtocol());
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('Sociogram');
  await editor.setStageName('Draw Your Network');

  // `sociogramStageEditor` is [stage heading, subject picker, layout,
  // prompts, background, skip logic, interviewer guidance]. The
  // subject picker is the shared one every stage uses, shown as a tick box
  // per node type because a Sociogram can show several, with a stage filter
  // offered alongside it. `selectOrCreateNodeType` ticks an existing type or
  // creates a new one.
  await selectOrCreateNodeType(architectPage, 'person');

  // The Background section opens on concentric circles — a stage whose
  // background holds no `image` key is a circles background — so the
  // number of circles is on screen without touching the type chooser. It is a
  // native number input (`IntegerField`), whose implicit ARIA role is
  // "spinbutton" rather than "textbox".
  await editor
    .field('background.concentricCircles')
    .getByRole('spinbutton')
    .fill('4');

  // The stage's one layout, created from its picker's create row.
  await chooseStageLayout(editor, 'layout');

  // A positioning task, the default, saves no task field, and carries no
  // `highlight`, no `allowPositioning` and no `edges` at all.
  await addSociogramPrompt(editor, { text: 'Place them' });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0);
  expect(stage.type).toBe('Sociogram');
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'sociogram-stage.json',
  );
});

// Choosing the node type resets the stage to the Sociogram template, whose
// background is concentric circles. The background type control used to stay
// on Image over that reset, so the image chosen next was saved beside a ring
// count the researcher could no longer see — a background of both kinds, which
// "Finished Editing" refused.
test('keeps an image background saveable when the node type is chosen after it', async ({
  architectPage,
  seed,
}) => {
  await seed(emptyProtocol());
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('Sociogram');
  await setImageBackground(editor, architectPage, { upload: BACKGROUND_IMAGE });

  await selectOrCreateNodeType(architectPage, 'person');

  await expect(
    editor
      .section('Background')
      .getByRole('listbox', { name: 'Choose a background type', exact: true })
      .getByRole('option', { name: /^Concentric Circles/ }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(
    editor.field('background.concentricCircles').getByRole('spinbutton'),
  ).toHaveValue('4');

  await setImageBackground(editor, architectPage, { upload: BACKGROUND_IMAGE });
  await chooseStageLayout(editor, 'layout');
  await addSociogramPrompt(editor, { text: 'Place them' });

  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0);
  if (stage.type !== 'Sociogram') throw new Error('expected a Sociogram');
  expect(Object.keys(stage.background ?? {})).toEqual(['image']);
});

// A Sociogram can show several node types. Ticking a second type the protocol
// already has keeps the first one ticked, and the stage saves both, in the
// order they were ticked.
test('shows two node types the protocol already has', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  await seed(protocol, { assets });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('Sociogram');
  await editor.setStageName('People and family');
  await selectOrCreateNodeType(architectPage, 'person');
  await selectOrCreateNodeType(architectPage, 'family member');

  const types = architectPage.getByRole('group', {
    name: 'Node types',
    exact: true,
  });
  await expect(
    types.getByRole('checkbox', { name: 'person', exact: true }),
  ).toBeChecked();
  await expect(
    types.getByRole('checkbox', { name: 'family member', exact: true }),
  ).toBeChecked();

  await chooseStageLayout(editor, 'layout');
  await addSociogramPrompt(editor, { text: 'Place them' });
  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (candidate) =>
    JSON.stringify(candidate.label).includes('People and family'),
  );
  if (stage.type !== 'Sociogram') throw new Error('expected a Sociogram');
  expect(stage.subject).toEqual({
    entity: 'node',
    types: [
      typeIdNamed(protocol, 'node', 'person'),
      typeIdNamed(protocol, 'node', 'family member'),
    ],
  });
});

// On a stage that shows two node types, a nomination task has one row for
// each type. Each type that is switched on has its own Boolean attribute, and
// the saved prompt has one highlight entry per type, each naming its own
// type's attribute.
test('saves a highlight task with an attribute for each node type', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const person = typeIdNamed(protocol, 'node', 'person');
  const familyMember = typeIdNamed(protocol, 'node', 'family member');
  await seed(protocol, { assets });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('Sociogram');
  await editor.setStageName('Highlight people and family');
  await selectOrCreateNodeType(architectPage, 'person');
  await selectOrCreateNodeType(architectPage, 'family member');
  await chooseStageLayout(editor, 'layout');
  await addSociogramPrompt(editor, { text: 'Place them' });
  await addSociogramPrompt(editor, {
    text: 'Who stands out?',
    task: {
      kind: 'highlight',
      variableNames: ['highlighted', 'hasConditionX'],
    },
  });
  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (candidate) =>
    JSON.stringify(candidate.label).includes('Highlight people and family'),
  );
  if (stage.type !== 'Sociogram') throw new Error('expected a Sociogram');
  const highlightPrompt = stage.prompts[1];
  if (highlightPrompt?.highlight === undefined) {
    throw new Error('the second prompt is not a highlight task');
  }
  expect(
    highlightPrompt.highlight.map(({ type, variable }) => ({ type, variable })),
  ).toEqual([
    {
      type: person,
      variable: nodeVariableIdNamed(protocol, person, 'highlighted'),
    },
    {
      type: familyMember,
      variable: nodeVariableIdNamed(protocol, familyMember, 'hasConditionX'),
    },
  ]);
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'sociogram-highlight-stage.json',
  );
});

// A connect task on the fixture's directed edge type (`asks_for_advice`,
// allowed from person to person and from person to family member) saves the
// type it creates, and the type is displayed too. The "Edge type to create"
// control lets the researcher choose only the types whose allowed connections
// permit a pair of the stage's node types, so `lives_with` (family member to
// family member only) is shown but cannot be chosen on a stage that shows
// people.
test('saves a connect task on a directed edge type', async ({
  architectPage,
  seed,
}) => {
  const { protocol, assets } = loadAllInterfacesFixture();
  const advice = typeIdNamed(protocol, 'edge', 'asks_for_advice');
  await seed(protocol, { assets });
  await gotoProtocol(architectPage);

  const editor = new StageEditor(architectPage);
  await editor.createNew('Sociogram');
  await editor.setStageName('Who asks whom for advice');
  await selectOrCreateNodeType(architectPage, 'person');
  await chooseStageLayout(editor, 'layout');
  await addSociogramPrompt(editor, { text: 'Place them' });
  await addSociogramPrompt(editor, {
    text: 'Who asks whom for advice?',
    task: {
      kind: 'connect',
      edgeName: 'asks_for_advice',
      offeredEdgeNames: ['family_edge', 'knows', 'asks_for_advice'],
      unavailableEdgeNames: ['lives_with'],
    },
  });
  await editor.expectNoIssues();
  await editor.save();

  const stage = await readStageJson(architectPage, 0, (candidate) =>
    JSON.stringify(candidate.label).includes('Who asks whom for advice'),
  );
  if (stage.type !== 'Sociogram') throw new Error('expected a Sociogram');
  const connectPrompt = stage.prompts[1];
  if (connectPrompt?.edges?.create === undefined) {
    throw new Error('the second prompt is not a connect task');
  }
  expect(connectPrompt.edges).toEqual({ create: advice, display: [advice] });
  expect(await stageSnapshotJson(stage)).toMatchSnapshot(
    'sociogram-connect-stage.json',
  );
});
