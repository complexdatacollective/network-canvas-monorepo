// How REDCap's cached record count (redcap_record_counts, read by
// Records::getRecordCount and so by Draft Mode auto-approval) follows the ways
// of creating a record.
//
//   node e2e/record-count.mjs <state-dir> <label> [routes...] [--states none,not_started,complete] [--dev]
//
// Creates a fresh production project "NC status – count <label>" with one
// survey instrument (public link enabled). For each route (public,
// participant, dataentry, api) and each starting state of the count cache:
//   none         no row (as after REDCap resets the cache)
//   not_started  a row with the true count and no record list (what
//                getRecordCount() writes when it counts, e.g. on My Projects)
//   complete     the record list built by REDCap itself (signed-in visit to
//                the project home page)
// it creates one record and reports the cached row against the true count.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { API, BASE, env, signIn, sql } from './lib.mjs';

const args = process.argv.slice(2);
const [state, label] = args;
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const routes = args
  .slice(2)
  .filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'));
const states = (flag('--states') ?? 'none,not_started,complete').split(',');
const dev = args.includes('--dev');
fs.mkdirSync(state, { recursive: true });

async function call(token, params) {
  const res = await fetch(API, {
    method: 'POST',
    body: new URLSearchParams({
      token,
      format: 'json',
      returnFormat: 'json',
      ...params,
    }),
  });
  return res.text();
}

const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

// 1. Project
const token = await call(env.REDCAP_SUPER_API_TOKEN, {
  content: 'project',
  data: JSON.stringify([
    {
      project_title: `NC status – count ${label}`,
      purpose: 0,
      surveys_enabled: 1,
    },
  ]),
});
if (token.length !== 32) throw new Error(token);
const pid = Number(
  JSON.parse(await call(token, { content: 'project' })).project_id,
);
const COLUMNS = [
  'field_name',
  'form_name',
  'section_header',
  'field_type',
  'field_label',
  'select_choices_or_calculations',
  'field_note',
  'text_validation_type_or_show_slider_number',
  'text_validation_min',
  'text_validation_max',
  'identifier',
  'branching_logic',
  'required_field',
  'custom_alignment',
  'question_number',
  'matrix_group_name',
  'matrix_ranking',
  'field_annotation',
];
const row = (field_name, field_type, field_label, choices = '') =>
  Object.fromEntries(
    COLUMNS.map((c) => [
      c,
      {
        field_name,
        form_name: 'survey1',
        field_type,
        field_label,
        select_choices_or_calculations: choices,
      }[c] ?? '',
    ]),
  );
const metadataResult = await call(token, {
  content: 'metadata',
  data: JSON.stringify([
    row('record_id', 'text', 'Record ID'),
    row('s1_name', 'text', 'Your name'),
    row('s1_color', 'radio', 'Colour', '1, Red | 2, Blue'),
  ]),
});
if (metadataResult.trim() !== '3') throw new Error(metadataResult);
const eventId = Number(
  sql(
    `select e.event_id from redcap_events_metadata e join redcap_events_arms a on a.arm_id = e.arm_id where a.project_id = ${pid} limit 1`,
  ),
);
sql(
  `insert into redcap_surveys (project_id, form_name, title, instructions, acknowledgement, survey_enabled, save_and_return, question_auto_numbering, view_results) ` +
    `values (${pid}, 'survey1', 'Count test', '', 'Thank you!', 1, 0, 0, 0)`,
);
const surveyId = Number(
  sql(`select survey_id from redcap_surveys where project_id = ${pid}`),
);
const publicHash = `PUB${pid}${Date.now() % 10000}`.slice(0, 10);
sql(
  `insert into redcap_surveys_participants (survey_id, event_id, hash) values (${surveyId}, ${eventId}, ${q(publicHash)})`,
);
sql(`update redcap_projects set auto_inc_set = 1 where project_id = ${pid}`);
if (!dev)
  sql(
    `update redcap_projects set status = 1, production_time = now() where project_id = ${pid}`,
  );
fs.writeFileSync(
  `${state}/project-${label}.json`,
  JSON.stringify({ pid, token, eventId, surveyId, publicHash }, null, 1),
  { mode: 0o600 },
);

const browser = await chromium.launch({ headless: true });
const admin = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const adminPage = await admin.newPage();
await signIn(adminPage);

const actual = () =>
  Number(
    sql(
      `select count(distinct record) from redcap_data2 where project_id = ${pid} and field_name = 'record_id'`,
    ),
  );
function cacheRow() {
  const line = sql(
    `select record_count, record_list_status from redcap_record_counts where project_id = ${pid}`,
  );
  if (!line) return null;
  const [count, status] = line.split('\t');
  return { count: Number(count), status };
}

async function setState(s) {
  sql(`delete from redcap_record_counts where project_id = ${pid}`);
  sql(`delete from redcap_record_list where project_id = ${pid}`);
  if (s === 'not_started')
    sql(
      `replace into redcap_record_counts (project_id, record_count, time_of_count) values (${pid}, ${actual()}, now())`,
    );
  if (s === 'complete') {
    await adminPage.goto(`${BASE}/index.php?pid=${pid}`);
    await adminPage.waitForLoadState('load');
  }
  return cacheRow();
}

async function fillAndSubmit(page, name) {
  await page.fill('input[name="s1_name"]', name);
  await page.check('input[name="s1_color___radio"][value="1"]');
  await Promise.all([
    page.waitForLoadState('load'),
    page.click('button[name="submit-btn-saverecord"]'),
  ]);
}

let n = 0;
async function create(route) {
  n += 1;
  const name = `${route}-${n}`;
  if (route === 'public') {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`http://localhost:8090/redcap/surveys/?s=${publicHash}`);
    await fillAndSubmit(page, name);
    await page.waitForSelector('text=Thank you!');
    await ctx.close();
  } else if (route === 'participant') {
    const hash = `PRT${pid}${Date.now() % 100000}`.slice(0, 10);
    sql(
      `insert into redcap_surveys_participants (survey_id, event_id, hash, participant_email) values (${surveyId}, ${eventId}, ${q(hash)}, ${q(`${name}@example.test`)})`,
    );
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`http://localhost:8090/redcap/surveys/?s=${hash}`);
    await fillAndSubmit(page, name);
    await page.waitForSelector('text=Thank you!');
    await ctx.close();
  } else if (route === 'dataentry') {
    const id = String(1000 + n);
    await adminPage.goto(
      `${BASE}/DataEntry/index.php?pid=${pid}&id=${id}&page=survey1&event_id=${eventId}&auto=1`,
    );
    await adminPage.fill('input[name="s1_name"]', name);
    await Promise.all([
      adminPage.waitForURL(/record_home|DataEntry\/index/, { timeout: 30000 }),
      adminPage.click('#submit-btn-saverecord'),
    ]);
    await adminPage.waitForLoadState('load');
  } else if (route === 'api') {
    const id = String(2000 + n);
    const r = await call(token, {
      content: 'record',
      data: JSON.stringify([{ record_id: id, s1_name: name }]),
    });
    if (!/"count":1|^1$|\["/.test(r) && !r.includes('1')) throw new Error(r);
  }
}

const results = [];
for (const route of routes) {
  for (const s of states) {
    const before = await setState(s);
    const beforeActual = actual();
    await create(route);
    const after = cacheRow();
    const afterActual = actual();
    const result = {
      route,
      startingState: s,
      before: before ? `${before.count} ${before.status}` : 'no row',
      after: after ? `${after.count} ${after.status}` : 'no row',
      recordsBefore: beforeActual,
      recordsAfter: afterActual,
      getRecordCount: after ? after.count : afterActual,
    };
    result.stale = result.getRecordCount !== afterActual;
    results.push(result);
    console.log(JSON.stringify(result));
  }
}
fs.writeFileSync(
  `${state}/record-count-${label}.json`,
  JSON.stringify({ pid, dev, results }, null, 1),
);
await browser.close();
