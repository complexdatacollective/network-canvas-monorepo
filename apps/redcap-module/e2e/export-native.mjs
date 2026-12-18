// REDCap's own Data Exports for the storage design (headless): the Data
// Exports page, "Selected instruments" reports for a node and an edge
// instrument, the export dialog, and the CSV files REDCap produces (raw and
// labels) for each instrument, saved under <out>/native/.
//
//   node e2e/export-native.mjs <state-dir> <screenshots-dir> <out-dir> <first-shot-number> <node-instrument> <edge-instrument>
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, loadProject, signIn } from './lib.mjs';

const [state, shots, out, first, nodeForm, edgeForm] = process.argv.slice(2);
let n = Number(first);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
const shot = async (what, opts = {}) => {
  const p = `${shots}/export-${String(n++).padStart(2, '0')}-${what}.png`;
  await page.screenshot({ path: p, ...opts });
  console.log('screenshot', p);
};
fs.mkdirSync(`${out}/native`, { recursive: true });
const exportsPage = `${BASE}/DataExport/index.php?pid=${project.pid}`;
const select = async (form) => {
  await page.goto(exportsPage);
  await page.click('text=Make custom selections');
  await page.selectOption('#export_selected_instruments', [form]);
};

await signIn(page);
await page.goto(exportsPage);
await shot('native-data-exports-page');

for (const form of [nodeForm, edgeForm]) {
  await select(form);
  await Promise.all([
    page.waitForURL(/report_id=SELECTED/),
    page.locator("button:has-text('View Report')").nth(1).click(),
  ]);
  await page.waitForSelector(
    '#report_table, table.dataTable, #report_div table',
    { timeout: 60000 },
  );
  await page.waitForTimeout(800);
  await shot(`native-report-${form.replace(/^nc_/, '').replace(/_/g, '-')}`);
}

for (const [form, format] of [
  [nodeForm, 'csvraw'],
  [nodeForm, 'csvlabels'],
  [edgeForm, 'csvraw'],
]) {
  await select(form);
  await page.locator("button:has-text('Export Data')").nth(1).click();
  await page.waitForSelector(`input[name=export_format][value=${format}]`, {
    state: 'visible',
  });
  await page.check(`input[name=export_format][value=${format}]`);
  await page.evaluate(() =>
    document
      .querySelectorAll('input[name=export_options_archive][value="0"]')
      .forEach((e) => {
        e.checked = true;
      }),
  );
  if (form === nodeForm && format === 'csvraw')
    await shot('native-export-dialog');
  await page
    .locator('.ui-dialog-buttonpane button:has-text("Export Data")')
    .filter({ visible: true })
    .click();
  const link = page
    .locator('a[href*="FileRepositoryController:download"]')
    .filter({ visible: true })
    .first();
  await link.waitFor({ timeout: 120000 });
  if (form === nodeForm && format === 'csvraw')
    await shot('native-export-ready');
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const path = `${out}/native/${form}-${format}.csv`;
  await dl.saveAs(path);
  console.log('saved', path, dl.suggestedFilename());
}
await browser.close();
