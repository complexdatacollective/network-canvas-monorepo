// Resources in Architect inside REDCap, each stored once:
//   node e2e/media-architect.mjs <state> <screenshots> <image> <csv> <video>
// Adds the three files on the Resources page, deletes the video and adds it
// again, reopens Architect in the same browser and in a new one, publishes
// twice, and reports what REDCap stored after each step.
import fs from 'node:fs';
import path from 'node:path';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { signIn, loadProject, sql } from './lib.mjs';

const [state, shots, ...actions] = process.argv.slice(2);
const project = loadProject(state);
const pid = Number(project.pid);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });
const out = { pid, steps: [] };

function stored() {
  const reg = sql(
    `select value from redcap_external_module_settings where project_id = ${pid} and \`key\` = 'nc-resources'`,
  );
  const files = reg
    ? Object.values(JSON.parse(reg)).map((r) => `${r.name} (${r.size})`)
    : [];
  const edocs = sql(
    `select doc_name, doc_size, delete_date is not null from redcap_edocs_metadata where project_id = ${pid} order by doc_id`,
  )
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'))
    .filter(([name]) => !/DataDictionary/.test(name));
  const live = edocs.filter(([, , del]) => del === '0');
  return {
    registry: files,
    liveFiles: live.map(([n, s]) => `${n} (${s})`),
    liveBytes: live.reduce((n, [, s]) => n + Number(s), 0),
    deletedFiles: edocs.filter(([, , del]) => del === '1').map(([n]) => n),
  };
}

async function open(context, label) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const reqs = [];
  page.on('request', (r) => {
    if (/resource-upload/.test(r.url())) reqs.push('upload');
    else if (/page=pages%2Fresource&/.test(r.url())) reqs.push('download');
  });
  const { frame, ms } = await A.openArchitect(page, pid);
  await A.waitForState(frame, (x) => !x.saving && !x.queued, {
    what: 'idle',
    timeout: 120000,
  });
  const res = await frame.evaluate(() => window.NC_ARCHITECT_RESOURCES);
  out.steps.push({
    step: label,
    openMs: ms,
    downloaded: res,
    uploads: reqs.filter((r) => r === 'upload').length,
    downloads: reqs.filter((r) => r === 'download').length,
    errors,
  });
  return { page, frame, reqs };
}

const library = (frame) =>
  frame.getByRole('listbox', { name: 'Resource library' });
async function toLibrary(frame) {
  await A.go(frame, '/protocol/assets');
  await library(frame).waitFor({ timeout: 30000 });
  await sleep(800);
}

async function upload(frame, page, reqs, file) {
  await toLibrary(frame);
  const before = await A.archState(frame);
  const n = reqs.length;
  const t = Date.now();
  await frame
    .getByRole('button', { name: 'Upload file' })
    .locator('input[type="file"]')
    .setInputFiles(file);
  const s = await A.waitForSave(frame, before.revision, 300000);
  await A.waitForState(frame, (x) => !x.saving && !x.queued && !x.publishing, {
    what: 'published',
    timeout: 120000,
  });
  const last = await frame.evaluate(() => window.NC_ARCHITECT_STATE.lastUpload);
  out.steps.push({
    step: `add ${path.basename(file)}`,
    ms: Date.now() - t,
    revision: s.revision,
    uploadRequests: reqs.slice(n).filter((r) => r === 'upload').length,
    lastUpload: last,
    stored: stored(),
  });
}

async function remove(frame, name) {
  await toLibrary(frame);
  const before = await A.archState(frame);
  await frame.getByRole('button', { name: `Delete ${name}` }).click();
  const dlg = frame.getByRole('dialog', { name: 'Delete Resource?' });
  await dlg.waitFor();
  await dlg.getByTestId('dialog-primary').click();
  const s = await A.waitForSave(frame, before.revision);
  await A.waitForState(frame, (x) => !x.saving && !x.queued && !x.publishing, {
    what: 'published',
    timeout: 120000,
  });
  out.steps.push({
    step: `delete ${name}`,
    revision: s.revision,
    stored: stored(),
  });
}

const ctx1 = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
await signIn(await ctx1.newPage());
let { page, frame, reqs } = await open(ctx1, 'open');
for (const action of actions) {
  const [verb, arg] = action.split(/:(.*)/s);
  if (verb === 'add') await upload(frame, page, reqs, arg);
  else if (verb === 'delete') await remove(frame, arg);
  else if (verb === 'shot') {
    await toLibrary(frame);
    await library(frame).scrollIntoViewIfNeeded();
    await frame.evaluate(() => window.scrollBy(0, 200));
    await sleep(800);
    await page.screenshot({ path: `${shots}/${arg}.png` });
  } else if (verb === 'reopen') {
    // Reopen in the same browser: nothing to download or upload.
    await page.close();
    ({ page, frame, reqs } = await open(ctx1, 'reopen, same browser'));
  } else if (verb === 'publish') {
    const r = await page.evaluate(
      (rev) => window.NC_ARCHITECT.ajax('architect-publish', { revision: rev }),
      (await A.archState(frame)).revision,
    );
    out.steps.push({
      step: 'publish',
      version: r.published?.version,
      error: r.error,
      ms: r.ms,
      stored: stored(),
    });
  } else if (verb === 'newbrowser') {
    // A new browser (another researcher): downloads each file once.
    const ctx2 = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await signIn(await ctx2.newPage());
    await open(ctx2, 'open, new browser');
  }
}
out.versions = JSON.parse(
  sql(
    `select value from redcap_external_module_settings where project_id = ${pid} and \`key\` = 'nc-versions'`,
  ) || '[]',
).map((v) => ({
  version: v.version,
  doc: v.doc,
  auto: v.auto,
  files: v.hashes.length,
}));
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/media-architect.json`, JSON.stringify(out, null, 1));
await browser.close();
