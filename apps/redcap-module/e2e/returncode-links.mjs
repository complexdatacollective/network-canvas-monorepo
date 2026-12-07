// After the switch to return codes (scripts/require_return_code.py): each
// record's interview survey link still opens what it should. Opens the link
// headlessly, waits for the interview (or REDCap's code prompt or its
// completed page), and closes it without touching anything.
//
//   node e2e/returncode-links.mjs <state-dir> [screenshot-prefix-path]
import { chromium } from 'playwright';

import { api, loadProject, sql } from './lib.mjs';

const [state, shotPrefix] = process.argv.slice(2);
const project = loadProject(state);
const records = sql(
  `select distinct r.record from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${project.surveys.interview} order by r.record`,
)
  .split('\n')
  .filter(Boolean);
const browser = await chromium.launch({ headless: true });
const out = [];
for (const rec of records) {
  const link = await api(project, {
    content: 'surveyLink',
    instrument: 'interview',
    record: rec,
    format: 'json',
  });
  const row = sql(
    `select ifnull(r.first_submit_time,'NULL'), ifnull(r.completion_time,'NULL') from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${project.surveys.interview} and r.record = '${rec}' order by r.response_id desc limit 1`,
  );
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 900 } })
  ).newPage();
  await page.goto(String(link).trim());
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
        : 'interview opens';
    }),
    page
      .waitForSelector('input[name="__code"]', { timeout: 45000 })
      .then(() => 'asks for a return code'),
  ]).catch(
    async () =>
      `other: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 120)}`,
  );
  const saves = await page
    .evaluate(() => window.NC_TIMINGS?.progressSaves ?? 0)
    .catch(() => 0);
  if (shotPrefix)
    await page.screenshot({ path: `${shotPrefix}-record-${rec}.png` });
  await page.context().close();
  out.push({
    record: rec,
    response: row.replaceAll('\t', ' / '),
    opens: what,
    progressSavesWhileOpen: saves,
  });
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
