// The interview on the project's first instrument, opened from the public
// survey link (needs a REDCap with the @CREATE-RECORD-ON-OPEN action tag;
// project from setup_demo.py --host-first).
//
// 1. The public link opens the interview at once: REDCap has created the
//    record and moved to the record's own survey link.
// 2. The interview saves into that record; a fresh browser on the same link
//    resumes it at the same stage, and finishing continues to the follow-up.
// 3. Opening the public link again makes a new record.
// 4. Without the tag on the instrument (--untagged), the public link creates
//    no record and the module shows its old message.
//
//   node e2e/host-first.mjs <state-dir> <screenshots-dir> [--untagged]
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSnaaps } from './drive.mjs';
import {
  api,
  interviewFrame,
  record,
  saveNow,
  screenText,
  sql,
} from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const untagged = process.argv.includes('--untagged');
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const STOP = 'which people both know each other';
const publicHash = new URL(project.public_survey).searchParams.get('s');
const recordIds = async () =>
  (
    await api(project, { content: 'record', type: 'flat', fields: 'record_id' })
  ).map((r) => r.record_id);
const out = { before: await recordIds() };
const browser = await chromium.launch({ headless: true });

if (untagged) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(project.public_survey);
  await page.waitForLoadState('load');
  out.url = page.url();
  out.stayedOnPublicLink =
    new URL(page.url()).searchParams.get('s') === publicHash;
  out.message = (
    await page
      .locator('.alert-danger')
      .first()
      .innerText()
      .catch(() => '')
  ).trim();
  out.frame = (await page.$('#nc-frame')) !== null;
  out.after = await recordIds();
  await page.screenshot({ path: `${shots}/untagged-public.png` });
  await context.close();
} else {
  // 1 + 2a: public link -> interview at once, then up to the sociogram.
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    const t0 = Date.now();
    await page.goto(project.public_survey);
    const frame = await interviewFrame(page);
    out.firstStageMs = Date.now() - t0;
    out.url = page.url();
    out.movedToPrivateLink =
      new URL(page.url()).searchParams.get('s') !== publicHash;
    out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
    out.recordsAfterOpen = await recordIds();
    out.responseRows = sql(
      `select concat_ws('|', p.participant_email is null, r.record, ifnull(r.first_submit_time,'-'), ifnull(r.completion_time,'-')) from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${project.surveys.interview} and r.record = '${out.record}'`,
    );
    const logTable = sql(
      `select log_event_table from redcap_projects where project_id = ${project.pid}`,
    );
    out.log = sql(
      `select concat_ws('|', description, user) from ${logTable} where project_id = ${project.pid} and pk = '${out.record}' order by log_event_id`,
    );
    await page.screenshot({ path: `${shots}/host-first-1-opened.png` });
    out.part1 = await driveSnaaps(frame, page, {
      stopWhen: (t) => t.includes(STOP),
    });
    await saveNow(page);
    await page.waitForTimeout(1500);
    out.savedStatus = (await record(project, out.record))[0]?.nc_status;
    await context.close();
  }
  // 2b: same link, fresh browser: resumes.
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    await page.goto(out.url);
    const frame = await interviewFrame(page);
    await page.waitForTimeout(800);
    out.resumedAtStop = (await screenText(frame)).includes(STOP);
    out.resumedRecord = await page.evaluate(() => window.NC_REDCAP_HOST.record);
    await page.screenshot({ path: `${shots}/host-first-2-resumed.png` });
    out.part2 = await driveSnaaps(frame, page, {});
    await page.waitForSelector('text=How easy was the interview?', {
      timeout: 30000,
    });
    out.landedOnFollowup = true;
    const row = (await record(project, out.record))[0] ?? {};
    out.finished = {
      nc_status: row.nc_status,
      interview_complete: row.interview_complete,
      timestamp: row.interview_timestamp,
    };
    await context.close();
  }
  // 3: the public link again makes another record.
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(project.public_survey);
    await interviewFrame(page);
    out.secondRecord = await page.evaluate(() => window.NC_REDCAP_HOST.record);
    await context.close();
  }
  // 4: a Participant List link (no record yet) keeps its own link and
  // participant row, and gets a record when it is opened.
  {
    const hash = `G${Date.now().toString(36).toUpperCase()}`.slice(0, 10);
    sql(
      `insert into redcap_surveys_participants (survey_id, event_id, participant_email, hash) values (${project.surveys.interview}, ${project.event_id}, 'listed@example.test', '${hash}')`,
    );
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(
      `${new URL(project.public_survey).origin}/redcap/surveys/?s=${hash}`,
    );
    await interviewFrame(page);
    out.participantList = {
      sameLink: new URL(page.url()).searchParams.get('s') === hash,
      record: await page.evaluate(() => window.NC_REDCAP_HOST.record),
      rows: sql(
        `select concat_ws('|', p.participant_email, r.record, ifnull(r.first_submit_time,'-')) from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.hash = '${hash}'`,
      ),
    };
    await context.close();
  }
  out.after = await recordIds();
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/host-first-run.json`, JSON.stringify(out, null, 1));
await browser.close();
