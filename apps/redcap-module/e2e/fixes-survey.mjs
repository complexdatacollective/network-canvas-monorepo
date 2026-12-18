// Interview and storage fixes, self-administered:
// public link -> consent -> the fixes protocol (scripts/fixes-protocol.ts):
// the exit wording with Save & Return Later, the ego form (free text, date of
// birth, birth year), a NetworkComposer stage whose node form records `met`
// as a month and `met_year` as a full date (other resolutions than the
// codebook's), three people and two edges, finish.
//
//   node e2e/fixes-survey.mjs <state-dir> <screenshots-dir> [prefix]
import fs from 'node:fs';

import { chromium } from 'playwright';

const [state, shots, prefix = 'fixes'] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const ids = JSON.parse(fs.readFileSync(`${state}/ids.json`, 'utf8'));
const shot = (n, what) => `${shots}/${prefix}-${n}-${what}.png`;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ajax = [];
page.on('response', async (r) => {
  if (!r.url().includes('ajax') && !r.url().includes('module')) return;
  const req = r.request().postData() ?? '';
  if (!/action=finish|name="action"\r\n\r\nfinish/.test(req)) return;
  ajax.push((await r.text().catch(() => '')).slice(0, 1500));
});
const out = {};
const log = (s) => console.log(' -', s);
try {
  await page.goto(project.public_survey);
  await page.fill('input[name="consent_name"]', 'Fixes');
  await page.check('input[name="consent_agree___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  const frame = await (
    await page.waitForSelector('#nc-frame', { timeout: 30000 })
  ).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
  log(`record ${out.record}`);

  // Exit wording inside REDCap (Save & Return Later is on).
  await frame.getByRole('button', { name: 'Settings' }).click();
  const exitItem = frame.getByTestId('exit-button');
  await exitItem.waitFor();
  out.exitLabel = (await exitItem.innerText()).trim();
  await page.screenshot({ path: shot('01', 'exit-menu') });
  await exitItem.click();
  const exitDialog = frame
    .getByRole('alertdialog')
    .or(frame.getByRole('dialog', { name: /save and return|exit/i }))
    .first();
  await exitDialog.waitFor();
  await page.waitForTimeout(600);
  out.exitDialog = (await exitDialog.innerText()).replace(/\s+/g, ' ');
  await page.screenshot({ path: shot('02', 'exit-dialog') });
  await exitDialog.getByRole('button', { name: 'Cancel' }).click();
  await exitDialog.waitFor({ state: 'hidden' });

  // Ego form.
  const field = (id) => frame.locator(`[data-field-name="${id}"]`);
  await field(ids.egoName).getByRole('textbox').fill('Robin');
  await field(ids.dob).locator('input[type="date"]').fill('1990-04-17');
  await field(ids.birthYear).locator('select').selectOption('1990');
  await page.screenshot({ path: shot('03', 'ego-form') });
  await frame.getByRole('button', { name: 'Next Step' }).click();

  // NetworkComposer.
  await frame.getByTestId('network-composer').waitFor({ timeout: 20000 });
  const add = async (name) => {
    const input = frame.getByTestId('add-node-input').getByRole('textbox');
    if (!(await input.isVisible())) {
      await frame
        .getByRole('button', { name: 'Add node', exact: true })
        .click();
      await input.waitFor();
    }
    await input.fill(name);
    await input.press('Enter');
    await frame.getByRole('button', { name, exact: true }).waitFor();
  };
  for (const n of ['Ana', 'Ben', 'Cy']) await add(n);
  await frame.getByRole('button', { name: 'Select', exact: true }).click();
  await frame.getByRole('button', { name: 'Ana', exact: true }).click();
  const inspector = frame.getByTestId('inspector-panel');
  await inspector.waitFor();
  // `met`: a month picker here (the codebook's own control records a full date).
  const metField = inspector.locator(`[data-field-name="${ids.met}"]`);
  await metField.locator('select').nth(0).selectOption('2015');
  await metField.locator('select').nth(1).selectOption({ label: 'March' });
  // `met_year`: a full date here (the codebook's own control records a year).
  await inspector
    .locator(`[data-field-name="${ids.metYear}"]`)
    .locator('input[type="date"]')
    .fill('2015-03-09');
  await page.waitForTimeout(800);
  await page.screenshot({ path: shot('04', 'composer-node-form') });
  await page.keyboard.press('Escape');
  await inspector.waitFor({ state: 'hidden' });
  // Edges: Ana–Ben, Ben–Cy.
  await frame.getByRole('button', { name: 'Draw edge', exact: true }).click();
  const item = frame.getByRole('menuitemradio', { name: 'Knows' });
  await item.waitFor();
  await item.click();
  for (const [a, b] of [
    ['Ana', 'Ben'],
    ['Ben', 'Cy'],
  ]) {
    await frame.getByRole('button', { name: a, exact: true }).click();
    await frame.getByRole('button', { name: b, exact: true }).click();
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: shot('05', 'composer-network') });
  await frame.getByRole('button', { name: 'Next Step' }).click();

  // Finish.
  const finish = frame.getByRole('button', { name: 'Finish' }).first();
  await finish.waitFor({ timeout: 20000 });
  await finish.click();
  const dialog = frame.getByRole('dialog');
  await dialog.waitFor();
  const url = page.url();
  await dialog.getByRole('button', { name: 'Finish', exact: true }).click();
  await page
    .waitForURL((u) => u.toString() !== url, { timeout: 30000 })
    .catch(() => {});
  await page.waitForLoadState('load');
  out.finishResult = await page
    .evaluate(() => window.NC_FINISH_RESULT ?? null)
    .catch(() => null);
  await page.screenshot({ path: shot('06', 'after-finish') });
  out.afterFinish = (await page.locator('body').innerText())
    .replace(/\s+/g, ' ')
    .slice(0, 200);
} catch (e) {
  out.error = String(e);
  await page.screenshot({ path: shot('99', 'error') }).catch(() => {});
}
out.errors = errors;
out.finishResponses = ajax;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/fixes-survey.json`, JSON.stringify(out, null, 1));
await browser.close();
