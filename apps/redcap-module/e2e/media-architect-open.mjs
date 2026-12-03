// Opens Architect inside REDCap for a project twice in one browser (a first
// visit, then a return with the browser's HTTP cache and Architect's
// resource storage kept) and reports bytes transferred, time until the
// timeline shows, and the resources Architect holds.
//   node e2e/media-architect-open.mjs <state> <screenshots> <label> [--mbps=N] [--shot]
import fs from 'node:fs';

import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { signIn, loadProject } from './lib.mjs';

const [state, shots, label, ...flags] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);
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
cdp.on('Network.requestWillBeSent', (e) =>
  requests.set(e.requestId, {
    url: e.request.url,
    method: e.request.method,
    sent: e.request.postData?.length ?? 0,
  }),
);
cdp.on('Network.responseReceived', (e) => {
  const r = requests.get(e.requestId);
  if (r)
    Object.assign(r, {
      status: e.response.status,
      fromCache: e.response.fromDiskCache || e.response.fromMemoryCache,
    });
});
cdp.on('Network.loadingFinished', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.bytes = e.encodedDataLength;
});
const summary = () => {
  const all = [...requests.values()];
  const res = all.filter((r) => /resource/.test(r.url));
  return {
    bytes: all.reduce((n, r) => n + (r.bytes ?? 0), 0),
    ajaxBytes: all
      .filter((r) => /ajax=1/.test(r.url))
      .reduce((n, r) => n + (r.bytes ?? 0), 0),
    resourceRequests: res.length,
    resourceBytes: res.reduce((n, r) => n + (r.bytes ?? 0), 0),
    resourcesFromCache: res.filter((r) => r.fromCache).length,
  };
};
const out = { label };
for (const visit of ['first', 'second']) {
  requests = new Map();
  const { frame, ms } = await A.openArchitect(page, project.pid);
  const s = await A.waitForState(frame, (x) => !x.saving && !x.queued, {
    what: 'idle',
    timeout: 240000,
  });
  out[visit] = {
    ms,
    ...summary(),
    revision: s.revision,
    error: s.error,
    downloaded: await frame.evaluate(
      () => window.NC_ARCHITECT_RESOURCES ?? null,
    ),
    resources: await frame.evaluate(async () => {
      const req = indexedDB.open('ArchitectProtocolDB-v9');
      return new Promise((resolve) => {
        req.addEventListener('error', () => resolve(null));
        req.addEventListener('success', () => {
          try {
            const db = req.result;
            const tx = db.transaction('assets', 'readonly');
            const all = tx.objectStore('assets').getAll();
            all.addEventListener('success', () =>
              resolve(
                all.result.map((r) => ({
                  id: r.assetId,
                  name: r.name,
                  size: r.data?.size,
                })),
              ),
            );
          } catch (e) {
            resolve(String(e));
          }
        });
      });
    }),
  };
  if (flags.includes('--shot') && visit === 'second') {
    await A.go(frame, '/protocol/assets').catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));
    await page.screenshot({
      path: `${shots}/media-${label}-architect-resources.png`,
    });
  }
}
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/media-architect-${label}.json`,
  JSON.stringify(out, null, 1),
);
await browser.close();
