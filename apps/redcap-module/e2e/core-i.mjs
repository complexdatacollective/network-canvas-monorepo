// Spike (core changes, agent I), on a project that arch-dev.mjs authored and
// fw-a-prod.mjs took to production:
//   rights  no "[,<right>]" entry (empty form name) in any user's or role's
//           rights after Architect's development saves (MetaData::save_metadata
//           fix), and the role's rights to the new instruments copied through
//           UserRights::setFormRights ("Edit role" in REDCap's log);
//   empty   an administrator approves a draft whose metadata_temp is empty:
//           REDCap ends the draft without approving anything, and the module's
//           redcap_module_draft_mode_changed hook runs ("reset");
//   cron    the module writes its waiting changes into an open draft from
//           outside any project context (bootstrapped as cron.php is), now
//           that MetaData::createDataDictionarySnapshot() and save_metadata()
//           honour the project id they are given.
//   node e2e/core-i.mjs <state> <screenshots> <harness.php>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, REDCAP_LOCAL_DIR, loadProject, signIn, sql } from './lib.mjs';

const [state, shots, harness] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const out = { pid };
const failures = [];
const check = (ok, what) => {
  if (!ok) failures.push(what);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const logTable = sql(
  `select log_event_table from redcap_projects where project_id = ${pid}`,
);
const moduleId = sql(
  `select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'`,
);
const lastHookLog = () =>
  Number(
    sql(
      `select ifnull(max(log_id),0) from redcap_external_modules_log where project_id = ${pid}`,
    ),
  );
const hookParam = (logId, name) =>
  sql(
    `select value from redcap_external_modules_log_parameters where log_id = ${logId} and name = '${name}'`,
  );

// rights
const rightsRows = sql(
  `select concat('user ', username), data_entry, data_export_instruments from redcap_user_rights where project_id = ${pid} union all select concat('role ', role_name), data_entry, data_export_instruments from redcap_user_roles where project_id = ${pid}`,
)
  .split('\n')
  .map((l) => l.split('\t'));
out.rights = rightsRows;
check(
  rightsRows.every(([, e, x]) => !`${e}${x}`.includes('[,')),
  'no empty form entry in any user or role rights',
);
const host = 'network_canvas';
const role = rightsRows.find(([w]) => w === 'role Interviewers');
const parse = (s) =>
  Object.fromEntries(
    [...s.matchAll(/\[([^,\]]*),([^\]]*)\]/g)].map((m) => [m[1], m[2]]),
  );
const roleEntry = parse(role[1]);
const roleExport = parse(role[2]);
// The instruments that Architect added in production (fw-a-prod.mjs): the
// module copies rights only to instruments created after its first look.
const before = JSON.parse(
  fs.readFileSync(`${state}/fw-a-prod.json`, 'utf8'),
).steps.find((s) => s.label === 'production, before');
const existing = new Set(before.liveForms.map(([f]) => f));
const ncForms = Object.keys(roleEntry).filter(
  (f) => f.startsWith('nc_') && !existing.has(f),
);
check(
  ncForms.length > 0 &&
    ncForms.every(
      (f) =>
        roleEntry[f] === roleEntry[host] &&
        (roleExport[f] ?? '0') === (roleExport[host] ?? '0'),
    ),
  `role Interviewers has the host instrument's rights to ${ncForms.join(', ')}`,
);
out.roleLog = sql(
  `select page, user, description, data_values from ${logTable} where project_id = ${pid} and object_type = 'redcap_user_roles' and description = 'Edit role' order by log_event_id`,
);
check(out.roleLog !== '', "role changes logged as 'Edit role'");

// empty
sql(
  `update redcap_projects set draft_mode = 2 where project_id = ${pid}; delete from redcap_metadata_temp where project_id = ${pid}; insert into redcap_metadata_prod_revisions (project_id, ui_id_requester, ts_req_approval) values (${pid}, (select ui_id from redcap_user_information where username = 'admin'), now())`,
);
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 1000 } })
).newPage();
try {
  await signIn(page);
  await page.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
  let mark = lastHookLog();
  out.emptyApprove = await page.evaluate(async (url) => {
    const r = await fetch(url, {
      method: 'POST',
      body: new URLSearchParams({
        redcap_csrf_token: window.redcap_csrf_token,
      }),
    });
    return { status: r.status, url: r.url.replace(/^.*redcap_v[^/]+\//, '') };
  }, `${BASE}/Design/draft_mode_approve.php?pid=${pid}`);
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await page.screenshot({ path: `${shots}/core-i-empty-approve.png` });
  const hook = Number(
    sql(
      `select ifnull(min(log_id),0) from redcap_external_modules_log where project_id = ${pid} and message = 'nc-draft-mode-changed' and log_id > ${mark}`,
    ),
  );
  out.emptyHook = hook
    ? {
        action: hookParam(hook, 'action'),
        page: hookParam(hook, 'page'),
        user: hookParam(hook, 'user'),
        draftMode: hookParam(hook, 'draft_mode'),
      }
    : null;
  out.emptyState = sql(
    `select draft_mode from redcap_projects where project_id = ${pid}`,
  );
  check(out.emptyState === '0', 'empty draft ended (draft_mode 0)');
  check(
    out.emptyHook?.action === 'reset' &&
      out.emptyHook?.page === 'Design/draft_mode_approve.php',
    `hook fired on the empty-draft approval: ${JSON.stringify(out.emptyHook)}`,
  );
  // REDCap leaves the revision row unapproved on this path; remove it so that
  // the project's next draft starts clean.
  out.leftoverRevision = sql(
    `select count(*) from redcap_metadata_prod_revisions where project_id = ${pid} and ts_approved is null`,
  );
  sql(
    `delete from redcap_metadata_prod_revisions where project_id = ${pid} and ts_approved is null`,
  );

  // cron
  const victim = sql(
    `select field_name from redcap_metadata where project_id = ${pid} and form_name like 'nc\\_%' and form_name <> '${host}' and field_name not like '%\\_complete' order by field_order limit 1`,
  );
  sql(
    `insert into redcap_metadata_temp select * from redcap_metadata where project_id = ${pid}; delete from redcap_metadata_temp where project_id = ${pid} and field_name = '${victim}'; update redcap_projects set draft_mode = 1 where project_id = ${pid}; update redcap_external_module_settings set value = '' where external_module_id = ${moduleId} and project_id = ${pid} and \`key\` = 'architect-applied-hash'`,
  );
  const lastSnapshot = Number(
    sql(
      `select ifnull(max(dd_id),0) from redcap_data_dictionaries where project_id = ${pid}`,
    ),
  );
  const lastLog = Number(
    sql(
      `select ifnull(max(log_event_id),0) from ${logTable} where project_id = ${pid}`,
    ),
  );
  execFileSync(
    'docker',
    ['compose', 'cp', harness, 'web:/tmp/core-i-offproject-draft.php'],
    { cwd: REDCAP_LOCAL_DIR },
  );
  out.harness = execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'web',
      'php',
      '/tmp/core-i-offproject-draft.php',
      String(pid),
    ],
    { cwd: REDCAP_LOCAL_DIR, encoding: 'utf8' },
  ).trim();
  console.log(out.harness);
  check(
    /PROJECT_ID defined: no/.test(out.harness),
    'harness ran without a project context',
  );
  check(
    sql(
      `select count(*) from redcap_metadata_temp where project_id = ${pid} and field_name = '${victim}'`,
    ) === '1',
    `module wrote its rows into the draft from outside the project (${victim} restored)`,
  );
  const snap = sql(
    `select e.project_id, e.doc_size from redcap_data_dictionaries d join redcap_edocs_metadata e on e.doc_id = d.doc_id where d.project_id = ${pid} and d.dd_id > ${lastSnapshot} order by d.dd_id desc limit 1`,
  ).split('\t');
  out.snapshot = snap;
  check(
    snap[0] === String(pid) && Number(snap[1]) > 1000,
    `snapshot stored for project ${pid} with the draft's contents (${snap[1]} bytes)`,
  );
  out.cronLog = sql(
    `select user, page, object_type, description from ${logTable} where project_id = ${pid} and log_event_id > ${lastLog} order by log_event_id`,
  );
  check(
    /redcap_metadata_temp\tUpload data dictionary/.test(out.cronLog),
    "draft write logged in the project's own log",
  );
  console.log(out.cronLog);
  out.misplacedLog = sql(
    `select count(*) from redcap_log_event where project_id = 0 and description = 'Upload data dictionary' and ts >= date_format(now() - interval 5 minute, '%Y%m%d%H%i%s')`,
  );
  check(out.misplacedLog === '0', 'nothing logged under project 0');

  // Leave the project as REDCap would after cancelling the draft.
  sql(
    `delete from redcap_metadata_temp where project_id = ${pid}; update redcap_projects set draft_mode = 0 where project_id = ${pid}`,
  );
  out.finalRights = sql(
    `select count(*) from redcap_user_rights where project_id = ${pid} and (data_entry like '%[,%' or data_export_instruments like '%[,%')`,
  );
  check(out.finalRights === '0', 'still no empty form entry at the end');
} finally {
  out.failures = failures;
  fs.writeFileSync(`${state}/core-i.json`, JSON.stringify(out, null, 1));
  await browser.close();
}
if (failures.length) {
  console.log(`FAILURES: ${failures.length}`);
  process.exit(1);
}
