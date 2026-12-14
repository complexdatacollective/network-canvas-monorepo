// Walkthrough, researcher: open the Network Canvas protocol editor in the
// blank project, add resources (an image and a roster CSV) and author a
// protocol.
//   node e2e/wt-04-editor.mjs <state> [steps...]
// steps: open resources information namegen roster egoform
// The files are read from <state>/files: duck.jpg and colleagues.csv.
import * as E from './editor-lib.mjs';
import * as W from './wt-lib.mjs';

const [state, ...steps] = process.argv.slice(2);
const want = (s) => steps.length === 0 || steps.includes(s);
const { pid } = W.readState(state);
const r = W.researcher(state);
const files = `${state}/files`;
const { browser, page, errors } = await W.launch();
await W.signInAs(page, r.username, r.password);
const opened = await E.openEditor(page, pid);
const frame = opened.frame;
console.log('opened in', opened.ms, 'ms; status:', await E.chip(frame));
if (want('open')) await W.shot(page, '16-editor-blank-project');

/** Runs a change and waits until REDCap has saved it. */
async function saved(label, change) {
  const before = E.revision(pid);
  const started = Date.now();
  try {
    await change();
    await E.waitForRevision(pid, before, 90000);
  } catch (e) {
    await W.shot(page, `fail-${label}`);
    throw e;
  }
  const sync = JSON.parse(E.setting(pid, 'architect-sync') || 'null');
  console.log(
    label,
    'saved',
    Date.now() - started,
    'ms, rev',
    E.revision(pid),
    'sync',
    sync?.outcome,
    JSON.stringify(sync?.added ?? []).slice(0, 200),
  );
}

async function addResource(name) {
  await frame
    .locator('[data-nc="resource-input"]')
    .setInputFiles(`${files}/${name}`);
  await frame
    .getByText(`${name} was added and saved to REDCap.`)
    .waitFor({ timeout: 60000 });
}

if (want('resources')) {
  await E.openSection(frame, 'Resources');
  await saved('upload image', () => addResource('duck.jpg'));
  await saved('upload roster', () => addResource('colleagues.csv'));
  await W.sleep(800);
  await W.ashot(page, '01-editor-resources');
}

if (want('information')) {
  await saved('information stage', async () => {
    await E.addStage(frame, 'Information', 'Welcome');
    const text = E.field(frame, 'content').locator('[contenteditable="true"]');
    await text.click();
    await text.pressSequentially(
      'Thank you for taking part. Here is our study mascot.',
    );
    await E.field(frame, 'content')
      .getByRole('button', { name: 'Insert image', exact: true })
      .click();
    const picker = frame.getByRole('dialog', { name: 'Choose an image' });
    await picker.waitFor();
    await W.ashot(page, '02-editor-insert-image-picker');
    await picker.getByRole('button', { name: 'duck.jpg', exact: true }).click();
    await picker.waitFor({ state: 'detached' });
    await W.sleep(800);
    await W.ashot(page, '03-editor-information-with-image');
    await E.saveStage(frame);
  });
}

if (want('namegen')) {
  await saved('name generator', async () => {
    await E.addStage(frame, 'NameGeneratorQuickAdd', 'People you know');
    await E.selectOrCreateNodeType(frame, 'Person');
    await E.field(frame, 'quickAdd').getByRole('combobox').first().click();
    await frame.waitForFunction(
      () => document.activeElement?.tagName === 'INPUT',
    );
    await frame.locator(':focus').fill('name');
    await frame
      .getByRole('option', { name: /^(Create “name”|name)/ })
      .first()
      .click();
    await E.addPrompt(
      frame,
      'Name the people you talk to about important matters.',
    );
    await E.saveStage(frame);
  });
}

if (want('roster')) {
  await saved('roster name generator', async () => {
    await E.addStage(frame, 'NameGeneratorRoster', 'Colleagues');
    await E.selectOrCreateNodeType(frame, 'Person');
    await E.field(frame, 'dataSource').getByRole('button').first().click();
    const picker = frame.getByRole('dialog', { name: 'Choose a data file' });
    await picker.waitFor();
    await W.ashot(page, '04-editor-roster-picker');
    await picker
      .getByRole('button', { name: 'colleagues.csv', exact: true })
      .click();
    await picker.waitFor({ state: 'detached' });
    await E.addPrompt(frame, 'Which of these colleagues do you work with?');
    await W.sleep(500);
    await W.ashot(page, '05-editor-roster-stage');
    await E.saveStage(frame);
  });
}

if (want('egoform')) {
  await saved('ego form', async () => {
    await E.addStage(frame, 'EgoForm', 'About you');
    await E.field(frame, 'introductionPanel.title')
      .getByRole('textbox')
      .fill('About you');
    await E.addQuestion(frame, {
      attribute: 'hometown',
      control: 'Text Input',
      question: 'Where did you grow up?',
    });
    await E.saveStage(frame);
  });
}

// Development publishes each save.
console.log('status:', await E.chip(frame), '|', await E.publishLabel(frame));
if (want('open') || steps.length === 0)
  await W.shot(page, '17-editor-protocol-published');
console.log('errors', errors);
await browser.close();
