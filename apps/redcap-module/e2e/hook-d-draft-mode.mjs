// Spike (hook D): the proposed redcap_module_draft_mode_changed and
// redcap_module_project_status_changed hooks, end to end on a fresh project.
// Every Draft Mode transition is made through REDCap's own endpoints with
// Architect closed, and the redirect that follows is not loaded (except for
// automatic approval, which is a redirect), so no other module code runs in
// those requests: whatever the module did, the hook did.
//
// Needs a project that arch-dev.mjs authored (development), and a users.json
// next to <state> naming the local test designer. Changes server settings
// for the run and puts them back (hold the deploy lock).
//   node e2e/hook-d-draft-mode.mjs <state> <screenshots>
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
const out = { pid, steps: [] };
const errors = [];
const failures = [];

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

const lastHookLog = () =>
  Number(
    sql(
      `select ifnull(max(log_id),0) from redcap_external_modules_log where project_id = ${pid}`,
    ),
  );

function hookEvents(since) {
  const rows = sql(
    `select l.log_id, ` +
      [
        'action',
        'project_status',
        'draft_mode',
        'sync',
        'made_repeating',
        'gave_rights',
        'page',
        'user',
        'error',
      ]
        .map((n) => `max(case when p.name='${n}' then p.value end)`)
        .join(', ') +
      ` from redcap_external_modules_log l join redcap_external_modules_log_parameters p on p.log_id = l.log_id` +
      ` where l.project_id = ${pid} and l.message = 'nc-draft-mode-changed' and l.log_id > ${since} group by l.log_id order by l.log_id`,
  );
  return rows
    ? rows.split('\n').map((r) => {
        const [id, action, ps, dm, sync, rep, rights, page, user, error] =
          r.split('\t');
        const v = (x) => (x === 'NULL' || x === '' ? undefined : x);
        return {
          id: Number(id),
          action,
          status: `${ps}/${dm}`,
          sync: v(sync),
          madeRepeating: v(rep),
          gaveRights: v(rights),
          page: v(page),
          user: v(user),
          error: v(error),
        };
      })
    : [];
}

function moduleState() {
  const get = (k) =>
    sql(
      `select s.value from redcap_external_module_settings s join redcap_external_modules m on m.external_module_id = s.external_module_id ` +
        `where m.directory_prefix = 'network_canvas' and s.project_id = ${pid} and s.\`key\` = '${k}'`,
    );
  const parse = (k) => {
    try {
      return JSON.parse(get(k) || 'null');
    } catch {
      return { unparsed: true };
    }
  };
  const sync = parse('architect-sync');
  const event = parse('architect-draft-event');
  const pending = sql(
    `select sha1(r.value) <> ifnull(h.value, '') from redcap_external_module_settings r join redcap_external_modules m on m.external_module_id = r.external_module_id ` +
      `left join redcap_external_module_settings h on h.external_module_id = r.external_module_id and h.project_id = r.project_id and h.\`key\` = 'architect-applied-hash' ` +
      `where m.directory_prefix = 'network_canvas' and r.project_id = ${pid} and r.\`key\` = 'architect-rows'`,
  );
  return {
    pending: pending === '1',
    syncOutcome: sync?.outcome,
    syncAt: sync?.at,
    draftEvent: event && {
      action: event.action,
      status: `${event.projectStatus}/${event.draftMode}`,
      sync: event.sync,
      madeRepeating: event.madeRepeating,
      gaveRights: event.gaveRights,
    },
  };
}

const formsOf = (table) =>
  sql(
    `select group_concat(distinct form_name order by form_name) from ${table} where project_id = ${pid} and form_name like 'nc\\_node\\_%'`,
  );
const repeating = () =>
  sql(
    `select ifnull(group_concat(form_name order by form_name),'') from redcap_events_repeat where event_id = ${project.event_id}`,
  );
const projectRow = () =>
  sql(
    `select concat(status,'/',draft_mode) from redcap_projects where project_id = ${pid}`,
  );

/**
 * Runs one transition and checks that the module's handler ran exactly once
 * with the expected action(s).
 */
async function transition(label, expected, fn) {
  const mark = lastHookLog();
  const response = await fn();
  const events = hookEvents(mark);
  const snap = {
    label,
    response,
    project: projectRow(),
    events,
    module: moduleState(),
    draftNodeForms: formsOf('redcap_metadata_temp'),
    liveNodeForms: formsOf('redcap_metadata'),
    repeating: repeating(),
  };
  const actions = events.map((e) => e.action);
  snap.ok = JSON.stringify(actions) === JSON.stringify(expected);
  if (!snap.ok)
    failures.push(`${label}: expected ${expected} got ${actions.join(',')}`);
  out.steps.push(snap);
  console.log(JSON.stringify(snap));
  return snap;
}

/**
 * POSTs to a REDCap endpoint from a non-project page (My Projects), with the
 * session's CSRF token, as REDCap's own buttons do. The redirect that
 * follows is not loaded unless `follow`.
 */
async function post(page, endpoint, data = {}, follow = false) {
  if (!page.url().includes('action=myprojects'))
    await page.goto(`${ROOT}index.php?action=myprojects`);
  return page.evaluate(
    async ({ url, fields, followRedirect }) => {
      const body = new URLSearchParams({
        ...fields,
        redcap_csrf_token: window.redcap_csrf_token,
      });
      const r = await fetch(url, {
        method: 'POST',
        body,
        redirect: followRedirect ? 'follow' : 'manual',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      return {
        status: r.status,
        landed: followRedirect ? r.url.replace(/^.*redcap_v[^/]+\//, '') : null,
        text: followRedirect ? null : (await r.text()).slice(0, 40),
      };
    },
    {
      url: `${BASE}/${endpoint}?pid=${pid}`,
      fields: data,
      followRedirect: follow,
    },
  );
}

async function signInAs(page, username) {
  await page.goto(ROOT);
  await page.fill('#username', username);
  await page.fill('#password', users[username]);
  await Promise.all([page.waitForLoadState('load'), page.click('#login_btn')]);
}

/** Architect: add a stage with Draft Mode off, then close Architect. */
async function saveStage(page, { stage, type, variable, index }) {
  const { frame } = await A.openArchitect(page, pid);
  const before = await A.archState(frame);
  await A.createStage(frame, 'NameGeneratorQuickAdd', index);
  await A.setStageName(frame, stage);
  await A.selectOrCreateNodeType(frame, type);
  await A.quickAddVariable(frame, variable);
  await A.addPrompt(frame, `Name the ${type.toLowerCase()}s you know.`);
  await A.finishEditing(frame);
  const saved = await A.waitForSave(frame, before.revision);
  await page.goto('about:blank');
  const snap = {
    label: `Architect saved ${stage}, then closed`,
    sync: saved.status.sync?.outcome,
    module: moduleState(),
  };
  out.steps.push(snap);
  console.log(JSON.stringify(snap));
}

const browser = await chromium.launch({ headless: true });
const ctx = () =>
  browser.newContext({ viewport: { width: 1440, height: 1000 } });
const admin = await (await ctx()).newPage();
admin.on('pageerror', (e) => errors.push(`admin: ${e.message}`));
const designer = await (await ctx()).newPage();
designer.on('pageerror', (e) => errors.push(`designer: ${e.message}`));
try {
  setConfig('new_form_default_prod_user_access', '0');
  setConfig('enable_edit_prod_repeating_setup', '0');
  setConfig('auto_prod_changes', '0');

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
    ]),
  });

  await signIn(admin);
  await signInAs(designer, DESIGNER);

  await transition(
    '1 administrator moves the project to production',
    ['status_0_to_1'],
    () =>
      post(admin, 'ProjectGeneral/change_project_status.php', {
        do_action_status: '1',
        current_status: '0',
        archive: '0',
        delete_data: '0',
      }),
  );

  await saveStage(admin, {
    stage: 'Places you go',
    type: 'Place',
    variable: 'place_name',
    index: 1,
  });
  await transition(
    '2 administrator enters Draft Mode in REDCap (Architect closed)',
    ['enter'],
    () => post(admin, 'Design/draft_mode_enter.php'),
  );
  await transition('3 administrator cancels Draft Mode', ['cancel'], () =>
    post(admin, 'Design/draft_mode_cancel.php'),
  );
  await transition('4 designer enters Draft Mode', ['enter'], () =>
    post(designer, 'Design/draft_mode_enter.php'),
  );
  await transition(
    '5 designer submits (automatic approval off)',
    ['submit'],
    () => post(designer, 'Design/draft_mode_review.php'),
  );
  await transition('6 administrator rejects', ['reject'], () =>
    post(admin, 'Design/draft_mode_reject.php'),
  );
  await transition('7 designer submits again', ['submit'], () =>
    post(designer, 'Design/draft_mode_review.php'),
  );
  await transition(
    '8 administrator removes the drafted changes (reset)',
    ['reset'],
    () => post(admin, 'Design/draft_mode_reset.php'),
  );
  await transition('9 designer enters Draft Mode', ['enter'], () =>
    post(designer, 'Design/draft_mode_enter.php'),
  );
  await transition('10 designer submits', ['submit'], () =>
    post(designer, 'Design/draft_mode_review.php'),
  );
  await transition(
    '11 administrator approves (the page that follows is not loaded)',
    ['approve'],
    () => post(admin, 'Design/draft_mode_approve.php'),
  );

  await saveStage(designer, {
    stage: 'Groups you belong to',
    type: 'Group',
    variable: 'group_name',
    index: 2,
  });
  await transition('12 designer enters Draft Mode', ['enter'], () =>
    post(designer, 'Design/draft_mode_enter.php'),
  );
  setConfig('auto_prod_changes', '4');
  await transition(
    '13 designer submits, REDCap approves automatically (redirect followed)',
    ['auto_approve'],
    () => post(designer, 'Design/draft_mode_review.php', {}, true),
  );

  await saveStage(admin, {
    stage: 'Venues you visit',
    type: 'Venue',
    variable: 'venue_name',
    index: 3,
  });
  await transition('14 administrator enters Draft Mode', ['enter'], () =>
    post(admin, 'Design/draft_mode_enter.php'),
  );
  await transition(
    '15 administrator moves the project back to development (draft discarded)',
    ['status_1_to_0'],
    () =>
      post(admin, 'ProjectGeneral/change_project_status.php', {
        moveToDev: '1',
      }),
  );

  // Architect, opened once at the end, shows what the hooks recorded.
  const { frame } = await A.openArchitect(admin, pid);
  const s = await A.archState(frame);
  out.architectStatus = {
    projectStatus: s.status?.projectStatus,
    draftMode: s.status?.draftMode,
    pending: s.status?.pending,
    sync: s.status?.sync?.outcome,
    draftModeEvent: s.status?.draftModeEvent,
    canPublish: s.status?.canPublish,
  };
  await admin.screenshot({ path: `${shots}/hook-d-architect-end.png` });
} catch (e) {
  failures.push(`exception: ${e.message}`);
  throw e;
} finally {
  for (const [n, v] of Object.entries(originalSettings)) setConfig(n, v);
  out.errors = errors;
  out.failures = failures;
  fs.writeFileSync(
    `${state}/hook-d-draft-mode.json`,
    JSON.stringify(out, null, 1),
  );
  await browser.close();
  console.log(
    JSON.stringify(
      { architectStatus: out.architectStatus, failures, errors },
      null,
      1,
    ),
  );
}
