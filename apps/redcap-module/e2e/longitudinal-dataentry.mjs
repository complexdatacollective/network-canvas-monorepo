// Longitudinal prototype, signed in (after e2e/longitudinal.mjs):
// - the Record Status Dashboard (the in-progress marker, per event);
// - the record home page of a participant with two finished waves;
// - a co-produced Wave 2 interview from the data entry form of a record
//   whose Wave 1 is finished: the roster offers that record's Wave 1 people;
// - a record whose Wave 1 is unfinished: Wave 2 has no previous wave.
//
//   node e2e/longitudinal-dataentry.mjs <state-dir> <screenshots-dir> <two-wave record> <wave-1 record> <unfinished record>
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, signIn } from './lib.mjs';

const [state, shots, both, one, unfinished] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const [e1, e2] = Object.values(project.events);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);

await page.goto(
  `${BASE}/DataEntry/record_status_dashboard.php?pid=${project.pid}`,
);
await sleep(2500);
out.markers = await page.evaluate(() =>
  [...document.querySelectorAll('img[data-nc-marker]')].map((img) => {
    const q = new URL(img.closest('a').href).searchParams;
    return { record: q.get('id'), event: q.get('event_id') };
  }),
);
await page.screenshot({
  path: `${shots}/longitudinal-10-record-status-dashboard.png`,
});

await page.goto(
  `${BASE}/DataEntry/record_home.php?pid=${project.pid}&id=${both}&arm=1`,
);
await sleep(1500);
await page.screenshot({
  path: `${shots}/longitudinal-11-record-home-two-waves.png`,
  fullPage: true,
});

async function openWave2(record) {
  await page.goto(
    `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${record}&event_id=${e2}&page=interview`,
  );
  await page.click('#nc-launch-btn');
  const el = await page.waitForSelector('#nc-frame', { timeout: 30000 });
  const frame = await el.contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  await sleep(2500);
  return frame;
}
let frame = await openWave2(one);
out.coproducedWave2 = (await frame.locator('main').first().innerText())
  .replace(/\s+/g, ' ')
  .slice(0, 300);
out.coproducedWave = await page.evaluate(() => window.NC_TIMINGS);
await page.screenshot({
  path: `${shots}/longitudinal-12-coproduced-wave2-roster.png`,
});

frame = await openWave2(unfinished);
out.noPreviousWave = (await frame.locator('main').first().innerText())
  .replace(/\s+/g, ' ')
  .slice(0, 300);
await page.screenshot({
  path: `${shots}/longitudinal-13-wave2-without-finished-wave1.png`,
});
out.errors = errors;
out.events = { e1, e2 };
console.log(JSON.stringify(out, null, 1));
await browser.close();
