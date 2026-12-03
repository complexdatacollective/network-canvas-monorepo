// The interview's exit button, which a survey with Save & Return Later labels
// "Save and return later", hands over to REDCap's Save & Return Later when the
// survey also allows returning without a return code: REDCap's page, then the
// ASI link opens the interview again. Project: setup_demo.py --save-return
// --return-without-code --asi.
// Use a protocol in the current schema (for example, the gallery's SNAAPS
// migrated once to schema 9): an interview with a protocol in an earlier
// schema cannot resume (README, "Known limitations").
//   node e2e/exit-without-code.mjs <state> <shots> <NN>
import { chromium } from 'playwright';

import { driveSnaaps, quickAdd } from './drive.mjs';
import { linksIn, loadProject, mailpitWait, saveNow, sql } from './lib.mjs';

const [state, shots, nn] = process.argv.slice(2);
const project = loadProject(state);
const email = `exit-${Date.now() % 100000}@example.test`;
const browser = await chromium.launch({ headless: true });
const out = {};
const shot = (page, n, what) =>
  page.screenshot({ path: `${shots}/participant-list-${n}-after-${what}.png` });
const responseRow = (rec) =>
  sql(
    `select concat(ifnull(r.first_submit_time,'NULL'),' | ',ifnull(r.completion_time,'NULL'),' | ',if(r.return_code is null,'no code','code')) from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${project.surveys.interview} and r.record = '${rec}' order by r.response_id desc limit 1`,
  );
{
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await ctx.newPage();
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
  await driveSnaaps(frame, page, {
    stopWhen: (t) => t.includes('Name the people you know'),
  });
  out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
  await quickAdd(frame, 'Ben');
  await saveNow(page);
  await frame.getByTestId('exit-button').click();
  const dialog = frame.getByRole('dialog', { name: 'Save and return later' });
  await dialog.waitFor();
  await Promise.all([
    page.waitForNavigation({ timeout: 30000 }),
    dialog.getByRole('button', { name: 'Save and return later' }).click(),
  ]);
  await page.waitForLoadState('load');
  await page.waitForTimeout(500);
  out.redcapPage = (await page.locator('body').innerText())
    .replace(/\s+/g, ' ')
    .slice(0, 400);
  out.codeShown = await page.locator('input[name="__code"]').count();
  await shot(page, nn, 'exit-save-and-return-page');
  await ctx.close();
}
out.response = responseRow(out.record);
const asi = await mailpitWait(email, /Your Network Canvas interview/);
const link = linksIn(asi.html).find((l) => /surveys\/\?s=/.test(l));
{
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await ctx.newPage();
  await page.goto(link);
  const frame = await (
    await page.waitForSelector('#nc-frame', { timeout: 30000 })
  ).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  await page.waitForTimeout(500);
  out.reopened = {
    sameRecord:
      (await page.evaluate(() => window.NC_REDCAP_HOST.record)) === out.record,
    ben: await frame
      .getByRole('option', { name: 'Ben' })
      .first()
      .isVisible()
      .catch(() => false),
    askedForCode: false,
  };
  await shot(page, Number(nn) + 1, 'exit-then-asi-link-resumes');
  await ctx.close();
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
