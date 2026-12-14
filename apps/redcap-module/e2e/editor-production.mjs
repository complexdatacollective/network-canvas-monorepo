// The protocol editor inside REDCap, production. Runs on the project that
// editor-authoring.mjs made:
//   node e2e/editor-production.mjs <state> <screenshots>
// 1. An addition is held while Draft Mode is off, is written into the draft
//    with "Enter Draft Mode", and REDCap approves it automatically, as the
//    status details predict; a second change while the draft is open goes
//    straight into it; publishing.
// 2. A removal of a field that has data needs an administrator, as
//    predicted (with REDCap's stored record count out of date, the details
//    say so); while the draft waits for review, changes to the fields are
//    refused; after approval, the change made during the review is held and
//    drafted, and the protocol is published.
// 3. With the system setting "Allow the protocol editor to write into Draft
//    Mode drafts" at No, the researcher downloads the data dictionary and
//    uploads it on REDCap's Data Dictionary page.
import fs from 'node:fs';
import path from 'node:path';

import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import {
  BASE,
  api,
  loadProject,
  signIn,
  sql,
  uploadThroughRedcap,
} from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
// REDCap's Data Dictionary page throws this on upload, harmlessly (lib.mjs).
const redcapUploadError = 'document.form.submit is not a function';
page.on('pageerror', (e) => {
  if (e.message !== redcapUploadError) errors.push(e.message);
});
const shot = (n, full = false) =>
  page.screenshot({ path: `${shots}/production-${n}.png`, fullPage: full });
const failed = [];
const check = (name, ok, detail) => {
  if (!ok) failed.push(name);
  console.log(
    ok ? 'PASS' : 'FAIL',
    name,
    detail === undefined ? '' : JSON.stringify(detail).slice(0, 500),
  );
};
const sync = () => JSON.parse(E.setting(pid, 'architect-sync') || 'null');
const mid = sql(
  "select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'",
);

let frame;
const open = async () => {
  ({ frame } = await E.openEditor(page, pid));
  return frame;
};

/** Changes a stage and saves it; returns what happened to REDCap's fields. */
async function changeStage(stage, change) {
  const before = E.revision(pid);
  await E.openStage(frame, stage);
  await change();
  await E.saveStage(frame);
  await E.waitForRevision(pid, before);
  return sync();
}

async function waitForStatus(label) {
  await frame
    .locator(`[data-nc="redcap-status"][data-state-label="${label}"]`)
    .waitFor({ timeout: 60000 });
}

await signIn(page);

// A record with data in the field that part 2 removes, then production.
const imported = await api(project, {
  content: 'record',
  data: JSON.stringify([
    { record_id: '1' },
    {
      record_id: '1',
      redcap_repeat_instrument: 'nc_node_person',
      redcap_repeat_instance: '1',
      person_name: 'Ann',
      person_close: '1',
    },
  ]),
});
check('record with data imported', imported?.count === 1, imported);
await E.moveToProduction(page, pid);
await open();
check('production', (await E.chip(frame)) === 'Production');
await shot('01-opened');

// 1. An addition: held, drafted, approved automatically, published.
let s = await changeStage('About each person', () =>
  E.addQuestion(frame, {
    attribute: 'nickname',
    control: 'Text Input',
    question: 'What do you call this person?',
  }),
);
check('held while Draft Mode is off', s?.outcome === 'held', s?.outcome);
await frame.locator('[data-nc-action="enter-draft-bar"]').waitFor();
await E.details(frame);
await shot('02-held-details');
let text = await E.detailsText(frame);
check(
  'held: details predict automatic approval',
  /Draft Mode is off/.test(text) &&
    /REDCap will approve these changes automatically/.test(text),
  text.slice(0, 400),
);
await E.enterDraftMode(frame);
check('drafted', sync()?.outcome === 'drafted', sync()?.added);
text = await E.detailsText(frame);
check(
  'drafted: the draft matches, approval automatic',
  /The draft matches the protocol/.test(text) &&
    /REDCap will approve these changes automatically/.test(text),
  text.slice(0, 400),
);
s = await changeStage('About you', () =>
  E.addQuestion(frame, {
    attribute: 'notes',
    control: 'Text Area',
    question: 'Anything else about you?',
  }),
);
check(
  'a change while the draft is open goes into the draft',
  s?.outcome === 'drafted' && s.added?.includes('ego_notes'),
  s,
);
await shot('03-drafted');
let submitted = await E.submitDraft(page, pid);
check('REDCap approved automatically', submitted.automatic, submitted);
await open();
await E.publish(frame);
check(
  'published after approval',
  (await E.publishLabel(frame)).startsWith('Published: version'),
);
await shot('04-published');

// 2. Removing a field that has data: an administrator must approve it.
await E.openStage(frame, 'About each person');
await E.section(frame, 'Form configuration')
  .getByRole('listitem')
  .filter({ hasText: 'Do you feel close' })
  .getByRole('button', { name: 'Delete field' })
  .click();
const confirm = frame
  .getByRole('alertdialog')
  .or(frame.getByRole('dialog'))
  .getByRole('button', { name: /Delete|Remove/ })
  .last();
if (await confirm.count()) await confirm.click();
let before = E.revision(pid);
await E.saveStage(frame);
await E.waitForRevision(pid, before);
await E.openSection(frame, 'Codebook');
before = E.revision(pid);
await frame
  .getByRole('region', { name: 'Person' })
  .locator('[data-attribute="close"]')
  .getByRole('button', { name: 'Delete close' })
  .click();
await frame
  .getByRole('alertdialog')
  .or(frame.getByRole('dialog'))
  .getByRole('button', { name: 'Delete attribute' })
  .click();
await E.waitForRevision(pid, before);
check(
  'removal held',
  sync()?.outcome === 'held' && sync().removed?.includes('person_close'),
  sync(),
);
// REDCap's stored record count out of date (as when records arrive while
// REDCap cannot reach its own address).
sql(
  `insert into redcap_record_counts (project_id, record_count, time_of_count) values (${pid}, 0, now()) on duplicate key update record_count = 0`,
);
try {
  await open();
  await E.details(frame);
  await shot('05-admin-prediction');
  text = await E.detailsText(frame);
  check(
    'held: details predict an administrator, and warn about the record count',
    /An administrator will have to approve/.test(text) &&
      /stored record count for this project is 0/.test(text) &&
      /Clear all record & page caches/.test(text),
    text.slice(0, 600),
  );
  await E.enterDraftMode(frame);
  text = await E.detailsText(frame);
  check(
    'drafted: details predict an administrator for a field with data',
    /An administrator will have to approve/.test(text) &&
      /Some of them have data/.test(text),
    text.slice(0, 600),
  );
} finally {
  sql(`delete from redcap_record_counts where project_id = ${pid}`);
}
submitted = await E.submitDraft(page, pid);
check(
  'REDCap sent it to an administrator',
  submitted.awaitingReview && !submitted.automatic,
  submitted,
);
await open();
await waitForStatus('Waiting for review');
text = await E.detailsText(frame);
check(
  'waiting for review shown',
  /waiting for an administrator to review them/.test(text),
  text.slice(0, 300),
);
s = await changeStage('About each person', () =>
  E.addQuestion(frame, {
    attribute: 'met_where',
    control: 'Text Input',
    question: 'Where did you meet this person?',
  }),
);
check('a change during the review is refused', s?.outcome === 'refused', s);
await shot('06-waiting-for-review');
await E.approveDraft(page, pid);
await open();
await waitForStatus('Production');
check(
  'after approval: the removal is live, the change made during the review is held',
  sync()?.outcome === 'held' &&
    !(await api(project, { content: 'metadata' })).some(
      (r) => r.field_name === 'person_close',
    ),
  sync(),
);
await E.enterDraftMode(frame);
submitted = await E.submitDraft(page, pid);
check('the held change is approved automatically', submitted.automatic);
await open();
await E.publish(frame);
await shot('07-published-after-review');

// 3. The administrators do not let the editor write into drafts.
sql(
  `insert into redcap_external_module_settings (external_module_id, project_id, \`key\`, type, value) values (${mid}, null, 'architect-draft-writes', 'string', 'no')`,
);
try {
  await open();
  s = await changeStage('About each person', () =>
    E.addQuestion(frame, {
      attribute: 'hobby',
      control: 'Text Input',
      question: "What is this person's hobby?",
    }),
  );
  text = await E.detailsText(frame);
  check(
    'manual: held, without "Enter Draft Mode and write the changes"',
    s?.outcome === 'held' &&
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
  await waitForStatus('Draft Mode');
  const d = await E.details(frame);
  await d
    .locator('[data-nc-action="download-dictionary"]')
    .waitFor({ timeout: 30000 });
  await shot('08-manual-download');
  text = (await d.innerText()).replace(/\s+/g, ' ');
  check(
    "manual: the dictionary is offered for REDCap's Data Dictionary page",
    sync()?.outcome === 'manual' &&
      /Download the data dictionary \(CSV\)/.test(text) &&
      /REDCap's Data Dictionary page/.test(text),
    text.slice(0, 400),
  );
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    d.locator('[data-nc-action="download-dictionary"]').click(),
  ]);
  const csv = path.join(fs.mkdtempSync(path.join(state, 'manual-')), 'dd.csv');
  await download.saveAs(csv);
  check(
    'the CSV has the new field',
    fs.readFileSync(csv, 'utf8').includes('person_hobby'),
  );
  check(
    'the editor did not write the draft',
    sql(
      `select count(*) from redcap_metadata_temp where project_id = ${pid} and field_name = 'person_hobby'`,
    ) === '0',
  );
  const upload = await uploadThroughRedcap(page, pid, csv);
  check("uploaded on REDCap's Data Dictionary page", upload.ok, upload);
  await open();
  text = await E.detailsText(frame);
  check(
    'manual: the draft matches after the upload',
    sync()?.outcome === 'drafted' &&
      sync().byResearcher === true &&
      /The draft matches the protocol/.test(text),
    text.slice(0, 300),
  );
  submitted = await E.submitDraft(page, pid);
  check('manual: approved automatically', submitted.automatic);
  await open();
  await E.publish(frame);
  await shot('09-manual-published');
} finally {
  sql(
    `delete from redcap_external_module_settings where external_module_id = ${mid} and project_id is null and \`key\` = 'architect-draft-writes'`,
  );
}

check('no page errors', errors.length === 0, errors);
await browser.close();
process.exit(failed.length ? 1 : 0);
