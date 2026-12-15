// Exporting the network file of an interview that an earlier version of the
// protocol made: the export uses that version's codebook and hash. The
// interview answers "Family" under version 1; version 2 removes the Family
// option. The network-file export keeps the answer and names version 1.
//
//   npx tsx scripts/versions-protocol.ts <dir>/v1.netcanvas
//   npx tsx scripts/versions-protocol.ts <dir>/v2.netcanvas --without-family
//   python3 -I scripts/setup_demo.py <dir>/v1.netcanvas <state> --title "NC tmp – versions"
//   node e2e/export-versions.mjs <state> <dir>/v2.netcanvas
//
// Exits 1 if a check fails. Delete the project afterwards.
import fs from 'node:fs';
import path from 'node:path';

import { chromium } from 'playwright';

import { API, api, BASE, loadProject, signIn } from './lib.mjs';

const [state, v2] = process.argv.slice(2);
if (!state || !v2) {
  console.error('usage: node e2e/export-versions.mjs <state> <v2.netcanvas>');
  process.exit(2);
}
const project = loadProject(state);
const { pid } = project;
if (!Number.isInteger(pid) || pid === 50)
  throw new Error(`refusing to use pid ${pid}`);
const rec = `V${Date.now() % 100000}`;
await api(project, {
  content: 'record',
  data: JSON.stringify([
    { record_id: rec, consent_name: 'Sam', consent_agree: '1' },
  ]),
});

/** The record's network file (nc_network), as stored. */
async function networkFile() {
  const res = await fetch(API, {
    method: 'POST',
    body: new URLSearchParams({
      token: project.token,
      content: 'file',
      action: 'export',
      record: rec,
      field: 'nc_network',
      returnFormat: 'json',
    }),
  });
  return JSON.parse(await res.text());
}

const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1280, height: 800 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);

const failures = [];
const check = (ok, what, detail = '') => {
  console.log(ok ? 'ok  ' : 'FAIL', what, detail);
  if (!ok) failures.push(what);
};

try {
  // 1. The interview, under version 1: Family is answered, then the next
  //    stage saves it into the record.
  await page.goto(
    `${BASE}/DataEntry/index.php?pid=${pid}&id=${rec}&page=interview&event_id=${project.event_id}`,
  );
  await page.waitForSelector('#nc-launch-btn');
  await page.click('#nc-launch-btn');
  const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
  const next = frame.getByRole('button', { name: 'Next Step' });
  await next.waitFor({ timeout: 60000 });
  const family = frame.getByRole('checkbox', { name: 'Family' });
  if (!(await family.isVisible().catch(() => false))) await next.click();
  await family.click();
  await next.click();
  await page.waitForFunction(
    () =>
      (window.NC_TIMINGS?.progressSaves ?? 0) > 0 &&
      (window.NC_TIMINGS?.savesInFlight ?? 0) === 0,
    null,
    { timeout: 30000 },
  );
  const saved = await networkFile();
  const v1Hash = saved.progress?.protocolHash;
  const egoValues = Object.values(
    saved.session?.network?.ego?.attributes ?? {},
  );
  check(
    egoValues.some((v) => Array.isArray(v) && v.includes('family')),
    'the interview recorded Family under version 1',
    JSON.stringify(egoValues),
  );

  // 2. Version 2, without the Family option, becomes the current version.
  const form = new FormData();
  for (const [k, v] of Object.entries({
    token: project.token,
    content: 'externalModule',
    prefix: 'network_canvas',
    action: 'upload-protocol',
    format: 'json',
    returnFormat: 'json',
  }))
    form.append(k, v);
  form.append('protocol', new Blob([fs.readFileSync(v2)]), path.basename(v2));
  const uploaded = await fetch(API, { method: 'POST', body: form });
  check(uploaded.ok, 'version 2 is uploaded', String(uploaded.status));

  // 3. The network-file export of the interview.
  await page.goto(
    `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Fexport&pid=${pid}`,
  );
  await page.waitForSelector('#nc-export[data-ready]', { timeout: 60000 });
  for (const box of await page.locator('input[data-record]').all())
    await box.setChecked((await box.getAttribute('data-record')) === rec);
  await page.check('#nc-source-file');
  await page.click('#nc-run');
  await page.waitForSelector(
    '#nc-export[data-ready="done"], #nc-export[data-ready="error"]',
    { timeout: 120000 },
  );
  const res = await page.evaluate(() => window.NC_EXPORT_RESULT);
  check(!res.error, 'the export succeeds', res.error ?? '');
  const session = res.sessions?.[0];
  check(
    res.sessions?.length === 1 && session.protocolHash === v1Hash,
    'the interview is exported with version 1’s hash',
    JSON.stringify({ session, v1Hash }),
  );
  const ego = Object.entries(res.files ?? {}).find(([name]) =>
    name.endsWith('ego.csv'),
  );
  const [header = '', row = ''] = (ego?.[1] ?? '').split('\n');
  const columns = header.split(',');
  const values = row.split(',');
  const familyColumn = columns.findIndex((c) => /family/i.test(c));
  check(
    familyColumn !== -1 && /true/i.test(values[familyColumn] ?? ''),
    'the ego file keeps the Family answer',
    JSON.stringify({ header, row }),
  );
  check(
    (res.warnings ?? []).length === 0,
    'no version is reported missing',
    JSON.stringify(res.warnings),
  );
} finally {
  await browser.close();
}
console.log('page errors', errors);
process.exit(failures.length ? 1 : 0);
