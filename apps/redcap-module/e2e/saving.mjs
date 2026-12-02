// Progress saving: closing a tab inside the 1.5 s rate-limit window, the
// browser's write-ahead copy, and a second window or device.
//
//   node e2e/saving.mjs <state-dir> <screenshots-dir> [server|local|second-writer ...]
//
// server: add a person, then a second one inside the 1.5 s window, close the
//   tab ~150 ms later. Reopen in a new tab of the same browser and in a fresh
//   browser: both must show the second person (from the save sent with
//   keepalive while the tab closed).
// local: the same, but progress saves fail from the moment the second person
//   is added (as offline; simulated by failing them in the page), so no save
//   of it reaches REDCap. Reopen in the same browser profile (on
//   disk): the write-ahead copy brings the person back and saves it; a fresh
//   browser then sees it too.
// second-writer: two browsers open the same interview; the second one to
//   save is refused and says so, and after a reload it continues from the
//   other's answers.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { chromium } from 'playwright';

import { driveSnaaps, quickAdd } from './drive.mjs';
import {
  auditCount,
  interviewFrame,
  loadProject,
  progressEntries,
  screenText,
} from './lib.mjs';

const [state, shots, ...which] = process.argv.slice(2);
const scenarios = which.length ? which : ['server', 'local', 'second-writer'];
const project = loadProject(state);
const STOP = 'Name the people you know';
const browser = await chromium.launch({ headless: true });
const out = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function startInterview(context, name) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(project.public_survey);
  await page.fill('input[name="consent_name"]', name);
  await page.check('input[name="consent_agree___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  const frame = await interviewFrame(page);
  await driveSnaaps(frame, page, { stopWhen: (t) => t.includes(STOP) });
  return {
    page,
    frame,
    url: page.url(),
    record: await page.evaluate(() => window.NC_REDCAP_HOST.record),
  };
}

const saves = (page) =>
  page.evaluate(() => window.NC_TIMINGS.progressSaves ?? 0);
const syncState = (page) =>
  page.evaluate(() => {
    const frame = document.getElementById('nc-frame').contentWindow;
    const s = frame.NC_SYNC;
    return {
      writer: s.writer,
      seq: s.seq,
      revision: s.revision,
      conflict: s.conflict,
      resume: frame.NC_RESUME?.decision,
    };
  });
async function waitForSaves(page, n) {
  await page.waitForFunction(
    (k) => (window.NC_TIMINGS.progressSaves ?? 0) >= k,
    n,
    { timeout: 15000 },
  );
}
async function peopleShown(frame, names) {
  const shown = [];
  for (const n of names)
    if (
      await frame
        .getByRole('option', { name: n })
        .first()
        .isVisible()
        .catch(() => false)
    )
      shown.push(n);
  return shown;
}
async function reopen(context, url) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(url);
  const frame = await interviewFrame(page);
  await sleep(500);
  return {
    page,
    frame,
    at: (await screenText(frame)).slice(0, 60),
    sync: await syncState(page),
  };
}

/** Add Ana (saved at once), then Zed inside the rate-limit window. */
async function twoQuickChanges(s, { offlineBeforeSecond = null } = {}) {
  const r = {};
  const before = await saves(s.page);
  await quickAdd(s.frame, 'Ana');
  await waitForSaves(s.page, before + 1);
  r.afterAna = await syncState(s.page);
  if (offlineBeforeSecond) await offlineBeforeSecond();
  const t0 = Date.now();
  await quickAdd(s.frame, 'Zed');
  r.zedVisibleMs = Date.now() - t0;
  await sleep(150);
  r.savesBeforeClose = await saves(s.page);
  r.syncBeforeClose = await syncState(s.page);
  r.timings = await s.page.evaluate(() => window.NC_TIMINGS);
  const tClose = Date.now();
  await s.page.close(); // fires pagehide in the page: the Shell flushes with `unloading`
  r.closedMsAfterZedAdded = tClose - t0;
  return r;
}

if (scenarios.includes('server')) {
  const r = {};
  const context = await browser.newContext();
  const s = await startInterview(context, 'Closer');
  r.record = s.record;
  r.auditBefore = auditCount(project.pid, s.record);
  Object.assign(r, await twoQuickChanges(s));
  // The tab is gone; the browser (and its network service) is still running,
  // as when a participant closes one tab.
  await sleep(2000);
  r.serverEntries = progressEntries(project.pid, s.record);
  r.auditAfter = auditCount(project.pid, s.record);
  const sameBrowser = await reopen(context, s.url);
  r.sameBrowser = {
    at: sameBrowser.at,
    people: await peopleShown(sameBrowser.frame, ['Ana', 'Zed']),
    sync: sameBrowser.sync,
  };
  await sameBrowser.page.screenshot({
    path: `${shots}/saving-server-1-same-browser.png`,
  });
  await context.close();
  const fresh = await browser.newContext();
  const other = await reopen(fresh, s.url);
  r.freshBrowser = {
    at: other.at,
    people: await peopleShown(other.frame, ['Ana', 'Zed']),
    sync: other.sync,
  };
  await other.page.screenshot({
    path: `${shots}/saving-server-2-fresh-browser.png`,
  });
  await fresh.close();
  r.pass =
    r.serverEntries.length === 1 &&
    r.serverEntries[0].unloading &&
    r.freshBrowser.people.includes('Zed') &&
    r.sameBrowser.people.includes('Zed');
  out.server = r;
}

if (scenarios.includes('local')) {
  const r = {};
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-profile-'));
  let context = await chromium.launchPersistentContext(profile, {
    headless: true,
  });
  const s = await startInterview(context, 'Offline');
  r.record = s.record;
  Object.assign(
    r,
    await twoQuickChanges(s, {
      offlineBeforeSecond: () =>
        // Every progress save from now on fails as it would offline. (Playwright's
        // setOffline does not stop a keepalive request sent while the tab closes.)
        s.page.evaluate(() => {
          const realFetch = window.fetch;
          window.fetch = (url, options) =>
            options?.body instanceof FormData &&
            options.body.get('action') === 'save-progress'
              ? Promise.reject(
                  new TypeError('Failed to fetch (simulated: offline)'),
                )
              : realFetch(url, options);
        }),
    }),
  );
  await sleep(1000);
  r.serverEntriesAfterClose = progressEntries(project.pid, s.record);
  await context.close(); // localStorage is written to the profile on disk
  // A fresh browser sees only what reached REDCap: Ana, not Zed.
  const fresh1 = await browser.newContext();
  const before = await reopen(fresh1, s.url);
  r.freshBrowserBeforeReplay = {
    people: await peopleShown(before.frame, ['Ana', 'Zed']),
    sync: before.sync,
  };
  await before.page.close(); // (no change was made, so nothing is saved)
  await fresh1.close();
  // The same profile, back online: the write-ahead copy is newer than REDCap's.
  context = await chromium.launchPersistentContext(profile, { headless: true });
  const same = await reopen(context, s.url);
  r.sameProfile = {
    at: same.at,
    people: await peopleShown(same.frame, ['Ana', 'Zed']),
    sync: same.sync,
  };
  await same.page
    .waitForFunction(() => (window.NC_TIMINGS.progressSaves ?? 0) >= 1, null, {
      timeout: 15000,
    })
    .catch(() => {});
  r.sameProfile.timings = await same.page.evaluate(() => window.NC_TIMINGS);
  r.sameProfile.syncAfter = await syncState(same.page);
  r.sameProfile.localStorageAfterReplay = await same.page.evaluate(
    () =>
      Object.keys(localStorage).filter((k) => k.startsWith('nc-journal:'))
        .length,
  );
  await same.page.screenshot({
    path: `${shots}/saving-local-1-same-profile.png`,
  });
  await context.close();
  r.serverEntriesAfterReplay = progressEntries(project.pid, s.record);
  const fresh2 = await browser.newContext();
  const after = await reopen(fresh2, s.url);
  r.freshBrowserAfterReplay = {
    people: await peopleShown(after.frame, ['Ana', 'Zed']),
    sync: after.sync,
  };
  await after.page.screenshot({
    path: `${shots}/saving-local-2-fresh-after-replay.png`,
  });
  await fresh2.close();
  fs.rmSync(profile, { recursive: true, force: true });
  r.pass =
    !r.freshBrowserBeforeReplay.people.includes('Zed') &&
    r.sameProfile.people.includes('Zed') &&
    r.sameProfile.sync.resume.startsWith('journal:') &&
    r.freshBrowserAfterReplay.people.includes('Zed');
  out.local = r;
}

if (scenarios.includes('second-writer')) {
  const r = {};
  const ctxA = await browser.newContext();
  const a = await startInterview(ctxA, 'Twice');
  r.record = a.record;
  // Window A has saved at least once (the step change); window B opens now.
  await waitForSaves(a.page, 1);
  const ctxB = await browser.newContext();
  const b = await reopen(ctxB, a.url);
  r.bOpened = b.sync;
  // A saves first.
  const aBefore = await saves(a.page);
  await quickAdd(a.frame, 'FromA');
  await waitForSaves(a.page, aBefore + 1);
  r.aAfterSave = await syncState(a.page);
  // B has not seen A's save: its save is refused.
  await quickAdd(b.frame, 'FromB');
  await b.frame.getByTestId('nc-conflict').waitFor({ timeout: 15000 });
  r.bConflict = {
    sync: await syncState(b.page),
    text: (await b.frame.getByTestId('nc-conflict').innerText()).replace(
      /\s+/g,
      ' ',
    ),
  };
  await b.page.screenshot({
    path: `${shots}/saving-second-writer-1-refused.png`,
  });
  r.entriesAfterRefusal = progressEntries(project.pid, a.record);
  // B reloads: it continues from A's answers, and may now save.
  await Promise.all([
    b.page.waitForNavigation(),
    b.frame.getByRole('button', { name: 'Reload the page' }).click(),
  ]);
  const b2frame = await interviewFrame(b.page);
  await sleep(500);
  r.bAfterReload = {
    people: await peopleShown(b2frame, ['FromA', 'FromB']),
    sync: await syncState(b.page),
  };
  const bBefore = await saves(b.page);
  await quickAdd(b2frame, 'FromB2');
  await waitForSaves(b.page, bBefore + 1);
  r.bSavedAfterReload = await syncState(b.page);
  // Now A is the stale one.
  await quickAdd(a.frame, 'FromA2');
  await a.frame.getByTestId('nc-conflict').waitFor({ timeout: 15000 });
  r.aRefusedNow = (await syncState(a.page)).conflict;
  await a.page.screenshot({
    path: `${shots}/saving-second-writer-2-first-window-refused.png`,
  });
  r.entriesAtEnd = progressEntries(project.pid, a.record);
  await ctxA.close();
  await ctxB.close();
  r.pass =
    r.bConflict.sync.conflict &&
    r.bAfterReload.people.includes('FromA') &&
    !r.bAfterReload.people.includes('FromB') &&
    !r.bSavedAfterReload.conflict &&
    r.aRefusedNow;
  out.secondWriter = r;
}

if (scenarios.includes('large')) {
  // Snapshot size as a name generator fills up: does the last save still fit
  // in a keepalive request (64 KB)?
  const r = { sizes: [] };
  const context = await browser.newContext();
  const s = await startInterview(context, 'Many');
  r.record = s.record;
  for (let i = 1; i <= 60; i++) {
    await quickAdd(s.frame, `Person ${i}`);
    if (i % 10 === 0) {
      await s.page.waitForFunction(
        (k) =>
          (window.NC_TIMINGS.lastProgressBytes ?? 0) > 0 &&
          window.NC_TIMINGS.progressSaves >= k,
        1,
      );
      await sleep(1700); // one rate-limit window, so the save covers person i
      r.sizes.push({
        people: i,
        bytes: await s.page.evaluate(() => window.NC_TIMINGS.lastProgressBytes),
      });
    }
  }
  r.timings = await s.page.evaluate(() => window.NC_TIMINGS);
  await context.close();
  out.large = r;
}

console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/saving-run.json`, JSON.stringify(out, null, 1));
await browser.close();
