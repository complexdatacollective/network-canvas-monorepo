// Walkthrough, researcher: open Network Canvas Architect in the blank
// project, add resources (image, roster CSV, API key) and author a protocol.
//   node e2e/wt-04-architect.mjs <state> [steps...]
// steps: open resources information namegen roster egoform apikey
import * as A from './architect-lib.mjs';
import * as W from './wt-lib.mjs';

const [state, ...steps] = process.argv.slice(2);
const want = (s) => steps.length === 0 || steps.includes(s);
const { pid } = W.readState(state);
const r = W.researcher(state);
const files = `${state}/files`;
const { browser, page, errors } = await W.launch();
page.on('console', (m) => {
  if (m.type() === 'error')
    console.log('console error:', m.text().slice(0, 300));
});
await W.signInAs(page, r.username, r.password);
const opened = await A.openArchitect(page, pid);
const frame = opened.frame;
console.log('opened in', opened.ms, 'ms; bar:', await A.barText(page));
if (want('open')) await W.shot(page, '16-architect-blank-project');

async function saved(label, fn) {
  const before = await A.archState(frame);
  const t = Date.now();
  try {
    await fn();
  } catch (e) {
    await W.shot(page, `fail-${label}`);
    throw e;
  }
  const s = await A.waitForSave(frame, before.revision, 90000);
  console.log(
    label,
    'saved',
    Date.now() - t,
    'ms, rev',
    s.revision,
    'sync',
    s.status.sync?.outcome,
    JSON.stringify(s.status.sync?.added ?? []).slice(0, 200),
  );
  return s;
}

if (want('resources')) {
  await A.go(frame, '/protocol/assets');
  const input = frame
    .getByRole('button', { name: 'Upload file' })
    .locator('input[type="file"]');
  await input.waitFor({ state: 'attached', timeout: 30000 });
  await saved('upload image', () => input.setInputFiles(`${files}/duck.jpg`));
  await saved('upload roster', () =>
    input.setInputFiles(`${files}/colleagues.csv`),
  );
  await W.sleep(800);
  await W.ashot(page, '01-architect-resources-tab');
}

if (want('information')) {
  await saved('information stage', async () => {
    await A.createStage(frame, 'Information', 0);
    await A.setStageName(frame, 'Welcome');
    const rt = frame.getByRole('textbox', { name: 'Create or edit content' });
    await rt.click();
    await rt.pressSequentially(
      'Thank you for taking part. Here is our study mascot.',
    );
    await A.section(frame, 'Configure content')
      .getByRole('button', { name: 'Insert image', exact: true })
      .click();
    const browserDlg = frame.getByRole('dialog', { name: 'Choose an image' });
    await browserDlg.waitFor();
    await W.ashot(page, '02-architect-insert-image-picker');
    await browserDlg
      .getByRole('button', { name: 'duck.jpg', exact: true })
      .click();
    await browserDlg.waitFor({ state: 'hidden' });
    await W.sleep(800);
    await rt.locator('p').first().click();
    await W.sleep(500);
    await W.ashot(page, '03-architect-information-with-image');
    await A.finishEditing(frame);
  });
}

if (want('namegen')) {
  await saved('name generator', async () => {
    await A.createStage(frame, 'NameGeneratorQuickAdd', 1);
    await A.setStageName(frame, 'People you know');
    await A.selectOrCreateNodeType(frame, 'Person');
    await A.quickAddVariable(frame, 'name');
    await A.addPrompt(
      frame,
      'Name the people you talk to about important matters.',
    );
    await A.finishEditing(frame);
  });
}

if (want('roster')) {
  await saved('roster name generator', async () => {
    await A.createStage(frame, 'NameGeneratorRoster', 2);
    await A.setStageName(frame, 'Colleagues');
    await A.selectOrCreateNodeType(frame, 'Person');
    const field = A.field(frame, 'dataSource');
    await field
      .getByRole('button', {
        name: /^(Select a data file|Change the data file)$/,
      })
      .click();
    const dlg = frame.getByRole('dialog', {
      name: 'Choose a data file',
      exact: true,
    });
    await dlg.waitFor();
    await W.ashot(page, '04-architect-roster-picker');
    await dlg
      .getByRole('list', { name: 'Resources in this protocol' })
      .getByRole('button', { name: 'colleagues.csv', exact: true })
      .click();
    await dlg.waitFor({ state: 'hidden' });
    await A.addPrompt(frame, 'Which of these colleagues do you work with?');
    await W.sleep(500);
    await W.ashot(page, '05-architect-roster-stage');
    await A.finishEditing(frame);
  });
}

if (want('egoform')) {
  await saved('ego form', async () => {
    await A.createStage(frame, 'EgoForm', 3);
    await A.setStageName(frame, 'About you');
    await A.field(frame, 'introductionPanel.title')
      .getByRole('textbox')
      .fill('About you');
    await A.fillRichText(
      frame,
      'Introduction text',
      'A few questions about you.',
    );
    await A.addFormField(frame, {
      variableName: 'hometown',
      promptText: 'Where did you grow up?',
      inputControl: 'Text Input',
    });
    await A.finishEditing(frame);
  });
}

if (want('apikey')) {
  // API keys are added from the Geospatial stage editor's "Map access" field.
  // (Adding a key and then cancelling the stage discards the key too.) The
  // stage is saved, then deleted, so the key stays as an unused resource.
  await saved('geospatial stage with key', async () => {
    await A.createStage(frame, 'Geospatial', 4);
    await A.setStageName(frame, 'Map');
    await A.selectOrCreateNodeType(frame, 'Person');
    const field = A.field(frame, 'mapOptions.tokenAssetId');
    await field
      .getByRole('button', { name: /^(Select an API key|Change the API key)$/ })
      .click();
    const dlg = frame.getByRole('dialog', {
      name: 'Choose an API key',
      exact: true,
    });
    await dlg.waitFor();
    await dlg
      .getByRole('textbox', { name: 'Name', exact: true })
      .fill('Test map key');
    await dlg
      .getByLabel('Key', { exact: true })
      .fill('pk.test-not-a-real-mapbox-token');
    await W.ashot(page, '06-architect-add-api-key');
    await dlg.getByRole('button', { name: 'Add API key', exact: true }).click();
    await dlg.waitFor({ state: 'hidden' });
    const layer = A.field(frame, 'mapOptions.dataSourceAssetId');
    await layer
      .getByRole('button', {
        name: /^(Select a map layer|Change the map layer)$/,
      })
      .click();
    const ldlg = frame.getByRole('dialog', {
      name: 'Choose a map layer',
      exact: true,
    });
    await ldlg.waitFor();
    await ldlg
      .getByLabel('Choose a file from your computer', { exact: true })
      .setInputFiles(`${files}/regions.geojson`);
    await ldlg.waitFor({ state: 'hidden' });
    await A.field(frame, 'mapOptions.targetFeatureProperty')
      .locator('select')
      .selectOption({ label: 'name' });
    await A.field(frame, 'prompts')
      .getByRole('button', { name: 'Create new prompt', exact: true })
      .click();
    await A.fillRichText(frame, 'Prompt text', 'Where does this person live?');
    const pdlg = frame
      .getByRole('dialog')
      .filter({ has: frame.getByRole('textbox', { name: 'Prompt text' }) });
    await W.sleep(500);
    console.log(
      'prompt dialog:',
      (await pdlg.innerText()).replace(/\s+/g, ' ').slice(0, 400),
    );
    await W.ashot(page, 'fail-geo-prompt');
    throw new Error('stop here to look');
  });
}

// Let the automatic publish (development) finish.
await A.waitForState(
  frame,
  (s) => !s.saving && !s.queued && !s.publishing && s.status?.upToDate,
  { timeout: 90000, what: 'published' },
).catch((e) => console.log(e.message));
await A.go(frame, '/protocol');
await W.sleep(1500);
console.log('bar:', await A.barText(page));
if (want('open') || steps.length === 0)
  await W.shot(page, '17-architect-protocol-published');
console.log('errors', errors);
await browser.close();
