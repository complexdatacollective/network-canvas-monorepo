// Save & Return Later WITH a return code (REDCap's default, and setup_demo's).
// Needs a project made with `setup_demo.py <fixes.netcanvas> <state> --asi`
// (scripts/fixes-protocol.ts makes the protocol; ids.json in the state dir).
//
//   node e2e/returncode.mjs <state-dir> <screenshots-dir> <phase> [...]
//
// Phases, run in order (state kept in <state-dir>/returncode.json):
//   start   public link -> consent (with an email address) -> ego form ->
//           adds Ana on the composer -> the browser is closed (no Exit)
//   links   the ASI's interview link and its survey queue link both reopen
//           the interview where it was left, without a return code
//   pages   Participant List, Record Status Dashboard and record home show
//           the interview as in progress (the module's display-only marker)
//   exit    from the interview link: Save and return later -> the dialog ->
//           REDCap's page with the return code (and the emailed link)
//   code    the link asks for the code; the code resumes the interview,
//           which is finished; the response is complete
import fs from 'node:fs';

import { chromium } from 'playwright';

import {
  BASE,
  linksIn,
  loadProject,
  mailpitWait,
  record,
  signIn,
  sql,
} from './lib.mjs';

const [state, shots, ...phases] = process.argv.slice(2);
const project = loadProject(state);
const ids = JSON.parse(fs.readFileSync(`${state}/ids.json`, 'utf8'));
const file = `${state}/returncode.json`;
const out = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, 'utf8'))
  : {};
const browser = await chromium.launch({ headless: true });
let n = out.shotNumber ?? 1;
const shot = (page, what, full = false) =>
  page.screenshot({
    path: `${shots}/returncode-${String(n++).padStart(2, '0')}-${what}.png`,
    fullPage: full,
  });
const newPage = async () =>
  (
    await browser.newContext({ viewport: { width: 1440, height: 900 } })
  ).newPage();

const responseRow = (rec) => {
  const [firstSubmit, completion, code] = sql(
    `select ifnull(r.first_submit_time,'NULL'), ifnull(r.completion_time,'NULL'), ifnull(r.return_code,'NULL') ` +
      `from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id ` +
      `where p.survey_id = ${project.surveys.interview} and r.record = '${rec}' order by r.response_id desc limit 1`,
  ).split('\t');
  return { firstSubmit, completion, returnCode: code };
};
const interview = async (page) => {
  const frame = await (
    await page.waitForSelector('#nc-frame', { timeout: 30000 })
  ).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  await page.waitForTimeout(800);
  return frame;
};
const onScreen = async (frame) => ({
  composer: await frame
    .getByTestId('network-composer')
    .isVisible()
    .catch(() => false),
  ana: await frame
    .getByRole('button', { name: 'Ana', exact: true })
    .isVisible()
    .catch(() => false),
});

try {
  for (const phase of phases) {
    console.log('phase', phase);
    if (phase === 'start') {
      out.email = `rc-${Date.now() % 100000}@example.test`;
      const page = await newPage();
      await page.goto(project.public_survey);
      await page.fill('input[name="consent_name"]', 'Uma');
      await page.fill('input[name="consent_email"]', out.email);
      await page.check('input[name="consent_agree___radio"][value="1"]');
      await page.click('button[name="submit-btn-saverecord"]');
      const frame = await interview(page);
      out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
      await frame
        .locator(`[data-field-name="${ids.egoName}"]`)
        .getByRole('textbox')
        .fill('Uma');
      await frame.getByRole('button', { name: 'Next Step' }).click();
      await frame.getByTestId('network-composer').waitFor();
      await frame
        .getByRole('button', { name: 'Add node', exact: true })
        .click();
      const input = frame.getByTestId('add-node-input').getByRole('textbox');
      await input.fill('Ana');
      await input.press('Enter');
      await frame.getByRole('button', { name: 'Ana', exact: true }).waitFor();
      const saves = await page.evaluate(
        () => window.NC_TIMINGS.progressSaves ?? 0,
      );
      await page.waitForFunction(
        (k) => (window.NC_TIMINGS.progressSaves ?? 0) > k,
        saves,
        { timeout: 15000 },
      );
      await page.waitForTimeout(2000);
      await page.context().close();
      out.afterClose = responseRow(out.record);
    }
    if (phase === 'links') {
      const asi = await mailpitWait(out.email, /Your Network Canvas interview/);
      const links = linksIn(asi.html);
      out.asiLink = links.find((l) => /surveys\/\?s=/.test(l));
      out.queueLink = links.find((l) => /surveys\/\?sq=/.test(l));
      let page = await newPage();
      await page.goto(out.asiLink);
      out.asiOpens = {
        askedForCode: (await page.locator('input[name="__code"]').count()) > 0,
      };
      if (!out.asiOpens.askedForCode)
        Object.assign(out.asiOpens, await onScreen(await interview(page)));
      await shot(page, 'asi-link-resumes');
      await page.context().close();
      page = await newPage();
      await page.goto(out.queueLink);
      await page.waitForSelector('text=Your social network');
      out.queueRow = (
        await page
          .locator('tr', { hasText: 'Your social network' })
          .first()
          .innerText()
      ).replace(/\s+/g, ' ');
      await shot(page, 'queue');
      await Promise.all([
        page.waitForNavigation(),
        page
          .locator('tr', { hasText: 'Your social network' })
          .first()
          .getByRole('button')
          .first()
          .click(),
      ]);
      out.queueOpens = {
        askedForCode: (await page.locator('input[name="__code"]').count()) > 0,
      };
      if (!out.queueOpens.askedForCode)
        Object.assign(out.queueOpens, await onScreen(await interview(page)));
      await shot(page, 'queue-link-resumes');
      await page.context().close();
      out.afterLinks = responseRow(out.record);
    }
    if (phase === 'pages') {
      const page = await newPage();
      await signIn(page);
      const s = project.surveys.interview;
      out.markers = {};
      const look = async (name, url, wait) => {
        await page.goto(url);
        await page.waitForSelector(wait, { timeout: 20000 });
        await page.waitForTimeout(1500);
        out.markers[name] = await page.evaluate(() =>
          [...document.querySelectorAll('[data-nc-marker]')].map((e) =>
            `${e.getAttribute('data-nc-marker')} ${e.getAttribute('title') ?? ''}`.trim(),
          ),
        );
        await shot(page, name);
      };
      await look(
        'participant-list',
        `${BASE}/Surveys/invite_participants.php?participant_list=1&pid=${project.pid}&survey_id=${s}&event_id=${project.event_id}`,
        '#participant_table, table',
      );
      await look(
        'dashboard',
        `${BASE}/DataEntry/record_status_dashboard.php?pid=${project.pid}`,
        '#record_status_table, table',
      );
      await look(
        'record-home',
        `${BASE}/DataEntry/record_home.php?pid=${project.pid}&id=${out.record}`,
        '#event_grid_table, table',
      );
      await page.context().close();
    }
    if (phase === 'exit') {
      const page = await newPage();
      await page.goto(out.asiLink);
      const frame = await interview(page);
      await frame.getByRole('button', { name: 'Settings' }).click();
      await frame.getByTestId('exit-button').click();
      const dialog = frame
        .getByRole('alertdialog')
        .or(frame.getByRole('dialog', { name: /save and return|exit/i }))
        .first();
      await dialog.waitFor();
      await page.waitForTimeout(600);
      out.exitDialog = (await dialog.innerText()).replace(/\s+/g, ' ');
      await shot(page, 'exit-dialog');
      await Promise.all([
        page.waitForNavigation({ timeout: 30000 }),
        dialog.getByRole('button', { name: 'Save and return later' }).click(),
      ]);
      await page.waitForSelector('#return_continue_form', { timeout: 30000 });
      out.code = await page
        .locator('#return_continue_form input[name="__code"]')
        .inputValue();
      out.returnPage = (await page.locator('#return_instructions').innerText())
        .replace(/\s+/g, ' ')
        .slice(0, 500);
      await shot(page, 'return-code-page', true);
      await page.context().close();
      out.afterExit = responseRow(out.record);
      const mail = await mailpitWait(
        out.email,
        /^(?!Your Network Canvas interview)/,
      ).catch(() => null);
      out.returnEmail = mail
        ? { subject: mail.subject, containsCode: mail.text.includes(out.code) }
        : null;
    }
    if (phase === 'code') {
      const page = await newPage();
      await page.goto(out.asiLink);
      await page.waitForSelector('input[name="__code"]', { timeout: 30000 });
      out.linkAsksForCode = true;
      await shot(page, 'link-asks-for-code');
      await page.fill('#return_code_form input[name="__code"]', out.code);
      await Promise.all([
        page.waitForNavigation(),
        page
          .locator(
            '#return_code_form button, #return_code_form input[type=submit]',
          )
          .first()
          .click(),
      ]);
      const frame = await interview(page);
      out.afterCode = await onScreen(frame);
      await shot(page, 'resumed-after-code');
      await frame.getByRole('button', { name: 'Next Step' }).click();
      const finish = frame.getByRole('button', { name: 'Finish' }).first();
      await finish.waitFor({ timeout: 20000 });
      await finish.click();
      const dialog = frame.getByRole('dialog');
      await dialog.waitFor();
      await dialog.getByRole('button', { name: 'Finish', exact: true }).click();
      await page.waitForSelector('text=How easy was the interview?', {
        timeout: 30000,
      });
      await page.context().close();
      out.afterFinish = responseRow(out.record);
      const base =
        (await record(project, out.record)).find(
          (r) => !r.redcap_repeat_instrument,
        ) ?? {};
      out.saved = {
        nc_status: base.nc_status,
        interview_complete: base.interview_complete,
      };
    }
  }
} catch (e) {
  out.error = String(e).slice(0, 800);
}
out.shotNumber = n;
fs.writeFileSync(file, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
