// The protocol editor's REDCap bar: the status chip and its details, saving,
// publishing, the protocol file menu, Draft Mode in production, and the
// notice when another window has saved.
//   python3 -I scripts/setup_architect.py <state> --title "Editor status"
//   node e2e/editor-status.mjs <state> <screenshots>
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import { editorUrl, field, section, setStageName } from './editor-lib.mjs';
import { BASE, loadProject, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (target, n) =>
  target.screenshot({ path: `${shots}/status-${n}.png` });
const out = { pid, steps: [] };

async function openEditor(p) {
  await p.goto(editorUrl(pid));
  const frame = await (
    await p.waitForSelector('#nc-arch-frame')
  ).contentFrame();
  await frame
    .getByRole('heading', { name: 'Network Canvas protocol editor' })
    .waitFor({ timeout: 60000 });
  await frame
    .locator('[data-nc="saved"]')
    .filter({ hasText: 'Saved to REDCap' })
    .waitFor();
  return frame;
}

const chip = (frame) =>
  frame.locator('[data-nc="redcap-status"]').getAttribute('data-state-label');

async function details(frame) {
  const d = frame.locator('[data-nc="redcap-details"]');
  if (!(await d.count()))
    await frame.locator('[data-nc="redcap-status"]').click();
  await d.waitFor();
  await d.getByText('Comparing…').waitFor({ state: 'detached' });
  await frame.waitForTimeout(400);
  return d;
}

async function closeDetails(frame) {
  await frame.locator('body').press('Escape');
  await frame
    .locator('[data-nc="redcap-details"]')
    .waitFor({ state: 'detached' });
}

async function addQuestion(frame, p, { attribute, control, question }) {
  await section(frame, 'Form configuration')
    .getByRole('button', { name: 'Create new form field', exact: true })
    .click();
  const dialog = frame.getByRole('dialog', { name: 'Create form field' });
  await dialog.getByRole('combobox', { name: /^Attribute/ }).click();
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
  await p.keyboard.type(question);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
}

async function saveStage(frame) {
  await frame.getByRole('button', { name: 'Save stage' }).click();
  await frame
    .locator('[data-nc="saved"]')
    .filter({ hasText: 'Saved to REDCap at' })
    .waitFor();
  await frame.waitForTimeout(500);
}

await signIn(page);

let frame = await openEditor(page);
out.steps.push({ step: 'opened', chip: await chip(frame) });
assert.equal(await chip(frame), 'Development');
await shot(page, '01-dev-opened');

await frame.locator('[data-nc="add-stage"]').click();
await frame.locator('[data-stage-type="EgoForm"]').click();
await frame.getByRole('textbox', { name: 'Stage name' }).waitFor();
await setStageName(frame, 'About you');
await field(frame, 'introductionPanel.title')
  .getByRole('textbox')
  .fill('About you');
await addQuestion(frame, page, {
  attribute: 'age',
  control: 'Number Input',
  question: 'How old are you?',
});
await saveStage(frame);
let publishButton = frame.locator('[data-nc-action="publish"]');
let label = (await publishButton.innerText()).trim();
out.steps.push({ step: 'dev saved', publish: label });
if (!label.startsWith('Published: version')) {
  if (await publishButton.isEnabled()) {
    await publishButton.click();
    await publishButton.filter({ hasText: /^Published: version/ }).waitFor();
  }
}
label = (await publishButton.innerText()).trim();
out.steps.push({ step: 'dev published', publish: label });
await shot(page, '02-dev-saved');

let d = await details(frame);
const devText = await d.innerText();
assert.match(devText, /The project is in development/);
assert.match(devText, /Last change to REDCap's fields/);
assert.match(devText, /REDCap's live fields match the protocol/);
assert.match(devText, /Interviews use version/);
for (const name of [
  'Online Designer',
  'Codebook',
  'User Rights',
  'Project Setup',
  'Project home',
])
  assert.ok(await d.getByRole('link', { name }).count(), name);
await shot(page, '03-dev-details');
await closeDetails(frame);

await frame.locator('[data-nc-action="file-menu"]').click();
const menu = frame.getByRole('menu');
await menu.waitFor();
const items = await menu.getByRole('menuitem').allInnerTexts();
out.steps.push({ step: 'file menu', items });
await shot(page, '04-dev-file-menu');
const download = page.waitForEvent('download');
await menu
  .getByRole('menuitem', { name: 'Download the data dictionary (CSV)' })
  .click();
const csv = await download;
out.steps.push({ step: 'dictionary', file: csv.suggestedFilename() });
assert.match(csv.suggestedFilename(), /_DataDictionary_.*\.csv$/);

// Production, through Project Setup's own button.
await page.goto(`${BASE}/ProjectSetup/index.php?pid=${pid}`);
await page.getByRole('button', { name: 'Move project to production' }).click();
await page.locator('#status_dialog').waitFor({ state: 'visible' });
await page.check('#keep_data').catch(() => undefined);
await Promise.all([
  page.waitForURL(/msg=movetoprod/, { timeout: 60000 }),
  page.getByRole('button', { name: /YES, Move to Production Status/ }).click(),
]);

frame = await openEditor(page);
publishButton = frame.locator('[data-nc-action="publish"]');
assert.equal(await chip(frame), 'Production');
await shot(page, '05-prod-opened');
await frame
  .getByRole('navigation', { name: 'Protocol sections' })
  .getByRole('button', { name: /^About you/ })
  .click();
await addQuestion(frame, page, {
  attribute: 'nickname',
  control: 'Text Input',
  question: 'What should we call you?',
});
await saveStage(frame);
await frame.locator('[data-nc-action="enter-draft-bar"]').waitFor();
assert.match(
  (await frame
    .locator('[data-nc="redcap-status"]')
    .getAttribute('aria-label')) ?? '',
  /needs attention/,
);
await shot(page, '06-prod-held');
d = await details(frame);
const heldText = await d.innerText();
assert.match(heldText, /Draft Mode is off/);
assert.match(heldText, /Waiting for Draft Mode/);
assert.match(heldText, /When the draft is submitted/);
out.steps.push({
  step: 'prod held',
  approval: await d.locator('[data-nc="approval"]').innerText(),
});
await shot(page, '07-prod-held-details');

await d.locator('[data-nc-action="enter-draft"]').click();
await frame
  .locator('[data-nc="redcap-status"][data-state-label="Draft Mode"]')
  .waitFor({ timeout: 60000 });
await d.getByText(/the changes were written into the draft/).waitFor();
await d.getByText('Comparing…').waitFor({ state: 'detached' });
await frame.waitForTimeout(400);
const draftText = await d.innerText();
assert.match(draftText, /Draft Mode is on/);
assert.match(
  draftText,
  /the changes were written into the draft in \d+ ms: 1 field added \(ego_nickname\)/,
);
assert.match(draftText, /The draft matches the protocol/);
assert.ok(
  await d
    .getByRole('link', { name: "REDCap's summary of the drafted changes" })
    .count(),
);
await shot(page, '08-prod-drafted-details');
await closeDetails(frame);
out.steps.push({
  step: 'drafted',
  publish: (await publishButton.innerText()).trim(),
});
assert.equal(await frame.locator('[data-nc="publish-blocked"]').count(), 0);
await shot(page, '09-prod-drafted');

// Another window saves: this one says so and offers to reload.
const other = await context.newPage();
const otherFrame = await openEditor(other);
await otherFrame
  .getByRole('navigation', { name: 'Protocol sections' })
  .getByRole('button', { name: /^About you/ })
  .click();
await setStageName(otherFrame, 'About yourself');
await saveStage(otherFrame);
await other.close();
await frame.locator('[data-nc="conflict"]').waitFor({ timeout: 30000 });
assert.equal(
  await frame.locator('[data-nc="saved"]').getAttribute('data-label'),
  'Out of date',
);
assert.ok(await publishButton.isDisabled());
await shot(page, '10-conflict');

assert.deepEqual(errors, []);
console.log(JSON.stringify(out, null, 1));
await browser.close();
