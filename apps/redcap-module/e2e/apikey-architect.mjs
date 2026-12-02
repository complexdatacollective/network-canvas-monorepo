// API keys in Architect inside REDCap (SecretTrait.php).
//   node e2e/apikey-architect.mjs <state> <screenshots> add <name> <key file> <shot n>
//     adds an API key in the Geospatial stage "Where you live" ("Change the
//     API key" > Add an API key), chooses the stage's earlier key again, and
//     saves the stage. The new key stays in the protocol, unused by any stage.
//   node e2e/apikey-architect.mjs <state> <screenshots> show <name> <key file> [<shot n>]
//     opens the key's preview on the Resources page and checks that the
//     value shown is the plain key (screenshot only when a shot number is given).
//   node e2e/apikey-architect.mjs <state> <screenshots> download <out dir> <shot n>
//     Protocol file > Download: the dialog, then the file without keys and the file with keys.
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { loadProject, signIn } from './lib.mjs';

const [state, shots, mode, a1, a2, a3] = process.argv.slice(2);
const { pid } = loadProject(state);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const out = { pid, mode };
await signIn(page);
const { frame } = await A.openArchitect(page, pid);
await A.waitForState(frame, (x) => x.status && !x.saving && !x.queued, {
  what: 'ready',
});
const shot = (n, what) =>
  page.screenshot({ path: `${shots}/apikey-${n}-${what}.png` });

if (mode === 'add') {
  const [name, keyFile, n] = [a1, a2, a3];
  const value = fs.readFileSync(keyFile, 'utf8').trim();
  const before = (await A.archState(frame)).revision;
  await A.openStage(frame, 'Where you live');
  await frame.getByText('Map access', { exact: true }).first().click();
  await sleep(800);
  await frame.getByRole('button', { name: 'Change the API key' }).click();
  const dlg = frame.getByRole('dialog').last();
  await dlg.locator('input[name="staged-secret-name"]').fill(name);
  await dlg.locator('input[name="staged-secret-value"]').fill(value);
  await sleep(800);
  await shot(n, 'architect-add-key');
  await dlg.getByRole('button', { name: 'Add API key' }).click();
  await sleep(1500);
  // The new key is chosen for the stage and saved; then the stage goes back
  // to the key that it used (the map's own token), so the new key stays in
  // the protocol without a stage that uses it.
  await dlg.getByRole('button', { name, exact: true }).click();
  await sleep(800);
  await A.finishEditing(frame);
  const mid = await A.waitForSave(frame, before, 60000);
  await A.openStage(frame, 'Where you live');
  await frame.getByText('Map access', { exact: true }).first().click();
  await sleep(800);
  await frame.getByRole('button', { name: 'Change the API key' }).click();
  await frame
    .getByRole('dialog')
    .last()
    .getByRole('button', { name: 'Mapbox token', exact: true })
    .click();
  await sleep(800);
  await A.finishEditing(frame);
  await A.waitForSave(frame, mid.revision, 60000);
  await A.waitForState(
    frame,
    (x) => x.status?.upToDate && !x.saving && !x.queued,
    { what: 'published' },
  );
  out.revision = (await A.archState(frame)).revision;
} else if (mode === 'show') {
  const [name, keyFile, n] = [a1, a2, a3];
  const value = fs.readFileSync(keyFile, 'utf8').trim();
  await A.go(frame, '/protocol/assets');
  await frame
    .getByRole('listbox', { name: 'Resource library' })
    .waitFor({ timeout: 30000 });
  await sleep(800);
  await frame
    .getByRole('listbox', { name: 'Resource library' })
    .getByText(name, { exact: true })
    .first()
    .click();
  const dlg = frame.getByRole('dialog').last();
  await dlg.waitFor();
  await sleep(800);
  const text = await dlg.innerText();
  out.shownToDesigner = text.includes(value);
  out.shownEncrypted = text.includes('nc-secret:');
  if (n) await shot(n, 'architect-designer-sees-key');
} else if (mode === 'download') {
  const [dir, n] = [a1, a2];
  fs.mkdirSync(dir, { recursive: true });
  const get = async (button) => {
    await frame.locator('[data-nc-action="file-menu"]').click();
    await frame.locator('[data-nc-action="download-netcanvas"]').click();
    const dlg = frame.getByRole('dialog').last();
    await dlg.waitFor();
    if (button === 'shot') {
      await sleep(500);
      await shot(n, 'download-choice');
      await dlg.getByRole('button', { name: 'Cancel' }).click();
      return null;
    }
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dlg.getByRole('button', { name: button }).click(),
    ]);
    const file = `${dir}/${button === 'Include the keys' ? 'with-keys' : 'without-keys'}.netcanvas`;
    await download.saveAs(file);
    return { file, suggested: download.suggestedFilename() };
  };
  await get('shot');
  out.without = await get('Leave the keys out');
  out.with = await get('Include the keys');
}
out.errors = errors;
console.log(JSON.stringify(out, null, 2));
await browser.close();
