// The proposed redcap_module_survey_settings_saved hook: a researcher (a
// project user with Design rights, not an administrator) changes the
// interview survey in the Online Designer so that it requires a return code,
// and the module clears its partial-response marks at once. Needs a project
// from setup_demo.py --return-without-code --asi with at least one interview
// that e2e/exit-without-code.mjs left marked, and <state>/researcher.json.
//
//   node e2e/survey-settings-hook.mjs <state> <step> [shots-dir]
//
// Steps:
//   control  bypass off by SQL (no hook): the marks stay and the link asks
//            for a return code; then bypass back on by SQL.
//   ui-off   bypass off on the survey settings page (Surveys/edit_info.php).
//   ui-on    bypass on again on the same page.
//   csv-off  bypass off through the Online Designer's "Upload survey
//            settings" CSV (Classes/SurveySettings.php import).
//   sql-off  bypass off by SQL (no hook), then the links: the module's
//            redcap_every_page_before_render fallback clears the mark when
//            the participant opens the link.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { api, BASE, loadProject, sql } from './lib.mjs';

const [state, step, shots] = process.argv.slice(2);
const project = loadProject(state);
const { pid } = project;
const survey = project.surveys.interview;
const researcher = JSON.parse(
  fs.readFileSync(`${state}/researcher.json`, 'utf8'),
);

const settings = () =>
  sql(
    `select concat(save_and_return, '/', save_and_return_code_bypass) from redcap_surveys where survey_id = ${survey}`,
  );
const marks = () =>
  Object.fromEntries(
    sql(
      `select r.record, ifnull(r.first_submit_time,'NULL') from redcap_surveys_response r join redcap_surveys_participants p on p.participant_id = r.participant_id where p.survey_id = ${survey} and r.completion_time is null order by r.record`,
    )
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split('\t')),
  );
const clearedLog = () => {
  const table =
    sql(
      `select log_event_table from redcap_projects where project_id = ${pid}`,
    ) || 'redcap_log_event';
  return sql(
    `select concat(pk, ' by ', user) from ${table} where project_id = ${pid} and description = 'Network Canvas: partial survey response mark cleared' order by log_event_id`,
  )
    .split('\n')
    .filter(Boolean);
};

const browser = await chromium.launch({ headless: true });

async function linkOpens(rec) {
  const link = String(
    await api(project, {
      content: 'surveyLink',
      instrument: 'interview',
      record: rec,
    }),
  ).trim();
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await ctx.newPage();
  await page.goto(link);
  const what = await Promise.race([
    page
      .waitForSelector('#nc-frame', { timeout: 45000 })
      .then(() => 'interview opens'),
    page
      .waitForSelector('input[name="__code"]', { timeout: 45000 })
      .then(() => 'asks for a return code'),
  ]).catch(
    async () =>
      `other: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160)}`,
  );
  if (shots)
    await page.screenshot({
      path: `${shots}/f-${step}-record-${rec}-link.png`,
    });
  await ctx.close();
  return what;
}

async function signedIn() {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await ctx.newPage();
  page.on('dialog', (d) => void d.accept());
  await page.goto('http://localhost:8090/redcap/');
  await page.fill('#username', researcher.username);
  await page.fill('#password', researcher.password);
  await Promise.all([page.waitForLoadState('load'), page.click('#login_btn')]);
  return page;
}

const csrfReady = (page) =>
  page.waitForFunction(
    () => window.REDCap?.appendCsrfTokenToFormComplete === true,
    null,
    { timeout: 15000 },
  );

async function settingsPage(bypass) {
  const page = await signedIn();
  await page.goto(`${BASE}/Surveys/edit_info.php?pid=${pid}&page=interview`);
  await csrfReady(page);
  const box = page.locator('input[name="save_and_return_code_bypass"]');
  await box.setChecked(bypass);
  if (shots)
    await page.screenshot({
      path: `${shots}/f-${step}-settings-page.png`,
      fullPage: true,
    });
  await Promise.all([
    page.waitForURL(/online_designer\.php.*survey_save=edit/, {
      timeout: 60000,
    }),
    page
      .locator('button:has-text("Save Changes"), input[value="Save Changes"]')
      .first()
      .click(),
  ]);
  if (shots)
    await page.screenshot({ path: `${shots}/f-${step}-online-designer.png` });
  await page.context().close();
}

function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      rows.at(-1).push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      rows.at(-1).push(cell);
      cell = '';
      rows.push([]);
    } else cell += ch;
  }
  if (cell !== '' || rows.at(-1).length) rows.at(-1).push(cell);
  return rows.filter((r) => r.length > 1);
}

async function csvUpload(bypass) {
  const page = await signedIn();
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await csrfReady(page);
  const res = await page.request.get(
    `${BASE}/Design/online_designer.php?pid=${pid}&SurveySettings-export`,
  );
  const csv = await res.text();
  const rows = parseCsv(csv);
  const header = rows[0];
  const col = header.indexOf('save_and_return_code_bypass');
  const formCol = header.indexOf('form_name');
  if (col < 0 || formCol < 0)
    throw new Error(`unexpected export: ${csv.slice(0, 200)}`);
  for (const row of rows.slice(1))
    if (row[formCol] === 'interview') row[col] = bypass ? 'Y' : 'N';
  const edited = rows.map((row) =>
    row.map((c) => `"${c.replaceAll('"', '""')}"`).join(','),
  );
  const file = `${state}/f-survey-settings.csv`;
  fs.writeFileSync(file, edited.join('\n'));
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.evaluate(() => window.SurveySettings.importFile()),
  ]);
  await chooser.setFiles(file);
  await page
    .getByText(/uploaded|error|warning/i)
    .first()
    .waitFor({ timeout: 30000 })
    .catch(() => {});
  await page.waitForTimeout(1000);
  const dialog = (await page.locator('.ui-dialog').last().innerText())
    .replace(/\s+/g, ' ')
    .slice(0, 300);
  if (shots)
    await page.screenshot({ path: `${shots}/f-${step}-csv-upload.png` });
  await page.context().close();
  return dialog;
}

const out = { step, before: { settings: settings(), marks: marks() } };
const logBefore = clearedLog().length;

if (step === 'control') {
  sql(
    `update redcap_surveys set save_and_return_code_bypass = 0 where survey_id = ${survey}`,
  );
  out.afterSqlSwitch = { settings: settings(), marks: marks() };
  out.links = {};
  for (const rec of Object.keys(out.afterSqlSwitch.marks))
    out.links[rec] = await linkOpens(rec);
  sql(
    `update redcap_surveys set save_and_return_code_bypass = 1 where survey_id = ${survey}`,
  );
} else if (step === 'sql-off') {
  sql(
    `update redcap_surveys set save_and_return_code_bypass = 0 where survey_id = ${survey}`,
  );
  out.afterSqlSwitch = { settings: settings(), marks: marks() };
} else if (step === 'ui-off' || step === 'ui-on') {
  await settingsPage(step === 'ui-on');
} else if (step === 'csv-off') {
  out.uploadDialog = await csvUpload(false);
} else {
  throw new Error(`unknown step ${step}`);
}

out.after = { settings: settings(), marks: marks() };
out.clearedLogEntries = clearedLog().slice(logBefore);
if (step !== 'control') {
  out.links = {};
  for (const rec of Object.keys(out.after.marks))
    out.links[rec] = await linkOpens(rec);
  out.afterLinks = {
    marks: marks(),
    clearedLogEntries: clearedLog().slice(logBefore),
  };
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
