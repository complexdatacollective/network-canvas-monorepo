// Interview and storage fixes, on the data entry pages of a
// finished record: the module's fields are read-only on the interview form,
// and the summary fields follow a researcher's edits (redcap_save_record):
// add an edge instance, then delete a node instance.
//
//   node e2e/fixes-dataentry.mjs <state-dir> <screenshots-dir> <record> [first-shot-number]

import { chromium } from 'playwright';

import { BASE, loadProject, record as getRecord, signIn } from './lib.mjs';

const [state, shots, rec, first = '07'] = process.argv.slice(2);
const project = loadProject(state);
let n = Number(first);
const shot = (what) =>
  `${shots}/fixes-${String(n++).padStart(2, '0')}-${what}.png`;
const form = (page, instrument, instance = 1, id = rec) =>
  `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${id}&page=${instrument}&event_id=${project.event_id}&instance=${instance}`;
const summary = async () => {
  const rows = await getRecord(project, rec);
  const base = rows.find((r) => !r.redcap_repeat_instrument) ?? {};
  return Object.fromEntries(
    Object.entries(base).filter(([k]) => /^nc_(count|density)_/.test(k)),
  );
};

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const out = {};
try {
  await signIn(page);

  // 1. The module's fields on the interview form.
  // A record entered on the data entry form (not a survey response, which
  // REDCap shows read-only until "Edit response"): HOST_RECORD.
  await page.goto(form(page, 'interview', 1, process.env.HOST_RECORD ?? rec));
  await page.waitForSelector('#nc-launch-btn');
  out.hostFields = await page.evaluate(() =>
    [...document.querySelectorAll('tr[sq_id^="nc_"]')].map((tr) => {
      const name = tr.getAttribute('sq_id');
      const inputs = [
        ...tr.querySelectorAll(
          'input, select, textarea, button, a.fileuploadlink',
        ),
      ].filter((e) => e.type !== 'hidden');
      return {
        name,
        controls: inputs.length,
        editable: inputs.filter(
          (e) =>
            !e.disabled &&
            !e.readOnly &&
            !e.classList.contains('disabled') &&
            e.getAttribute('aria-disabled') !== 'true' &&
            getComputedStyle(e).pointerEvents !== 'none',
        ).length,
      };
    }),
  );
  await page.locator('tr[sq_id="nc_status"]').scrollIntoViewIfNeeded();
  await page.screenshot({
    path: shot('host-fields-read-only'),
    fullPage: false,
  });

  // 2. The summary as the interview finished.
  if (process.env.HOST_ONLY) throw new Error('host fields only');
  out.before = await summary();
  await page.goto(form(page, 'nc_ego'));
  await page.locator('tr[sq_id^="nc_count_"]').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: shot('summary-as-finished') });

  // 3. A new edge instance: Ana (#1) knows Cy (#3).
  await page.goto(form(page, 'nc_edge_knows', 3));
  await page.fill('input[name="knows_from"]', '1');
  await page.selectOption('select[name="knows_from_type"]', 'nc_node_person');
  await page.fill('input[name="knows_to"]', '3');
  await page.selectOption('select[name="knows_to_type"]', 'nc_node_person');
  await Promise.all([
    page.waitForLoadState('load'),
    page.click('button[name="submit-btn-saverecord"]'),
  ]);
  await page.waitForLoadState('load');
  out.afterAddEdge = await summary();

  // 4. Delete Ben (#2) with "Delete data for THIS FORM only".
  await page.goto(form(page, 'nc_node_person', 2));
  await page.click('button[name="submit-btn-deleteform"]');
  const confirm = page
    .locator('.ui-dialog-buttonpane button', { hasText: /delete/i })
    .last();
  await confirm.waitFor();
  await Promise.all([page.waitForLoadState('load'), confirm.click()]);
  await page.waitForTimeout(1500);
  out.afterDeleteNode = await summary();
  await page.goto(form(page, 'nc_ego'));
  await page.locator('tr[sq_id^="nc_count_"]').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: shot('summary-after-edits') });
} catch (e) {
  out.error = String(e);
  await page
    .screenshot({ path: `${shots}/fixes-99-dataentry-error.png` })
    .catch(() => {});
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
