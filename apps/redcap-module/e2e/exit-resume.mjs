// Co-produced exit and resume: leave mid-interview through the interview's
// own exit button, then resume from the data entry form. Project:
// setup_demo.py.
// Use a protocol in the current schema (for example, the gallery's SNAAPS
// migrated once to schema 9): an interview with a protocol in an earlier
// schema cannot resume (README, "Known limitations").
//   node e2e/exit-resume.mjs <state> <shots>
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSnaaps } from './drive.mjs';
import { API, BASE, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const record = `X${Date.now() % 100000}`;
await fetch(API, {
  method: 'POST',
  body: new URLSearchParams({
    token: project.token,
    content: 'record',
    format: 'json',
    data: JSON.stringify([
      { record_id: record, consent_name: 'Lee', consent_complete: '2' },
    ]),
  }),
});
const STOP = 'How often do you interact';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await signIn(page);
const url = `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${record}&page=interview&event_id=${project.event_id}`;
const out = { record };
await page.goto(url);
await page.click('#nc-launch-btn');
let frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
out.part1 = await driveSnaaps(frame, page, {
  stopWhen: (t) => t.includes(STOP),
});
const exit = frame.getByTestId('exit-button');
out.exitLabel = await exit.getAttribute('aria-label');
await exit.click();
const dialog = frame.getByRole('dialog', { name: 'Exit interview' });
await dialog.waitFor();
await page.screenshot({ path: `${shots}/coproduced-exit-dialog.png` });
out.dialogButtons = await dialog.getByRole('button').allInnerTexts();
console.log(out);
await Promise.all([
  page.waitForEvent('load'),
  dialog.getByRole('button', { name: 'Exit interview' }).click(),
]);
await page.waitForSelector('#nc-launch-btn');
out.buttonAfterExit = await page.textContent('#nc-launch-btn');
out.statusAfterExit = await page.evaluate(
  () =>
    document.querySelector('input[name="nc_status___radio"]:checked')?.value ??
    null,
);
await page.screenshot({ path: `${shots}/coproduced-exit-form.png` });
await page.click('#nc-launch-btn');
frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
await frame.getByRole('button', { name: 'Next Step' }).waitFor();
await page.waitForTimeout(800);
out.resumedAtStop = (await frame.locator('main').first().innerText()).includes(
  STOP,
);
out.part2 = await driveSnaaps(frame, page, {});
console.log(JSON.stringify(out, null, 1));
await browser.close();
