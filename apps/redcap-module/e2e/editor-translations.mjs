// The protocol editor's translations, development: on a new project, add an
// ego form stage with a question, add French, translate the question in the
// translation table (checking that an unsaved translation stops a stage move,
// an import and a language change), reload the editor and check that the translation is
// still there, then open an interview in a French browser and check that it
// shows the French question.
//   python3 -I scripts/setup_architect.py <state> --title "Translations demo"
//   node e2e/editor-translations.mjs <state> <screenshots>
// Environment:
//   NC_HOST  the module's host instrument (default network_canvas)
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import { editorUrl, field, section, setStageName } from './editor-lib.mjs';
import { api, BASE, loadProject, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const host = process.env.NC_HOST ?? 'network_canvas';
const FRENCH = 'Quel âge avez-vous ?';
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1600, height: 1000 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) =>
  page.screenshot({ path: `${shots}/translations-${n}.png`, fullPage: true });

async function openEditor() {
  await page.goto(editorUrl(project.pid));
  const frame = await (
    await page.waitForSelector('#nc-arch-frame')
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

const translations = async (frame) => {
  await frame.locator('[data-section="translations"]').click();
  await frame
    .getByRole('heading', { name: 'Protocol languages' })
    .waitFor({ timeout: 30000 });
};

/** The table cell of the text named `name` in `language`'s column. */
const cell = (frame, name, language) =>
  frame
    .getByRole('row')
    .filter({ has: frame.getByRole('rowheader', { name }) })
    .locator(`td[lang="${language}"]`);

await signIn(page);
let frame = await openEditor();

await frame.locator('[data-nc="add-stage"]').click();
await frame.locator('[data-stage-type="EgoForm"]').click();
await frame
  .getByRole('textbox', { name: 'Stage name' })
  .waitFor({ timeout: 30000 });
await setStageName(frame, 'About you');
await field(frame, 'introductionPanel.title')
  .getByRole('textbox')
  .fill('About you');
await section(frame, 'Form configuration')
  .getByRole('button', { name: 'Create new form field', exact: true })
  .click();
const dialog = frame.getByRole('dialog', { name: 'Create form field' });
await dialog.getByRole('combobox', { name: /^Attribute/ }).click();
await frame.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
await frame.locator(':focus').fill('age');
await frame.getByRole('option', { name: /Create “age”/ }).click();
await dialog
  .getByRole('combobox', { name: /^Input control/ })
  .selectOption({ label: 'Number Input' });
await dialog.locator('[contenteditable="true"]').first().click();
await page.keyboard.type('How old are you?');
await dialog.getByRole('button', { name: 'Add', exact: true }).click();
await dialog.waitFor({ state: 'detached' });
await frame.getByRole('button', { name: 'Save stage' }).click();
await frame
  .getByRole('navigation', { name: 'Protocol sections' })
  .getByRole('button', { name: /^About you/ })
  .waitFor();

await frame.locator('[data-nc="add-stage"]').click();
await frame.locator('[data-stage-type="Information"]').click();
await setStageName(frame, 'Welcome');
await frame.locator('[contenteditable="true"]').first().click();
await page.keyboard.type('Welcome.');
await frame.getByRole('button', { name: 'Save stage' }).click();
await frame
  .getByRole('navigation', { name: 'Protocol sections' })
  .getByRole('button', { name: /^Welcome/ })
  .waitFor();

await translations(frame);
await shot('01-languages');

await frame.locator('[data-nc="add-languages"]').click();
const add = frame.getByRole('dialog', { name: 'Add languages' });
await add.getByRole('combobox', { name: /^Languages/ }).click();
await frame.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
await frame.locator(':focus').fill('French');
await frame.getByRole('option', { name: /^French \(fr\)/ }).click();
await page.keyboard.press('Escape');
await shot('02-add-dialog');
await add.getByRole('button', { name: 'Add languages' }).click();
await add.waitFor({ state: 'detached' });
await frame.locator('li[data-language="fr"]').waitFor({ timeout: 30000 });
await shot('03-french-added');

const question = cell(frame, /How old are you|Question|Prompt/, 'fr').first();
await question.waitFor();
assert.match(
  await question.innerText(),
  /Missing\. Shown in English/,
  'an untranslated cell says what participants see instead',
);
await question.locator('button').click();
const editor = question.locator('[contenteditable="true"]').first();
await editor.waitFor();
await page.keyboard.type(FRENCH);
await shot('04-typing');
await frame.getByRole('heading', { name: 'Translations', level: 3 }).click();
await frame.getByText('1 unsaved change').waitFor();
await question.filter({ hasText: FRENCH }).waitFor();

// Leaving the section with an unsaved change asks first.
await frame
  .getByRole('navigation', { name: 'Protocol sections' })
  .getByRole('button', { name: /^Settings/ })
  .click();
const ask = frame.getByRole('dialog', { name: 'Discard unsaved changes?' });
await ask.waitFor();
await shot('05-leave-section-asks');
await ask.getByRole('button', { name: 'Keep editing' }).click();
await ask.waitFor({ state: 'detached' });
await question.filter({ hasText: FRENCH }).waitFor();

const unloadAsked = new Promise((resolve) => {
  page.once('dialog', (prompt) => {
    resolve(prompt.type());
    void prompt.dismiss();
  });
});
await frame.locator('body').click({ position: { x: 1, y: 1 } });
void page.evaluate(() => window.location.reload()).catch(() => undefined);
assert.equal(
  await Promise.race([
    unloadAsked,
    new Promise((resolve) => setTimeout(() => resolve('no prompt'), 10000)),
  ]),
  'beforeunload',
  'leaving the page with unsaved translations asks first',
);
await question.filter({ hasText: FRENCH }).waitFor();

// An unsaved translation stops a stage move and an import.
const outline = frame.getByRole('navigation', { name: 'Protocol sections' });
const order = async () =>
  (await outline.locator('ol > li').allInnerTexts()).map((t) => t.trim());
const orderBefore = await order();
await outline.getByRole('button', { name: 'Move Welcome up' }).click();
await frame
  .getByText(
    'Save or discard the changes in this section before moving a stage.',
  )
  .first()
  .waitFor();
assert.deepEqual(
  await order(),
  orderBefore,
  'a stage does not move while a translation is unsaved',
);
await frame.locator('[data-nc-action="file-menu"]').click();
let chose = false;
page.once('filechooser', () => {
  chose = true;
});
await frame.locator('[data-nc-action="import-netcanvas"]').click();
const importAsk = frame.getByRole('dialog', {
  name: 'Save or discard your changes first',
});
await importAsk.waitFor();
assert.equal(
  chose,
  false,
  'no file is asked for while a translation is unsaved',
);
await importAsk.getByRole('button', { name: 'OK' }).click();
await importAsk.waitFor({ state: 'detached' });
await question.filter({ hasText: FRENCH }).waitFor();
await frame.getByRole('button', { name: 'Remove French' }).click();
await frame
  .getByText(
    'Save or discard the changes in the translation table before changing the protocol’s languages.',
  )
  .first()
  .waitFor();
assert.equal(
  await frame.getByRole('dialog', { name: 'Remove French?' }).count(),
  0,
  'no language is removed while a translation is unsaved',
);
await frame.locator('li[data-language="fr"]').waitFor();
await question.filter({ hasText: FRENCH }).waitFor();

await frame.locator('[data-nc="save-translations"]').click();
await frame
  .locator('[data-nc="saved"]')
  .filter({ hasText: 'Saved to REDCap' })
  .waitFor({ timeout: 30000 });
await frame.getByText('1 unsaved change').waitFor({ state: 'detached' });
await question.filter({ hasText: FRENCH }).waitFor({ timeout: 30000 });
await shot('06-translated');

frame = await openEditor();
await translations(frame);
const reloaded = cell(frame, /How old are you|Question|Prompt/, 'fr').first();
await reloaded.filter({ hasText: FRENCH }).waitFor({ timeout: 30000 });
assert.doesNotMatch(await reloaded.innerText(), /Missing/);
await shot('07-reloaded');

const record = `tr-${Date.now()}`;
await api(project, {
  content: 'record',
  data: JSON.stringify([{ record_id: record }]),
});
const french = await (
  await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'fr-FR',
  })
).newPage();
await signIn(french);
await french.goto(
  `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${record}&page=${host}&event_id=${project.event_id}`,
);
await french.waitForSelector('#nc-launch-btn', { timeout: 60000 });
await french.click('#nc-launch-btn');
const interview = await (
  await french.waitForSelector('#nc-frame')
).contentFrame();
await interview.getByText(FRENCH).first().waitFor({ timeout: 60000 });
await french.screenshot({ path: `${shots}/translations-08-interview-fr.png` });

assert.deepEqual(errors, []);
console.log(JSON.stringify({ pid: project.pid, record, translated: FRENCH }));
await browser.close();
