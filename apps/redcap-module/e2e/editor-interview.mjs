// Runs an interview (co-produced, on the data entry form of the module's host
// instrument) with the protocol that editor-authoring.mjs and
// editor-production.mjs published from the protocol editor, then reads the
// record back through the API.
//   node e2e/editor-interview.mjs <state> <screenshots> <record> <shot-prefix> [people...]
// Environment:
//   NC_HOST      the module's host instrument (default network_canvas; setup_demo.py uses interview)
//   RAW_NEXT_MS  on the last slide of the person form, press Next with a raw
//                mouse click this many ms after the last answer (as a person
//                who clicks quickly would), then record every screen shown for
//                3 s and require the next stage (the ego form), not a skip.
//                Screenshots navfix-NN-<what>.png.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { quickAdd } from './drive.mjs';
import { BASE, signIn, loadProject, api, record as getRecord } from './lib.mjs';

const [state, shots, rec, prefix, ...peopleArg] = process.argv.slice(2);
const people = peopleArg.length ? peopleArg : ['Ana', 'Ben'];
const project = loadProject(state);
const pid = project.pid;
const host = process.env.NC_HOST ?? 'network_canvas';
const RAW_NEXT_MS =
  process.env.RAW_NEXT_MS === undefined
    ? undefined
    : Number(process.env.RAW_NEXT_MS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { record: rec, log: [] };
const log = (s) => {
  out.log.push(s);
  console.log(' ', s);
};

out.create = await api(project, {
  content: 'record',
  data: JSON.stringify([{ record_id: rec }]),
});
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const shot = (n) =>
  page.screenshot({ path: `${shots}/interview-${prefix}-${n}.png` });
let navN = 0;
const navShot = (what) =>
  page.screenshot({
    path: `${shots}/navfix-${String(++navN).padStart(2, '0')}-${what}.png`,
  });
await signIn(page);
await page.goto(
  `${BASE}/DataEntry/index.php?pid=${pid}&id=${rec}&page=${host}&event_id=${project.event_id}`,
);
await page.waitForSelector('#nc-launch-btn');
await page.click('#nc-launch-btn');
const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
const next = frame.getByRole('button', { name: 'Next Step' });
await next.waitFor({ timeout: 60000 });

const text = async () =>
  (await frame.locator('main').first().innerText()).replace(/\s+/g, ' ').trim();
async function settle(before) {
  let last = '';
  let stable = 0;
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    await sleep(150);
    const now = await text().catch(() => '');
    if (now !== before && now === last) stable += 1;
    else stable = 0;
    last = now;
    if (stable >= 4) return now;
  }
  return last;
}
// A form that is complete moves on by itself (SlidesForm, 350 ms after the
// last answer). Pressing Next after that would press it on the NEXT slide or
// stage, so after answering wait for the slide to change; press Next only if
// it does not. The signal is the answered slide's first field leaving the
// page (or becoming hidden while it animates out).
async function movedOnByItself(fieldHandle, timeout = 2000) {
  return frame
    .waitForFunction(
      (el) =>
        !el.isConnected || el.closest('[inert], [aria-hidden="true"]') !== null,
      fieldHandle,
      { timeout, polling: 50 },
    )
    .then(
      () => true,
      () => false,
    );
}
// Every distinct screen for `ms`, with the time since `t0`.
async function screensFor(ms, t0) {
  const seen = [];
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const now = await text().catch(() => '');
    if (now && now !== seen.at(-1)?.text)
      seen.push({ t: Date.now() - t0, text: now });
    await sleep(40);
  }
  return seen;
}
const answers = {
  age: ['34', '51', '27'],
  hometown: 'Chicago',
  nickname: ['Annie', 'Benny', 'Cee'],
};
let personIndex = 0;
let lastAnswerAt = 0;
await settle('');
const shotsTaken = new Set();
for (let guard = 0; guard < 40; guard++) {
  const t = await text();
  if (process.env.DEBUG_SHOTS) {
    await shot(`dbg-${guard}`);
    log(`screen ${guard}: ${t.slice(0, 90)}`);
  }
  if (
    /end of the interview|Finish Interview/i.test(t) &&
    (await frame.getByRole('button', { name: 'Finish' }).count())
  ) {
    await shot('3-finish');
    await frame.getByRole('button', { name: 'Finish' }).first().click();
    const dialog = frame.getByRole('dialog');
    await dialog.waitFor({ state: 'visible' });
    await dialog.getByRole('button', { name: 'Finish', exact: true }).click();
    log('finished');
    break;
  }
  if (/Name the people/.test(t) && !shotsTaken.has('names')) {
    for (const n of people) await quickAdd(frame, n);
    log(`quick add ${people.join(', ')}`);
    shotsTaken.add('names');
    await shot('1-name-generator');
  }
  // Form fields on screen: fill each by its control.
  const fields = frame.locator('[data-field-name]');
  const n = await fields.count();
  if (n > 0) {
    const filled = [];
    const firstField = await fields.first().elementHandle();
    for (let i = 0; i < n; i++) {
      const f = fields.nth(i);
      if (!(await f.isVisible())) continue;
      const name = (await f.innerText()).replace(/\s+/g, ' ').slice(0, 40);
      const input = f
        .locator(
          'input[type="text"], input[type="number"], input:not([type]), textarea',
        )
        .first();
      const radio = f.getByRole('radio');
      if (/old/i.test(name) && (await input.count())) {
        await input.fill(answers.age[personIndex % 3]);
        filled.push(name);
      } else if (/grow up/i.test(name) && (await input.count())) {
        await input.fill(answers.hometown);
        filled.push(name);
      } else if (/call this person/i.test(name) && (await input.count())) {
        await input.fill(answers.nickname[personIndex % 3]);
        filled.push(name);
      } else if (/meet/i.test(name) && (await input.count())) {
        await input.fill('At work');
        filled.push(name);
      } else if (/Anything else/i.test(name) && (await input.count())) {
        await input.fill('Nothing else.');
        filled.push(name);
      } else if (await radio.count()) {
        await radio.first().click();
        filled.push(name);
      } else if (await input.count()) {
        await input.fill('x');
        filled.push(name);
      }
      lastAnswerAt = Date.now();
    }
    if (filled.length) {
      log(`form: ${filled.join(', ')} (${t.slice(0, 50)})`);
      if (!shotsTaken.has('form')) {
        shotsTaken.add('form');
        await shot('2-form');
      }
      const lastPersonSlide =
        /How old/i.test(t) && personIndex === people.length - 1;
      personIndex += 1;
      if (RAW_NEXT_MS !== undefined && lastPersonSlide) {
        // The quick click: a raw mouse click at Next's position, which (unlike
        // locator.click) does not wait for the button to be enabled.
        const box = await next.boundingBox();
        const wait = RAW_NEXT_MS - (Date.now() - lastAnswerAt);
        if (wait > 0) await sleep(wait);
        const clickedAt = Date.now() - lastAnswerAt;
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        // The form's own move-on timer fires 350 ms after the answer, the
        // stage transition after it; 3 s covers both.
        const screens = await screensFor(3000, lastAnswerAt);
        out.navfix = {
          requestedMs: RAW_NEXT_MS,
          clickedAtMs: clickedAt,
          screens: screens.map((s) => `${s.t}ms: ${s.text.slice(0, 70)}`),
        };
        const final = screens.at(-1)?.text ?? '';
        const egoShown = /Where did you grow up/.test(final);
        const skipped = screens.some((s) =>
          /Finish Interview|end of the interview/i.test(s.text),
        );
        log(
          `raw Next ${clickedAt} ms after the last answer -> ego form shown: ${egoShown}, finish stage seen: ${skipped}`,
        );
        for (const s of out.navfix.screens) log(`  ${s}`);
        await navShot('egoform-after-alterform');
        if (!egoShown || skipped) throw new Error('the ego form was skipped');
        continue;
      }
      if (await movedOnByItself(firstField)) {
        log('moved on by itself');
        await settle(t);
        continue;
      }
    }
  }
  const before = t;
  await next.click();
  if (process.env.DEBUG_SHOTS)
    for (let k = 0; k < 6; k++) {
      await sleep(250);
      await shot(`dbg-${guard}-t${k}`);
    }
  await settle(before);
}
await frame
  .getByRole('button', { name: 'Return to the REDCap record' })
  .waitFor({ timeout: 30000 });
await shot('4-completed');
out.finish = await page.evaluate(() => window.NC_FINISH_RESULT);
await page.goto(`${BASE}/DataEntry/record_home.php?pid=${pid}&id=${rec}`);
await page.screenshot({
  path: `${shots}/interview-${prefix}-5-record-home.png`,
  fullPage: true,
});
if (RAW_NEXT_MS !== undefined) {
  await navShot('record-home');
  // The ego instrument with the saved value.
  await page.goto(
    `${BASE}/DataEntry/index.php?pid=${pid}&id=${rec}&page=nc_ego&event_id=${project.event_id}`,
  );
  await page.waitForSelector('#questiontable');
  await navShot('ego-values');
}
const rows = await getRecord(project, rec);
out.rows = rows.map((r) =>
  Object.fromEntries(
    Object.entries(r).filter(
      ([k, v]) =>
        v !== '' && !/_complete$|^nc_network$|session_id|_uid$/.test(k),
    ),
  ),
);
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/editor-interview-${rec}.json`,
  JSON.stringify(out, null, 1),
);
await browser.close();
