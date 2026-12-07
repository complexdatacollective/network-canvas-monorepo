// Saving an unfinished interview into the record, on a project from
// scripts/setup_demo.py with SNAAPS_v1.0 and --return-without-code (so that
// the survey link opens the interview again in another browser).
//
//   node e2e/saving.mjs <state-dir> <screenshots-dir> <scenario> [args]
//
// stages: a survey interview by the public link. On every screen: the saves
//   so far, the record's audit-log entries, and what the record contains
//   (nc_status, the network file, the instances of each nc_ instrument).
//   Stops at the "Conflict in your network" stage and closes the tab, then
//   resumes in another browser, checks the stage and the people, and
//   finishes. The final record is written to <state>/final-stages.json.
// close: add two people and close the tab at once: the save sent while the
//   tab closes contains both.
// local: as close, but every save fails (as offline). The browser's copy
//   brings the people back in the same browser profile, and saves them.
// idle: add a person and wait: the record contains the person after a
//   minute without changes, without a stage change.
// second-writer: two browsers open the same interview; the second one to
//   save is refused and asks to reload; after the reload it continues from
//   the other's answers.
// longitudinal: (a project from scripts/setup_longitudinal.py with
//   SNAAPS_v1.0) two waves of one record, each stopped at another stage:
//   each event contains its own interview; the first wave then resumes and
//   finishes. The final record is written to <state>/final-longitudinal.json.
// dataentry: the same as stages, co-produced from the data entry form; the
//   final record is written to <state>/final-dataentry.json.
// lock: the record is locked (whole record, then the host instrument): a
//   save is refused and changes nothing.
// delete <record>: deletes the record as the record home page does, then
//   checks that nothing of the interview is left (data, files, module log).
// dag <record>: a user in another data access group cannot export the
//   record's in-progress data, or open it.
// export <record>: REDCap's export of an in-progress record (API).
// measure <record>: audit entries, stored network files and module log
//   entries of a record (works with every version of the module).
// step-close: move to the next stage without changing anything and close
//   the tab at once: another browser resumes at the new stage.
// close-in-flight: add two people, start an ordinary save and hold it on the
//   wire, then close the tab: the save sent while the tab closes contains
//   both people, although the held save carries the same state.
// finish-resume: stop on the Finish stage and close the tab; another browser
//   resumes on the Finish stage and finishes without changing anything (its
//   first write is the finish, with seq 0).
// legacy-prepare: (run with an earlier version of the module, which saved
//   progress in its log) start an interview and stop at the ordinal bin
//   stage; adds the record to <state>/legacy.json. Run it twice, then delete
//   the second record's data (for example with SQL, as a deletion that the
//   earlier version did not clean up after).
// legacy-migrate: (run with this version) the first request moves the first
//   record's interview into the record and removes both log entries; the
//   interview resumes, and the move does not run again.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

import { chromium } from 'playwright';

import { driveSnaaps, keyboardDrag, quickAdd } from './drive.mjs';
import {
  BASE,
  api,
  auditCount,
  interviewFrame,
  legacyProgressEntries,
  loadProject,
  moduleLogEntries,
  networkFile,
  record,
  recordSummary,
  screenText,
  signIn,
  sql,
  storedFiles,
} from './lib.mjs';

const [state, shots, scenario, arg] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const out = { scenario };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (page, name) =>
  page.screenshot({ path: `${shots}/saving-${scenario}-${name}.png` });

/* ------------------------------------------------------------ helpers */

async function newPage(context) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  return page;
}

/** Consent survey by the public link; the queue starts the interview. */
async function startSurvey(context, name) {
  const page = await newPage(context);
  await page.goto(project.public_survey);
  await page.fill('input[name="consent_name"]', name);
  await page.check('input[name="consent_agree___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  const frame = await interviewFrame(page);
  return {
    page,
    frame,
    url: page.url(),
    record: await page.evaluate(() => window.NC_REDCAP_HOST.record),
  };
}

async function reopen(context, url) {
  const page = await newPage(context);
  await page.goto(url);
  const frame = await interviewFrame(page);
  await sleep(800);
  return {
    page,
    frame,
    at: await screenText(frame),
    sync: await syncState(page),
  };
}

const timings = (page) => page.evaluate(() => window.NC_TIMINGS);
const syncState = (page) =>
  page.evaluate(() => {
    const frame = document.getElementById('nc-frame').contentWindow;
    const s = frame.NC_SYNC;
    return {
      seq: s.seq,
      revision: s.revision,
      conflict: s.conflict,
      resume: frame.NC_RESUME?.decision,
    };
  });

/** Waits until no save is on the wire (and a moment for one to start). */
async function savesSettled(page) {
  await sleep(400);
  await page.waitForFunction(
    () => (window.NC_TIMINGS.savesInFlight ?? 0) === 0,
    null,
    { timeout: 30000 },
  );
}

/** Presses Next until the screen shows `next` (a prompt of another stage). */
async function toStage(frame, page, next) {
  for (let i = 0; i < 30; i++) {
    if ((await screenText(frame)).includes(next)) return;
    await frame.getByRole('button', { name: 'Next Step' }).click();
    await sleep(700);
  }
  await page.screenshot({ path: `${shots}/saving-${scenario}-stuck.png` });
  throw new Error(
    `did not reach "${next}"; on: ${(await screenText(frame)).slice(0, 120)}`,
  );
}
const STAGE_5 = 'Who provides you with emotional support';

/** The record's people (the Person instances' names). */
async function people(recordId) {
  const rows = await record(project, recordId);
  return rows
    .filter((r) => r.redcap_repeat_instrument === 'nc_node_person')
    .map((r) => r.person_name || r.person_support || '');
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

/** One line per screen: saves, audit entries and what the record contains. */
function screenLog(page, recordId, log) {
  let last = null;
  return async (text) => {
    await savesSettled(page);
    const t = await timings(page);
    const audit = auditCount(project.pid, recordId);
    const summary = (await recordSummary(project, recordId))['-'] ?? {};
    const line = {
      screen: text.slice(0, 50),
      saves: t.progressSaves ?? 0,
      bytes: t.lastProgressBytes ?? 0,
      audit,
      status: summary.status,
      network: summary.network,
      instances: summary.instances,
      egoFields: summary.filled,
      calcs: summary.calcs,
    };
    if (last && line.saves === last.saves && line.audit !== last.audit)
      line.auditWithoutSave = true;
    last = line;
    log.push(line);
  };
}

function measure(recordId) {
  return {
    audit: auditCount(project.pid, recordId),
    files: storedFiles(project.pid, recordId),
    moduleLog: moduleLogEntries(project.pid, recordId),
    legacyEntries: legacyProgressEntries(project.pid, recordId).length,
  };
}

async function deleteRecordAsHomePage(page, recordId) {
  await page.goto(
    `${BASE}/DataEntry/record_home.php?pid=${project.pid}&id=${encodeURIComponent(recordId)}`,
  );
  const res = page.waitForResponse((r) =>
    r.url().includes('DataEntryController:deleteRecord'),
  );
  await page.evaluate((id) => window.deleteRecord(id, 1), recordId);
  const status = (await res).status();
  await page.waitForLoadState('load');
  return status;
}

/* ---------------------------------------------------------- scenarios */

if (scenario === 'stages') {
  const ctxA = await browser.newContext();
  const s = await startSurvey(ctxA, 'Stages');
  out.record = s.record;
  out.auditBeforeInterview = auditCount(project.pid, s.record);
  out.screens = [];
  const STOP = 'Which people have these types of relationships';
  await driveSnaaps(s.frame, s.page, {
    onScreen: screenLog(s.page, s.record, out.screens),
    stopWhen: (t) => t.includes(STOP),
  });
  out.stoppedAt = (await screenText(s.frame)).slice(0, 60);
  out.beforeClose = measure(s.record);
  await s.page.close();
  await sleep(2000);
  out.afterClose = measure(s.record);
  out.afterCloseRecord = await recordSummary(project, s.record);
  await ctxA.close();

  // Another browser: the interview continues at the same stage.
  const ctxB = await browser.newContext();
  const b = await reopen(ctxB, s.url);
  out.resumed = {
    at: b.at.slice(0, 60),
    sameStage: b.at.includes(STOP),
    sync: b.sync,
    peopleOnSociogram: await b.frame
      .getByRole('button', { name: /^(Ana|Ben|Cara|Dev|Eve)/ })
      .count(),
  };
  await shot(b.page, '1-resumed');
  const rest = [];
  const result = await driveSnaaps(b.frame, b.page, {
    onScreen: screenLog(b.page, s.record, rest),
  });
  out.screens.push(...rest.map((l) => ({ ...l, resumed: true })));
  out.result = result;
  await b.page.waitForSelector('text=How easy was the interview?', {
    timeout: 30000,
  });
  out.final = measure(s.record);
  out.finalRecord = await record(project, s.record);
  out.finalNetwork = await networkFile(project, s.record);
  fs.writeFileSync(
    `${state}/final-stages.json`,
    JSON.stringify({ rows: out.finalRecord, network: out.finalNetwork }),
  );
  delete out.finalRecord;
  out.finalNetwork = out.finalNetwork && {
    keys: Object.keys(out.finalNetwork),
    progress: out.finalNetwork.progress,
    finish: out.finalNetwork.finish,
  };
  await ctxB.close();
}

if (scenario === 'close') {
  const context = await browser.newContext();
  const s = await startSurvey(context, 'Closer');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, {
    stopWhen: (t) => t.startsWith('Name the people you know'),
  });
  await savesSettled(s.page);
  out.before = measure(s.record);
  await quickAdd(s.frame, 'Ana');
  await quickAdd(s.frame, 'Zed');
  out.savesBeforeClose = (await timings(s.page)).progressSaves ?? 0;
  await s.page.close(); // pagehide: the interview saves with `unloading`
  await sleep(2000);
  out.after = measure(s.record);
  out.people = await people(s.record);
  out.fileProgress = (await networkFile(project, s.record))?.progress;
  const fresh = await browser.newContext();
  const other = await reopen(fresh, s.url);
  out.freshBrowser = {
    at: other.at.slice(0, 40),
    people: await peopleShown(other.frame, ['Ana', 'Zed']),
    sync: other.sync,
  };
  await shot(other.page, 'fresh-browser');
  await fresh.close();
  await context.close();
  out.pass =
    out.people.includes('Zed') &&
    out.fileProgress?.unloading === true &&
    out.freshBrowser.people.includes('Zed');
}

if (scenario === 'local') {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-profile-'));
  let context = await chromium.launchPersistentContext(profile, {
    headless: true,
  });
  const s = await startSurvey(context, 'Offline');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, {
    stopWhen: (t) => t.startsWith('Name the people you know'),
  });
  await savesSettled(s.page);
  // Every save from now on fails as it would offline. (Playwright's
  // setOffline does not stop a keepalive request sent while the tab closes.)
  await s.page.evaluate(() => {
    const realFetch = window.fetch;
    window.fetch = (url, options) =>
      options?.body instanceof FormData &&
      options.body.get('action') === 'save-progress'
        ? Promise.reject(new TypeError('Failed to fetch (simulated: offline)'))
        : realFetch(url, options);
  });
  await quickAdd(s.frame, 'Ana');
  await quickAdd(s.frame, 'Zed');
  await sleep(300);
  await s.page.close();
  await sleep(1000);
  out.peopleAfterClose = await people(s.record);
  await context.close(); // localStorage is written to the profile on disk
  const fresh1 = await browser.newContext();
  const before = await reopen(fresh1, s.url);
  out.freshBrowserBeforeReplay = await peopleShown(before.frame, [
    'Ana',
    'Zed',
  ]);
  await fresh1.close();
  context = await chromium.launchPersistentContext(profile, { headless: true });
  const same = await reopen(context, s.url);
  out.sameProfile = {
    people: await peopleShown(same.frame, ['Ana', 'Zed']),
    sync: same.sync,
  };
  await savesSettled(same.page);
  out.sameProfile.saves = (await timings(same.page)).progressSaves ?? 0;
  await shot(same.page, 'same-profile');
  await context.close();
  out.peopleAfterReplay = await people(s.record);
  fs.rmSync(profile, { recursive: true, force: true });
  out.pass =
    !out.peopleAfterClose.includes('Zed') &&
    !out.freshBrowserBeforeReplay.includes('Zed') &&
    out.sameProfile.people.includes('Zed') &&
    out.sameProfile.sync.resume.startsWith('journal:') &&
    out.peopleAfterReplay.includes('Zed');
}

if (scenario === 'idle') {
  const context = await browser.newContext();
  const s = await startSurvey(context, 'Idle');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, {
    stopWhen: (t) => t.startsWith('Name the people you know'),
  });
  await savesSettled(s.page);
  const saves0 = (await timings(s.page)).progressSaves ?? 0;
  await quickAdd(s.frame, 'Ana');
  await sleep(30000);
  out.after30s = {
    saves: ((await timings(s.page)).progressSaves ?? 0) - saves0,
    people: await people(s.record),
  };
  await sleep(35000);
  await savesSettled(s.page);
  out.after65s = {
    saves: ((await timings(s.page)).progressSaves ?? 0) - saves0,
    people: await people(s.record),
  };
  await context.close();
  out.pass =
    out.after30s.saves === 0 &&
    !out.after30s.people.includes('Ana') &&
    out.after65s.saves === 1 &&
    out.after65s.people.includes('Ana');
}

if (scenario === 'second-writer') {
  const ctxA = await browser.newContext();
  const a = await startSurvey(ctxA, 'Twice');
  out.record = a.record;
  await driveSnaaps(a.frame, a.page, {
    stopWhen: (t) => t.startsWith('Name the people you know'),
  });
  await savesSettled(a.page);
  const ctxB = await browser.newContext();
  const b = await reopen(ctxB, a.url);
  out.bOpened = b.sync;
  // A saves first (at the end of the stage).
  await quickAdd(a.frame, 'FromA');
  await toStage(a.frame, a.page, STAGE_5);
  await savesSettled(a.page);
  out.aAfterSave = await syncState(a.page);
  out.peopleAfterA = await people(a.record);
  // B has not seen A's save: its save is refused.
  await quickAdd(b.frame, 'FromB');
  await toStage(b.frame, b.page, STAGE_5);
  await b.frame.getByTestId('nc-conflict').waitFor({ timeout: 15000 });
  out.bConflict = {
    sync: await syncState(b.page),
    text: (await b.frame.getByTestId('nc-conflict').innerText()).replace(
      /\s+/g,
      ' ',
    ),
  };
  out.peopleAfterB = await people(a.record);
  await shot(b.page, '1-refused');
  // B reloads: it continues from A's answers, and may now save.
  await Promise.all([
    b.page.waitForNavigation(),
    b.frame.getByRole('button', { name: 'Reload the page' }).click(),
  ]);
  const b2 = await interviewFrame(b.page);
  await sleep(800);
  out.bAfterReload = {
    at: (await screenText(b2)).slice(0, 50),
    sync: await syncState(b.page),
  };
  await quickAdd(b2, 'FromB2');
  // The prompts of one stage are not save points: B moves on a stage.
  await toStage(b2, b.page, 'Who helps you manage your financial');
  await savesSettled(b.page);
  out.bSavedAfterReload = await syncState(b.page);
  // Now A is the stale one.
  await quickAdd(a.frame, 'FromA2');
  await toStage(a.frame, a.page, 'Who helps you manage your financial');
  await a.frame.getByTestId('nc-conflict').waitFor({ timeout: 15000 });
  out.aRefusedNow = (await syncState(a.page)).conflict;
  out.peopleAtEnd = await people(a.record);
  await ctxA.close();
  await ctxB.close();
  out.pass =
    out.bConflict.sync.conflict &&
    out.peopleAfterB.includes('FromA') &&
    !out.peopleAfterB.includes('FromB') &&
    !out.bSavedAfterReload.conflict &&
    out.aRefusedNow &&
    out.peopleAtEnd.includes('FromB2') &&
    !out.peopleAtEnd.includes('FromA2');
}

if (scenario === 'dataentry') {
  const recordId = `de${Date.now() % 100000}`;
  out.record = recordId;
  await api(project, {
    content: 'record',
    data: JSON.stringify([
      {
        record_id: recordId,
        consent_name: 'Sam',
        consent_agree: '1',
        consent_complete: '2',
      },
    ]),
  });
  const context = await browser.newContext();
  const page = await newPage(context);
  await signIn(page);
  const formUrl = `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${recordId}&page=interview&event_id=${project.event_id}`;
  const launch = async () => {
    await page.goto(formUrl);
    await page.waitForSelector('#nc-launch-btn');
    const label = await page.textContent('#nc-launch-btn');
    await page.click('#nc-launch-btn');
    return { label, frame: await interviewFrame(page) };
  };
  out.screens = [];
  const first = await launch();
  out.firstLabel = first.label;
  const STOP = 'How is this person related to you';
  await driveSnaaps(first.frame, page, {
    onScreen: screenLog(page, recordId, out.screens),
    stopWhen: (t) => t.startsWith(STOP),
  });
  // Leaving the page is a save point (pagehide).
  await page.goto(
    `${BASE}/DataEntry/record_home.php?pid=${project.pid}&id=${recordId}`,
  );
  await sleep(2000);
  out.afterLeaving = {
    ...measure(recordId),
    record: await recordSummary(project, recordId),
  };
  const second = await launch();
  out.resumed = {
    label: second.label,
    at: (await screenText(second.frame)).slice(0, 50),
    sameStage: (await screenText(second.frame)).startsWith(STOP),
  };
  const rest = [];
  out.result = await driveSnaaps(second.frame, page, {
    onScreen: screenLog(page, recordId, rest),
  });
  out.screens.push(...rest.map((l) => ({ ...l, resumed: true })));
  await second.frame
    .getByRole('button', { name: 'Return to the REDCap record' })
    .waitFor({ timeout: 30000 });
  out.final = measure(recordId);
  const rows = await record(project, recordId);
  fs.writeFileSync(
    `${state}/final-dataentry.json`,
    JSON.stringify({ rows, network: await networkFile(project, recordId) }),
  );
  await context.close();
}

if (scenario === 'longitudinal') {
  // A project from scripts/setup_longitudinal.py with SNAAPS_v1.0: each
  // event (wave) has its own interview, saved in its own event.
  const [w1, w2] = Object.keys(project.events);
  const [e1, e2] = Object.values(project.events);
  const recordId = `lg${Date.now() % 100000}`;
  out.record = recordId;
  await api(project, {
    content: 'record',
    data: JSON.stringify([
      {
        record_id: recordId,
        redcap_event_name: w1,
        consent_name: 'Lee',
        consent_agree: '1',
        consent_complete: '2',
      },
    ]),
  });
  const context = await browser.newContext();
  const page = await newPage(context);
  await signIn(page);
  const launch = async (eventId) => {
    await page.goto(
      `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${recordId}&page=interview&event_id=${eventId}`,
    );
    await page.waitForSelector('#nc-launch-btn');
    await page.click('#nc-launch-btn');
    return interviewFrame(page);
  };
  const leave = async () => {
    await page.goto(
      `${BASE}/DataEntry/record_home.php?pid=${project.pid}&id=${recordId}`,
    );
    await sleep(2000);
  };
  const STOP1 = 'How often do you interact';
  const STOP2 = 'Name the people you know';
  await driveSnaaps(await launch(e1), page, {
    stopWhen: (t) => t.startsWith(STOP1),
  });
  await leave();
  out.afterWave1 = await recordSummary(project, recordId);
  await driveSnaaps(await launch(e2), page, {
    stopWhen: (t) => t.startsWith(STOP2),
  });
  await leave();
  out.afterWave2 = await recordSummary(project, recordId);
  out.files = storedFiles(project.pid, recordId);
  out.networks = {
    [w1]: (await networkFile(project, recordId, w1))?.progress,
    [w2]: (await networkFile(project, recordId, w2))?.progress,
  };
  const again = await launch(e1);
  await sleep(800);
  out.resumedWave1 = (await screenText(again)).slice(0, 50);
  out.result = await driveSnaaps(again, page, {});
  await again
    .getByRole('button', { name: 'Return to the REDCap record' })
    .waitFor({ timeout: 30000 });
  out.final = await recordSummary(project, recordId);
  out.audit = auditCount(project.pid, recordId);
  fs.writeFileSync(
    `${state}/final-longitudinal.json`,
    JSON.stringify({
      rows: await record(project, recordId),
      network: await networkFile(project, recordId, w1),
    }),
  );
  await context.close();
  out.pass =
    out.resumedWave1.startsWith(STOP1) &&
    out.final[w1]?.status === '2' &&
    out.final[w2]?.status === '1';
}

if (scenario === 'lock') {
  const context = await browser.newContext();
  const s = await startSurvey(context, 'Locked');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, {
    stopWhen: (t) => t.startsWith('Name the people you know'),
  });
  await savesSettled(s.page);
  const armId = sql(
    `select arm_id from redcap_events_metadata where event_id = ${Number(project.event_id)}`,
  );
  const tryToSave = async (label, lock, unlock) => {
    sql(lock);
    const before = {
      ...measure(s.record),
      network: (await recordSummary(project, s.record))['-']?.network,
    };
    const t0 = await timings(s.page);
    await quickAdd(s.frame, label);
    // The save at the end of the stage.
    await toStage(
      s.frame,
      s.page,
      label === 'Whole' ? STAGE_5 : 'Who helps you manage your financial',
    );
    await savesSettled(s.page);
    const t1 = await timings(s.page);
    const after = {
      ...measure(s.record),
      network: (await recordSummary(project, s.record))['-']?.network,
    };
    sql(unlock);
    return {
      saveErrors: (t1.saveErrors ?? 0) - (t0.saveErrors ?? 0),
      lastSaveError: t1.lastSaveError,
      unchanged:
        before.audit === after.audit &&
        before.network === after.network &&
        before.files.total === after.files.total,
      people: await people(s.record),
    };
  };
  out.wholeRecord = await tryToSave(
    'Whole',
    `insert into redcap_locking_records (project_id, record, arm_id, username, timestamp) values (${project.pid}, '${s.record}', ${armId}, 'admin', now())`,
    `delete from redcap_locking_records where project_id = ${project.pid} and record = '${s.record}'`,
  );
  out.hostInstrument = await tryToSave(
    'Form',
    `insert into redcap_locking_data (project_id, record, event_id, form_name, username, timestamp, instance) values (${project.pid}, '${s.record}', ${project.event_id}, 'interview', 'admin', now(), 1)`,
    `delete from redcap_locking_data where project_id = ${project.pid} and record = '${s.record}'`,
  );
  await context.close();
  out.pass =
    out.wholeRecord.saveErrors > 0 &&
    out.wholeRecord.unchanged &&
    out.hostInstrument.saveErrors > 0 &&
    out.hostInstrument.unchanged;
}

if (scenario === 'delete') {
  const recordId = arg;
  out.record = recordId;
  const table =
    sql(
      `select data_table from redcap_projects where project_id = ${project.pid}`,
    ).trim() || 'redcap_data';
  const dataRows = () =>
    Number(
      sql(
        `select count(*) from ${table} where project_id = ${project.pid} and record = '${recordId}'`,
      ),
    );
  out.before = { ...measure(recordId), dataRows: dataRows() };
  const page = await newPage(await browser.newContext());
  await signIn(page);
  out.deleteStatus = await deleteRecordAsHomePage(page, recordId);
  out.after = { ...measure(recordId), dataRows: dataRows() };
  // Any module log entry, for any record, that contains an answer.
  out.moduleLogWithAnswers = Number(
    sql(
      `select count(*) from redcap_external_modules_log_parameters p join redcap_external_modules_log l on l.log_id = p.log_id where l.project_id = ${project.pid} and p.name in ('progress', 'snapshot')`,
    ),
  );
  out.pass =
    out.after.dataRows === 0 &&
    out.after.files.live === 0 &&
    out.moduleLogWithAnswers === 0;
}

if (scenario === 'export') {
  const rows = await record(project, arg);
  out.record = arg;
  out.rows = rows.length;
  out.summary = await recordSummary(project, arg);
  out.pass = out.summary['-']?.status === '1' && rows.length > 1;
}

if (scenario === 'dag') {
  // Two groups; the record goes into "north", the user into "south".
  const recordId = arg;
  out.record = recordId;
  await api(project, {
    content: 'dag',
    action: 'import',
    data: JSON.stringify([
      { data_access_group_name: 'North', unique_group_name: '' },
      { data_access_group_name: 'South', unique_group_name: '' },
    ]),
  });
  await api(project, {
    content: 'record',
    data: JSON.stringify([
      { record_id: recordId, redcap_data_access_group: 'north' },
    ]),
  });
  const user = `nc_dag_${project.pid}`;
  sql(
    `insert ignore into redcap_user_information (username, user_email, user_firstname, user_lastname, super_user) values ('${user}', '${user}@redcap.test', 'DAG', 'Tester', 0)`,
  );
  const forms = Object.fromEntries(
    JSON.parse(
      JSON.stringify(await api(project, { content: 'instrument' })),
    ).map((f) => [f.instrument_name, 1]),
  );
  out.userImport = await api(project, {
    content: 'user',
    data: JSON.stringify([
      {
        username: user,
        data_export: 1,
        api_export: 1,
        forms,
        forms_export: forms,
      },
    ]),
  });
  out.dagMapping = await api(project, {
    content: 'userDagMapping',
    action: 'import',
    data: JSON.stringify([
      { username: user, redcap_data_access_group: 'south' },
    ]),
  });
  const token = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  sql(
    `update redcap_user_rights set api_token = '${token}' where project_id = ${project.pid} and username = '${user}'`,
  );
  const asUser = await api({ token }, { content: 'record', type: 'flat' });
  out.exportAsOtherGroup = Array.isArray(asUser)
    ? asUser.filter((r) => r.record_id === recordId).length
    : asUser;
  // REDCap's own pages, as that user ("View project as user").
  const page = await newPage(await browser.newContext());
  await signIn(page);
  await page.goto(`${BASE}/UserRights/index.php?pid=${project.pid}`);
  await page.waitForSelector('#impersonate-user-select');
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST'),
    page.selectOption('#impersonate-user-select', user),
  ]);
  await sleep(800);
  await page.goto(
    `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${recordId}&page=interview&event_id=${project.event_id}`,
  );
  out.dataEntryAsOtherGroup = {
    interviewOffered: (await page.locator('#nc-launch-btn').count()) > 0,
    text: (await page.locator('body').innerText())
      .replace(/\s+/g, ' ')
      .match(
        /[^.]*(data access group|does not exist|not have access)[^.]*\./i,
      )?.[0],
  };
  await shot(page, 'other-group');
  // Clean up the user's rights and account.
  sql(
    `delete from redcap_user_rights where project_id = ${project.pid} and username = '${user}'`,
  );
  sql(`delete from redcap_user_information where username = '${user}'`);
  out.pass =
    out.exportAsOtherGroup === 0 && !out.dataEntryAsOtherGroup.interviewOffered;
}

if (scenario === 'measure') {
  out.record = arg;
  out.measure = measure(arg);
  out.projectFiles = storedFiles(project.pid);
  out.summary = await recordSummary(project, arg);
}

if (scenario === 'step-close') {
  // Moving to another stage without changing anything, then closing the tab
  // at once: the save sent while the tab closes contains the new stage.
  const context = await browser.newContext();
  const s = await startSurvey(context, 'Stepper');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, {
    stopWhen: (t) => t.startsWith('Name the people you know'),
  });
  await savesSettled(s.page);
  const saves0 = (await timings(s.page)).progressSaves ?? 0;
  await toStage(s.frame, s.page, STAGE_5);
  out.savesAfterStageChange =
    ((await timings(s.page)).progressSaves ?? 0) - saves0;
  await s.page.close();
  await sleep(2000);
  out.fileProgress = (await networkFile(project, s.record))?.progress;
  const fresh = await browser.newContext();
  const other = await reopen(fresh, s.url);
  out.resumedAt = other.at.slice(0, 60);
  await fresh.close();
  await context.close();
  out.pass =
    out.savesAfterStageChange === 0 &&
    out.fileProgress?.unloading === true &&
    out.resumedAt.includes(STAGE_5);
}

if (scenario === 'close-in-flight') {
  const context = await browser.newContext();
  const s = await startSurvey(context, 'Holder');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, {
    stopWhen: (t) => t.startsWith('Name the people you know'),
  });
  await savesSettled(s.page);
  await quickAdd(s.frame, 'Ana');
  await quickAdd(s.frame, 'Zed');
  // The next ordinary save goes to a server that never answers, so it stays
  // on the wire and never reaches REDCap. (Playwright does not see the
  // keepalive request sent while the page closes, so that one goes to REDCap.)
  const blackHole = http.createServer(() => {});
  await new Promise((resolve) => blackHole.listen(0, '127.0.0.1', resolve));
  const sink = `http://127.0.0.1:${blackHole.address().port}/`;
  let held = 0;
  let onHeld;
  const heldNow = new Promise((resolve) => (onHeld = resolve));
  await context.route('**/*', async (route) => {
    const request = route.request();
    const body = request.method() === 'POST' ? (request.postData() ?? '') : '';
    if (held || !body.includes('save-progress')) return route.fallback();
    held += 1;
    onHeld();
    return route.continue({ url: sink });
  });
  await s.page.evaluate(() => {
    void document.getElementById('nc-frame').contentWindow.NC_SAVE_NOW();
  });
  await Promise.race([heldNow, sleep(10000)]);
  out.heldOrdinarySave = held === 1;
  out.savesInFlightBeforeClose = (await timings(s.page)).savesInFlight;
  await s.page.close(); // pagehide: the interview saves with `unloading`
  await sleep(3000);
  blackHole.closeAllConnections();
  blackHole.close();
  out.people = await people(s.record);
  out.fileProgress = (await networkFile(project, s.record))?.progress;
  const fresh = await browser.newContext();
  const other = await reopen(fresh, s.url);
  out.freshBrowser = {
    at: other.at.slice(0, 40),
    people: await peopleShown(other.frame, ['Ana', 'Zed']),
  };
  await fresh.close();
  await context.close();
  out.pass =
    out.heldOrdinarySave &&
    out.savesInFlightBeforeClose === 1 &&
    out.people.includes('Zed') &&
    out.fileProgress?.unloading === true &&
    out.freshBrowser.people.includes('Zed');
}

if (scenario === 'finish-resume') {
  const END = 'You have reached the end of the interview';
  const context = await browser.newContext();
  const s = await startSurvey(context, 'Finisher');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, { stopWhen: (t) => t.includes(END) });
  await savesSettled(s.page);
  await s.page.close();
  await sleep(2000);
  out.fileProgress = (await networkFile(project, s.record))?.progress;
  await context.close();

  const fresh = await browser.newContext();
  const b = await reopen(fresh, s.url);
  out.resumed = { at: b.at.slice(0, 60), sync: b.sync };
  out.result = await driveSnaaps(b.frame, b.page);
  await b.page.waitForSelector('text=How easy was the interview?', {
    timeout: 30000,
  });
  await shot(b.page, 'finished');
  const rows = await record(project, s.record);
  out.ncStatus = rows.find((r) => r.nc_status !== '')?.nc_status;
  const network = await networkFile(project, s.record);
  out.finish = network?.finish ?? null;
  out.finalProgress = network?.progress;
  await fresh.close();
  out.pass =
    out.resumed.at.includes(END) &&
    out.resumed.sync.seq === 0 &&
    out.result === 'finished' &&
    out.ncStatus === '2' &&
    out.finish !== null;
}

if (scenario === 'legacy-prepare') {
  const context = await browser.newContext();
  const s = await startSurvey(context, 'Legacy');
  out.record = s.record;
  await driveSnaaps(s.frame, s.page, {
    stopWhen: (t) => t.startsWith('How often do you interact'),
  });
  // The earlier version saves every change within 1.5 s.
  await sleep(4000);
  out.entries = legacyProgressEntries(project.pid, s.record);
  out.summary = await recordSummary(project, s.record);
  const file = `${state}/legacy.json`;
  const prepared = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : [];
  prepared.push({ record: s.record, url: s.url });
  fs.writeFileSync(file, JSON.stringify(prepared));
  await context.close();
}

if (scenario === 'legacy-migrate') {
  // Run with this version, after legacy-prepare has made two records with
  // log entries and the second record has been deleted. The first request
  // (here, the participant's survey link) moves the first record's
  // interview into the record and removes both entries.
  const [kept, gone] = JSON.parse(
    fs.readFileSync(`${state}/legacy.json`, 'utf8'),
  );
  const allEntries = () =>
    Number(
      sql(
        `select count(*) from redcap_external_modules_log where project_id = ${project.pid} and message = 'nc-progress'`,
      ),
    );
  const moduleId = sql(
    "select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'",
  );
  const flag = () =>
    sql(
      `select value from redcap_external_module_settings where external_module_id = ${moduleId} and project_id = ${project.pid} and \`key\` = 'legacy-progress-moved'`,
    );
  const moves = () =>
    Number(
      sql(
        `select count(*) from redcap_external_modules_log where project_id = ${project.pid} and message = 'Network Canvas: unfinished interviews moved into records'`,
      ),
    );
  out.before = {
    entries: allEntries(),
    keptRecord: await recordSummary(project, kept.record),
    goneRecordRows: (await record(project, gone.record)).length,
    flag: flag(),
  };
  const context = await browser.newContext();
  const r = await reopen(context, kept.url);
  out.afterFirstRequest = {
    entries: allEntries(),
    flag: flag(),
    moves: moves(),
    keptRecord: await recordSummary(project, kept.record),
    fileProgress: (await networkFile(project, kept.record))?.progress,
  };
  out.resumed = {
    at: r.at.slice(0, 50),
    sync: r.sync,
    people: await r.frame
      .getByRole('button', { name: /^(Ana|Ben|Cara|Dev|Eve)$/ })
      .count(),
  };
  await shot(r.page, 'resumed');
  await keyboardDrag(
    r.frame,
    r.page,
    r.frame.getByRole('button', { name: 'Cara', exact: true }).first(),
    'Monthly',
  );
  await toStage(r.frame, r.page, 'How is this person related to you');
  await savesSettled(r.page);
  out.afterSave = {
    summary: await recordSummary(project, kept.record),
    people: await people(kept.record),
    moves: moves(),
  };
  await context.close();
  out.pass =
    out.before.entries === 2 &&
    !out.before.flag &&
    out.afterFirstRequest.entries === 0 &&
    !!out.afterFirstRequest.flag &&
    out.afterFirstRequest.moves === 1 &&
    out.resumed.at.startsWith('How often do you interact') &&
    out.resumed.people === 5 &&
    out.afterSave.people.length === 5 &&
    out.afterSave.moves === 1;
}

console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/saving-${scenario}.json`,
  JSON.stringify(out, null, 1),
);
await browser.close();
