// REDCap's own ways back into the interview survey. Needs a project made with
//   setup_demo.py ... --save-return --asi
//
//   node e2e/returning.mjs <state-dir> <screenshots-dir>
//
// 1. A participant starts from the public link (consent survey, with their
//    email address), adds Ana, and closes the browser without saving and
//    returning. The Automated Survey Invitation sent when the consent survey
//    was completed has their interview link and their survey queue link.
// 2. (a) The ASI's interview link opens the interview where they left it.
// 3. (a) A Participant List invitation (composed and sent from REDCap's page,
//    delivered by REDCap's cron) does the same.
// 4. (b) The survey queue link lists the interview as not completed; "Begin
//    survey" resumes it; after the interview is finished the queue shows it
//    as completed.
// 5. (c) A second participant uses the interview's "Exit interview", which
//    hands over to REDCap's Save & Return Later: REDCap shows the return code
//    and emails the link. The link asks for the code, then the interview
//    resumes, and it can be finished.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSnaaps, quickAdd } from './drive.mjs';
import {
  BASE,
  interviewFrame,
  linksIn,
  loadProject,
  mailpitClear,
  mailpitWait,
  record,
  screenText,
  signIn,
  sql,
} from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const interviewSurvey = project.surveys.interview;
const STOP = 'Name the people you know';
const browser = await chromium.launch({ headless: true });
const out = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (page, name) =>
  page.screenshot({ path: `${shots}/returning-${name}.png`, fullPage: true });
const stamp = Date.now() % 100000;
const p1 = `participant1-${stamp}@example.test`;
const p2 = `participant2-${stamp}@example.test`;

function responseRow(rec) {
  const row = sql(
    `select ifnull(r.first_submit_time,'NULL'), ifnull(r.completion_time,'NULL'), if(r.return_code is null,'no','yes') ` +
      `from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id ` +
      `where p.survey_id = ${interviewSurvey} and r.record = '${rec}' order by r.response_id desc limit 1`,
  );
  const [firstSubmit, completion, hasReturnCode] = row.split('\t');
  return { firstSubmit, completion, hasReturnCode };
}

async function newPage() {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  return { context, page: await context.newPage() };
}

async function consentAndInterview(page, name, email) {
  await page.goto(project.public_survey);
  await page.fill('input[name="consent_name"]', name);
  await page.fill('input[name="consent_email"]', email);
  await page.check('input[name="consent_agree___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  const frame = await interviewFrame(page);
  await driveSnaaps(frame, page, { stopWhen: (t) => t.includes(STOP) });
  return frame;
}

async function people(frame, names) {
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

async function waitForSave(page) {
  const n = await page.evaluate(() => window.NC_TIMINGS.progressSaves ?? 0);
  await page.waitForFunction(
    (k) => (window.NC_TIMINGS.progressSaves ?? 0) > k,
    n,
    { timeout: 15000 },
  );
}

await mailpitClear();

// 1. Participant 1 starts, adds Ana, closes the browser.
{
  const { context, page } = await newPage();
  const frame = await consentAndInterview(page, 'Uma', p1);
  out.p1 = {
    record: await page.evaluate(() => window.NC_REDCAP_HOST.record),
    interviewUrl: page.url(),
  };
  await quickAdd(frame, 'Ana');
  await waitForSave(page);
  await shot(page, '1-p1-before-close');
  await context.close();
  out.p1.responseAfterClose = responseRow(out.p1.record);
}

// The ASI that the consent survey's completion triggered.
const asi = await mailpitWait(p1, /Your Network Canvas interview/);
const asiLinks = linksIn(asi.html);
out.asi = {
  subject: asi.subject,
  surveyLink: asiLinks.find((l) => /surveys\/\?s=/.test(l)),
  queueLink: asiLinks.find((l) => /surveys\/\?sq=/.test(l)),
};

// 2. (a) The ASI's interview link.
{
  const { context, page } = await newPage();
  await page.goto(out.asi.surveyLink);
  const frame = await interviewFrame(page);
  await sleep(500);
  out.asiLinkOpens = {
    sameRecord:
      (await page.evaluate(() => window.NC_REDCAP_HOST.record)) ===
      out.p1.record,
    at: (await screenText(frame)).slice(0, 50),
    people: await people(frame, ['Ana']),
    askedForReturnCode: false,
  };
  await shot(page, '2-asi-link-resumes');
  await context.close();
}

// 3. (a) A Participant List invitation, composed on REDCap's own page.
{
  const { context, page } = await newPage();
  await signIn(page);
  await page.goto(
    `${BASE}/Surveys/invite_participants.php?participant_list=1&pid=${project.pid}&survey_id=${interviewSurvey}&event_id=${project.event_id}`,
  );
  await shot(page, '3-participant-list');
  out.participantListRow = (
    await page.locator('tr', { hasText: p1 }).first().innerText()
  ).replace(/\s+/g, ' ');
  await page.click('#sendEmailsBtn');
  const dialog = page.locator('#emailPart');
  await dialog.waitFor({ state: 'visible' });
  // The dialog lists the participants with checkboxes; choose participant 1 only.
  // The innermost row with the address (the dialog is laid out in tables too).
  const box = dialog
    .locator('tr', { hasText: p1 })
    .last()
    .locator('input[type=checkbox]');
  await box.waitFor({ state: 'visible' });
  await box.check();
  await page.fill('#emailTitle', 'Please continue your interview');
  await shot(page, '3-compose');
  await page
    .locator('.ui-dialog')
    .filter({ has: dialog })
    .getByRole('button', { name: 'Send Invitations' })
    .click();
  await page.waitForTimeout(3000);
  await shot(page, '3-sent');
  out.compose = {
    queued: sql(
      `select count(*) from redcap_surveys_scheduler_queue where record = '${out.p1.record}' and status = 'QUEUED'`,
    ),
  };
  await context.close();
  const t0 = Date.now();
  const mail = await mailpitWait(p1, /Please continue your interview/, {
    timeout: 180000,
  });
  out.compose.deliveredAfterMs = Date.now() - t0; // REDCap's cron sends it
  const link = linksIn(mail.html).find((l) => /surveys\/\?s=/.test(l));
  const v = await newPage();
  await v.page.goto(link);
  const frame = await interviewFrame(v.page);
  await sleep(500);
  out.compose.linkOpens = {
    sameLinkAsAsi: link === out.asi.surveyLink,
    sameRecord:
      (await v.page.evaluate(() => window.NC_REDCAP_HOST.record)) ===
      out.p1.record,
    people: await people(frame, ['Ana']),
  };
  await shot(v.page, '3-invitation-link-resumes');
  await v.context.close();
}

// 4. (b) The survey queue link.
{
  const { context, page } = await newPage();
  await page.goto(out.asi.queueLink);
  await page.waitForSelector('text=Your social network');
  const rowText = async () =>
    (
      await page
        .locator('tr', { hasText: 'Your social network' })
        .first()
        .innerText()
    ).replace(/\s+/g, ' ');
  out.queue = { before: await rowText() };
  await shot(page, '4-queue-before');
  await Promise.all([
    page.waitForNavigation(),
    page
      .locator('tr', { hasText: 'Your social network' })
      .first()
      .getByRole('button')
      .first()
      .click(),
  ]);
  const frame = await interviewFrame(page);
  await sleep(500);
  out.queue.resumed = {
    people: await people(frame, ['Ana']),
    sameRecord:
      (await page.evaluate(() => window.NC_REDCAP_HOST.record)) ===
      out.p1.record,
  };
  out.queue.finish = await driveSnaaps(frame, page, {
    people: ['Ben'],
    family: null,
  });
  await page.waitForSelector('text=How easy was the interview?', {
    timeout: 30000,
  });
  await page.goto(out.asi.queueLink);
  await page.waitForSelector('text=Your social network');
  out.queue.after = await rowText();
  await shot(page, '4-queue-after');
  out.queue.response = responseRow(out.p1.record);
  await context.close();
}

// 5. (c) Save & Return Later from inside the interview.
{
  const { context, page } = await newPage();
  const frame = await consentAndInterview(page, 'Vic', p2);
  out.p2 = { record: await page.evaluate(() => window.NC_REDCAP_HOST.record) };
  await quickAdd(frame, 'Ben');
  await waitForSave(page);
  await frame.getByRole('button', { name: 'Settings' }).click();
  await frame.getByTestId('exit-button').click();
  const dialog = frame.getByRole('dialog', { name: 'Exit interview' });
  await dialog.waitFor();
  out.p2.exitDialog = (await dialog.innerText()).replace(/\s+/g, ' ');
  await shot(page, '5-exit-dialog');
  await Promise.all([
    page.waitForNavigation({ timeout: 30000 }),
    dialog.getByRole('button', { name: /exit/i }).last().click(),
  ]);
  await page.waitForSelector('#return_continue_form', { timeout: 30000 });
  out.p2.returnCodeShown = await page
    .locator('#return_continue_form input[name="__code"]')
    .inputValue();
  out.p2.returnPage = (await page.locator('#return_instructions').innerText())
    .replace(/\s+/g, ' ')
    .slice(0, 400);
  await shot(page, '5-return-code');
  await context.close();
  out.p2.responseAfterSaveReturn = responseRow(out.p2.record);
  const data =
    (await record(project, out.p2.record)).find(
      (r) => !r.redcap_repeat_instrument,
    ) ?? {};
  out.p2.hostFieldsAfterSaveReturn = {
    nc_status: data.nc_status,
    nc_session_id: Boolean(data.nc_session_id),
    nc_module_version: data.nc_module_version,
  };

  const mail = await mailpitWait(p2, /^(?!Your Network Canvas interview)/);
  out.p2.returnEmail = {
    subject: mail.subject,
    containsCode: mail.text.includes(out.p2.returnCodeShown),
  };
  const link = linksIn(mail.html).find((l) => /surveys\/\?s=/.test(l));
  const v = await newPage();
  await v.page.goto(link);
  await v.page.waitForSelector('input[name="__code"]', { timeout: 30000 });
  out.p2.linkAsksForCode = true;
  out.p2.interviewBeforeCode = await v.page.locator('#nc-frame').count();
  await shot(v.page, '5-link-asks-for-code');
  await v.page.fill(
    '#return_code_form input[name="__code"]',
    out.p2.returnCodeShown,
  );
  await Promise.all([
    v.page.waitForNavigation(),
    v.page
      .locator('#return_code_form button, #return_code_form input[type=submit]')
      .first()
      .click(),
  ]);
  const f2 = await interviewFrame(v.page);
  await sleep(500);
  out.p2.resumed = {
    people: await people(f2, ['Ben']),
    at: (await screenText(f2)).slice(0, 50),
  };
  await shot(v.page, '5-resumed-after-code');
  out.p2.finish = await driveSnaaps(f2, v.page, {
    people: ['Ana'],
    family: null,
  });
  await v.page.waitForSelector('text=How easy was the interview?', {
    timeout: 30000,
  });
  await v.context.close();
  out.p2.responseAfterFinish = responseRow(out.p2.record);
  const rows = await record(project, out.p2.record);
  const base = rows.find((r) => !r.redcap_repeat_instrument) ?? {};
  out.p2.saved = {
    nc_status: base.nc_status,
    interview_complete: base.interview_complete,
    people: rows
      .filter((r) => r.redcap_repeat_instrument === 'nc_node_person')
      .map((r) => r.person_name),
  };
}

out.pass = {
  asiLink:
    out.asiLinkOpens.sameRecord && out.asiLinkOpens.people.includes('Ana'),
  invitation:
    out.compose.linkOpens.sameRecord &&
    out.compose.linkOpens.people.includes('Ana'),
  queue:
    /Begin survey/i.test(out.queue.before) &&
    out.queue.resumed.people.includes('Ana') &&
    /Completed/i.test(out.queue.after),
  saveAndReturn:
    Boolean(out.p2.returnCodeShown) &&
    out.p2.interviewBeforeCode === 0 &&
    out.p2.resumed.people.includes('Ben') &&
    out.p2.saved.nc_status === '2' &&
    out.p2.saved.people.includes('Ben'),
};
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/returning-run.json`, JSON.stringify(out, null, 1));
await browser.close();
