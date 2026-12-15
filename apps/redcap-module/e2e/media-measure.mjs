// Protocol resources in the interview: how many bytes and how long a SILOS
// interview page takes to load, on a first visit and on a return (same
// browser, so its HTTP cache is warm), and whether the first video plays and
// seeks. Starts a new record through the public survey link.
//   node e2e/media-measure.mjs <state> <screenshots> <label> [--map] [--shots]
import fs from 'node:fs';

import { chromium } from 'playwright';

import { driveSilos } from './drive-silos.mjs';

const [state, shots, label, ...flags] = process.argv.slice(2);
const project = JSON.parse(fs.readFileSync(`${state}/project.json`, 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable');
const mbps = Number(flags.find((f) => f.startsWith('--mbps='))?.slice(7) ?? 0);
if (mbps)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 40,
    downloadThroughput: (mbps * 1e6) / 8,
    uploadThroughput: (mbps * 1e6) / 8 / 4,
  });
let requests = new Map();
cdp.on('Network.requestWillBeSent', (e) => {
  requests.set(e.requestId, {
    url: e.request.url,
    method: e.request.method,
    range: e.request.headers.Range ?? e.request.headers.range,
  });
});
cdp.on('Network.responseReceived', (e) => {
  const r = requests.get(e.requestId);
  if (r)
    Object.assign(r, {
      status: e.response.status,
      fromCache: e.response.fromDiskCache || e.response.fromMemoryCache,
      type: e.response.mimeType,
    });
});
cdp.on('Network.requestServedFromCache', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.fromCache = true;
});
cdp.on('Network.loadingFinished', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.bytes = e.encodedDataLength;
});
// Same-origin frames share the page's network domain.

function summary() {
  const all = [...requests.values()];
  const sum = (xs) => xs.reduce((n, r) => n + (r.bytes ?? 0), 0);
  const ajax = all.filter(
    (r) => /ajax=1|ExternalModules\/\?/.test(r.url) && r.method === 'POST',
  );
  const assets = all.filter((r) =>
    /page=pages%2Fresource|page=pages\/resource/.test(r.url),
  );
  return {
    requests: all.length,
    bytes: sum(all),
    ajaxBytes: sum(ajax),
    assetRequests: assets.length,
    assetBytes: sum(assets),
    assetsFromCache: assets.filter((r) => r.fromCache).length,
    assetStatuses: [...new Set(assets.map((r) => r.status))],
  };
}

async function interviewReady() {
  const frame = await (
    await page.waitForSelector('#nc-frame', { timeout: 60000 })
  ).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 120000 });
  return frame;
}

const out = { label };
// First visit: consent, then the queue starts the interview.
await page.goto(project.public_survey);
await page.fill('input[name="consent_name"]', 'Pat');
await page.fill('input[name="consent_email"]', 'pat@example.test');
await page.check('input[name="consent_agree___radio"][value="1"]');
requests = new Map();
let t = Date.now();
await page.click('button[name="submit-btn-saverecord"]');
let frame = await interviewReady();
out.first = {
  ms: Date.now() - t,
  timings: await page.evaluate(() => window.NC_TIMINGS),
  ...summary(),
};
out.interviewUrl = page.url();
out.record = await page.evaluate(() => window.NC_REDCAP_HOST.record);
await sleep(1500);
if (flags.includes('--shots'))
  await page.screenshot({ path: `${shots}/media-${label}-first-stage.png` });

// Stage 2: the self-nomination video.
await frame.getByRole('button', { name: 'Next Step' }).click();
const video = frame.locator('video').first();
await video.waitFor({ timeout: 30000 });
await frame.waitForFunction(
  () => (document.querySelector('video')?.readyState ?? 0) >= 2,
  null,
  { timeout: 60000 },
);
out.video = await frame.evaluate(async () => {
  const v = document.querySelector('video');
  v.muted = true;
  await v.play().catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  const playedTo = v.currentTime;
  const target = Math.max(0, v.duration - 3);
  v.currentTime = target;
  await new Promise((r) => v.addEventListener('seeked', r, { once: true }));
  await new Promise((r) => setTimeout(r, 800));
  return {
    src: v.currentSrc.slice(0, 160),
    duration: v.duration,
    playedTo,
    seekedTo: target,
    after: v.currentTime,
    paused: v.paused,
    readyState: v.readyState,
  };
});
out.videoRequests = [...requests.values()]
  .filter((r) => /resource/.test(r.url) || r.url.startsWith('blob:'))
  .map((r) => ({
    status: r.status,
    range: r.range,
    bytes: r.bytes,
    fromCache: r.fromCache,
    url: r.url.replace(/&t=[^&]+/, '&t=…').slice(-80),
  }));
if (flags.includes('--shots'))
  await page.screenshot({ path: `${shots}/media-${label}-video.png` });

// Return visit: the same link again in the same browser.
requests = new Map();
t = Date.now();
await page.goto(out.interviewUrl);
frame = await interviewReady();
out.second = {
  ms: Date.now() - t,
  timings: await page.evaluate(() => window.NC_TIMINGS),
  ...summary(),
};

if (flags.includes('--map')) {
  // Drive on, one screen at a time, to the first map stage (Ego Census Tract).
  for (let i = 0; i < 40; i++) {
    if (await frame.getByTestId('outside-selectable-areas-button').count())
      break;
    await driveSilos(frame, page, { maxSteps: 1 }).catch(() => {});
    if (i === 39) out.mapError = 'no map stage reached';
  }
  await sleep(4000);
  out.map = await frame.evaluate(() => ({
    canvas: Boolean(document.querySelector('.mapboxgl-canvas, canvas')),
    layers: document.querySelectorAll('.mapboxgl-canvas').length,
  }));
  if (flags.includes('--shots'))
    await page.screenshot({ path: `${shots}/media-${label}-map.png` });
}
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${state}/media-${label}.json`, JSON.stringify(out, null, 1));
await browser.close();
