// SILOS, co-produced: a signed-in researcher creates a record, opens the
// interview instrument's data entry form and runs the interview from the
// "Start" button; the interview's "Return to the REDCap record" reloads the form.
//   node e2e/coproduced-silos.mjs <state-dir> <screenshots-dir> [eligible|ineligible]
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSilos } from './drive-silos.mjs';
import { api, BASE, loadProject, signIn } from './lib.mjs';

const [state, shots, route = 'eligible'] = process.argv.slice(2);
const project = loadProject(state);
const out = { route };
const record = String(
  await api(project, { content: 'generateNextRecordName' }),
);
out.record = record;
out.createRecord = await api(project, {
  content: 'record',
  data: JSON.stringify([
    {
      record_id: record,
      consent_name: 'Sam',
      consent_agree: '1',
      consent_complete: '2',
    },
  ]),
});
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1280, height: 800 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
await signIn(page);
const formUrl = `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${record}&page=interview&event_id=${project.event_id}`;
await page.goto(formUrl);
await page.waitForSelector('#nc-launch-btn');
out.button = (await page.textContent('#nc-launch-btn')).trim();
await page.screenshot({ path: `${shots}/silos-coproduced-0-form.png` });
await page.click('#nc-launch-btn');
const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
const t = Date.now();
out.drive = await driveSilos(frame, page, {
  route,
  people: ['Jordan', 'Riley'],
  log: (s) => console.log(' -', s),
  verbose: true,
});
out.interviewMs = Date.now() - t;
const ret = frame.getByRole('button', { name: 'Return to the REDCap record' });
await ret.waitFor({ timeout: 30000 });
out.finish = await page.evaluate(() => window.NC_FINISH_RESULT ?? null);
await page.screenshot({ path: `${shots}/silos-coproduced-1-completed.png` });
await Promise.all([page.waitForLoadState('load'), ret.click()]);
await page.waitForSelector('#nc-launch-btn');
out.buttonAfter = (await page.textContent('#nc-launch-btn')).trim();
out.statusAfterReload = await page.evaluate(
  () =>
    document.querySelector('input[name="nc_status___radio"]:checked')?.value ??
    null,
);
await page.screenshot({
  path: `${shots}/silos-coproduced-2-form-after.png`,
  fullPage: true,
});
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/coproduced-silos-${route}.json`,
  JSON.stringify(out, null, 1),
);
await browser.close();
