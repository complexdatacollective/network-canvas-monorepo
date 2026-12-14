// API keys: the protocol editor's preview of one Geospatial stage (the map
// loads with the decrypted key). Checks the Mapbox requests without printing
// the key.
//   node e2e/apikey-preview.mjs <state> <screenshots> <stage label> <shot n> <key file>
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { isMapboxHost, loadProject, signIn } from './lib.mjs';

const [state, shots, label, n, keyFile] = process.argv.slice(2);
const { pid } = loadProject(state);
const key = fs.readFileSync(keyFile, 'utf8').trim();
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const mapbox = { requests: 0, withThisKey: 0, statuses: {} };
context.on('request', (r) => {
  const u = new URL(r.url());
  if (!isMapboxHost(u.hostname)) return;
  mapbox.requests++;
  if (u.searchParams.get('access_token') === key) mapbox.withThisKey++;
});
context.on('response', (r) => {
  if (isMapboxHost(new URL(r.url()).hostname))
    mapbox.statuses[r.status()] = (mapbox.statuses[r.status()] ?? 0) + 1;
});
const page = await context.newPage();
await signIn(page);
const { frame } = await E.openEditor(page, pid);
await E.openSection(frame, 'Preview');
const select = frame.getByLabel('Stage to start at');
const option = (await select.locator('option').allInnerTexts()).find((t) =>
  t.endsWith(`. ${label}`),
);
assert.ok(option, `no stage "${label}"`);
await select.selectOption({ label: option });
const [preview] = await Promise.all([
  context.waitForEvent('page', { timeout: 30000 }),
  frame.locator('[data-nc="preview-stage"]').click(),
]);
await preview.setViewportSize({ width: 1440, height: 900 });
const canvas = preview.locator('.mapboxgl-canvas');
await canvas.waitFor({ timeout: 60000 });
await preview.waitForTimeout(7000);
await preview.screenshot({ path: `${shots}/apikey-${n}-preview-map.png` });
const out = { pid, stage: label, mapCanvas: await canvas.isVisible(), mapbox };
console.log(JSON.stringify(out, null, 2));
assert.ok(out.mapCanvas && mapbox.withThisKey > 0);
await browser.close();
