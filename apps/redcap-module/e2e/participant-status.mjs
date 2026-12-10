// What REDCap shows for an interview in progress, and what the participant's
// own links do. Needs a project made with setup_demo.py ... --save-return --asi
// (add --return-without-code for the module to record a partial response).
//
//   node e2e/participant-status.mjs <state> <shots> <first-NN> <label> [--finish] [--probe-settings]
//
// 1. A participant starts from the public link, names Ana, closes the browser.
// 2. Participant List, Record Status Dashboard, record home page and the
//    Survey Queue (screenshots, and what each shows for the interview).
// 3. The ASI link and the Participant List link are opened again, and the
//    Survey Queue's button is used.
// --finish          the interview is finished through the queue, and the
//                   Participant List and dashboard are shown again.
// --probe-settings  a partial response is written by SQL (as a module that
//                   ignored the survey settings would), and the ASI link is
//                   opened with Save & Return Later on without the
//                   return-without-code option, and with Save & Return Later
//                   off. The survey settings are restored afterwards.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSnaaps, quickAdd } from './drive.mjs';
import {
  BASE,
  linksIn,
  loadProject,
  mailpitWait,
  saveNow,
  signIn,
  sql,
} from './lib.mjs';

const [state, shots, firstNN, label, ...flags] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const surveyId = project.surveys.interview;
const STOP = 'Name the people you know';
let nn = Number(firstNN);
const browser = await chromium.launch({ headless: true });
const out = { pid, label };
const email = `status-${label}-${Date.now() % 100000}@example.test`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage() {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  return { context, page: await context.newPage() };
}
const shot = async (page, what, fullPage = false) => {
  const name = `participant-list-${String(nn++).padStart(2, '0')}-${label}-${what}.png`;
  await page.screenshot({ path: `${shots}/${name}`, fullPage });
  return name;
};
function responseRow(rec) {
  const row = sql(
    `select ifnull(r.first_submit_time,'NULL'), ifnull(r.completion_time,'NULL'), ifnull(r.return_code,'NULL') ` +
      `from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id ` +
      `where p.survey_id = ${surveyId} and r.record = '${rec}' order by r.response_id desc limit 1`,
  );
  const [firstSubmit, completion, returnCode] = row.split('\t');
  return {
    firstSubmit,
    completion,
    returnCode: returnCode === 'NULL' ? null : 'set',
  };
}

/** Open a participant link and say what REDCap showed. */
async function reopen(url, what) {
  const { context, page } = await newPage();
  await page.goto(url);
  const seen = await Promise.race([
    page
      .waitForSelector('#nc-frame', { timeout: 30000 })
      .then(() => 'interview'),
    page
      .waitForSelector('input[name="__code"]:visible', { timeout: 30000 })
      .then(() => 'asks for return code'),
    page
      .waitForSelector('text=You have partially completed this survey', {
        timeout: 30000,
      })
      .then(() => 'partially completed: start over'),
    page
      .waitForSelector(
        'text=/already completed|has been closed|not a participant/i',
        { timeout: 30000 },
      )
      .then(() => 'closed or completed'),
  ]).catch(() => 'nothing recognised');
  const result = { seen };
  if (seen === 'interview') {
    const frame = await (await page.$('#nc-frame')).contentFrame();
    await frame
      .getByRole('button', { name: 'Next Step' })
      .waitFor({ timeout: 60000 });
    await sleep(500);
    result.sameRecord =
      (await page.evaluate(() => window.NC_REDCAP_HOST.record)) === out.record;
    result.ana = await frame
      .getByRole('option', { name: 'Ana' })
      .first()
      .isVisible()
      .catch(() => false);
  } else {
    result.text = (await page.locator('body').innerText())
      .replace(/\s+/g, ' ')
      .slice(0, 200);
  }
  result.screenshot = await shot(page, what);
  await context.close();
  return result;
}

async function redcapPages(admin, what) {
  const res = {};
  // Participant List
  await admin.goto(
    `${BASE}/Surveys/invite_participants.php?participant_list=1&pid=${pid}&survey_id=${surveyId}&event_id=${project.event_id}`,
  );
  const row = admin.locator('tr', { hasText: email }).last();
  await row.waitFor();
  res.participantList = {
    icon: (
      await row
        .locator('img[src*="stop_gray"], img[src*="circle_"]')
        .first()
        .getAttribute('src')
    )
      ?.split('/')
      .pop(),
    moduleMarker: await row
      .locator('img[src*="stop_gray"], img[src*="circle_"]')
      .first()
      .getAttribute('data-nc-marker'),
    link: await row
      .locator('a[href*="surveys/?s="]')
      .first()
      .getAttribute('href', { timeout: 2000 })
      .catch(() => null),
    rowText: (await row.innerText()).replace(/\s+/g, ' '),
  };
  await row.scrollIntoViewIfNeeded();
  res.participantList.screenshot = await shot(
    admin,
    `${what}-participant-list`,
  );
  // Record Status Dashboard
  await admin.goto(`${BASE}/DataEntry/record_status_dashboard.php?pid=${pid}`);
  const cell = admin
    .locator(
      `a.rc-rsd-status-link[href*="id=${out.record}&page=interview&"] img`,
    )
    .first();
  await cell.waitFor();
  res.dashboard = {
    icon: (await cell.getAttribute('src')).split('/').pop(),
    moduleMarker: await cell.getAttribute('data-nc-marker'),
  };
  res.dashboard.screenshot = await shot(admin, `${what}-dashboard`);
  // Record home page
  await admin.goto(
    `${BASE}/DataEntry/record_home.php?pid=${pid}&id=${out.record}`,
  );
  const homeIcon = admin
    .locator(`a[href*="page=interview"] img[src*="circle_"]`)
    .first();
  await homeIcon.waitFor();
  res.recordHome = {
    icon: (await homeIcon.getAttribute('src')).split('/').pop(),
    moduleMarker: await homeIcon.getAttribute('data-nc-marker'),
  };
  res.recordHome.screenshot = await shot(admin, `${what}-record-home`);
  return res;
}

async function queue(what) {
  const { context, page } = await newPage();
  await page.goto(out.asi.queueLink);
  await page.waitForSelector('text=Your social network');
  const row = page.locator('tr', { hasText: 'Your social network' }).first();
  const res = { row: (await row.innerText()).replace(/\s+/g, ' ') };
  res.screenshot = await shot(page, `${what}-survey-queue`);
  return { ...res, context, page, rowLocator: row };
}

try {
  // 1. Start, name Ana, close.
  {
    const { context, page } = await newPage();
    await page.goto(project.public_survey);
    await page.fill('input[name="consent_name"]', 'Uma');
    await page.fill('input[name="consent_email"]', email);
    await page.check('input[name="consent_agree___radio"][value="1"]');
    await page.click('button[name="submit-btn-saverecord"]');
    const frame = await (
      await page.waitForSelector('#nc-frame', { timeout: 60000 })
    ).contentFrame();
    await frame
      .getByRole('button', { name: 'Next Step' })
      .waitFor({ timeout: 60000 });
    await driveSnaaps(frame, page, { stopWhen: (t) => t.includes(STOP) });
    out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
    out.responseAtStart = responseRow(out.record);
    await quickAdd(frame, 'Ana');
    await saveNow(page);
    await context.close();
    out.responseInProgress = responseRow(out.record);
    out.formStatus = sql(
      `select ifnull(max(value),'none') from redcap_data2 where project_id = ${pid} and record = '${out.record}' and field_name = 'interview_complete'`,
    );
  }
  const asi = await mailpitWait(email, /Your Network Canvas interview/);
  const links = linksIn(asi.html);
  out.asi = {
    surveyLink: links.find((l) => /surveys\/\?s=/.test(l)),
    queueLink: links.find((l) => /surveys\/\?sq=/.test(l)),
  };

  // 2. REDCap's pages.
  const { context: adminCtx, page: admin } = await newPage();
  await signIn(admin);
  out.inProgress = await redcapPages(admin, 'in-progress');
  out.participantListLinkIsAsiLink =
    out.inProgress.participantList.link === out.asi.surveyLink;
  const q = await queue('in-progress');
  out.inProgress.queue = { row: q.row, screenshot: q.screenshot };

  // 3. The links again.
  out.reopen = {
    asiLink: await reopen(out.asi.surveyLink, 'reopen-asi-link'),
  };
  if (out.inProgress.participantList.link && !out.participantListLinkIsAsiLink)
    out.reopen.participantListLink = await reopen(
      out.inProgress.participantList.link,
      'reopen-participant-list-link',
    );
  {
    const { page, rowLocator: row } = q;
    await Promise.all([
      page.waitForNavigation(),
      row.getByRole('button').first().click(),
    ]);
    const frame = await (
      await page.waitForSelector('#nc-frame', { timeout: 30000 })
    ).contentFrame();
    await frame
      .getByRole('button', { name: 'Next Step' })
      .waitFor({ timeout: 60000 });
    await sleep(500);
    out.reopen.queueButton = {
      sameRecord:
        (await page.evaluate(() => window.NC_REDCAP_HOST.record)) ===
        out.record,
      ana: await frame
        .getByRole('option', { name: 'Ana' })
        .first()
        .isVisible()
        .catch(() => false),
      screenshot: await shot(page, 'reopen-queue-button'),
    };
    if (flags.includes('--finish')) {
      await driveSnaaps(frame, page, { people: ['Ben'], family: null });
      await page.waitForSelector('text=How easy was the interview?', {
        timeout: 30000,
      });
    }
    await q.context.close();
  }
  out.responseAfterReopen = responseRow(out.record);

  if (flags.includes('--finish')) {
    out.responseAfterFinish = responseRow(out.record);
    out.finished = await redcapPages(admin, 'finished');
    const q2 = await queue('finished');
    out.finished.queue = { row: q2.row, screenshot: q2.screenshot };
    await q2.context.close();
  }

  if (flags.includes('--probe-settings')) {
    const settings = sql(
      `select concat(save_and_return, ' ', save_and_return_code_bypass) from redcap_surveys where survey_id = ${surveyId}`,
    );
    out.probe = { originalSettings: settings };
    try {
      sql(
        `update redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id ` +
          `set r.first_submit_time = now() where p.survey_id = ${surveyId} and r.record = '${out.record}' and r.first_submit_time is null and r.completion_time is null`,
      );
      out.probe.response = responseRow(out.record);
      sql(
        `update redcap_surveys set save_and_return = 1, save_and_return_code_bypass = 0 where survey_id = ${surveyId}`,
      );
      out.probe.saveReturnWithCode = await reopen(
        out.asi.surveyLink,
        'probe-partial-save-return-with-code',
      );
      sql(
        `update redcap_surveys set save_and_return = 0, save_and_return_code_bypass = 0 where survey_id = ${surveyId}`,
      );
      out.probe.noSaveReturn = await reopen(
        out.asi.surveyLink,
        'probe-partial-no-save-return',
      );
      sql(
        `update redcap_surveys set save_and_return = 1, save_and_return_code_bypass = 1 where survey_id = ${surveyId}`,
      );
      out.probe.saveReturnWithoutCode = await reopen(
        out.asi.surveyLink,
        'probe-partial-save-return-without-code',
      );
      out.probe.inProgressPages = await redcapPages(admin, 'probe-partial');
    } finally {
      const [sar, bypass] = settings.split(' ');
      sql(
        `update redcap_surveys set save_and_return = ${Number(sar)}, save_and_return_code_bypass = ${Number(bypass)} where survey_id = ${surveyId}`,
      );
      out.probe.settingsRestored = sql(
        `select concat(save_and_return, ' ', save_and_return_code_bypass) from redcap_surveys where survey_id = ${surveyId}`,
      );
    }
  }
  await adminCtx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/participant-status-${label}.json`,
  JSON.stringify(out, null, 1),
);
