// The protocol editor's REDCap names, development: protocol files imported
// with "Protocol file > Import a protocol file" add, change and remove choice
// variables, and REDCap's fields follow with stable choice codes, retired
// names, no clash with the researcher's own fields, readable instrument
// labels and user rights on new instruments. Also: codes missing from names
// saved before codes existed are stored when the editor opens, without a new
// revision; a change saved just before the window closes is published; the
// warning when the interview is on the first instrument; and REDCap's design
// pages and project menu.
//   python3 -I scripts/setup_architect.py <state> --title "Names demo"
//   node e2e/editor-names.mjs <state> <screenshots>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { strToU8, zipSync } from 'fflate';
import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { BASE, api, loadProject, signIn, sql } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const variantScript = fileURLToPath(
  new URL('../scripts/protocol_variant.py', import.meta.url),
);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
let page = await context.newPage();
const errors = [];
const watch = (p) => p.on('pageerror', (e) => errors.push(e.message));
watch(page);
const shot = (n, p = page) => p.screenshot({ path: `${shots}/names-${n}.png` });
const failed = [];
const check = (name, ok, detail) => {
  if (!ok) failed.push(name);
  console.log(
    ok ? 'PASS' : 'FAIL',
    name,
    detail === undefined ? '' : JSON.stringify(detail).slice(0, 400),
  );
};
const meta = async () =>
  Object.fromEntries(
    (await api(project, { content: 'metadata' })).map((r) => [r.field_name, r]),
  );
const choices = (m, f) => m[f]?.select_choices_or_calculations;
const mid = sql(
  "select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'",
);
const setSetting = (key, value) =>
  sql(
    `update redcap_external_module_settings set value = '${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' where external_module_id = ${mid} and project_id = ${pid} and \`key\` = '${key}'`,
  );
const metaSig = () =>
  sql(
    `select md5(group_concat(concat_ws('|', field_name, field_order, element_enum, misc, element_validation_type) order by field_name)) from redcap_metadata where project_id = ${pid}`,
  );

await signIn(page);
let { frame } = await E.openEditor(page, pid);
await shot('01-opened');
const host = E.setting(pid, 'interview-instrument') || 'network_canvas';

// A second user and a role, with read-only access to the interview's
// instrument and de-identified export rights; new nc_ instruments get the same.
sql(
  `insert into redcap_user_rights (project_id, username, data_entry, data_export_instruments) values (${pid}, 'nc_tmp_user2', '[${host},129][nc_ego,129]', '[${host},2][nc_ego,2]')`,
);
sql(
  `insert into redcap_user_roles (project_id, role_name, data_entry, data_export_instruments) values (${pid}, 'NC tmp role', '[${host},129][nc_ego,129]', '[${host},2][nc_ego,2]')`,
);

const saved = JSON.parse(E.setting(pid, 'architect-protocol'));
saved.codebook.node = {
  ...saved.codebook.node,
  [crypto.randomUUID()]: {
    name: 'Person',
    color: 'node-color-seq-1',
    shape: { default: 'circle' },
    variables: { [crypto.randomUUID()]: { name: 'name', type: 'text' } },
  },
};
const dir = fs.mkdtempSync(path.join(state, 'names-'));
const base = path.join(dir, 'base.netcanvas');
fs.writeFileSync(
  base,
  zipSync({ 'protocol.json': strToU8(JSON.stringify(saved)) }),
);
const variant = (from, to, ...args) => {
  execFileSync('python3', ['-I', variantScript, from, to, ...args]);
  return to;
};
const v1 = variant(
  base,
  path.join(dir, 'v1.netcanvas'),
  '--add-choice-variable',
  'Person:closeness:ordinal:Very close|Somewhat close|Not close',
  '--add-choice-variable',
  'Person:topics:categorical:work|family life|sports',
);
const v2 = variant(
  v1,
  path.join(dir, 'v2.netcanvas'),
  '--reorder-options',
  'Person:closeness',
  '--add-option',
  'Person:closeness:Acquaintance',
  '--remove-option',
  'Person:topics:work',
  '--add-option',
  'Person:topics:health',
);
const v3 = variant(
  v2,
  path.join(dir, 'v3.netcanvas'),
  '--remove-variable',
  'Person:closeness',
);
const v4 = variant(
  v3,
  path.join(dir, 'v4.netcanvas'),
  '--add-choice-variable',
  'Person:closeness:ordinal:Close|Distant',
);

// v1: choice values that REDCap could keep stay; the others get codes.
frame = await E.importProtocol(page, frame, pid, v1);
await shot('02-imported');
let m = await meta();
check(
  'v1 closeness codes',
  choices(m, 'person_closeness') ===
    '1, Very close | 2, Somewhat close | 3, Not close',
  choices(m, 'person_closeness'),
);
check(
  'v1 topics codes (values kept where REDCap accepts them)',
  choices(m, 'person_topics') ===
    'work, work | 1, family life | sports, sports',
  choices(m, 'person_topics'),
);
const labels = sql(
  `select distinct form_name, form_menu_description from redcap_metadata where project_id = ${pid} and form_menu_description is not null`,
);
check(
  'instrument labels',
  /nc_node_person\tNetwork Canvas node: Person/.test(labels),
  labels,
);
const rights = sql(
  `select data_entry, data_export_instruments from redcap_user_rights where project_id = ${pid} and username = 'nc_tmp_user2'`,
);
const role = sql(
  `select data_entry, data_export_instruments from redcap_user_roles where project_id = ${pid} and role_name = 'NC tmp role'`,
);
check(
  'user rights copied from the host instrument',
  /\[nc_node_person,129\]/.test(rights) &&
    /\[nc_node_person,2\]/.test(rights) &&
    /\[nc_node_person,129\]/.test(role) &&
    /\[nc_node_person,2\]/.test(role),
  { rights, role },
);

// v2: options reversed, one added first, one removed: codes keep their meaning.
frame = await E.importProtocol(page, frame, pid, v2);
m = await meta();
check(
  'v2 closeness codes stable',
  choices(m, 'person_closeness') ===
    'Acquaintance, Acquaintance | 3, Not close | 2, Somewhat close | 1, Very close',
  choices(m, 'person_closeness'),
);
check(
  'v2 topics codes stable',
  choices(m, 'person_topics') ===
    'health, health | 1, family life | sports, sports',
  choices(m, 'person_topics'),
);

// A field of the researcher's own that a new name could clash with.
const dict = await api(project, { content: 'metadata' });
const own = {
  ...dict[0],
  field_name: 'person_closeness_2',
  field_type: 'text',
  field_label: 'My own field',
  select_choices_or_calculations: '',
  field_annotation: '',
  identifier: '',
  text_validation_type_or_show_slider_number: '',
};
const added = await api(project, {
  content: 'metadata',
  data: JSON.stringify([dict[0], own, ...dict.slice(1)]),
});
check('own field added', Number(added) === dict.length + 1, added);

// v3 deletes closeness; v4 creates a variable with the same name.
frame = await E.importProtocol(page, frame, pid, v3);
m = await meta();
check(
  'v3 closeness field removed',
  !m.person_closeness,
  Object.keys(m).filter((f) => f.startsWith('person_close')),
);
frame = await E.importProtocol(page, frame, pid, v4);
m = await meta();
check(
  "v4 recreated variable gets a new field (not the deleted one, not the researcher's)",
  !m.person_closeness &&
    m.person_closeness_2?.field_label === 'My own field' &&
    Boolean(m.person_closeness_3),
  Object.keys(m).filter((f) => f.startsWith('person_close')),
);
check(
  'v4 new choice codes',
  choices(m, 'person_closeness_3') === 'Close, Close | Distant, Distant',
  choices(m, 'person_closeness_3'),
);

// Names saved before choice codes existed: opening the editor stores the
// codes, and changes no revision, publication or field.
const names = JSON.parse(E.setting(pid, 'architect-names'));
const codesBefore = names.codes;
delete names.codes;
delete names.scopes;
setSetting('architect-names', JSON.stringify(names));
const before = {
  revision: E.setting(pid, 'architect-revision'),
  published: E.setting(pid, 'architect-published'),
  meta: metaSig(),
};
({ frame } = await E.openEditor(page, pid));
await page.waitForTimeout(4000);
const after = {
  revision: E.setting(pid, 'architect-revision'),
  published: E.setting(pid, 'architect-published'),
  meta: metaSig(),
};
// The codes follow the legacy rule, so they equal the earlier ones only where
// those followed it.
const stored = JSON.parse(E.setting(pid, 'architect-names'));
check(
  'legacy names: codes and scopes stored on open',
  Object.keys(stored.codes ?? {}).length > 0 &&
    Object.keys(stored.scopes ?? {}).length > 0,
  {
    codes: Object.keys(stored.codes ?? {}).length,
    sameAsBefore: JSON.stringify(stored.codes) === JSON.stringify(codesBefore),
  },
);
check(
  'legacy names: no new revision, publication or field change',
  JSON.stringify(before) === JSON.stringify(after),
  { before, after },
);

// A change saved straight before the window closes is still published.
const revisionBefore = E.revision(pid);
await E.openSection(frame, 'Codebook');
const person = frame.getByRole('region', { name: 'Person' });
await person
  .locator('[data-attribute="name"]')
  .getByRole('button', { name: 'Rename name' })
  .click();
const rename = frame.getByRole('dialog', { name: 'Rename attribute' });
await rename.getByRole('textbox', { name: 'Name' }).fill('full_name');
await rename.getByRole('button', { name: 'Rename' }).click();
await frame
  .locator('[data-nc="saved"][data-label="Saving to REDCap…"]')
  .waitFor({ timeout: 10000 });
await page.close({ runBeforeUnload: false });
await new Promise((r) => setTimeout(r, 4000));
const revisionAfter = E.revision(pid);
const published = JSON.parse(E.setting(pid, 'architect-published'));
check(
  'closed window: the change was saved and published',
  revisionAfter === revisionBefore + 1 && published.revision === revisionAfter,
  { revisionBefore, revisionAfter, published: published.revision },
);
page = await context.newPage();
watch(page);
({ frame } = await E.openEditor(page, pid));
check(
  'reopened: interviews use the saved revision',
  (await E.publishLabel(frame)).startsWith('Published: version'),
  await E.publishLabel(frame),
);

// The interview on the first instrument: the status details warn.
const firstForm = sql(
  `select form_name from redcap_metadata where project_id = ${pid} order by field_order limit 1`,
);
setSetting('interview-instrument', firstForm);
try {
  ({ frame } = await E.openEditor(page, pid));
  await E.details(frame);
  await shot('03-first-instrument');
  const text = await E.detailsText(frame);
  check(
    'warning when the interview is on the first instrument',
    /The interview is on the first instrument/.test(text),
    firstForm,
  );
} finally {
  setSetting('interview-instrument', host);
}

// REDCap's pages: the design warnings, and the project menu's link.
await page.goto(
  `${BASE}/Design/online_designer.php?pid=${pid}&page=nc_node_person`,
);
await page.locator('#nc-managed-warning').waitFor({ timeout: 20000 });
await shot('04-online-designer-warning');
check(
  'Online Designer warning names the protocol editor',
  /managed by the Network Canvas protocol editor/.test(
    await page.locator('#nc-managed-warning').innerText(),
  ),
);
await page.goto(`${BASE}/Design/data_dictionary_upload.php?pid=${pid}`);
check(
  'Data Dictionary page warning',
  (await page.locator('#nc-managed-warning').count()) === 1,
);
await page.goto(`${BASE}/index.php?pid=${pid}`);
const menu = await page.locator('#west').innerText();
check(
  'project menu links to the protocol editor',
  /Network Canvas protocol editor/.test(menu) && !/Architect/.test(menu),
);

check('no page errors', errors.length === 0, errors);
await browser.close();
process.exit(failed.length ? 1 : 0);
