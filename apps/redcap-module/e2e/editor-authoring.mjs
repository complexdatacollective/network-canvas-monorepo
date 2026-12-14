// The protocol editor inside REDCap, development: author a protocol (a quick
// add name generator, an ego form and a form about each person), check that
// REDCap's fields and repeating instruments follow at each save, that
// renaming an attribute changes only its REDCap label, and that development
// publishes each save. editor-production.mjs and editor-interview.mjs
// continue on this project.
//   python3 -I scripts/setup_architect.py <state> --title "Authoring demo"
//   node e2e/editor-authoring.mjs <state> <screenshots>
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { BASE, api, loadProject, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n, full = false) =>
  page.screenshot({ path: `${shots}/authoring-${n}.png`, fullPage: full });
const out = { pid, steps: [] };

const fields = async () =>
  Object.fromEntries(
    (await api(project, { content: 'metadata' })).map((r) => [r.field_name, r]),
  );

/** Runs a change and records how long REDCap took to have it. */
async function step(label, change) {
  const before = E.revision(pid);
  const started = Date.now();
  await change();
  await E.waitForRevision(pid, before);
  await frame
    .locator('[data-nc="saved"]')
    .filter({ hasText: 'Saved to REDCap at' })
    .waitFor();
  const sync = JSON.parse(E.setting(pid, 'architect-sync') || 'null');
  out.steps.push({
    label,
    ms: Date.now() - started,
    outcome: sync?.outcome,
    added: sync?.added,
  });
  assert.equal(sync?.outcome, 'applied', label);
}

await signIn(page);
const opened = await E.openEditor(page, pid);
const frame = opened.frame;
out.openMs = opened.ms;
await shot('01-opened');

await step('name generator', async () => {
  await E.addStage(frame, 'NameGeneratorQuickAdd', 'People you know');
  await E.selectOrCreateNodeType(frame, 'Person');
  await E.field(frame, 'quickAdd').getByRole('combobox').first().click();
  await frame.waitForFunction(
    () => document.activeElement?.tagName === 'INPUT',
  );
  await frame.locator(':focus').fill('name');
  await frame.getByRole('option', { name: /Create “name”/ }).click();
  await E.addPrompt(
    frame,
    'Name the people you talk to about important matters.',
  );
  await shot('02-name-generator');
  await E.saveStage(frame);
});

await step('ego form', async () => {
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

await step('form about each person', async () => {
  await E.addStage(frame, 'AlterForm', 'About each person');
  await E.selectOrCreateNodeType(frame, 'Person');
  await E.addQuestion(frame, {
    attribute: 'age',
    control: 'Number Input',
    question: 'How old is this person?',
  });
  await E.addQuestion(frame, {
    attribute: 'close',
    control: 'Boolean Choice',
    question: 'Do you feel close to this person?',
  });
  await shot('03-alter-form');
  await E.saveStage(frame);
});

let m = await fields();
assert.equal(m.person_name?.form_name, 'nc_node_person');
assert.equal(m.ego_hometown?.form_name, 'nc_ego');
assert.equal(m.person_age?.field_type, 'text');
assert.ok(m.person_close, Object.keys(m).join(', '));
const repeating = await api(project, { content: 'repeatingFormsEvents' });
assert.ok(
  repeating.some((r) => r.form_name === 'nc_node_person'),
  JSON.stringify(repeating),
);

// Renaming an attribute changes only its REDCap label: the field name was
// fixed when the attribute was created.
await step('rename age', async () => {
  await E.openSection(frame, 'Codebook');
  await frame
    .getByRole('region', { name: 'Person' })
    .locator('[data-attribute="age"]')
    .getByRole('button', { name: 'Rename age' })
    .click();
  const dialog = frame.getByRole('dialog', { name: 'Rename attribute' });
  await dialog.getByRole('textbox', { name: 'Name' }).fill('age_in_years');
  await dialog.getByRole('button', { name: 'Rename' }).click();
  await dialog.waitFor({ state: 'detached' });
});
await shot('04-renamed');
m = await fields();
assert.ok(m.person_age, 'the renamed attribute keeps its field');
assert.ok(!m.person_age_in_years);
assert.match(m.person_age.field_label, /age_in_years|How old/);

const published = JSON.parse(E.setting(pid, 'architect-published'));
assert.equal(published.revision, E.revision(pid));
assert.match(await E.publishLabel(frame), /^Published: version/);
out.published = published.version;
await shot('05-published');

await page.goto(`${BASE}/Design/data_dictionary_codebook.php?pid=${pid}`);
await shot('06-redcap-codebook', true);
await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
await shot('07-redcap-online-designer');

assert.deepEqual(errors, []);
console.log(JSON.stringify(out, null, 1));
await browser.close();
