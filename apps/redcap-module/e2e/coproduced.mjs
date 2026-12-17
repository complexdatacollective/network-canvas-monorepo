// Scenario (ii): co-produced. A signed-in researcher opens the interview
// instrument on a record's data entry form and runs the interview with the
// participant. Then a second, smaller interview on the same record checks
// that re-saving removes repeat instances the first save left.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSnaaps } from './drive.mjs';
import { API, BASE, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const api = async (params) => {
  const res = await fetch(API, {
    method: 'POST',
    body: new URLSearchParams({
      token: project.token,
      format: 'json',
      returnFormat: 'json',
      ...params,
    }),
  });
  return res.text();
};
const out = {};
const record = String(Date.now() % 100000);
out.record = record;
out.createRecord = await api({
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
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
const page = await context.newPage();
await signIn(page);

// A record that does not exist yet: no interview, a notice instead.
await page.goto(
  `${BASE}/DataEntry/index.php?pid=${project.pid}&id=NOT-SAVED-${record}&page=interview&event_id=${project.event_id}`,
);
out.unsavedRecordNotice = await page
  .locator('text=Save this record before starting')
  .count();

const formUrl = `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${record}&page=interview&event_id=${project.event_id}`;
async function runInterview(label, driveOpts) {
  await page.goto(formUrl);
  await page.waitForSelector('#nc-launch-btn');
  const button = await page.textContent('#nc-launch-btn');
  await page.screenshot({ path: `${shots}/coproduced-${label}-0-form.png` });
  const t = Date.now();
  await page.click('#nc-launch-btn');
  const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  const firstStageMs = Date.now() - t;
  const result = await driveSnaaps(frame, page, {
    ...driveOpts,
    log: (s) => console.log(` ${label}:`, s),
    shot:
      label === 'a'
        ? async (n) =>
            page.screenshot({ path: `${shots}/coproduced-a-${n}.png` })
        : undefined,
  });
  const ret = frame.getByRole('button', {
    name: 'Return to the REDCap record',
  });
  await ret.waitFor({ timeout: 30000 });
  const finish = await page.evaluate(() => ({
    result: window.NC_FINISH_RESULT,
    timings: window.NC_TIMINGS,
  }));
  await page.screenshot({
    path: `${shots}/coproduced-${label}-1-completed.png`,
  });
  await Promise.all([page.waitForLoadState('load'), ret.click()]);
  await page.waitForSelector('#nc-launch-btn');
  const statusChecked = await page.evaluate(
    () =>
      document.querySelector('input[name="nc_status___radio"]:checked')
        ?.value ?? null,
  );
  return {
    button,
    firstStageMs,
    result,
    statusAfterReload: statusChecked,
    finish,
  };
}

out.first = await runInterview('a', {});
await page.goto(
  `${BASE}/DataEntry/record_home.php?pid=${project.pid}&id=${record}`,
);
await page.screenshot({
  path: `${shots}/coproduced-record-home.png`,
  fullPage: true,
});

// Start the record's interview again (as a "restart" would), then run a
// smaller one: 2 people, no family, 1 edge.
// (Progress is the module's log entry; it belongs to the session that the
// record names, so clearing the session ID is what starts a new interview.)
out.resetStatus = await api({
  content: 'record',
  overwriteBehavior: 'overwrite',
  data: JSON.stringify([
    { record_id: record, nc_status: '0', nc_session_id: '' },
  ]),
});
out.second = await runInterview('b', { people: ['Ana', 'Ben'], family: null });

// Unauthenticated replay of the module's ajax endpoint is refused by the framework.
const anon = await browser.newContext();
const anonPage = await anon.newPage();
await anonPage.goto(formUrl);
out.anonymousSeesLogin = (await anonPage.locator('#username').count()) > 0;
await anon.close();

console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/coproduced-run.json`, JSON.stringify(out, null, 1));
await browser.close();
