// Opens the protocol editor on a project whose interview protocol was uploaded
// as a file and that has no working copy yet: the editor starts from that
// file, REDCap's fields are made from it and (in development) it is
// published. The editor is opened twice in one browser (a first visit, then a
// return with the browser's HTTP cache kept); the time until the editor is
// ready and the bytes transferred are reported for each visit.
//   python3 -I scripts/setup_architect.py <state> --title "Open demo" --protocol <file.netcanvas>
//   node e2e/editor-open.mjs <state> <screenshots> [--mbps=N]
// --mbps=N limits the browser's network to N megabits per second.
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { api, loadProject, signIn } from './lib.mjs';

const [state, shots, ...flags] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
assert.equal(
  E.setting(pid, 'architect-protocol'),
  '',
  'the project already has a working copy',
);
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
  requests.set(e.requestId, { url: e.request.url }),
);
cdp.on('Network.responseReceived', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.fromCache = e.response.fromDiskCache || e.response.fromMemoryCache;
});
cdp.on('Network.loadingFinished', (e) => {
  const r = requests.get(e.requestId);
  if (r) r.bytes = e.encodedDataLength;
});
const traffic = () => {
  const all = [...requests.values()];
  const sum = (rs) => rs.reduce((n, r) => n + (r.bytes ?? 0), 0);
  const resources = all.filter((r) =>
    /page=pages(%2F|\/)resource\b/.test(r.url),
  );
  return {
    bytes: sum(all),
    ajaxBytes: sum(all.filter((r) => r.url.includes('ajax=1'))),
    resourceRequests: resources.length,
    resourceBytes: sum(resources),
    resourcesFromCache: resources.filter((r) => r.fromCache).length,
  };
};

const out = { pid };
for (const visit of ['first', 'second']) {
  requests = new Map();
  const { frame, ms } = await E.openEditor(page, pid);
  out[visit] = {
    ms,
    stages: await E.outline(frame).locator('ol > li').count(),
  };
  if (visit === 'first') {
    await page.screenshot({ path: `${shots}/open-01-first.png` });
    const sync = JSON.parse(E.setting(pid, 'architect-sync'));
    const published = JSON.parse(E.setting(pid, 'architect-published'));
    out.sync = {
      outcome: sync.outcome,
      added: sync.added?.length,
      repeatingSet: sync.repeatingSet,
    };
    out.published = published.version;
    out.fields = (await api(project, { content: 'metadata' })).length;
    assert.ok(out.first.stages > 1, 'the stages of the uploaded protocol');
    assert.equal(sync.outcome, 'applied');
    assert.ok(out.fields > 1, "REDCap's fields made from the protocol");
    assert.equal(published.revision, E.revision(pid));
    assert.match(await E.publishLabel(frame), /^Published: version/);
  }
  // The Resources page shows each resource, so it reads every file.
  await E.openSection(frame, 'Resources');
  await frame.locator('[data-nc="resource"]').first().waitFor();
  await frame.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-nc="resource"] img')].every(
        (img) => img.complete,
      ),
    null,
    { timeout: 120000 },
  );
  await page.screenshot({ path: `${shots}/open-02-${visit}-resources.png` });
  Object.assign(out[visit], traffic());
}
assert.deepEqual(errors, []);
console.log(JSON.stringify(out, null, 1));
await browser.close();
