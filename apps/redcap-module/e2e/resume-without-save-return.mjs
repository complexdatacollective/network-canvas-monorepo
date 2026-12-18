// The proposed hook redcap_module_survey_requires_return_code on a survey
// WITHOUT Save & Return Later. REDCap offers only "Start over" when a
// participant's own link opens a started response; the module's answer lets
// the link reopen the interview in progress instead. The public link, a
// survey the module does not run and the same link with External Module
// hooks turned off still behave as REDCap does without the module.
//
// Module project: setup_demo.py --no-save-return. Plain project (--plain): the
// same setup with the module disabled; only the non-module survey is checked.
//
//   node e2e/resume-without-save-return.mjs <state> <shots-dir> [--plain]
import { chromium } from 'playwright';

import { driveSnaaps, quickAdd } from './drive.mjs';
import { api, loadProject, saveNow, sql } from './lib.mjs';

const [state, shots, mode] = process.argv.slice(2);
const plain = mode === '--plain';
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const out = { plain };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
process.on('exit', (code) => {
  if (code !== 0) console.log(JSON.stringify(out, null, 1));
});

const responseRow = (surveyId, rec) =>
  sql(
    `select concat(ifnull(r.first_submit_time,'NULL'),' | ',ifnull(r.completion_time,'NULL'),' | ',if(r.return_code is null,'no code','code'),' | ',if(p.participant_email is null,'public row','participant row')) from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${surveyId} and r.record = '${rec}' order by r.response_id desc`,
  );

async function newPage() {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  return ctx.newPage();
}

/** What a link opens: the interview, REDCap's "Start over" page, or other text. */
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
      .waitForSelector('form[action*="__startover=1"]', { timeout: 45000 })
      .then(() => 'start over'),
    page
      .waitForSelector('input[name="__code"]', { timeout: 45000 })
      .then(() => 'asks for return code'),
    page
      .waitForSelector('#questiontable', { timeout: 45000 })
      .then(
        async () =>
          `survey form: ${page.url().includes('__page__') ? 'page' : 'first page'}`,
      ),
  ]).catch(
    async () =>
      `other: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160)}`,
  );
  if (shotName) await page.screenshot({ path: `${shots}/${shotName}.png` });
  return what;
}

async function interviewShows(page, name) {
  const el = await page.$('#nc-frame');
  if (!el) return false;
  const frame = await el.contentFrame();
  return frame
    .getByRole('option', { name })
    .first()
    .waitFor({ state: 'visible', timeout: 20000 })
    .then(() => true)
    .catch(() => false);
}

const linkOf = async (instrument, rec) =>
  String(
    await api(project, { content: 'surveyLink', instrument, record: rec }),
  ).trim();

if (!plain) {
  // 1. Public link -> consent -> the queue starts the interview (the
  //    participant's own link) -> name Ben -> saved.
  {
    const page = await newPage();
    await page.goto(project.public_survey);
    await page.fill('input[name="consent_name"]', 'Vic');
    await page.fill(
      'input[name="consent_email"]',
      `j-${Date.now() % 100000}@example.test`,
    );
    await page.check('input[name="consent_agree___radio"][value="1"]');
    await page.click('button[name="submit-btn-saverecord"]');
    const frame = await (
      await page.waitForSelector('#nc-frame', { timeout: 60000 })
    ).contentFrame();
    await driveSnaaps(frame, page, {
      stopWhen: (t) => t.includes('Name the people you know'),
    });
    out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
    out.queueUrl = page.url();
    await quickAdd(frame, 'Ben');
    await saveNow(page);
    await sleep(500);
    await page.context().close();
  }
  out.interviewResponse = responseRow(project.surveys.interview, out.record);
  const interviewLink = await linkOf('interview', out.record);

  // 2. The participant's own link reopens the interview with Ben; naming Cal
  //    there is saved too, and a third opening shows both.
  {
    const page = await newPage();
    out.ownLink = await opens(page, interviewLink, 'j-01-own-link');
    out.benShown = await interviewShows(page, 'Ben');
    if (out.ownLink === 'interview') {
      const frame = await (await page.$('#nc-frame')).contentFrame();
      await quickAdd(frame, 'Cal');
      await saveNow(page);
      await sleep(500);
    }
    await page.context().close();
  }
  {
    const page = await newPage();
    out.ownLinkAgain = await opens(page, interviewLink, 'j-02-own-link-again');
    out.benAndCalShown =
      (await interviewShows(page, 'Ben')) &&
      (await interviewShows(page, 'Cal'));
    await page.context().close();
  }
  {
    const page = await newPage();
    out.queueRedirect = await opens(page, out.queueUrl, 'j-03-queue-redirect');
    await page.context().close();
  }
  out.interviewResponseAfter = responseRow(
    project.surveys.interview,
    out.record,
  );

  // 3. Control: the same link with External Module hooks turned off for the
  //    request (the framework's own switch) gets REDCap's "Start over" page.
  {
    const page = await newPage();
    out.sameLinkHooksOff = await opens(
      page,
      `${interviewLink}&disable-external-module-hooks`,
      'j-04-hooks-off-start-over',
    );
    out.sameLinkHooksOffText = (
      await page
        .locator('h4')
        .first()
        .innerText()
        .catch(() => '')
    ).trim();
    await page.context().close();
  }

  // 4. The public link still opens a new, empty consent survey.
  {
    const page = await newPage();
    out.publicLink = await opens(page, project.public_survey, 'j-05-public');
    out.publicNameEmpty =
      (await page
        .inputValue('input[name="consent_name"]')
        .catch(() => null)) === '';
    await page.context().close();
  }
} else {
  const status = await api(project, {
    content: 'record',
    data: JSON.stringify([{ record_id: 'j-plain-1', consent_name: 'Pat' }]),
  });
  out.record = 'j-plain-1';
  out.imported = status;
}

// 5. A survey the module does not run (followup, made two pages): answer
//    page 1, go to page 2 (REDCap marks the response started), leave. The
//    participant's own link then offers REDCap's "Start over", as before.
{
  sql(
    `update redcap_surveys set question_by_section = 1 where survey_id = ${project.surveys.followup}`,
  );
  sql(
    `update redcap_metadata set element_preceding_header = 'More' where project_id = ${project.pid} and field_name = 'followup_comment'`,
  );
  const link = await linkOf('followup', out.record);
  const page = await newPage();
  out.followupFirstOpen = await opens(page, link);
  await page.check('input[name="followup_q___radio"][value="1"]');
  await Promise.all([
    page.waitForNavigation(),
    page.click('button[name="submit-btn-saverecord"]'),
  ]);
  out.followupAfterPage1 = await page
    .waitForSelector('textarea[name="followup_comment"]', { timeout: 20000 })
    .then(() => 'page 2')
    .catch(() => 'not page 2');
  await page.context().close();
  out.followupResponse = responseRow(project.surveys.followup, out.record);
  const page2 = await newPage();
  out.followupReopen = await opens(
    page2,
    link,
    plain ? 'j-07-plain-followup-start-over' : 'j-06-followup-start-over',
  );
  out.followupReopenText = (
    await page2
      .locator('h4')
      .first()
      .innerText()
      .catch(() => '')
  ).trim();
  await page2.context().close();
}

console.log(JSON.stringify(out, null, 1));
await browser.close();
