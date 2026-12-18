// The module's Network Canvas export page, end to end (headless): open it,
// export from the record fields and from the network files, save each zip and
// its files under <out>/<label>-<source>/.
//
//   node e2e/export.mjs <state-dir> <screenshots-dir> <out-dir> <label> [--shots N] [--sources fields,file] [--screen] [--no-supplement] [--as <user>]
//
// --as: view the project as that user (REDCap's admin "View project as user"), so
// that user's export rights apply; stopped again at the end.
import fs from 'node:fs';

import { unzipSync } from 'fflate';
import { chromium } from 'playwright';

import { BASE, loadProject, signIn } from './lib.mjs';

const [state, shots, out, label] = process.argv.slice(2);
const arg = (k, d) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : d;
};
let n = Number(arg('--shots', '0'));
const sources = arg('--sources', 'fields,file').split(',');
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = async (what, opts = {}) => {
  if (!n) return;
  const p = `${shots}/export-${String(n++).padStart(2, '0')}-${what}.png`;
  await page.screenshot({ path: p, ...opts });
  console.error('screenshot', p);
};

await signIn(page);
const asUser = arg('--as', null);
const impersonate = async (user) => {
  await page.goto(`${BASE}/UserRights/index.php?pid=${project.pid}`);
  await page.waitForSelector('#impersonate-user-select');
  await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('impersonate') || r.request().method() === 'POST',
    ),
    page.selectOption('#impersonate-user-select', user),
  ]);
  await page.waitForTimeout(500);
};
if (asUser) await impersonate(asUser);
const url = `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Fexport&pid=${project.pid}`;
const result = { pid: project.pid, label, runs: {} };
for (const source of sources) {
  await page.goto(url);
  await page.waitForSelector('#nc-export[data-ready]', { timeout: 60000 });
  result.ctx = await page.evaluate(() => window.NC_EXPORT.ctx);
  if (source === sources[0]) await shot(`${label}-module-page`);
  const radio = page.locator(`#nc-source-${source}`);
  if (await radio.isDisabled()) {
    result.runs[source] = { disabled: true };
    continue;
  }
  await radio.check();
  if (process.argv.includes('--screen')) await page.check('#nc-screen');
  if (
    process.argv.includes('--no-supplement') &&
    !(await page.locator('#nc-supplement').isDisabled())
  )
    await page.uncheck('#nc-supplement');
  await page.click('#nc-run');
  await page.waitForSelector(
    '#nc-export[data-ready="done"], #nc-export[data-ready="error"]',
    { timeout: 120000 },
  );
  const res = await page.evaluate(() => window.NC_EXPORT_RESULT);
  if (res.error) {
    result.runs[source] = { error: res.error };
    continue;
  }
  await page.locator('#nc-export-result').scrollIntoViewIfNeeded();
  await shot(`${label}-module-${source}-done`);
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#nc-download'),
  ]);
  const dir = `${out}/${label}-${source}`;
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const zipPath = `${dir}/${dl.suggestedFilename()}`;
  await dl.saveAs(zipPath);
  const files = unzipSync(new Uint8Array(fs.readFileSync(zipPath)));
  for (const [name, bytes] of Object.entries(files))
    fs.writeFileSync(`${dir}/${name}`, bytes);
  result.runs[source] = {
    zip: zipPath,
    files: Object.keys(files).length,
    status: res.status,
    warnings: res.warnings,
    exportWarnings: res.exportWarnings,
    withheld: res.withheld,
    sessions: res.sessions,
    ms: res.ms,
  };
}
if (asUser) await impersonate('');
result.errors = errors;
fs.writeFileSync(
  `${out}/${label}-result.json`,
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 1).slice(0, 4000));
await browser.close();
