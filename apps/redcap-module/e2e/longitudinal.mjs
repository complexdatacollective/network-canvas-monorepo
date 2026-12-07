// Longitudinal prototype, on a project from
// scripts/setup_longitudinal.py with scripts/longitudinal-protocol.ts.
//
// Wave 1: public link -> consent -> the queue starts the Wave 1 interview ->
//   name Ana, Ben, Cara, Dev -> closeness -> Finish.
// Wave 2: the Automated Survey Invitation for the Wave 2 interview arrives
//   (Mailpit) -> its link opens the Wave 2 interview -> the roster offers the
//   four people named in Wave 1 with last wave's closeness -> Ana and Cara
//   are added -> Eve is named -> closeness -> Finish.
// Then the record is read through the API: both events, and the IDs.
//
//   node e2e/longitudinal.mjs <state-dir> <screenshots-dir>
import fs from 'node:fs';

import { chromium } from 'playwright';

import { keyboardDrag, quickAdd } from './drive.mjs';
import { api, linksIn, mailpitWait } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const email = `pat-longitudinal-${Date.now()}@example.test`;
const shot = (page, n) =>
  page.screenshot({ path: `${shots}/longitudinal-${n}.png` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { email };
const errors = [];

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`page: ${e.message}`));

async function frameOf(p) {
  const el = await p.waitForSelector('#nc-frame', { timeout: 30000 });
  const frame = await el.contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  return frame;
}
const text = async (f) =>
  (await f.locator('main').first().innerText()).replace(/\s+/g, ' ').trim();
async function waitText(f, re) {
  for (let i = 0; i < 100; i++) {
    const t = await text(f).catch(() => '');
    if (re.test(t)) return t;
    await sleep(200);
  }
  throw new Error(
    `no screen matching ${re}; last: ${(await text(f).catch(() => '')).slice(0, 200)}`,
  );
}
const next = (f) => f.getByRole('button', { name: 'Next Step' }).click();
async function bin(f, p, placements) {
  await sleep(1500); // the stage's entrance transition
  for (const [who, where] of placements) {
    try {
      await keyboardDrag(
        f,
        p,
        f.getByRole('button', { name: who, exact: true }).first(),
        where,
      );
    } catch (e) {
      await p.screenshot({ path: `${shots}/longitudinal-debug-bin.png` });
      console.error(
        await f
          .locator('main')
          .first()
          .innerHTML()
          .then((h) => h.slice(0, 3000)),
      );
      throw e;
    }
    await sleep(300);
  }
}
async function finish(f) {
  await waitText(f, /You have reached the end of the interview/);
  await f.getByRole('button', { name: 'Finish' }).first().click();
  const dialog = f.getByRole('dialog');
  await dialog.waitFor({ state: 'visible' });
  await dialog.getByRole('button', { name: 'Finish', exact: true }).click();
}

process.on('unhandledRejection', async (e) => {
  console.error(e);
  for (const pg of context.pages())
    await pg
      .screenshot({ path: `${shots}/longitudinal-debug-${Date.now()}.png` })
      .catch(() => {});
  process.exit(1);
});
// ---------------------------------------------------------------- Wave 1
await page.goto(project.public_survey);
await page.fill('input[name="consent_name"]', 'Pat');
await page.fill('input[name="consent_email"]', email);
await page.check('input[name="consent_agree___radio"][value="1"]');
await page.click('button[name="submit-btn-saverecord"]');
let frame = await frameOf(page);
out.wave1Url = page.url();
out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
await waitText(frame, /Who are the people who are important to you/);
for (const n of ['Ana', 'Ben', 'Cara', 'Dev']) await quickAdd(frame, n);
await sleep(1500);
await shot(page, '01-wave1-name-people');
await next(frame);
await waitText(frame, /How close do you feel/);
await bin(frame, page, [
  ['Ana', 'Very close'],
  ['Ben', 'Somewhat close'],
  ['Cara', 'Not close'],
  ['Dev', 'Very close'],
]);
await sleep(1500);
await shot(page, '02-wave1-closeness');
await next(frame);
await finish(frame);
await page
  .waitForURL((u) => u.toString() !== out.wave1Url, { timeout: 30000 })
  .catch(() => {});
await page.waitForLoadState('load');
await sleep(1500);
await shot(page, '03-wave1-after-finish-queue');
out.afterWave1 = (await page.locator('body').innerText())
  .replace(/\s+/g, ' ')
  .slice(0, 300);

// ---------------------------------------------------------------- Wave 2
const mail = await mailpitWait(email, /second Network Canvas interview/, {
  timeout: 120000,
});
out.invitation = { subject: mail.subject, created: mail.created };
const link = linksIn(mail.html).find((l) => l.includes('/surveys/?s='));
out.wave2Link = link;
const page2 = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
page2.on('pageerror', (e) => errors.push(`page2: ${e.message}`));
await page2.goto(link);
frame = await frameOf(page2);
out.wave2Host = await page2.evaluate(() => ({
  record: window.NC_REDCAP_HOST.record,
}));
const rosterText = await waitText(frame, /Last time, you named these people/);
out.rosterText = rosterText.slice(0, 400);
const available = frame.getByRole('listbox', {
  name: 'Available Roster Nodes',
});
await available.getByRole('option').first().waitFor({ timeout: 20000 });
out.rosterOptions = await available.getByRole('option').allInnerTexts();
await sleep(1500); // the stage's entrance transition
await shot(page2, '04-wave2-roster-of-wave1-people');
for (const who of ['Ana', 'Cara']) {
  await keyboardDrag(
    frame,
    page2,
    available.getByRole('option', { name: new RegExp(`^${who}`) }).first(),
    'Added Nodes',
  );
  await frame
    .getByRole('listbox', { name: 'Added Nodes' })
    .getByRole('option', { name: new RegExp(`^${who}`) })
    .first()
    .waitFor();
}
await sleep(1500);
await shot(page2, '05-wave2-roster-two-added');
await next(frame);
await waitText(frame, /Is there anyone else who is important to you now/);
await quickAdd(frame, 'Eve');
await sleep(1500);
await shot(page2, '06-wave2-new-people');
await next(frame);
await waitText(frame, /How close do you feel/);
await sleep(1500);
await shot(page2, '07-wave2-closeness-asked-again');
await bin(frame, page2, [
  ['Ana', 'Somewhat close'],
  ['Cara', 'Very close'],
  ['Eve', 'Not close'],
]);
await sleep(1500);
await shot(page2, '08-wave2-closeness');
await next(frame);
await finish(frame);
await page2.waitForLoadState('load');
await sleep(2000);
await shot(page2, '09-wave2-after-finish');

// ---------------------------------------------------------------- Record
const rows = await api(project, {
  content: 'record',
  format: 'json',
  type: 'flat',
  records: [out.record],
});
const people = rows.filter(
  (r) => r.redcap_repeat_instrument === 'nc_node_person',
);
const byWave = (ev) =>
  people
    .filter((r) => r.redcap_event_name === ev)
    .map((r) => ({
      i: r.redcap_repeat_instance,
      name: r.person_name,
      uid: r.person_uid,
      closeness: r.person_closeness,
    }));
const base = (ev) =>
  rows.find((r) => r.redcap_event_name === ev && !r.redcap_repeat_instrument) ??
  {};
out.wave1 = {
  people: byWave('wave_1_arm_1'),
  ego: base('wave_1_arm_1').ego_uid,
  wave: base('wave_1_arm_1').ego_wave,
  status: base('wave_1_arm_1').nc_status,
  session: base('wave_1_arm_1').nc_session_id,
  count: base('wave_1_arm_1').nc_count_person,
};
out.wave2 = {
  people: byWave('wave_2_arm_1'),
  ego: base('wave_2_arm_1').ego_uid,
  wave: base('wave_2_arm_1').ego_wave,
  status: base('wave_2_arm_1').nc_status,
  session: base('wave_2_arm_1').nc_session_id,
  count: base('wave_2_arm_1').nc_count_person,
};
const w1 = new Map(out.wave1.people.map((p) => [p.name, p.uid]));
out.checks = {
  anaSameId:
    out.wave2.people.find((p) => p.name === 'Ana')?.uid === w1.get('Ana'),
  caraSameId:
    out.wave2.people.find((p) => p.name === 'Cara')?.uid === w1.get('Cara'),
  eveNewId:
    !!out.wave2.people.find((p) => p.name === 'Eve') &&
    !w1.has('Eve') &&
    ![...w1.values()].includes(
      out.wave2.people.find((p) => p.name === 'Eve')?.uid,
    ),
  egoSameId: !!out.wave1.ego && out.wave1.ego === out.wave2.ego,
  twoSessions:
    !!out.wave1.session &&
    !!out.wave2.session &&
    out.wave1.session !== out.wave2.session,
  waveNumbers: out.wave1.wave === '1' && out.wave2.wave === '2',
  bothFinished: out.wave1.status === '2' && out.wave2.status === '2',
};
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/longitudinal-run.json`,
  JSON.stringify(out, null, 1),
);
await browser.close();
