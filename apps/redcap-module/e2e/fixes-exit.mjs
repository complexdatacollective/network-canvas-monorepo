// Interview and storage fixes: "Save and return later"
// inside a REDCap survey with Save & Return Later. Starts an interview from
// the public link, answers the first screen, leaves through the settings
// menu, and records REDCap's page and the record's module fields.
//
//   node e2e/fixes-exit.mjs <state-dir> <screenshots-dir> <shot-number>
import fs from 'node:fs';

import { chromium } from 'playwright';

import { record as getRecord } from './lib.mjs';

const [state, shots, num] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const ids = JSON.parse(fs.readFileSync(`${state}/ids.json`, 'utf8'));
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const out = {};
try {
  await page.goto(project.public_survey);
  await page.fill('input[name="consent_name"]', 'Exit');
  await page.check('input[name="consent_agree___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  const frame = await (
    await page.waitForSelector('#nc-frame', { timeout: 30000 })
  ).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
  await frame
    .locator(`[data-field-name="${ids.egoName}"]`)
    .getByRole('textbox')
    .fill('Sam');
  await frame.getByRole('button', { name: 'Next Step' }).click();
  await frame.getByTestId('network-composer').waitFor({ timeout: 20000 });
  await page.waitForFunction(
    () => (window.NC_TIMINGS.progressSaves ?? 0) > 0,
    null,
    { timeout: 15000 },
  );
  await frame.getByRole('button', { name: 'Settings' }).click();
  await frame.getByTestId('exit-button').click();
  const dialog = frame
    .getByRole('alertdialog')
    .or(frame.getByRole('dialog', { name: /save and return|exit/i }))
    .first();
  await dialog.waitFor();
  out.exitDialog = (await dialog.innerText()).replace(/\s+/g, ' ');
  await Promise.all([
    page
      .waitForURL(
        (u) =>
          !u.toString().includes('&__page__') && u.toString() !== page.url(),
        { timeout: 30000 },
      )
      .catch(() => {}),
    dialog.getByRole('button', { name: 'Save and return later' }).click(),
  ]);
  await page.waitForLoadState('load');
  await page.waitForTimeout(1000);
  out.redcapPage = (await page.locator('body').innerText())
    .replace(/\s+/g, ' ')
    .slice(0, 400);
  await page.screenshot({
    path: `${shots}/fixes-${num}-redcap-return-page.png`,
  });
  const rows = await getRecord(project, out.record);
  const base = rows.find((r) => !r.redcap_repeat_instrument) ?? {};
  out.hostFields = Object.fromEntries(
    Object.entries(base).filter(([k, v]) => k.startsWith('nc_') && v !== ''),
  );
} catch (e) {
  out.error = String(e);
  await page
    .screenshot({ path: `${shots}/fixes-99-exit-error.png` })
    .catch(() => {});
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
