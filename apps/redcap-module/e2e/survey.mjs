// Scenario (i): self-administered. Public survey link -> consent survey ->
// survey queue auto-starts the interview survey -> whole SNAAPS interview ->
// finish -> REDCap marks the survey complete and continues to the follow-up.
//
//   node e2e/survey.mjs <state-dir> <screenshots-dir> [--stop-at <text>]
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSnaaps } from './drive.mjs';

const [state, shots] = process.argv.slice(2);
const stopIdx = process.argv.indexOf('--stop-at');
const stopAt = stopIdx === -1 ? null : process.argv[stopIdx + 1];
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
const out = {};

await page.goto(project.public_survey);
await page.fill('input[name="consent_name"]', 'Pat');
await page.check('input[name="consent_agree___radio"][value="1"]');
await page.click('button[name="submit-btn-saverecord"]');

// The queue auto-starts the interview survey.
const tLoad = Date.now();
const frameEl = await page.waitForSelector('#nc-frame', { timeout: 30000 });
out.interviewUrl = page.url();
const frame = await frameEl.contentFrame();
frame.on?.('pageerror', (e) => errors.push(`frame: ${e.message}`));
await frame
  .getByRole('button', { name: 'Next Step' })
  .waitFor({ timeout: 60000 });
out.firstStageVisibleMs = Date.now() - tLoad;
out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
out.navTimings = await page.evaluate(() => ({
  ...window.NC_TIMINGS,
  domContentLoaded: Math.round(
    performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd,
  ),
}));
await page.screenshot({ path: `${shots}/survey-1-first-stage.png` });

const result = await driveSnaaps(frame, page, {
  log: (s) => console.log(' -', s),
  stopWhen: stopAt ? (t) => t.includes(stopAt) : undefined,
  shot: async (n) => {
    // Just before Finish: the progress saves of the whole interview.
    if (n === 'finish-stage')
      out.progressTimings = await page.evaluate(() => window.NC_TIMINGS);
    await page.screenshot({ path: `${shots}/survey-2-${n}.png` });
  },
});
out.result = result;
if (result === 'stopped') {
  // Let the debounced progress write land, then leave.
  await page.waitForFunction(
    () => (window.NC_TIMINGS.progressSaves ?? 0) > 0,
    null,
    { timeout: 15000 },
  );
  await page.waitForTimeout(2500); // the 1.5 s debounce window plus the write
  out.timings = await page.evaluate(() => window.NC_TIMINGS);
  out.stoppedOn = stopAt;
  out.resumeUrl = page.url();
} else {
  await page
    .waitForURL((u) => u.toString() !== out.interviewUrl, { timeout: 30000 })
    .catch(() => {});
  await page.waitForSelector('text=How easy was the interview?', {
    timeout: 30000,
  });
  out.afterFinishUrl = page.url();
  await page.screenshot({ path: `${shots}/survey-3-followup.png` });
  await page.check('input[name="followup_q___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  await page.waitForLoadState('load');
  out.finalText = (await page.locator('body').innerText())
    .replace(/\s+/g, ' ')
    .slice(0, 200);
}
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/survey-run.json`, JSON.stringify(out, null, 1));
await browser.close();
