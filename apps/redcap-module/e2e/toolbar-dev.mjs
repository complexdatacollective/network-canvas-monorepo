// Architect's integrated REDCap toolbar, development part (a project made by
// setup_architect.py and opened once):
//   node e2e/toolbar-dev.mjs <state> <screenshots> <v1> <v2> <v3> <v4>
// v1..v4 are .netcanvas files (scripts/protocol_variant.py): v1 adds two
// choice variables, v2 reorders/adds/removes options, v3 deletes a variable,
// v4 creates a variable with the deleted one's name. Each is imported with
// "Protocol file > Import a protocol file". Checks: stable choice codes,
// retired names, name clashes with the researcher's own fields, instrument
// labels, user rights on new instruments, publishing when the window closes
// straight after a change, the Online Designer warning, and that the Data
// dictionary page is gone.
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { BASE, api, loadProject, signIn, sql } from './lib.mjs';

const [state, shots, ...files] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const out = { pid, checks: {} };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
let page = await context.newPage();
const errors = [];
const watch = (p) => p.on('pageerror', (e) => errors.push(e.message));
watch(page);
const shot = (n, p = page) =>
  p.screenshot({ path: `${shots}/toolbar-${n}.png` });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, detail) => {
  out.checks[name] = { ok: Boolean(ok), detail };
  console.log(
    ok ? 'PASS' : 'FAIL',
    name,
    detail === undefined ? '' : JSON.stringify(detail),
  );
};
const meta = async () =>
  Object.fromEntries(
    (await api(project, { content: 'metadata' })).map((r) => [r.field_name, r]),
  );
// mysql's batch output escapes backslashes (and tabs and newlines).
const setting = (key) =>
  sql(
    `select value from redcap_external_module_settings where project_id = ${pid} and \`key\` = '${key}'`,
  ).replace(/\\\\/g, '\\');

await signIn(page);
let { frame } = await A.openArchitect(page, pid);
await A.waitForState(
  frame,
  (x) => x.status?.upToDate && !x.saving && !x.queued,
  { what: 'ready' },
);
await shot('01-dev-toolbar');
await A.openStatus(frame);
await frame
  .locator("text=REDCap's live fields match the protocol.")
  .waitFor({ timeout: 20000 });
await sleep(600);
await shot('02-dev-status-popover');
await A.closeStatus(frame);

// A second user and a role, with read-only access to the interview's
// instrument and de-identified export rights; new nc_ instruments must get the same.
const host = (await A.archState(frame)).status.hostInstrument;
sql(
  `insert into redcap_user_rights (project_id, username, data_entry, data_export_instruments) values (${pid}, 'nc_tmp_user2', '[form_1,130][${host},129][nc_ego,129]', '[form_1,1][${host},2][nc_ego,2]')`,
);
sql(
  `insert into redcap_user_roles (project_id, role_name, data_entry, data_export_instruments) values (${pid}, 'NC tmp role', '[form_1,130][${host},129][nc_ego,129]', '[form_1,1][${host},2][nc_ego,2]')`,
);

async function importFile(path, label) {
  const before = await A.archState(frame);
  await frame.locator('[data-nc-action="file-menu"]').click();
  await sleep(400);
  if (label === 'v1') await shot('03-file-menu');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    frame.getByRole('menuitem', { name: /Import a protocol file/ }).click(),
  ]);
  await chooser.setFiles(path);
  const confirm = frame.getByRole('button', { name: 'Replace the protocol' });
  await confirm.waitFor({ timeout: 30000 });
  await sleep(500);
  if (label === 'v1') await shot('04-import-confirm');
  await confirm.click();
  // The frame loads again from REDCap's copy.
  await frame.waitForFunction(
    (rev) =>
      window.NC_ARCHITECT_STATE && window.NC_ARCHITECT_STATE.revision > rev,
    before.revision,
    { timeout: 120000, polling: 200 },
  );
  await frame
    .getByRole('list', { name: 'Protocol stages' })
    .waitFor({ timeout: 60000 });
  const s = await A.waitForState(
    frame,
    (x) => x.status?.upToDate && !x.saving && !x.queued,
    {
      what: `${label} saved and published`,
      timeout: 120000,
    },
  );
  await sleep(1200);
  return s;
}

// v1: two choice variables with values REDCap could keep and values it could not.
let s = await importFile(files[0], 'v1');
await shot('05-imported');
let m = await meta();
out.v1 = {
  closeness: m.person_closeness?.select_choices_or_calculations,
  topics: m.person_topics?.select_choices_or_calculations,
};
check(
  'v1 closeness codes',
  m.person_closeness?.select_choices_or_calculations ===
    '1, Very close | 2, Somewhat close | 3, Not close',
  out.v1.closeness,
);
check(
  'v1 topics codes (values kept where REDCap accepts them)',
  m.person_topics?.select_choices_or_calculations ===
    'work, work | 1, family life | sports, sports',
  out.v1.topics,
);
const labels = sql(
  `select distinct form_name, form_menu_description from redcap_metadata where project_id = ${pid} and form_menu_description is not null`,
);
out.labels = labels;
check(
  'instrument labels',
  /nc_node_person\tNetwork Canvas node: Person/.test(labels) &&
    /nc_ego\tNetwork Canvas: ego/.test(labels),
  labels,
);
const rights = sql(
  `select username, data_entry, data_export_instruments from redcap_user_rights where project_id = ${pid} and username = 'nc_tmp_user2'`,
);
const role = sql(
  `select role_name, data_entry, data_export_instruments from redcap_user_roles where project_id = ${pid}`,
);
out.rights = { user2: rights, role };
check(
  'user rights copied from the host instrument',
  /\[nc_node_person,129\]/.test(rights) &&
    /\[nc_node_person,2\]/.test(rights) &&
    /\[nc_node_person,129\]/.test(role) &&
    /\[nc_node_person,2\]/.test(role),
  out.rights,
);

// v2: options reversed, one added first, one removed: codes keep their meaning.
s = await importFile(files[1], 'v2');
m = await meta();
out.v2 = {
  closeness: m.person_closeness?.select_choices_or_calculations,
  topics: m.person_topics?.select_choices_or_calculations,
};
check(
  'v2 closeness codes stable',
  m.person_closeness?.select_choices_or_calculations ===
    'Acquaintance, Acquaintance | 3, Not close | 2, Somewhat close | 1, Very close',
  out.v2.closeness,
);
check(
  'v2 topics codes stable',
  m.person_topics?.select_choices_or_calculations ===
    'health, health | 1, family life | sports, sports',
  out.v2.topics,
);

// A field of the researcher's own that a new name could clash with.
const dict = await api(project, { content: 'metadata' });
const own = {
  ...dict[0],
  field_name: 'person_closeness_2',
  form_name: dict[0].form_name,
  field_type: 'text',
  field_label: 'My own field',
  select_choices_or_calculations: '',
  field_annotation: '',
  identifier: '',
  text_validation_type_or_show_slider_number: '',
};
const imported = await api(project, {
  content: 'metadata',
  data: JSON.stringify([...dict.slice(0, 1), own, ...dict.slice(1)]),
});
check('own field added', Number(imported) === dict.length + 1, imported);

// v3 deletes closeness; v4 creates a variable with the same name.
s = await importFile(files[2], 'v3');
m = await meta();
check(
  'v3 closeness field removed',
  !m.person_closeness,
  Object.keys(m).filter((f) => f.startsWith('person_close')),
);
s = await importFile(files[3], 'v4');
m = await meta();
const closeFields = Object.keys(m).filter((f) => f.startsWith('person_close'));
out.v4 = {
  closeFields,
  closeness: m.person_closeness_3?.select_choices_or_calculations,
};
check(
  "v4 recreated variable gets a new field (not the deleted one, not the researcher's)",
  !m.person_closeness &&
    m.person_closeness_2?.field_label === 'My own field' &&
    Boolean(m.person_closeness_3),
  closeFields,
);
check(
  'v4 new choice codes',
  m.person_closeness_3?.select_choices_or_calculations ===
    'Close, Close | Distant, Distant',
  out.v4.closeness,
);
const names = JSON.parse(setting('architect-names'));
out.namesCodes = Object.keys(names.codes ?? {}).length;

// Publishing when the window closes straight after a change.
await A.go(frame, '/protocol');
await frame.getByRole('list', { name: 'Protocol stages' }).waitFor();
const before = await A.archState(frame);
const description = frame.getByPlaceholder(/Enter a description/);
await description.fill(`Closed straight after this change ${Date.now()}`);
await description.press('Tab');
const tChange = Date.now();
await frame.waitForFunction(() => window.NC_ARCHITECT_STATE.saving, null, {
  timeout: 10000,
  polling: 10,
});
const sentMs = Date.now() - tChange;
await page.close({ runBeforeUnload: false });
await sleep(4000);
const rev = Number(setting('architect-revision'));
const pub = JSON.parse(setting('architect-published'));
out.closeTest = {
  revisionBefore: before.revision,
  revisionAfter: rev,
  published: pub,
  saveSentAfterMs: sentMs,
};
check(
  'closed window: the change was saved and published',
  rev === before.revision + 1 && pub.revision === rev,
  out.closeTest,
);
page = await context.newPage();
watch(page);
({ frame } = await A.openArchitect(page, pid));
s = await A.waitForState(frame, (x) => x.status?.upToDate, {
  what: 'up to date',
});
check(
  'reopened: interviews use the saved revision',
  s.status.published.revision === s.revision,
  { published: s.status.published.version, revision: s.revision },
);

// REDCap's pages: the Online Designer warning, and no Data dictionary page.
await page.goto(
  `${BASE}/Design/online_designer.php?pid=${pid}&page=nc_node_person`,
);
await page.locator('#nc-managed-warning').waitFor({ timeout: 20000 });
await shot('06-online-designer-warning');
await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
await page.locator('#nc-managed-warning').waitFor({ timeout: 20000 });
await shot('07-online-designer-instruments-warning');
await page.goto(`${BASE}/Design/data_dictionary_upload.php?pid=${pid}`);
check(
  'Data Dictionary page warning',
  (await page.locator('#nc-managed-warning').count()) === 1,
);
await page.goto(`${BASE}/index.php?pid=${pid}`);
const menu = await page
  .locator('#west')
  .innerText()
  .catch(() => '');
check(
  'no "Network Canvas data dictionary" link',
  !/Network Canvas data dictionary/.test(menu) &&
    /Network Canvas Architect/.test(menu),
);

out.errors = errors;
fs.writeFileSync(`${state}/toolbar-dev.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ errors }, null, 1));
await browser.close();
