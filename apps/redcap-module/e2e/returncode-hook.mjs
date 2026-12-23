// The proposed hook redcap_module_survey_requires_return_code, on a survey
// that requires a return code (Save & Return Later without "return without a
// code"). A participant's own links reopen the interview in progress; the
// public link, the return code page, a non-interview survey and a finished
// interview still behave as REDCap does without the module.
//
// Cross-sectional project: setup_demo.py --asi (interview: Save & Return
// Later with a return code). Longitudinal project: setup_longitudinal.py.
//
//   node e2e/returncode-hook.mjs <state> <shots-dir> [--longitudinal]
import { chromium } from 'playwright';

import { driveSnaaps, quickAdd } from './drive.mjs';
import {
  api,
  linksIn,
  loadProject,
  mailpitWait,
  saveNow,
  sql,
} from './lib.mjs';

const [state, shots, mode] = process.argv.slice(2);
const longitudinal = mode === '--longitudinal';
const project = loadProject(state);
const email = `hook-e-${Date.now() % 100000}@example.test`;
const browser = await chromium.launch({ headless: true });
const out = { longitudinal };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
process.on('exit', (code) => {
  if (code !== 0) console.log(JSON.stringify(out, null, 1));
});

const responseRow = (surveyId, rec, eventId) =>
  sql(
    `select concat(ifnull(r.first_submit_time,'NULL'),' | ',ifnull(r.completion_time,'NULL'),' | ',if(r.return_code is null,'no code','code'),' | ',if(p.participant_email is null,'public row','participant row')) from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${surveyId} and r.record = '${rec}'${eventId ? ` and p.event_id = ${eventId}` : ''} order by r.response_id desc`,
  );

async function newPage() {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  return ctx.newPage();
}

/** What a link opens: the interview, REDCap's code prompt, or other text. */
async function opens(page, url, shotName) {
  await page.goto(url);
  const what = await Promise.race([
    page.waitForSelector('#nc-frame', { timeout: 45000 }).then(async (el) => {
      const frame = await el.contentFrame();
      await frame
        .getByRole('button', { name: 'Next Step' })
        .or(frame.getByTestId('nc-error'))
        .first()
        .waitFor({ timeout: 45000 });
      return (await frame.getByTestId('nc-error').count())
        ? 'interview error'
        : 'interview';
    }),
    page
      .waitForSelector('input[name="__code"]', { timeout: 45000 })
      .then(() => 'asks for return code'),
  ]).catch(
    async () =>
      `other: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160)}`,
  );
  if (shotName) await page.screenshot({ path: `${shots}/${shotName}.png` });
  return what;
}

async function interviewShows(page, name) {
  const frame = await (await page.$('#nc-frame')).contentFrame();
  return frame
    .getByRole('option', { name })
    .first()
    .waitFor({ state: 'visible', timeout: 20000 })
    .then(() => true)
    .catch(() => false);
}

// 1. Public link -> consent -> the queue starts the interview (the
//    participant's own link) -> name Ben -> saved (marks the response started).
{
  const page = await newPage();
  await page.goto(project.public_survey);
  await page.fill('input[name="consent_name"]', 'Vic');
  await page.fill('input[name="consent_email"]', email);
  await page.check('input[name="consent_agree___radio"][value="1"]');
  await page.click('button[name="submit-btn-saverecord"]');
  const frame = await (
    await page.waitForSelector('#nc-frame', { timeout: 60000 })
  ).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  if (!longitudinal) {
    await driveSnaaps(frame, page, {
      stopWhen: (t) => t.includes('Name the people you know'),
    });
  } else {
    for (let i = 0; i < 100; i++) {
      const t = await frame.locator('main').first().innerText();
      if (/Who are the people who are important to you/.test(t)) break;
      await sleep(200);
    }
  }
  out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
  out.queueUrl = page.url();
  await quickAdd(frame, 'Ben');
  await saveNow(page);
  await sleep(500);
  await page.context().close();
}
const ev1 = longitudinal ? project.events.wave_1_arm_1 : null;
out.interviewResponse = responseRow(project.surveys.interview, out.record, ev1);

// 2. The participant's own links reopen the interview without the code.
const linkOf = async (instrument, event) =>
  String(
    await api(project, {
      content: 'surveyLink',
      instrument,
      record: out.record,
      ...(event ? { event } : {}),
    }),
  ).trim();
const interviewLink = await linkOf(
  'interview',
  longitudinal ? 'wave_1_arm_1' : null,
);
out.ownLinks = {};
{
  const page = await newPage();
  out.ownLinks.recordSurveyLink = await opens(
    page,
    interviewLink,
    'hook-e-01-own-link',
  );
  out.ownLinks.benShown = await interviewShows(page, 'Ben');
  await page.context().close();
}
{
  const page = await newPage();
  out.ownLinks.queueRedirectUrl = await opens(page, out.queueUrl);
  await page.context().close();
}
{
  // The Survey Queue page's button for the interview.
  const sqLink = String(
    await api(project, {
      content: 'surveyQueueLink',
      record: out.record,
    }),
  ).trim();
  const page = await newPage();
  await page.goto(sqLink);
  const btn = page
    .getByRole('button', { name: /Begin survey|Continue survey/ })
    .first();
  out.ownLinks.queueButtonText = (await btn.innerText().catch(() => '')).trim();
  await page.screenshot({ path: `${shots}/hook-e-02-queue.png` });
  await Promise.all([page.waitForLoadState('load'), btn.click()]);
  out.ownLinks.queueButton = await opens(
    page,
    page.url(),
    'hook-e-03-queue-button',
  );
  await page.context().close();
}
if (!longitudinal && project.asi) {
  const asi = await mailpitWait(email, /Your Network Canvas interview/);
  const link = linksIn(asi.html).find((l) => /surveys\/\?s=/.test(l));
  const page = await newPage();
  out.ownLinks.asiEmail = await opens(page, link, 'hook-e-04-asi-link');
  await page.context().close();
}
{
  // Control: the same link with External Module hooks turned off for the
  // request (the framework's own switch) goes to the return code page.
  const page = await newPage();
  out.ownLinks.sameLinkHooksOff = await opens(
    page,
    `${interviewLink}&disable-external-module-hooks`,
    'hook-e-05a-hooks-off',
  );
  await page.context().close();
}
{
  // Asking for the return code page explicitly still shows it.
  const page = await newPage();
  out.ownLinks.explicitReturnPage = await opens(
    page,
    `${interviewLink}&__return=1`,
    'hook-e-05-explicit-return-page',
  );
  await page.context().close();
}

// 3. A survey that is not the interview, in the same project: its own link
//    still asks for the return code once the response is started.
if (!longitudinal) {
  sql(
    `update redcap_surveys set save_and_return = 1, save_and_return_code_bypass = 0 where survey_id = ${project.surveys.followup}`,
  );
  const link = await linkOf('followup');
  const page = await newPage();
  await page.goto(link);
  await page.check('input[name="followup_q___radio"][value="2"]');
  await Promise.all([
    page.waitForLoadState('load'),
    page.click('button[name="submit-btn-savereturnlater"]'),
  ]);
  await sleep(500);
  await page.context().close();
  out.followupResponse = responseRow(project.surveys.followup, out.record);
  const page2 = await newPage();
  out.otherSurveyOwnLink = await opens(
    page2,
    link,
    'hook-e-06-followup-own-link',
  );
  await page2.context().close();
}

// 4. The public link (consent, the first instrument): a visitor who saved
//    with Save & Return Later must still enter the code.
if (!longitudinal) {
  sql(
    `update redcap_surveys set save_and_return = 1, save_and_return_code_bypass = 0 where survey_id = ${project.surveys.consent}`,
  );
  const page = await newPage();
  await page.goto(project.public_survey);
  await page.fill('input[name="consent_name"]', 'Pub');
  await Promise.all([
    page.waitForLoadState('load'),
    page.click('button[name="submit-btn-savereturnlater"]'),
  ]);
  await sleep(500);
  const code = await page
    .locator('#return_code_completed_survey_div input, input.staticInput')
    .first()
    .inputValue()
    .catch(() => '');
  out.publicSaved = { codeShown: code !== '' };
  await page.screenshot({ path: `${shots}/hook-e-07-public-saved.png` });
  await page.context().close();
  const pubRecord = sql(
    `select r.record from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${project.surveys.consent} and p.participant_email is null and r.first_submit_time is not null and r.completion_time is null order by r.response_id desc limit 1`,
  );
  out.publicSaved.record = pubRecord;
  const page2 = await newPage();
  await page2.goto(project.public_survey);
  out.publicLinkAgain = {
    nameFieldEmpty:
      (await page2.inputValue('input[name="consent_name"]')) === '',
    returningWidget: await page2
      .getByText(/Returning\?/)
      .count()
      .then((n) => n > 0),
  };
  await page2.screenshot({ path: `${shots}/hook-e-08-public-link-again.png` });
  out.publicLinkAgain.returnPage = await opens(
    page2,
    `${project.public_survey}&__return=1`,
    'hook-e-09-public-return-page',
  );
  await page2.context().close();
  sql(
    `update redcap_surveys set save_and_return = 0 where survey_id = ${project.surveys.consent}`,
  );
}

// 5. Save & Return Later off on the interview survey: REDCap would offer only
//    "Start over" for the started response; the hook is asked here too, so
//    the participant's own link reopens the interview
//    (e2e/resume-without-save-return.mjs covers this case in full).
if (!longitudinal) {
  sql(
    `update redcap_surveys set save_and_return = 0 where survey_id = ${project.surveys.interview}`,
  );
  const page = await newPage();
  out.saveReturnOff = await opens(page, interviewLink, 'hook-e-10-sr-off');
  await page.context().close();
  sql(
    `update redcap_surveys set save_and_return = 1, save_and_return_code_bypass = 0 where survey_id = ${project.surveys.interview}`,
  );
}

// 6. Longitudinal: the Wave 2 interview, started and reopened.
if (longitudinal) {
  const link2 = await linkOf('interview', 'wave_2_arm_1');
  const page = await newPage();
  out.wave2 = { first: await opens(page, link2, 'hook-e-11-wave2-first') };
  if (out.wave2.first === 'interview') {
    const frame = await (await page.$('#nc-frame')).contentFrame();
    await sleep(1500);
    await frame.getByRole('button', { name: 'Next Step' }).click();
    await frame.getByTestId('quick-add-toggle').waitFor({ timeout: 30000 });
    await quickAdd(frame, 'Eve');
    await saveNow(page);
    await sleep(500);
  }
  await page.context().close();
  out.wave2.response = responseRow(
    project.surveys.interview,
    out.record,
    project.events.wave_2_arm_1,
  );
  const page2 = await newPage();
  out.wave2.reopen = await opens(page2, link2, 'hook-e-12-wave2-reopen');
  out.wave2.eveShown = await interviewShows(page2, 'Eve');
  await page2.context().close();
  const page3 = await newPage();
  out.wave1Reopen = await opens(page3, interviewLink, 'hook-e-13-wave1-reopen');
  out.wave1BenShown = await interviewShows(page3, 'Ben');
  await page3.context().close();
}

console.log(JSON.stringify(out, null, 1));
await browser.close();
