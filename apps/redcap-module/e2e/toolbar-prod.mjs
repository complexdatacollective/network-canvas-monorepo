// Architect's integrated REDCap toolbar, production part. Runs on the project
// that toolbar-dev.mjs used (its protocol is v4):
//   node e2e/toolbar-prod.mjs <state> <screenshots> <v5> <v6> <v7>
// v5 adds a variable (REDCap approves it automatically), v6 removes a choice
// that has data (an administrator must approve it), v7 adds a variable while
// the system setting "Allow Architect to write into Draft Mode drafts" is No
// (the researcher downloads the data dictionary and uploads it).
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import {
  BASE,
  api,
  loadProject,
  signIn,
  sql,
  uploadThroughRedcap,
} from './lib.mjs';

const [state, shots, v5, v6, v7] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const out = { pid, checks: {} };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n, full = false) =>
  page.screenshot({ path: `${shots}/toolbar-${n}.png`, fullPage: full });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, detail) => {
  out.checks[name] = { ok: Boolean(ok), detail };
  console.log(
    ok ? 'PASS' : 'FAIL',
    name,
    detail === undefined ? '' : JSON.stringify(detail).slice(0, 600),
  );
};
const mid = sql(
  "select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'",
);

let frame;
const open = async () => {
  ({ frame } = await A.openArchitect(page, pid));
  return frame;
};
async function popover(name, waitFor) {
  const d = await A.openStatus(frame);
  if (waitFor) await d.locator(waitFor).first().waitFor({ timeout: 30000 });
  await sleep(700);
  await shot(name);
  const text = (await d.innerText()).replace(/\s+/g, ' ');
  await A.closeStatus(frame);
  return text;
}

async function importFile(path, label) {
  const before = await A.archState(frame);
  await frame.locator('[data-nc-action="file-menu"]').click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    frame.getByRole('menuitem', { name: /Import a protocol file/ }).click(),
  ]);
  await chooser.setFiles(path);
  await frame.getByRole('button', { name: 'Replace the protocol' }).click();
  await frame.waitForFunction(
    (rev) => window.NC_ARCHITECT_STATE?.revision > rev,
    before.revision,
    { timeout: 120000, polling: 200 },
  );
  await frame
    .getByRole('list', { name: 'Protocol stages' })
    .waitFor({ timeout: 60000 });
  const s = await A.waitForState(
    frame,
    (x) => x.status && !x.saving && !x.queued,
    { what: `${label} saved` },
  );
  await sleep(1500);
  return s;
}

async function submitDraft() {
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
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
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  return {
    automatic: /changes you just submitted were made AUTOMATICALLY/i.test(text),
    awaitingReview: /Awaiting review of project changes/i.test(text),
  };
}

async function publishFromToolbar(label) {
  await A.waitForState(
    frame,
    (x) => x.status?.canPublish && !x.status?.upToDate,
    { what: `${label} publishable` },
  );
  await sleep(500);
  await shot(`${label}-ready-to-publish`);
  await A.clickAction(page, 'publish');
  const s = await A.waitForState(
    frame,
    (x) => x.status?.upToDate && !x.publishing,
    { what: `${label} published` },
  );
  await sleep(600);
  await shot(`${label}-published`);
  return s;
}

await signIn(page);

const FROM = Number(process.env.FROM ?? 1);
let s;
let text;
if (FROM <= 1) {
  // A record with data in a choice field, then production.
  const recordRows = [
    { record_id: '1' },
    {
      record_id: '1',
      redcap_repeat_instrument: 'nc_node_person',
      redcap_repeat_instance: '1',
      person_uid: 'u-1',
      person_name: 'Ann',
      person_closeness_3: 'Close',
    },
  ];
  out.recordImport = await api(project, {
    content: 'record',
    data: JSON.stringify(recordRows),
  });
  await page.goto(`${BASE}/ProjectSetup/index.php?pid=${pid}`);
  await page
    .getByRole('button', { name: 'Move project to production' })
    .click();
  await page.locator('#status_dialog').waitFor({ state: 'visible' });
  await page.check('#keep_data');
  await Promise.all([
    page.waitForURL(/msg=movetoprod/, { timeout: 60000 }),
    page
      .getByRole('button', { name: /YES, Move to Production Status/ })
      .click(),
  ]);

  await open();
  await shot('10-prod-toolbar');

  // 1. A new variable: held, then drafted, then approved automatically.
  s = await importFile(v5, 'v5');
  check(
    'held while Draft Mode is off',
    s.status.sync?.outcome === 'held' && s.status.pending,
    s.status.sync?.outcome,
  );
  await shot('11-prod-held-toolbar');
  text = await popover('12-prod-held-popover', '[data-nc="approval"]');
  check(
    'held popover predicts automatic approval',
    /REDCap will approve these changes automatically/.test(text) &&
      /Enter Draft Mode and write the changes/.test(text),
    text.slice(0, 300),
  );
  await A.clickAction(page, 'enter-draft');
  s = await A.waitForState(
    frame,
    (x) => x.status?.draftMode === 1 && x.status?.sync?.outcome === 'drafted',
    { what: 'drafted' },
  );
  await A.closeStatus(frame);
  await sleep(800);
  await shot('13-prod-draft-mode-toolbar');
  text = await popover('14-prod-drafted-popover', '[data-nc="approval"]');
  check(
    'drafted popover: draft matches, prediction automatic',
    /The draft matches the protocol/.test(text) &&
      /REDCap will approve these changes automatically/.test(text),
    text.slice(0, 400),
  );
  out.submit1 = await submitDraft();
  check(
    'REDCap approved automatically, as predicted',
    out.submit1.automatic,
    out.submit1,
  );
  await open();
  s = await publishFromToolbar('15-prod');
  check('published after approval', s.status.upToDate, s.status.published);
}
if (FROM > 1) await open();
// 2. A removed choice that has data: an administrator must approve it.
s = await importFile(v6, 'v6');
// REDCap's stored record count out of date (as when records arrive while
// REDCap cannot reach its own address).
sql(
  `insert into redcap_record_counts (project_id, record_count, time_of_count) values (${pid}, 0, now()) on duplicate key update record_count = 0`,
);
text = await popover('16-prod-admin-prediction-held', '[data-nc="approval"]');
check(
  'held popover predicts an administrator',
  /An administrator will have to approve/.test(text),
  text.slice(0, 400),
);
check(
  'record count warning',
  /stored record count for this project is 0/.test(text) &&
    /Clear all record & page caches/.test(text),
);
await A.clickAction(page, 'enter-draft');
s = await A.waitForState(
  frame,
  (x) => x.status?.draftMode === 1 && x.status?.sync?.outcome === 'drafted',
  { what: 'drafted v6' },
);
await A.closeStatus(frame);
text = await popover(
  '17-prod-admin-prediction-drafted',
  '[data-nc="approval"]',
);
check(
  'drafted popover predicts an administrator',
  /An administrator will have to approve/.test(text) && /Critical/.test(text),
  text.slice(0, 500),
);
sql(`delete from redcap_record_counts where project_id = ${pid}`);
out.submit2 = await submitDraft();
check(
  'REDCap sent it to an administrator, as predicted',
  out.submit2.awaitingReview && !out.submit2.automatic,
  out.submit2,
);
await open();
await sleep(1000);
await shot('18-prod-waiting-for-review-toolbar');
text = await popover('19-prod-waiting-for-review-popover');
check(
  'waiting for review shown',
  /waiting for an administrator to review them/.test(text),
);
// The administrator approves on REDCap's own page.
await page.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
await page.locator('#commitBtns button.btn-primaryrc').first().click();
const approveDialog = page.locator('.ui-dialog:visible');
await approveDialog.waitFor();
await Promise.all([
  page.waitForNavigation({ timeout: 60000 }),
  approveDialog.getByRole('button').last().click(),
]);
await open();
s = await publishFromToolbar('20-prod-after-review');

// 3. The administrators do not allow Architect to write into drafts.
sql(
  `insert into redcap_external_module_settings (external_module_id, project_id, \`key\`, type, value) values (${mid}, null, 'architect-draft-writes', 'string', 'no')`,
);
try {
  s = await importFile(v7, 'v7');
  text = await popover('21-fallback-held-popover');
  check(
    'fallback: held, no Enter Draft Mode button',
    !/Enter Draft Mode and write the changes/.test(text) &&
      /not allowed to write into drafts/.test(text),
    text.slice(0, 400),
  );
  // Draft Mode through REDCap's own Online Designer.
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await Promise.all([
    page.waitForNavigation({ timeout: 60000 }),
    page
      .locator(
        'input[value="Enter Draft Mode"], button:has-text("Enter Draft Mode")',
      )
      .first()
      .click(),
  ]);
  await open();
  s = await A.waitForState(
    frame,
    (x) => x.status?.draftMode === 1 && x.status?.sync?.outcome === 'manual',
    { what: 'manual' },
  );
  text = await popover(
    '22-fallback-download-popover',
    '[data-nc-action="download-dictionary"]',
  );
  check(
    'fallback: download offered, Architect did not write the draft',
    /Download the data dictionary \(CSV\)/.test(text) &&
      /REDCap's Data Dictionary page/.test(text),
    text.slice(0, 400),
  );
  const d = await A.openStatus(frame);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    d.locator('[data-nc-action="download-dictionary"]').click(),
  ]);
  const csv = `${state}/fallback-dictionary.csv`;
  await download.saveAs(csv);
  out.download = download.suggestedFilename();
  check(
    'CSV contains the new field',
    /person_hobby/.test(fs.readFileSync(csv, 'utf8')),
    out.download,
  );
  const draftRows = sql(
    `select count(*) from redcap_metadata_temp where project_id = ${pid} and field_name = 'person_hobby'`,
  );
  check(
    'Architect did not write person_hobby into the draft',
    draftRows === '0',
    draftRows,
  );
  out.upload = await uploadThroughRedcap(page, pid, csv);
  check(
    "uploaded on REDCap's Data Dictionary page",
    out.upload.ok,
    out.upload.summary,
  );
  await open();
  s = await A.waitForState(
    frame,
    (x) =>
      x.status?.sync?.outcome === 'drafted' && x.status?.sync?.byResearcher,
    { what: 'draft matches' },
  );
  text = await popover('23-fallback-draft-matches');
  check(
    'fallback: draft matches after the upload',
    /The draft matches the protocol/.test(text),
    text.slice(0, 300),
  );
  out.submit3 = await submitDraft();
  await open();
  s = await publishFromToolbar('24-fallback');
  check('fallback: published', s.status.upToDate, s.status.published);
} finally {
  sql(
    `delete from redcap_external_module_settings where external_module_id = ${mid} and project_id is null and \`key\` = 'architect-draft-writes'`,
  );
}
out.errors = errors;
fs.writeFileSync(`${state}/toolbar-prod.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ errors }, null, 1));
await browser.close();
