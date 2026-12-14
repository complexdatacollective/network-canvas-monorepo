// API keys in the protocol editor inside REDCap (SecretTrait.php).
//   node e2e/apikey-editor.mjs <state> <screenshots> add <stage> <name> <key file> <shot n>
//     in the Geospatial stage <stage>, adds an API key ("Change the API key" >
//     Add an API key) and saves the stage, then chooses the stage's earlier
//     key again and saves. The new key stays in the protocol, unused by any
//     stage, and REDCap stores it encrypted.
//   node e2e/apikey-editor.mjs <state> <screenshots> download <out dir> <shot n>
//     Protocol file > Download: the dialog, then the file without keys and the
//     file with keys.
// Never prints a key: only whether a stored value equals the key file's.
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { loadProject, signIn } from './lib.mjs';

const [state, shots, mode, ...args] = process.argv.slice(2);
const { pid } = loadProject(state);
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
const { frame } = await E.openEditor(page, pid);
const shot = (n, what) =>
  page.screenshot({ path: `${shots}/apikey-${n}-${what}.png` });

async function chooseKey(stage, choose) {
  await E.openStage(frame, stage);
  const token = E.field(frame, 'mapOptions.tokenAssetId');
  await token.scrollIntoViewIfNeeded();
  await token.getByRole('button', { name: 'Change the API key' }).click();
  const dialog = frame.getByRole('dialog', { name: 'Choose an API key' });
  await dialog.waitFor();
  await choose(dialog);
  await dialog.waitFor({ state: 'detached' });
  const before = E.revision(pid);
  await E.saveStage(frame);
  await E.waitForRevision(pid, before);
}

if (mode === 'add') {
  const [stage, name, keyFile, n] = args;
  const value = fs.readFileSync(keyFile, 'utf8').trim();
  // Labels are localized from schema 9: {locale: text}.
  const text = (v) => (typeof v === 'string' ? v : Object.values(v ?? {})[0]);
  const keyIdOf = (protocol) =>
    protocol.stages.find((s) => text(s.label) === stage)?.mapOptions
      ?.tokenAssetId;
  const earlier = JSON.parse(E.setting(pid, 'architect-protocol'));
  const earlierKey = text(earlier.assetManifest[keyIdOf(earlier)]?.name);
  assert.ok(earlierKey, `the stage "${stage}" has no API key`);
  await chooseKey(stage, async (dialog) => {
    await dialog.locator('input[name="staged-secret-name"]').fill(name);
    await dialog.locator('input[name="staged-secret-value"]').fill(value);
    await shot(n, 'editor-add-key');
    await dialog.getByRole('button', { name: 'Add API key' }).click();
  });
  await chooseKey(stage, (dialog) =>
    dialog.getByRole('button', { name: earlierKey, exact: true }).click(),
  );
  const saved = JSON.parse(E.setting(pid, 'architect-protocol'));
  const added = Object.values(saved.assetManifest).find(
    (a) => a.type === 'apikey' && text(a.name) === name,
  );
  out.revision = E.revision(pid);
  out.keyKept = Boolean(added);
  out.storedPlain = added?.value === value;
  out.stageUsesEarlierKey =
    text(saved.assetManifest[keyIdOf(saved)]?.name) === earlierKey;
  assert.ok(out.keyKept && !out.storedPlain && out.stageUsesEarlierKey);
} else if (mode === 'download') {
  const [dir, n] = args;
  fs.mkdirSync(dir, { recursive: true });
  const get = async (button) => {
    await frame.locator('[data-nc-action="file-menu"]').click();
    await frame.locator('[data-nc-action="download-netcanvas"]').click();
    const dialog = frame.getByRole('dialog').last();
    await dialog.waitFor();
    if (button === 'shot') {
      await page.waitForTimeout(500);
      await shot(n, 'download-choice');
      await dialog.getByRole('button', { name: 'Cancel' }).click();
      return null;
    }
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: button }).click(),
    ]);
    const file = `${dir}/${button === 'Include the keys' ? 'with-keys' : 'without-keys'}.netcanvas`;
    await download.saveAs(file);
    return { file, suggested: download.suggestedFilename() };
  };
  await get('shot');
  out.without = await get('Leave the keys out');
  out.with = await get('Include the keys');
} else throw new Error(`unknown mode ${mode}`);
out.errors = errors;
console.log(JSON.stringify(out, null, 2));
await browser.close();
