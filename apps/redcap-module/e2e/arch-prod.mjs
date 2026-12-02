// Architect inside REDCap, production: Draft Mode states, an addition that
// REDCap approves automatically, a change that needs an administrator, and
// publishing.
//   node e2e/arch-prod.mjs <state> <screenshots>
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { BASE, signIn, loadProject } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const out = { pid, steps: [] };
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n, full = false) =>
  page.screenshot({ path: `${shots}/architect-${n}.png`, fullPage: full });
const record = (label, s, extra = {}) => {
  const r = {
    label,
    revision: s.revision,
    roundTripMs: s.lastSaveMs,
    status: {
      projectStatus: s.status.projectStatus,
      draftMode: s.status.draftMode,
      pending: s.status.pending,
      canPublish: s.status.canPublish,
      publishBlocked: s.status.publishBlocked,
    },
    sync: s.status.sync,
    ...extra,
  };
  out.steps.push(r);
  console.log(
    label,
    JSON.stringify({
      ...r.status,
      outcome: r.sync?.outcome,
      syncMs: r.sync?.ms,
      added: r.sync?.added,
      removed: r.sync?.removed,
      changed: r.sync?.changed?.map((c) => c.field),
      ...extra,
    }),
  );
};

async function projectStatus() {
  await page.goto(`${BASE}/ProjectSetup/index.php?pid=${pid}`);
  return page.evaluate(
    () => document.body.innerText.match(/Project status:\s*(\S+)/)?.[1] ?? null,
  );
}

async function submitDraft(label) {
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await page.locator('input[value="Submit Changes for Review"]').click();
  const confirm = page.locator('#confirm-review');
  await confirm.waitFor({ state: 'visible' });
  await shot(`${label}-submit-dialog`);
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
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  return {
    madeAutomatically:
      /changes you just submitted were made AUTOMATICALLY/i.test(text),
    awaitingReview: /Awaiting review of project changes/i.test(text),
  };
}

async function editAndSave(frame, label, fn) {
  const before = await A.archState(frame);
  const t = Date.now();
  await fn();
  const s = await A.waitForSave(frame, before.revision);
  record(label, s, { wallMs: Date.now() - t });
  return s;
}

await signIn(page);

// 1. Production, through Project Setup's own button and dialog.
if ((await projectStatus()) === 'Development') {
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
}
out.statusAfterMove = await projectStatus();
await shot('20-prod-redcap-project-setup');

let { frame } = await A.openArchitect(page, pid);
await page.waitForTimeout(500);
await shot('21-prod-opened');

// 2. Add a variable: held while Draft Mode is off.
let s = await editAndSave(frame, 'add nickname (draft off)', async () => {
  await A.openStage(frame, 'About each person');
  await A.addFormField(frame, {
    variableName: 'nickname',
    promptText: 'What do you call this person?',
    inputControl: 'Text Input',
  });
  await A.finishEditing(frame);
});
await shot('22-prod-held-draft-off');

// 3. "Enter Draft Mode and write the changes" in the status bar.
let t = Date.now();
await A.clickAction(page, 'enter-draft');
s = await A.waitForState(
  frame,
  (x) => x.status?.draftMode === 1 && x.status?.sync?.outcome === 'drafted',
  { what: 'drafted' },
);
record('entered Draft Mode and wrote the draft', s, { wallMs: Date.now() - t });
await shot('23-prod-drafted');

// 4. Another change while the draft is open goes straight into the draft.
s = await editAndSave(frame, 'add notes (draft on)', async () => {
  await A.openStage(frame, 'About you');
  await A.addFormField(frame, {
    variableName: 'notes',
    promptText: 'Anything else about you?',
    inputControl: 'Text Area',
  });
  await A.finishEditing(frame);
});
await shot('24-prod-drafted-second-change');

await page.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
await shot('25-prod-redcap-drafted-changes', true);

// 5. Submit: only new fields, so REDCap approves it automatically.
out.firstSubmit = await submitDraft('26-prod');
await shot('27-prod-redcap-after-submit');
({ frame } = await A.openArchitect(page, pid));
s = await A.waitForState(
  frame,
  (x) => x.status?.draftMode === 0 && x.status?.canPublish,
  { what: 'fields match' },
);
record('after automatic approval', s);
await shot('28-prod-ready-to-publish');
t = Date.now();
await A.clickAction(page, 'publish');
s = await A.waitForState(frame, (x) => x.status?.upToDate && !x.publishing, {
  what: 'published',
});
record('published', s, {
  wallMs: Date.now() - t,
  published: s.status.published,
});
await shot('29-prod-published');

// 6. A change that needs an administrator: remove "close" (it has data).
s = await editAndSave(frame, 'remove close field from the form', async () => {
  await A.openStage(frame, 'About each person');
  const sec = A.section(frame, 'Form configuration');
  const rows = sec.getByRole('listitem');
  const row = rows.filter({ hasText: 'close' });
  await row.getByRole('button', { name: 'Delete field' }).click();
  const confirm = frame
    .getByRole('dialog')
    .getByRole('button', { name: /Delete|Remove/ })
    .last();
  if (await confirm.count()) await confirm.click();
  await A.finishEditing(frame);
});
await A.go(frame, '/protocol/codebook');
const del = frame.getByRole('button', { name: /Delete attribute/ });
out.deletableAttributes = await del.evaluateAll((bs) =>
  bs.map((b) => b.getAttribute('aria-label') || b.textContent),
);
await shot('30-prod-codebook-close-unused');
s = await editAndSave(frame, 'delete attribute close', async () => {
  await del.first().click();
  const dialog = frame.getByRole('dialog');
  if (await dialog.count())
    await dialog
      .getByRole('button', { name: /Delete/ })
      .last()
      .click();
});
await shot('31-prod-held-critical');
t = Date.now();
await A.clickAction(page, 'enter-draft');
s = await A.waitForState(
  frame,
  (x) => x.status?.draftMode === 1 && x.status?.sync?.outcome === 'drafted',
  { what: 'drafted' },
);
record('drafted removal', s, { wallMs: Date.now() - t });
await shot('32-prod-drafted-critical');
await page.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
await shot('33-prod-redcap-critical-change', true);
out.secondSubmit = await submitDraft('34-prod');
await shot('35-prod-redcap-awaiting-review');

// 7. While the draft waits for review, field changes are refused.
({ frame } = await A.openArchitect(page, pid));
await shot('36-prod-waiting-for-review');
s = await editAndSave(
  frame,
  'add met_where while waiting for review',
  async () => {
    await A.openStage(frame, 'About each person');
    await A.addFormField(frame, {
      variableName: 'met_where',
      promptText: 'Where did you meet this person?',
      inputControl: 'Text Input',
    });
    await A.finishEditing(frame);
  },
);
await shot('37-prod-refused-while-review');

// 8. An administrator approves the draft on REDCap's own page.
await page.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
await shot('38-prod-redcap-admin-review', true);
await page.locator('#commitBtns button.btn-primaryrc').first().click();
const approveDialog = page.locator('.ui-dialog:visible');
await approveDialog.waitFor();
await shot('39-prod-redcap-admin-approve-dialog');
await Promise.all([
  page.waitForNavigation({ timeout: 60000 }),
  approveDialog.getByRole('button').last().click(),
]);
await page.waitForLoadState('load');
await shot('40-prod-redcap-approved');

// 9. Back in Architect: the removal is live; the addition made during the
// review is held, so Draft Mode again, submit, and publish.
({ frame } = await A.openArchitect(page, pid));
s = await A.waitForState(
  frame,
  (x) => x.status?.draftMode === 0 && x.status?.sync?.outcome === 'held',
  { what: 'held after approval' },
);
record('after approval', s);
await shot('41-prod-after-approval-held');
t = Date.now();
await A.clickAction(page, 'enter-draft');
s = await A.waitForState(
  frame,
  (x) => x.status?.draftMode === 1 && x.status?.sync?.outcome === 'drafted',
  { what: 'drafted' },
);
record('drafted met_where', s, { wallMs: Date.now() - t });
out.thirdSubmit = await submitDraft('42-prod');
({ frame } = await A.openArchitect(page, pid));
s = await A.waitForState(
  frame,
  (x) =>
    x.status?.draftMode === 0 && x.status?.canPublish && !x.status?.pending,
  { what: 'fields match' },
);
await shot('43-prod-ready-to-publish');
t = Date.now();
await A.clickAction(page, 'publish');
s = await A.waitForState(frame, (x) => x.status?.upToDate && !x.publishing, {
  what: 'published',
});
record('published again', s, {
  wallMs: Date.now() - t,
  published: s.status.published,
});
await shot('44-prod-published');
await page.goto(`${BASE}/Design/data_dictionary_codebook.php?pid=${pid}`);
await shot('45-prod-redcap-codebook', true);
out.errors = errors;
console.log(
  JSON.stringify({
    firstSubmit: out.firstSubmit,
    secondSubmit: out.secondSubmit,
    thirdSubmit: out.thirdSubmit,
    errors,
  }),
);
fs.writeFileSync(`${state}/arch-prod.json`, JSON.stringify(out, null, 1));
await browser.close();
