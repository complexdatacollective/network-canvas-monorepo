// Spike (framework feasibility, agent A): Architect in production with the
// proposed framework methods importDataDictionaryToDraft(),
// Project::setFormRepeating() and Project::copyFormRights().
//
//   A  an administrator adds an instrument: written into the draft,
//      approved automatically, made repeating, rights copied;
//   B  a researcher with Design rights only (not a super user, no User
//      Rights privilege) does the same: REDCap approves automatically, but
//      the module may not make the instrument repeating or give rights, so
//      both wait until an administrator opens any project page;
//   C  the same with automatic approval off: the administrator approves on
//      REDCap's page and the page that follows does both at once.
//
// Server settings are changed for the run and put back (hold the deploy
// lock). Needs a project that arch-dev.mjs authored, and the users that
// users.json in the parent of <state> names (local test users).
//   node e2e/fw-a-prod.mjs <state> <screenshots>
import fs from 'node:fs';
import path from 'node:path';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { BASE, ROOT, api, loadProject, signIn, sql } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const users = JSON.parse(
  fs.readFileSync(path.join(state, '..', 'users.json'), 'utf8'),
);
const DESIGNER = 'ncpoc_a_designer';
const DAG_USER = 'ncpoc_a_dag';
const ROLE_USER = 'ncpoc_a_roleuser';
const out = { pid, steps: [] };
const errors = [];
const logTable = sql(
  `select log_event_table from redcap_projects where project_id = ${pid}`,
);

const config = (name) =>
  sql(`select value from redcap_config where field_name = '${name}'`);
const setConfig = (name, value) =>
  sql(
    `update redcap_config set value = '${value}' where field_name = '${name}'`,
  );
const SETTINGS = [
  'auto_prod_changes',
  'enable_edit_prod_repeating_setup',
  'new_form_default_prod_user_access',
];
const originalSettings = Object.fromEntries(
  SETTINGS.map((n) => [n, config(n)]),
);

function db(label) {
  const rows = (q) =>
    sql(q)
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split('\t'));
  const snap = {
    label,
    project: rows(
      `select status, draft_mode from redcap_projects where project_id = ${pid}`,
    )[0],
    draftForms: rows(
      `select form_name, form_menu_description from redcap_metadata_temp where project_id = ${pid} and form_menu_description is not null`,
    ),
    liveForms: rows(
      `select form_name, form_menu_description from redcap_metadata where project_id = ${pid} and form_menu_description is not null`,
    ),
    repeating: rows(
      `select r.form_name, r.custom_repeat_form_label from redcap_events_repeat r where r.event_id = ${project.event_id}`,
    ),
    users: rows(
      `select username, ifnull(role_id,'-'), ifnull(group_id,'-'), data_entry, data_export_instruments from redcap_user_rights where project_id = ${pid} order by username`,
    ),
    roles: rows(
      `select role_name, data_entry, data_export_instruments from redcap_user_roles where project_id = ${pid}`,
    ),
    snapshots: Number(
      sql(
        `select count(*) from redcap_data_dictionaries where project_id = ${pid}`,
      ),
    ),
  };
  out.steps.push(snap);
  console.log(JSON.stringify(snap));
  return snap;
}

const logSince = (id) =>
  sql(
    `select log_event_id, user, page, object_type, description, replace(left(ifnull(data_values,''),160), '\\n', ' ') from ${logTable} where project_id = ${pid} and log_event_id > ${id} order by log_event_id`,
  );
const lastLogId = () =>
  Number(
    sql(
      `select ifnull(max(log_event_id),0) from ${logTable} where project_id = ${pid}`,
    ),
  );

async function signInAs(page, username) {
  await page.goto(ROOT);
  await page.fill('#username', username);
  await page.fill('#password', users[username]);
  await Promise.all([page.waitForLoadState('load'), page.click('#login_btn')]);
}

async function submitDraft(page, label) {
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await page.screenshot({ path: `${shots}/fw-${label}-online-designer.png` });
  await page.locator('input[value="Submit Changes for Review"]').click();
  const confirm = page.locator('#confirm-review');
  await confirm.waitFor({ state: 'visible' });
  await Promise.all([
    page.waitForNavigation({ timeout: 60000 }),
    page
      .locator('.ui-dialog')
      .filter({ has: confirm })
      .getByRole('button', { name: 'Submit', exact: true })
      .click(),
  ]);
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/fw-${label}-after-submit.png` });
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  return {
    madeAutomatically:
      /changes you just submitted were made AUTOMATICALLY/i.test(text),
    awaitingReview: /Awaiting review of project changes/i.test(text),
  };
}

async function addNodeStage(page, { stage, type, variable, index }) {
  let { frame } = await A.openArchitect(page, pid);
  const before = await A.archState(frame);
  await A.createStage(frame, 'NameGeneratorQuickAdd', index);
  await A.setStageName(frame, stage);
  await A.selectOrCreateNodeType(frame, type);
  await A.quickAddVariable(frame, variable);
  await A.addPrompt(frame, `Name the ${type.toLowerCase()}s you know.`);
  await A.finishEditing(frame);
  const saved = await A.waitForSave(frame, before.revision);
  out.steps.push({ label: `saved ${stage}`, sync: saved.status.sync });
  // Draft Mode is off: held. Enter Draft Mode through Architect.
  await A.clickAction(page, 'enter-draft');
  const s = await A.waitForState(
    frame,
    (x) => x.status?.draftMode === 1 && x.status?.sync?.outcome === 'drafted',
    { what: 'drafted' },
  );
  out.steps.push({ label: `drafted ${stage}`, sync: s.status.sync });
  return s;
}

async function openAndWait(page, pred, what) {
  const { frame } = await A.openArchitect(page, pid);
  const s = await A.waitForState(frame, pred, { what });
  return s.status;
}

const browser = await chromium.launch({ headless: true });
const ctx = () =>
  browser.newContext({ viewport: { width: 1440, height: 1000 } });
const adminCtx = await ctx();
const admin = await adminCtx.newPage();
admin.on('pageerror', (e) => errors.push(`admin: ${e.message}`));
try {
  setConfig('new_form_default_prod_user_access', '0');
  setConfig('enable_edit_prod_repeating_setup', '0');
  setConfig('auto_prod_changes', '4');

  // Users, a DAG and a role, through REDCap's API.
  const host = 'network_canvas';
  const forms = Object.fromEntries(
    sql(
      `select distinct form_name from redcap_metadata where project_id = ${pid}`,
    )
      .split('\n')
      .map((f) => [f, f === host ? '1' : '0']),
  );
  out.userImport = await api(project, {
    content: 'user',
    data: JSON.stringify([
      {
        username: DESIGNER,
        design: '1',
        user_rights: '0',
        forms,
        forms_export: { [host]: '1' },
      },
      {
        username: DAG_USER,
        design: '0',
        forms: { ...forms, [host]: '2' },
        forms_export: { [host]: '2' },
      },
      { username: ROLE_USER, design: '0' },
    ]),
  });
  out.dagImport = await api(project, {
    content: 'dag',
    action: 'import',
    data: JSON.stringify([
      { data_access_group_name: 'Site A', unique_group_name: '' },
    ]),
  });
  out.dagMap = await api(project, {
    content: 'userDagMapping',
    action: 'import',
    data: JSON.stringify([
      { username: DAG_USER, redcap_data_access_group: 'site_a' },
    ]),
  });
  out.roleImport = await api(project, {
    content: 'userRole',
    data: JSON.stringify([
      {
        unique_role_name: '',
        role_label: 'Interviewers',
        forms: { ...forms, [host]: '1' },
        forms_export: { [host]: '0' },
      },
    ]),
  });
  // Exporting the roles makes REDCap give the new role its unique name.
  await api(project, { content: 'userRole' });
  const roleName = sql(
    `select unique_role_name from redcap_user_roles where project_id = ${pid} and role_name = 'Interviewers'`,
  );
  out.roleMap = await api(project, {
    content: 'userRoleMapping',
    action: 'import',
    data: JSON.stringify([{ username: ROLE_USER, unique_role_name: roleName }]),
  });
  console.log(
    'setup',
    JSON.stringify({
      userImport: out.userImport,
      dagImport: out.dagImport,
      dagMap: out.dagMap,
      roleImport: out.roleImport,
      roleMap: out.roleMap,
    }),
  );

  // Production.
  sql(
    `update redcap_projects set status = 1, draft_mode = 0, production_time = now() where project_id = ${pid}`,
  );
  await signIn(admin);
  db('production, before');

  // A: administrator.
  let mark = lastLogId();
  await addNodeStage(admin, {
    stage: 'Places you go',
    type: 'Place',
    variable: 'place_name',
    index: 1,
  });
  db('A drafted');
  out.A_draftLog = logSince(mark);
  await admin.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await admin.screenshot({
    path: `${shots}/fw-A-online-designer-draft.png`,
    fullPage: true,
  });
  out.A_submit = await submitDraft(admin, 'A');
  mark = lastLogId();
  out.A_status = await openAndWait(
    admin,
    (x) => x.status?.draftMode === 0 && x.status?.canPublish,
    'A fields match',
  );
  db('A approved');
  out.A_afterLog = logSince(mark);
  // Architect polls REDCap while it is open: close the administrator's
  // window so that only the researcher's session acts in B.
  await admin.goto('about:blank');

  if (process.env.FW_A_ONLY_A) throw new Error('stop after A');

  // B: researcher with Design rights only.
  const desCtx = await ctx();
  const designer = await desCtx.newPage();
  designer.on('pageerror', (e) => errors.push(`designer: ${e.message}`));
  await signInAs(designer, DESIGNER);
  await addNodeStage(designer, {
    stage: 'Groups you belong to',
    type: 'Group',
    variable: 'group_name',
    index: 2,
  });
  db('B drafted');
  out.B_submit = await submitDraft(designer, 'B');
  mark = lastLogId();
  out.B_status = await openAndWait(
    designer,
    (x) =>
      x.status?.draftMode === 0 &&
      !x.status?.pending &&
      x.status?.repeatingMissing?.length > 0,
    'B waiting for an administrator',
  );
  await designer.screenshot({ path: `${shots}/fw-B-designer-blocked.png` });
  db('B approved, designer only');
  out.B_designerLog = logSince(mark);
  mark = lastLogId();
  await admin.goto(`${BASE}/ProjectSetup/index.php?pid=${pid}`);
  db('B after an administrator opened Project Setup');
  out.B_adminLog = logSince(mark);
  out.B_statusAfter = await openAndWait(
    designer,
    (x) => x.status?.draftMode === 0 && x.status?.canPublish,
    'B fields match',
  );

  // C: approval by an administrator on REDCap's page.
  setConfig('auto_prod_changes', '0');
  await addNodeStage(designer, {
    stage: 'Venues you visit',
    type: 'Venue',
    variable: 'venue_name',
    index: 3,
  });
  out.C_submit = await submitDraft(designer, 'C');
  await designer.goto('about:blank');
  db('C submitted');
  mark = lastLogId();
  await admin.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
  await admin.locator('#commitBtns button.btn-primaryrc').first().click();
  const approveDialog = admin.locator('.ui-dialog:visible');
  await approveDialog.waitFor();
  await Promise.all([
    admin.waitForNavigation({ timeout: 60000 }),
    approveDialog.getByRole('button').last().click(),
  ]);
  await admin.waitForLoadState('load');
  out.C_landing = admin.url().replace(/^.*redcap_v[^/]+\//, '');
  await admin.screenshot({ path: `${shots}/fw-C-admin-approved.png` });
  db('C approved by the administrator (designer has not looked)');
  out.C_adminLog = logSince(mark);

  // Core's own pages treat the result as normal.
  await admin.goto(`${BASE}/UserRights/index.php?pid=${pid}`);
  await admin.screenshot({
    path: `${shots}/fw-user-rights.png`,
    fullPage: true,
  });
  out.userRightsPage = (await admin.locator('body').innerText())
    .replace(/\s+/g, ' ')
    .match(/Interviewers.{0,200}/)?.[0];
  await admin.goto(`${BASE}/ProjectSetup/index.php?pid=${pid}`);
  out.repeatingApi = await api(project, { content: 'repeatingFormsEvents' });
  out.userApi = await api(project, { content: 'user' });
  out.roleApi = await api(project, { content: 'userRole' });
  out.dagMapApi = await api(project, { content: 'userDagMapping' });
} finally {
  for (const [n, v] of Object.entries(originalSettings)) setConfig(n, v);
  out.errors = errors;
  fs.writeFileSync(`${state}/fw-a-prod.json`, JSON.stringify(out, null, 1));
  await browser.close();
}
console.log(
  JSON.stringify(
    {
      A: out.A_submit,
      B: out.B_submit,
      C: out.C_submit,
      C_landing: out.C_landing,
      errors,
    },
    null,
    1,
  ),
);
