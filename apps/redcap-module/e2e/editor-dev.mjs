// The protocol editor inside REDCap, development: open it on a new project,
// add an ego form stage with a question, save it, and check that REDCap's
// data dictionary gets the question's field, which keeps its name when the
// stage is changed and saved again.
//   python3 -I scripts/setup_architect.py <state> --title "Editor demo"
//   node e2e/editor-dev.mjs <state> <screenshots>
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import { editorUrl, field, section, setStageName } from './editor-lib.mjs';
import { api, loadProject, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) => page.screenshot({ path: `${shots}/editor-${n}.png` });

const egoFields = async () => {
  const rows = await api(project, { content: 'metadata' });
  assert.ok(Array.isArray(rows), JSON.stringify(rows));
  return rows
    .filter((row) => row.form_name === 'nc_ego')
    .map((row) => row.field_name);
};

/** Adds a question that collects a new ego attribute, as a researcher does. */
async function addQuestion(frame, { attribute, control, question }) {
  await section(frame, 'Form configuration')
    .getByRole('button', { name: 'Create new form field', exact: true })
    .click();
  const dialog = frame.getByRole('dialog', { name: 'Create form field' });
  await dialog.getByRole('combobox', { name: /^Attribute/ }).click();
  // The picker's search box takes focus once its popup has opened.
  await frame.waitForFunction(
    () => document.activeElement?.tagName === 'INPUT',
  );
  await frame.locator(':focus').fill(attribute);
  await frame
    .getByRole('option', { name: new RegExp(`Create “${attribute}”`) })
    .click();
  await dialog
    .getByRole('combobox', { name: /^Input control/ })
    .selectOption({ label: control });
  const text = dialog.locator('[contenteditable="true"]').first();
  await text.click();
  await page.keyboard.type(question);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}

await signIn(page);
await page.goto(editorUrl(project.pid));
const frameElement = await page.waitForSelector('#nc-arch-frame');
assert.equal(
  await frameElement.getAttribute('title'),
  'Network Canvas protocol editor',
);
const frame = await frameElement.contentFrame();
await frame
  .getByRole('heading', { name: 'Network Canvas protocol editor' })
  .waitFor({ timeout: 60000 });
const saved = frame.locator('[data-nc="saved"]');
await saved.filter({ hasText: 'Saved to REDCap' }).waitFor();
await shot('01-opened');
const before = await egoFields();

await frame.locator('[data-nc="add-stage"]').click();
await frame.locator('[data-stage-type="EgoForm"]').click();
await frame
  .getByRole('textbox', { name: 'Stage name' })
  .waitFor({ timeout: 30000 });
await setStageName(frame, 'About you');
await field(frame, 'introductionPanel.title')
  .getByRole('textbox')
  .fill('About you');
await addQuestion(frame, {
  attribute: 'age',
  control: 'Number Input',
  question: 'How old are you?',
});
await shot('02-ego-form');
await frame.getByRole('button', { name: 'Save stage' }).click();

const outline = frame.getByRole('navigation', { name: 'Protocol sections' });
await outline.getByRole('button', { name: /^About you/ }).waitFor();
await saved.filter({ hasText: 'Saved to REDCap' }).waitFor();
const stages = await outline.locator('ol > li').allInnerTexts();
assert.match(stages[0] ?? '', /About you/);
assert.match(stages[1] ?? '', /Finish/);

let added = [];
for (let i = 0; i < 30 && added.length === 0; i++) {
  added = (await egoFields()).filter((name) => !before.includes(name));
  if (added.length === 0) await page.waitForTimeout(500);
}
assert.ok(added.length > 0, 'saving the stage added no field to nc_ego');
await shot('03-saved');

await setStageName(frame, 'About yourself');
await frame.getByRole('button', { name: 'Save stage' }).click();
await outline.getByRole('button', { name: /^About yourself/ }).waitFor();
await saved.filter({ hasText: 'Saved to REDCap' }).waitFor();
const after = await egoFields();
for (const name of added) assert.ok(after.includes(name), name);
await shot('04-renamed');

assert.deepEqual(errors, []);
console.log(JSON.stringify({ pid: project.pid, added, after }));
await browser.close();
