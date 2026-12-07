// The export page for a user whose export rights hash the record ID
// (ExportTrait.php): the record ID field is an identifier and the user has
// de-identified export rights on the first instrument, and full export rights
// on the interview and the module's instruments, so the network files are
// offered too. Exports one of two finished interviews, from the record fields
// and from the network files, as that user (REDCap's "View project as user")
// and as the administrator, and checks that each export contains exactly the
// selected interview, with the record ID hashed only for the user.
//
//   python3 -I scripts/setup_demo.py <protocol.netcanvas> <state> --title "NC tmp – hashed export"
//   node e2e/export-hashed.mjs <state>
//
// Creates the user nc_e2e_hashed (no password: it is only impersonated) and
// two records, A1 and B2. Removes the user again at the end. Delete the
// project afterwards. Exits 1 if a check fails.
import { chromium } from 'playwright';

import { API, api, BASE, loadProject, signIn, sql } from './lib.mjs';

const [state] = process.argv.slice(2);
if (!state) {
  console.error('usage: node e2e/export-hashed.mjs <state>');
  process.exit(2);
}
const project = loadProject(state);
const { pid } = project;
if (!Number.isInteger(pid) || pid === 50)
  throw new Error(`refusing to use pid ${pid}`);
const USER = 'nc_e2e_hashed';

// The record ID field is an identifier: REDCap hashes it for anything less
// than full export rights on the first instrument.
const pk = sql(
  `select field_name from redcap_metadata where project_id = ${pid} order by field_order limit 1`,
);
sql(
  `update redcap_metadata set field_phi = '1' where project_id = ${pid} and field_name = '${pk}'`,
);

// The user: de-identified export rights on the first instrument, full export
// rights on the interview and the module's instruments.
sql(
  `insert ignore into redcap_user_information (username, user_email, user_firstname, user_lastname, super_user) values ('${USER}', 'nc_e2e_hashed@redcap.test', 'Hashed', 'Export', 0)`,
);
const instruments = (await api(project, { content: 'instrument' })).map(
  (i) => i.instrument_name,
);
const first = instruments[0];
const imported = await api(project, {
  content: 'user',
  data: JSON.stringify([
    {
      username: USER,
      design: '0',
      user_rights: '0',
      forms: Object.fromEntries(instruments.map((f) => [f, '1'])),
      forms_export: Object.fromEntries(
        instruments.map((f) => [f, f === first ? '2' : '1']),
      ),
    },
  ]),
});
console.log('user rights', JSON.stringify(imported));

// Two finished interviews (the export rebuilds an empty network from them).
const records = await api(project, {
  content: 'record',
  data: JSON.stringify(
    ['A1', 'B2'].map((id) => ({
      [pk]: id,
      nc_status: '2',
      nc_session_id: `session-${id}`,
      nc_started: '2026-01-01 10:00:00',
      nc_finished: '2026-01-01 10:30:00',
    })),
  ),
});
console.log('records', JSON.stringify(records));
// Their network files (nc_network), as the module writes them.
for (const id of ['A1', 'B2']) {
  const file = {
    format: 'network-canvas-session/1',
    finish: { stageId: 'finish', outcome: 'completed' },
    session: {
      id: `session-${id}`,
      startTime: '2026-01-01T10:00:00.000Z',
      finishTime: '2026-01-01T10:30:00.000Z',
      lastUpdated: '2026-01-01T10:30:00.000Z',
      network: {
        ego: { _uid: `ego-${id}`, attributes: {} },
        nodes: [],
        edges: [],
      },
    },
  };
  const form = new FormData();
  for (const [k, v] of Object.entries({
    token: project.token,
    content: 'file',
    action: 'import',
    record: id,
    field: 'nc_network',
    returnFormat: 'json',
  }))
    form.append(k, v);
  form.append(
    'file',
    new Blob([JSON.stringify(file)], { type: 'application/json' }),
    `nc-network-${id}.json`,
  );
  const res = await fetch(API, { method: 'POST', body: form });
  console.log('network file', id, res.status);
}

const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);
const impersonate = async (user) => {
  await page.goto(`${BASE}/UserRights/index.php?pid=${pid}`);
  await page.waitForSelector('#impersonate-user-select');
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST'),
    page.selectOption('#impersonate-user-select', user),
  ]);
  await page.waitForLoadState('load');
};

/** Exports only record A1, from the record fields or the network files. */
async function exportA1(source) {
  await page.goto(
    `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Fexport&pid=${pid}`,
  );
  await page.waitForSelector('#nc-export[data-ready]', { timeout: 60000 });
  const ctx = await page.evaluate(() => window.NC_EXPORT.ctx);
  for (const box of await page.locator('input[data-record]').all())
    await box.setChecked((await box.getAttribute('data-record')) === 'A1');
  await page.check(`#nc-source-${source}`);
  await page.click('#nc-run');
  await page.waitForSelector(
    '#nc-export[data-ready="done"], #nc-export[data-ready="error"]',
    { timeout: 120000 },
  );
  const res = await page.evaluate(() => window.NC_EXPORT_RESULT);
  return {
    hashRecordId: ctx.hashRecordId,
    error: res.error,
    sessions: (res.sessions ?? []).map((s) => s.record),
  };
}

const failures = [];
const check = (ok, what) => {
  console.log(ok ? 'ok  ' : 'FAIL', what);
  if (!ok) failures.push(what);
};
try {
  await impersonate(USER);
  for (const source of ['fields', 'file']) {
    const asUser = await exportA1(source);
    console.log(`as user (${source})`, JSON.stringify(asUser));
    check(
      asUser.hashRecordId === true,
      `${source}: the user’s export hashes record IDs`,
    );
    check(!asUser.error, `${source}: the user’s export succeeds`);
    check(
      asUser.sessions.length === 1,
      `${source}: the user’s export has one interview`,
    );
    check(
      asUser.sessions.every((r) => r !== 'A1' && r !== 'B2'),
      `${source}: the user’s export has a hashed record ID`,
    );
  }
  await impersonate('');
  for (const source of ['fields', 'file']) {
    const asAdmin = await exportA1(source);
    console.log(`as administrator (${source})`, JSON.stringify(asAdmin));
    check(
      asAdmin.hashRecordId === false,
      `${source}: the administrator’s export does not hash`,
    );
    check(
      JSON.stringify(asAdmin.sessions) === '["A1"]',
      `${source}: the administrator’s export has record A1 only`,
    );
  }
} finally {
  await impersonate('').catch(() => {});
  await browser.close();
  sql(`delete from redcap_user_rights where username = '${USER}'`);
  sql(`delete from redcap_user_information where username = '${USER}'`);
}
console.log('page errors', errors);
process.exit(failures.length ? 1 : 0);
