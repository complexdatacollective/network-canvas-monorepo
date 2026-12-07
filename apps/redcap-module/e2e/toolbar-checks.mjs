// Checks after the resource storage rework (development project):
//   [FIRST=<protocol with choice variables>] node e2e/toolbar-checks.mjs <state> <screenshots> <file with a large resource>
// 1. Names saved before choice codes were (codes and scopes removed): opening
//    Architect stores the codes without a new revision or publication.
// 2. "Download the published protocol" gives REDCap's .netcanvas file.
// 3. Importing a file with a large resource shows the upload's progress in the
//    save state (the upload requests are slowed down for the screenshot).
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { loadProject, signIn, sql } from './lib.mjs';

const [state, shots, bigFile] = process.argv.slice(2);
const pid = loadProject(state).pid;
const setting = (key) =>
  sql(
    `select value from redcap_external_module_settings where project_id = ${pid} and \`key\` = '${key}'`,
  ).replace(/\\\\/g, '\\');
const setSetting = (key, value) =>
  sql(
    `update redcap_external_module_settings set value = '${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' where project_id = ${pid} and \`key\` = '${key}'`,
  );
const check = (name, ok, detail) =>
  console.log(
    ok ? 'PASS' : 'FAIL',
    name,
    detail === undefined ? '' : JSON.stringify(detail).slice(0, 400),
  );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const metaSig = () =>
  sql(
    `select md5(group_concat(concat_ws('|', field_name, field_order, element_enum, misc, element_validation_type) order by field_name)) from redcap_metadata where project_id = ${pid}`,
  );

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);

// FIRST=<file>: a protocol with choice variables, imported before the checks.
if (process.env.FIRST) {
  const { frame } = await A.openArchitect(page, pid);
  const rev = (await A.archState(frame)).revision;
  await frame.locator('[data-nc-action="file-menu"]').click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    frame.getByRole('menuitem', { name: /Import a protocol file/ }).click(),
  ]);
  await chooser.setFiles(process.env.FIRST);
  await frame.getByRole('button', { name: 'Replace the protocol' }).click();
  await frame.waitForFunction(
    (r) => window.NC_ARCHITECT_STATE?.revision > r,
    rev,
    { timeout: 120000, polling: 200 },
  );
  await sleep(2000);
}

// 1.
const names = JSON.parse(setting('architect-names'));
const codesBefore = names.codes;
delete names.codes;
delete names.scopes;
setSetting('architect-names', JSON.stringify(names));
const before = {
  revision: setting('architect-revision'),
  published: setting('architect-published'),
  saved: setting('architect-saved'),
  meta: metaSig(),
};
let { frame } = await A.openArchitect(page, pid);
await A.waitForState(
  frame,
  (x) => x.status?.upToDate && !x.saving && !x.queued,
  { what: 'ready' },
);
await sleep(4000);
const after = {
  revision: setting('architect-revision'),
  published: setting('architect-published'),
  saved: setting('architect-saved'),
  meta: metaSig(),
};
const stored = JSON.parse(setting('architect-names'));
check(
  'legacy names: no new revision, publication or field change',
  JSON.stringify(before) === JSON.stringify(after),
  { before: before.revision, after: after.revision },
);
// The codes are the legacy rule's (equal to the earlier ones only where those followed it).
check(
  'legacy names: codes and scopes stored',
  Object.keys(stored.codes ?? {}).length > 0 &&
    Object.keys(stored.scopes ?? {}).length > 0,
  {
    codes: Object.keys(stored.codes ?? {}).length,
    sameAsBefore: JSON.stringify(stored.codes) === JSON.stringify(codesBefore),
  },
);

// 2.
await frame.locator('[data-nc-action="file-menu"]').click();
const [download] = await Promise.all([
  page.waitForEvent('download'),
  frame
    .getByRole('menuitem', { name: /Download the published protocol/ })
    .click(),
]);
const file = `${state}/published.netcanvas`;
await download.saveAs(file);
const head = fs.readFileSync(file).subarray(0, 2).toString();
check(
  'published .netcanvas downloaded',
  head === 'PK' && download.suggestedFilename().endsWith('.netcanvas'),
  { name: download.suggestedFilename(), bytes: fs.statSync(file).size },
);

// 3.
await page.route('**/resource-upload.php*', async (route) => {
  await sleep(2500);
  await route.continue();
});
await frame.locator('[data-nc-action="file-menu"]').click();
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser'),
  frame.getByRole('menuitem', { name: /Import a protocol file/ }).click(),
]);
await chooser.setFiles(bigFile);
await frame.getByRole('button', { name: 'Replace the protocol' }).click();
const note = frame.locator('[data-nc="upload-note"]');
await note.waitFor({ timeout: 60000 });
await sleep(300);
await page.screenshot({ path: `${shots}/toolbar-32-upload-progress.png` });
const shown = {
  text: await note.evaluate((e) => e.firstChild?.textContent),
  note: await note.getAttribute('data-note'),
};
check(
  'upload progress shown in the save state',
  /^\d+%$/.test(shown.text) && /Uploading .*MB/.test(shown.note),
  shown,
);
await frame.waitForFunction(
  (rev) => window.NC_ARCHITECT_STATE?.revision > rev,
  Number(after.revision),
  { timeout: 120000, polling: 200 },
);
check('import saved', true, { revision: setting('architect-revision') });
console.log(JSON.stringify({ errors }));
await browser.close();
