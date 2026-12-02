// Scenario (iii): reload mid-interview resumes. A participant stops at the
// first sociogram, closes the browser, and opens the same survey link in a
// fresh browser context (no cookies, no sessionStorage): the interview must
// reopen at that stage with the network so far, then finish normally.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSnaaps } from './drive.mjs';

const [state, shots] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const STOP = 'which people both know each other';
const browser = await chromium.launch({ headless: true });
const out = {};

async function openInterview(context, url) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  if (url) await page.goto(url);
  return page;
}
async function frameOf(page) {
  const el = await page.waitForSelector('#nc-frame', { timeout: 30000 });
  const frame = await el.contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  return frame;
}

// Part 1: consent, then the interview up to the sociogram.
{
  const context = await browser.newContext();
  const page = await openInterview(context, project.public_survey);
  await page.fill('input[name="consent_name"]', 'Robin');
  await page.check('input[name="consent_agree___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  const frame = await frameOf(page);
  out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
  out.url = page.url();
  out.part1 = await driveSnaaps(frame, page, {
    stopWhen: (t) => t.includes(STOP),
    log: (s) => console.log(' 1', s),
  });
  // Wait until the progress write for this screen has landed: the debounce
  // window is 1.5 s, so poll the saves counter rather than guessing.
  const before = await page.evaluate(
    () => window.NC_TIMINGS.progressSaves ?? 0,
  );
  await page
    .waitForFunction(
      (b) => (window.NC_TIMINGS.progressSaves ?? 0) > b,
      before,
      { timeout: 15000 },
    )
    .catch(() => {});
  out.part1Timings = await page.evaluate(() => window.NC_TIMINGS);
  await page.screenshot({ path: `${shots}/resume-1-before-close.png` });
  await context.close();
}

// Part 2: same link, fresh browser.
{
  const context = await browser.newContext();
  const page = await openInterview(context, out.url);
  const frame = await frameOf(page);
  await page.waitForTimeout(800);
  const text = (await frame.locator('main').first().innerText()).replace(
    /\s+/g,
    ' ',
  );
  out.resumedAt = text.slice(0, 120);
  out.resumedAtStop = text.includes(STOP);
  out.nodesVisible = [];
  for (const n of ['Ana', 'Ben', 'Cara', 'Dev', 'Eve']) {
    if (
      await frame
        .getByRole('button', { name: new RegExp(`^${n}`) })
        .first()
        .isVisible()
        .catch(() => false)
    )
      out.nodesVisible.push(n);
  }
  await page.screenshot({ path: `${shots}/resume-2-after-reopen.png` });
  out.part2 = await driveSnaaps(frame, page, {
    log: (s) => console.log(' 2', s),
  });
  await page.waitForSelector('text=How easy was the interview?', {
    timeout: 30000,
  });
  out.landedOnFollowup = true;
  await context.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
