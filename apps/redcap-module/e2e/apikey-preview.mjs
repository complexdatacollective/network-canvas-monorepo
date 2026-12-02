// API keys: Architect's preview of one Geospatial stage (the map loads with
// the decrypted key). Checks the Mapbox requests without printing the key.
//   node e2e/apikey-preview.mjs <state> <screenshots> <stage label> <shot n> <key file>
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { loadProject, signIn } from './lib.mjs';

const [state, shots, label, n, keyFile] = process.argv.slice(2);
const { pid } = loadProject(state);
const key = fs.readFileSync(keyFile, 'utf8').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const mapbox = { requests: 0, withThisKey: 0, statuses: {} };
context.on('request', (r) => {
  const u = new URL(r.url());
  if (!u.hostname.endsWith('mapbox.com')) return;
  mapbox.requests++;
  if (u.searchParams.get('access_token') === key) mapbox.withThisKey++;
});
context.on('response', (r) => {
  if (new URL(r.url()).hostname.endsWith('mapbox.com'))
    mapbox.statuses[r.status()] = (mapbox.statuses[r.status()] ?? 0) + 1;
});
const page = await context.newPage();
await signIn(page);
const { frame } = await A.openArchitect(page, pid);
if (/^[0-9a-f-]{36}$/.test(label)) {
  // A stage id: straight to its editor.
  await A.go(frame, `/protocol/stage/${label}`);
  await frame
    .getByRole('textbox', { name: 'Stage name' })
    .waitFor({ timeout: 30000 });
} else await A.openStage(frame, label);
const [popup] = await Promise.all([
  context.waitForEvent('page', { timeout: 30000 }),
  frame.getByRole('button', { name: 'Preview', exact: true }).click(),
]);
await popup.setViewportSize({ width: 1440, height: 900 });
await popup.waitForLoadState('load');
const canvas = popup.locator('.mapboxgl-canvas');
await canvas.waitFor({ timeout: 60000 });
await sleep(7000);
await popup.screenshot({ path: `${shots}/apikey-${n}-silos-preview-map.png` });
console.log(
  JSON.stringify(
    { pid, stage: label, mapCanvas: await canvas.isVisible(), mapbox },
    null,
    2,
  ),
);
await browser.close();
