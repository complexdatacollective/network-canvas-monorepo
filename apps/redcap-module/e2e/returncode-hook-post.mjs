// After the hook let a participant's own link reopen the interview without
// its return code: the next request (REDCap's Save & Return Later, through
// the interview's exit button) still works on the same record and response,
// and REDCap's page shows the return code (the survey's own setting).
//
//   node e2e/returncode-hook-post.mjs <state> <shots-dir> <record>
import { chromium } from 'playwright';

import { api, interviewFrame, loadProject, sql } from './lib.mjs';

const [state, shots, rec] = process.argv.slice(2);
const project = loadProject(state);
const rows = () =>
  sql(
    `select concat(r.response_id,' | ',ifnull(r.first_submit_time,'NULL'),' | ',ifnull(r.completion_time,'NULL')) from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${project.surveys.interview} and r.record = '${rec}'`,
  );
const out = {
  before: rows(),
  records: sql(
    `select count(distinct record) from redcap_record_list where project_id = ${project.pid}`,
  ),
};
const link = String(
  await api(project, {
    content: 'surveyLink',
    instrument: 'interview',
    record: rec,
  }),
).trim();
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
await page.goto(link);
const frame = await interviewFrame(page);
out.recordOnPage = await page.evaluate(() => window.NC_REDCAP_HOST.record);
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
  .slice(0, 300);
out.returnCodeShown = await page
  .locator('input.staticInput, #return_code_completed_survey_div input')
  .first()
  .inputValue()
  .then((v) => v !== '')
  .catch(() => false);
await page.screenshot({
  path: `${shots}/hook-e-20-save-return-after-hook.png`,
});
out.after = rows();
out.recordsAfter = sql(
  `select count(distinct record) from redcap_record_list where project_id = ${project.pid}`,
);
console.log(JSON.stringify(out, null, 1));
await browser.close();
