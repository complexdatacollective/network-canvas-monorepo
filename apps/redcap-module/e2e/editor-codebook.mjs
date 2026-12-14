// The protocol editor's codebook page, development: create a node type and an
// attribute of it, check that the page shows the type's REDCap instrument and
// the attribute's field as REDCap's data dictionary has them, rename both and
// check that the names stay, then delete the attribute and the type.
//   python3 -I scripts/setup_architect.py <state> --title "Codebook demo"
//   node e2e/editor-codebook.mjs <state> <screenshots>
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import { editorUrl } from './editor-lib.mjs';
import { api, loadProject, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 1000 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) =>
  page.screenshot({ path: `${shots}/codebook-${n}.png`, fullPage: true });

const dictionary = async () => {
  const rows = await api(project, { content: 'metadata' });
  assert.ok(Array.isArray(rows), JSON.stringify(rows));
  return rows;
};

/** Waits until REDCap's dictionary passes `check`. */
async function dictionaryWhere(check, what) {
  for (let i = 0; i < 40; i++) {
    const rows = await dictionary();
    if (check(rows)) return rows;
    await page.waitForTimeout(500);
  }
  throw new Error(`REDCap's dictionary never ${what}`);
}

await signIn(page);
await page.goto(editorUrl(project.pid));
const frame = await (
  await page.waitForSelector('#nc-arch-frame')
).contentFrame();
await frame
  .getByRole('heading', { name: 'Network Canvas protocol editor' })
  .waitFor({ timeout: 60000 });
const saved = frame.locator('[data-nc="saved"]');
await saved.filter({ hasText: 'Saved to REDCap' }).waitFor();
const waitSaved = () =>
  saved.filter({ hasText: 'Saved to REDCap' }).waitFor({ timeout: 30000 });

const outline = frame.getByRole('navigation', { name: 'Protocol sections' });
await outline.getByRole('button', { name: 'Codebook', exact: true }).click();
await frame.getByRole('heading', { name: 'Codebook', level: 2 }).waitFor();
await shot('01-empty');

await frame.getByRole('button', { name: 'Create node type' }).click();
let dialog = frame.getByRole('dialog');
await dialog.waitFor();
await dialog.getByRole('textbox').first().fill('Person');
await shot('02-type-dialog');
await dialog
  .getByRole('button', { name: /^(Create|Save)/ })
  .last()
  .click();
await dialog.waitFor({ state: 'detached' });
const person = frame.getByRole('region', { name: 'Person' });
await person.waitFor();
await waitSaved();
await person.getByText('nc_node_person').waitFor();

await person.getByRole('button', { name: 'Add attribute to Person' }).click();
dialog = frame.getByRole('dialog');
await dialog.waitFor();
await dialog.getByRole('textbox', { name: /Attribute name/ }).fill('age');
await dialog
  .getByRole('combobox', { name: /Attribute type/ })
  .selectOption({ label: 'Number' });
await shot('03-attribute-dialog');
await dialog.getByRole('button', { name: 'Create attribute' }).last().click();
await dialog.waitFor({ state: 'detached' });
const ageRow = person.locator('[data-attribute="age"]');
await ageRow.waitFor();
await waitSaved();
await ageRow.getByText('person_age').waitFor();
await ageRow.getByText('Not in use').waitFor();
await shot('04-created');

let rows = await dictionaryWhere(
  (all) => all.some((row) => row.field_name === 'person_age'),
  'got person_age',
);
assert.equal(
  rows.find((row) => row.field_name === 'person_age')?.form_name,
  'nc_node_person',
);

await ageRow.getByRole('button', { name: 'Rename age' }).click();
dialog = frame.getByRole('dialog', { name: 'Rename attribute' });
await dialog.getByRole('textbox', { name: 'Name' }).fill('years');
await dialog.getByRole('button', { name: 'Rename' }).click();
await dialog.waitFor({ state: 'detached' });
const yearsRow = person.locator('[data-attribute="years"]');
await yearsRow.waitFor();
await waitSaved();
await yearsRow.getByText('person_age').waitFor();

await person.getByRole('button', { name: 'Edit type Person' }).click();
dialog = frame.getByRole('dialog');
await dialog.waitFor();
await dialog.getByRole('textbox').first().fill('Friend');
await dialog
  .getByRole('button', { name: /^(Create|Save)/ })
  .last()
  .click();
await dialog.waitFor({ state: 'detached' });
const friend = frame.getByRole('region', { name: 'Friend' });
await friend.waitFor();
await waitSaved();
await friend.getByText('nc_node_person').waitFor();
await friend
  .locator('[data-attribute="years"]')
  .getByText('person_age')
  .waitFor();
await shot('05-renamed');

await frame.getByRole('button', { name: 'Create node type' }).click();
dialog = frame.getByRole('dialog');
await dialog.getByRole('textbox').first().fill('Place');
await dialog.getByRole('button', { name: 'Add custom shape' }).click();
const shapeDialog = frame.getByRole('dialog', { name: 'Add a custom shape' });
await shapeDialog
  .locator('input[type=file]')
  .first()
  .setInputFiles({
    name: 'star.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><polygon points="50,5 61,38 95,38 67,59 78,92 50,72 22,92 33,59 5,38 39,38"/></svg>',
    ),
  });
await shapeDialog.getByRole('textbox', { name: /Shape name/ }).fill('Star');
await shapeDialog.getByRole('button', { name: 'Add shape' }).click();
await shapeDialog.waitFor({ state: 'detached' });
await dialog
  .getByRole('button', { name: /^(Create|Save)/ })
  .last()
  .click();
await dialog.waitFor({ state: 'detached' });
const place = frame.getByRole('region', { name: 'Place' });
await place.waitFor();
await waitSaved();
await place.locator('polygon').first().waitFor({ timeout: 15000 });
await place.scrollIntoViewIfNeeded();
await shot('05b-custom-shape');

rows = await dictionaryWhere(
  (all) =>
    all.some(
      (row) => row.field_name === 'person_age' && /years/.test(row.field_label),
    ),
  'relabelled person_age',
);
assert.ok(rows.every((row) => row.field_name !== 'friend_years'));

await frame.getByRole('searchbox').fill('person_age');
await friend.locator('[data-attribute="years"]').waitFor();
await frame.getByRole('searchbox').fill('nothing matches this');
await friend.waitFor({ state: 'detached' });
await frame.getByRole('searchbox').fill('');

await friend
  .locator('[data-attribute="years"]')
  .getByRole('button', { name: 'Delete years' })
  .click();
dialog = frame.getByRole('alertdialog').or(frame.getByRole('dialog'));
await shot('06-delete-attribute');
await dialog.getByRole('button', { name: 'Delete attribute' }).click();
await friend.locator('[data-attribute="years"]').waitFor({ state: 'detached' });
await waitSaved();
await dictionaryWhere(
  (all) => all.every((row) => row.field_name !== 'person_age'),
  'lost person_age',
);

await friend.getByRole('button', { name: 'Delete type Friend' }).click();
dialog = frame.getByRole('alertdialog').or(frame.getByRole('dialog'));
await dialog.getByRole('button', { name: 'Delete type' }).click();
await friend.waitFor({ state: 'detached' });
await waitSaved();
await dictionaryWhere(
  (all) => all.every((row) => row.form_name !== 'nc_node_person'),
  'lost nc_node_person',
);
await shot('07-deleted');

assert.deepEqual(errors, []);
console.log(JSON.stringify({ pid: project.pid, ok: true }));
await browser.close();
