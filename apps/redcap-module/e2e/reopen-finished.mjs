// A finished co-produced interview, opened again ("Open the finished
// interview"), opens in its completed state: it is not finished a second
// time, even though its finish stage finishes automatically, and the
// record's finish time and the module's log do not change. A finish request
// for the finished interview is refused.
//
//   npx tsx scripts/finish-protocol.ts <dir>/finish.netcanvas
//   python3 -I scripts/setup_demo.py <dir>/finish.netcanvas <state> --title "NC tmp – reopen finished"
//   node e2e/reopen-finished.mjs <state> [<earlier record>]
//
// <earlier record>: a record of the same project whose interview was
// finished by an earlier version of the module (its session has no finish
// time); it is opened again with the same checks.
//
// Delete the project afterwards. Exits 1 if a check fails.
import { chromium } from 'playwright';

import { api, BASE, loadProject, record, signIn, sql } from './lib.mjs';

const [state, earlier] = process.argv.slice(2);
if (!state) {
  console.error('usage: node e2e/reopen-finished.mjs <state>');
  process.exit(2);
}
const project = loadProject(state);
const { pid } = project;
if (!Number.isInteger(pid) || pid === 50)
  throw new Error(`refusing to use pid ${pid}`);
const rec = `R${Date.now() % 100000}`;
await api(project, {
  content: 'record',
  data: JSON.stringify([
    { record_id: rec, consent_name: 'Sam', consent_agree: '1' },
  ]),
});

const finishLogs = () =>
  Number(
    sql(
      `select count(*) from redcap_external_modules_log where project_id = ${pid} and message = 'Network Canvas interview finished'`,
    ),
  );
const hostFields = async (id) => {
  const base = (await record(project, id)).find(
    (r) => !r.redcap_repeat_instrument,
  );
  return { status: base?.nc_status, finished: base?.nc_finished };
};

const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1280, height: 800 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);
const formUrl = (id) =>
  `${BASE}/DataEntry/index.php?pid=${pid}&id=${id}&page=interview&event_id=${project.event_id}`;

/** Opens the interview from the form; resolves with its frame. */
async function launch(id) {
  await page.goto(formUrl(id));
  await page.waitForSelector('#nc-launch-btn');
  const label = (await page.textContent('#nc-launch-btn'))?.trim();
  await page.click('#nc-launch-btn');
  const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
  return { label, frame };
}
const completed = (frame) =>
  frame
    .getByRole('button', { name: 'Return to the REDCap record' })
    .waitFor({ timeout: 60000 });

const failures = [];
const check = (ok, what, detail = '') => {
  console.log(ok ? 'ok  ' : 'FAIL', what, detail);
  if (!ok) failures.push(what);
};

/** Opens a finished interview again: it must stay as it was. */
async function reopen(id) {
  const before = await hostFields(id);
  const logs = finishLogs();
  // nc_finished has whole seconds: a second finish must fall in a later
  // second to be seen.
  await new Promise((r) => setTimeout(r, 1100));
  const { label, frame } = await launch(id);
  check(
    label === 'Open the finished interview',
    `${id}: the form offers the finished interview`,
    label,
  );
  await completed(frame);
  const finishedInPage = await page.evaluate(
    () => window.NC_FINISH_RESULT !== undefined,
  );
  check(!finishedInPage, `${id}: opening it sends no finish`);
  const after = await hostFields(id);
  check(
    after.status === '2' && after.finished === before.finished,
    `${id}: nc_status and nc_finished are unchanged`,
    JSON.stringify({ before, after }),
  );
  check(finishLogs() === logs, `${id}: no second finish is logged`);

  // A finish request for the finished interview is refused.
  const refused = await page.evaluate(async () => {
    try {
      await window.NC_REDCAP_HOST.finish({
        snapshot: { id: 'replay' },
        rows: [],
        finish: { stageId: 'replay', outcome: 'completed' },
        protocolLabel: 'replay',
        warnings: [],
        step: 0,
        protocolHash: '',
        revision: 0,
        writer: crypto.randomUUID(),
        seq: 0,
      });
      return 'accepted';
    } catch (e) {
      return String(e?.message ?? e);
    }
  });
  check(
    /already finished/.test(refused),
    `${id}: a finish request for it is refused`,
    refused,
  );
  check(
    (await hostFields(id)).finished === before.finished,
    `${id}: the refused request changes nothing`,
  );
}

try {
  // 1. The first interview: the information page, then the finish stage,
  //    which finishes the interview as soon as it is reached.
  const logsBefore = finishLogs();
  const { frame } = await launch(rec);
  await frame.getByRole('button', { name: 'Next Step' }).click();
  await completed(frame);
  check(
    (await hostFields(rec)).status === '2',
    'the first finish sets nc_status to 2',
  );
  check(finishLogs() === logsBefore + 1, 'the first finish is logged once');

  // 2. Opened again.
  await reopen(rec);
  if (earlier) await reopen(earlier);
} finally {
  await browser.close();
}
console.log('page errors', errors);
process.exit(failures.length ? 1 : 0);
