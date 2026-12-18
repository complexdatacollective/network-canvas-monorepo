// The browser's encrypted copy of an interview that never reached REDCap
// (every save fails, as offline), co-produced from the data entry form in
// one browser profile:
// - control: the interview is opened again; the copy is recovered and saved
//   (journal:not-saved-yet);
// - recreated: the record is deleted and created again with the same record
//   ID before the interview is opened again; the copy belongs to the deleted
//   record and is not recovered (server:other-record);
// - live: the interview stays open while its record is deleted (and, in a
//   second case, created again with the same record ID); then its saves
//   reach REDCap again. The save is refused as a conflict, so the tab asks
//   to reload, and the record is not written.
//
//   npx tsx scripts/recovery-protocol.ts <dir>/recovery.netcanvas
//   python3 -I scripts/setup_demo.py <dir>/recovery.netcanvas <state> --title "NC tmp – recovery"
//   node e2e/recover-recreated.mjs <state>
//
// Exits 1 if a check fails. Delete the project afterwards.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { chromium } from 'playwright';

import { quickAdd } from './drive.mjs';
import { api, BASE, loadProject, record, signIn } from './lib.mjs';

const [state] = process.argv.slice(2);
if (!state) {
  console.error('usage: node e2e/recover-recreated.mjs <state>');
  process.exit(2);
}
const project = loadProject(state);
const { pid } = project;
if (!Number.isInteger(pid) || pid === 50)
  throw new Error(`refusing to use pid ${pid}`);

const createRecord = (id) =>
  api(project, {
    content: 'record',
    data: JSON.stringify([
      { record_id: id, consent_name: 'Sam', consent_agree: '1' },
    ]),
  });
const people = async (id) =>
  (await record(project, id))
    .filter((r) => r.redcap_repeat_instrument === 'nc_node_person')
    .map((r) => r.person_name);
const formUrl = (id) =>
  `${BASE}/DataEntry/index.php?pid=${pid}&id=${id}&page=interview&event_id=${project.event_id}`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-profile-'));
const context = await chromium.launchPersistentContext(profile, {
  headless: true,
  viewport: { width: 1280, height: 800 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);

/** Opens the record's interview from the data entry form. */
async function launch(id) {
  await page.goto(formUrl(id));
  await page.waitForSelector('#nc-launch-btn');
  await page.click('#nc-launch-btn');
  const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  return frame;
}

/**
 * Opens an interview whose saves all fail, and adds two people: only the
 * browser's copy has them. The tab stays open; restoreSaves() lets its
 * saves reach REDCap again.
 */
async function openUnsaved(id) {
  await createRecord(id);
  await page.goto(formUrl(id));
  await page.waitForSelector('#nc-launch-btn');
  // Every save fails, as it would offline.
  await page.evaluate(() => {
    const realFetch = window.fetch;
    window.ncRealFetch = realFetch;
    window.fetch = (url, options) =>
      options?.body instanceof FormData &&
      options.body.get('action') === 'save-progress'
        ? Promise.reject(new TypeError('Failed to fetch (simulated: offline)'))
        : realFetch(url, options);
  });
  await page.click('#nc-launch-btn');
  const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  await quickAdd(frame, 'Ana');
  await quickAdd(frame, 'Zed');
  // The copy is written once every change has been encrypted.
  const revision = await frame.evaluate(async () => {
    await window.NC_SYNC.journal?.settled();
    return window.NC_SYNC.revision;
  });
  return { frame, revision };
}
const restoreSaves = () =>
  page.evaluate(() => {
    window.fetch = window.ncRealFetch;
  });

/** As openUnsaved, then the tab is closed. */
async function unsavedInterview(id) {
  const { revision } = await openUnsaved(id);
  await page.goto('about:blank');
  return revision;
}

const deleteRecord = (id) =>
  api(project, { 'content': 'record', 'action': 'delete', 'records[0]': id });
const sessionOf = async (id) =>
  (await record(project, id)).find((r) => !r.redcap_repeat_instrument)
    ?.nc_session_id;

/**
 * The open tab saves after its record was deleted (and created again):
 * whether the tab reports a conflict, and what the record contains.
 */
async function liveSave(id, { recreate }) {
  const { frame, revision } = await openUnsaved(id);
  await deleteRecord(id);
  if (recreate) await createRecord(id);
  await restoreSaves();
  await frame.evaluate(() => window.NC_SAVE_NOW().catch(() => {}));
  const conflict = await frame.evaluate(() => window.NC_SYNC.conflict);
  const exists = (await record(project, id)).length > 0;
  const result = {
    revision,
    conflict,
    exists,
    saved: await people(id),
    session: await sessionOf(id),
  };
  await page.goto('about:blank');
  return result;
}

/** Opens the interview again: how it resumed, and the people it shows. */
async function reopen(id) {
  const frame = await launch(id);
  const decision = await frame.evaluate(() => window.NC_RESUME?.decision);
  // A recovered copy is saved at once: wait for that save.
  await page.waitForFunction(
    () => (window.NC_TIMINGS?.savesInFlight ?? 0) === 0,
    null,
    { timeout: 30000 },
  );
  const saved = await people(id);
  await page.goto('about:blank');
  return { decision, saved };
}

const failures = [];
const check = (ok, what, detail = '') => {
  console.log(ok ? 'ok  ' : 'FAIL', what, detail);
  if (!ok) failures.push(what);
};

try {
  const stamp = Date.now() % 100000;
  // Control: the copy is recovered.
  const control = `C${stamp}`;
  check(
    (await unsavedInterview(control)) === 0,
    'control: nothing reached REDCap',
  );
  const c = await reopen(control);
  check(
    c.decision === 'journal:not-saved-yet',
    'control: the copy is recovered',
    c.decision,
  );
  check(
    c.saved.includes('Ana') && c.saved.includes('Zed'),
    'control: the recovered people are saved',
    JSON.stringify(c.saved),
  );

  // The record is deleted and created again with the same record ID.
  const recreated = `D${stamp}`;
  check(
    (await unsavedInterview(recreated)) === 0,
    'recreated: nothing reached REDCap',
  );
  await deleteRecord(recreated);
  await createRecord(recreated);
  const d = await reopen(recreated);
  check(
    d.decision === 'server:other-record',
    'recreated: the deleted record’s copy is not recovered',
    d.decision,
  );
  check(
    d.saved.length === 0,
    'recreated: the new record contains none of its people',
    JSON.stringify(d.saved),
  );

  // Live tabs: the record is deleted and created again, or only deleted.
  const live = await liveSave(`L${stamp}`, { recreate: true });
  console.log('live, recreated', JSON.stringify(live));
  check(
    live.conflict,
    'live, recreated: the stale tab’s save is refused as a conflict',
  );
  check(
    live.saved.length === 0 && !live.session,
    'live, recreated: the new record is not written',
    JSON.stringify(live),
  );
  const gone = await liveSave(`G${stamp}`, { recreate: false });
  console.log('live, deleted', JSON.stringify(gone));
  check(
    gone.conflict,
    'live, deleted: the stale tab’s save is refused as a conflict',
  );
  check(!gone.exists, 'live, deleted: the record is not created again');
} finally {
  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
console.log('page errors', errors);
process.exit(failures.length ? 1 : 0);
