// API keys and the interview (SecretTrait.php).
//   node e2e/apikey-interview.mjs <state> <screenshots> run <record> <shot n> <key file> [<other key file>]
//     creates the record, runs a co-produced interview on its data entry form
//     through the Geospatial stage (map screenshot, Mapbox requests checked),
//     and finishes it.
//   node e2e/apikey-interview.mjs <state> <screenshots> payload <record> - <key file> [<other key file>]
//     opens the record's data entry form WITHOUT starting the interview and
//     asks the module for the interview's protocol (read only): reports the
//     protocol id and how each API key arrives. Nothing is written.
// Env NC_HOST: the host instrument (default network_canvas).
// Never prints a key: only whether a value equals one of the key files.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSilos } from './drive-silos.mjs';
import { quickAdd } from './drive.mjs';
import { BASE, api, loadProject, signIn } from './lib.mjs';

const [state, shots, mode, rec, n, keyFile, otherKeyFile] =
  process.argv.slice(2);
const project = loadProject(state);
const host = process.env.NC_HOST ?? 'network_canvas';
const key = fs.readFileSync(keyFile, 'utf8').trim();
const other = otherKeyFile
  ? fs.readFileSync(otherKeyFile, 'utf8').trim()
  : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kind = (v) =>
  v === key
    ? 'the map key, decrypted'
    : v === other
      ? 'the other key, decrypted'
      : v.startsWith('nc-secret:')
        ? 'encrypted'
        : `other: "${v.slice(0, 60)}"`;
const out = { pid: project.pid, mode, record: rec };

const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const mapbox = {
  requests: 0,
  withThisKey: 0,
  otherKey: 0,
  failed: 0,
  statuses: {},
};
page.on('request', (r) => {
  const u = new URL(r.url());
  if (!u.hostname.endsWith('mapbox.com')) return;
  mapbox.requests++;
  const t = u.searchParams.get('access_token');
  if (t === key) mapbox.withThisKey++;
  else if (t) mapbox.otherKey++;
});
page.on('response', (r) => {
  if (!/mapbox\.com/.test(new URL(r.url()).hostname)) return;
  mapbox.statuses[r.status()] = (mapbox.statuses[r.status()] ?? 0) + 1;
  if (r.status() >= 400) mapbox.failed++;
});

await signIn(page);
if (mode === 'run')
  out.create = await api(project, {
    content: 'record',
    data: JSON.stringify([{ record_id: rec }]),
  });
await page.goto(
  `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${rec}&page=${host}&event_id=${project.event_id}`,
);
await page.waitForSelector('#nc-launch-btn');
// What the interview receives (the same request that the interview makes).
const payload = await page.evaluate(() =>
  window.NC_REDCAP_HOST.loadProtocol().then((r) => r.payload),
);
const protocol = JSON.parse(payload.protocol);
out.protocolId = payload.id;
out.keys = Object.values(protocol.assetManifest)
  .filter((a) => a.type === 'apikey')
  .map((a) => ({
    name: a.name,
    usedByAStage: protocol.stages.some(
      (s) => s.mapOptions?.tokenAssetId === a.id,
    ),
    arrives: kind(a.value),
  }));

if (mode === 'run') {
  await page.click('#nc-launch-btn');
  const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
  const next = frame.getByRole('button', { name: 'Next Step' });
  await next.waitFor({ timeout: 60000 });
  await sleep(1500);
  await quickAdd(frame, 'Pat');
  await next.click();
  await frame.locator('.mapboxgl-canvas').waitFor({ timeout: 30000 });
  // Tiles and the style come from Mapbox with the key.
  const t0 = Date.now();
  while (Date.now() - t0 < 20000 && mapbox.statuses[200] === undefined)
    await sleep(250);
  await sleep(5000);
  await page.screenshot({ path: `${shots}/apikey-${n}-interview-map.png` });
  out.mapCanvas = await frame.locator('.mapboxgl-canvas').isVisible();
  const outside = frame.getByTestId('outside-selectable-areas-button');
  await outside.first().click({ noWaitAfter: true });
  await sleep(500);
  out.drive = await driveSilos(frame, page, { log: () => {} });
  await page.waitForLoadState('load');
  await sleep(3000);
  const row = (
    await api(project, { content: 'record', type: 'flat', records: rec })
  ).find((r) => !r.redcap_repeat_instrument);
  out.status = row?.nc_status;
}
out.mapbox = mapbox;
out.errors = errors;
console.log(JSON.stringify(out, null, 2));
await browser.close();
