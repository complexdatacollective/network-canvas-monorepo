// SILOS, self-administered: public survey link -> consent -> the survey queue
// starts the interview survey -> whole interview -> REDCap marks the survey
// complete and continues to the follow-up survey.
//   node e2e/survey-silos.mjs <state-dir> <screenshots-dir> [eligible|ineligible]
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSilos } from './drive-silos.mjs';

const [state, shots, route = 'eligible'] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1280, height: 800 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
const out = { route };
await page.goto(project.public_survey);
await page.fill('input[name="consent_name"]', 'Pat');
await page.fill('input[name="consent_email"]', 'pat@example.test');
await page.check('input[name="consent_agree___radio"][value="1"]');
await page.click('button[name="submit-btn-saverecord"]');
const frame = await (
  await page.waitForSelector('#nc-frame', { timeout: 30000 })
).contentFrame();
out.interviewUrl = page.url();
out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
const t = Date.now();
const r = await driveSilos(frame, page, {
  route,
  verbose: true,
  maxSteps: Number(process.env.MAX_STEPS ?? 200),
  log: (s) => console.log(' -', s),
  shot: (n) => page.screenshot({ path: `${shots}/silos-survey-${n}.png` }),
});
out.drive = r;
out.interviewMs = Date.now() - t;
await page.waitForSelector('text=How easy was the interview?', {
  timeout: 60000,
});
out.afterFinishUrl = page.url();
await page.screenshot({ path: `${shots}/silos-survey-followup.png` });
await page.check('input[name="followup_q___radio"][value="1"]');
await page.click('button[name="submit-btn-saverecord"]');
await page.waitForLoadState('load');
out.finalText = (await page.locator('body').innerText())
  .replace(/\s+/g, ' ')
  .slice(0, 200);
out.timings = await page
  .evaluate(() => window.NC_TIMINGS ?? null)
  .catch(() => null);
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/survey-silos-${route}.json`,
  JSON.stringify(out, null, 1),
);
await browser.close();
