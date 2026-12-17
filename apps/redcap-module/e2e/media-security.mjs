import { execFileSync } from 'node:child_process';
// Checks the resource address (pages/resource.php): headers, ranges,
// revalidation, and that changed, expired or unsigned addresses, another
// project's id, and a signed-out request for the .netcanvas download are
// refused. Also downloads the .netcanvas file that the server puts together.
//   node e2e/media-security.mjs <state> <out-dir> [<other-project-state>]
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, signIn, loadProject } from './lib.mjs';

const [state, outDir, otherState] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
await signIn(page);
await page.goto(
  `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Farchitect&pid=${project.pid}`,
);
await page.waitForFunction(() => window.NC_ARCHITECT);
const load = await page.evaluate(() =>
  window.NC_ARCHITECT.ajax('architect-load', {}),
);
const resources = Object.entries(load.resources);
const out = { pid: project.pid, resources: resources.length };
const [, video] =
  resources.find(([, r]) => r.type.startsWith('video/')) ?? resources[0];
const [, text] = resources.find(([, r]) => /json|csv/.test(r.type)) ?? [
  null,
  null,
];

const head = (res) =>
  Object.fromEntries(
    [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'cache-control',
      'etag',
      'content-encoding',
      'content-security-policy',
      'x-content-type-options',
    ].map((h) => [h, res.headers.get(h)]),
  );
async function get(url, headers = {}) {
  const res = await fetch(url, { headers, redirect: 'manual' });
  const body = Buffer.from(await res.arrayBuffer());
  return { status: res.status, bytes: body.length, headers: head(res), body };
}

// No cookies: as a survey participant's browser would ask.
const full = await get(video.url);
out.full = {
  status: full.status,
  bytes: full.bytes,
  size: video.size,
  headers: full.headers,
};
const part = await get(video.url, { Range: 'bytes=1000-1999' });
out.range = {
  status: part.status,
  bytes: part.bytes,
  contentRange: part.headers['content-range'],
  same: part.body.equals(full.body.subarray(1000, 2000)),
};
const tail = await get(video.url, { Range: 'bytes=-500' });
out.suffixRange = {
  status: tail.status,
  bytes: tail.bytes,
  contentRange: tail.headers['content-range'],
};
out.badRange = (
  await get(video.url, { Range: `bytes=${video.size + 10}-` })
).status;
out.revalidate = (
  await get(video.url, { 'If-None-Match': full.headers.etag })
).status;
if (text) {
  const gz = await get(text.url, { 'Accept-Encoding': 'gzip' });
  out.text = {
    type: text.type,
    size: text.size,
    status: gz.status,
    sentBytes: gz.bytes,
    encoding: gz.headers['content-encoding'],
  };
}

const u = new URL(video.url);
const variant = (fn) => {
  const v = new URL(u);
  fn(v.searchParams);
  return v.href;
};
out.refused = {
  noToken: (await get(variant((p) => p.delete('t')))).status,
  changedToken: (await get(variant((p) => p.set('t', '0'.repeat(32))))).status,
  otherProjectId: (await get(variant((p) => p.set('pid', '50')))).status,
  otherFile: (await get(variant((p) => p.set('h', 'f'.repeat(64))))).status,
  laterExpiry: (
    await get(variant((p) => p.set('e', String(Number(p.get('e')) + 2592000))))
  ).status,
  expired: (await get(variant((p) => p.set('e', '1000')))).status,
};

// Another project's participant: its own survey context returns its own
// protocol and resources, never this project's (the context names the project).
if (otherState) {
  const other = loadProject(otherState);
  const p2 = await (await browser.newContext()).newPage();
  await p2.goto(other.public_survey);
  out.otherSurveyPage = await p2.evaluate(() => Boolean(window.NC_REDCAP_HOST));
}

// The .netcanvas file, put together on request (Project Design rights).
const ncUrl = load.netcanvasUrl;
const t = Date.now();
const dl = await page.evaluate(async (url) => {
  const r = await fetch(url, { credentials: 'same-origin' });
  const b = new Uint8Array(await r.arrayBuffer());
  return {
    status: r.status,
    type: r.headers.get('content-type'),
    disposition: r.headers.get('content-disposition'),
    bytes: b.length,
    b64: btoa(
      Array.from(b.subarray(0, 4), (c) => String.fromCharCode(c)).join(''),
    ),
  };
}, ncUrl);
out.netcanvas = { ...dl, ms: Date.now() - t };
const resp = await page.request.get(ncUrl);
fs.writeFileSync(`${outDir}/download.netcanvas`, await resp.body());
out.netcanvasEntries = execFileSync(
  'unzip',
  ['-l', `${outDir}/download.netcanvas`],
  { encoding: 'utf8' },
)
  .split('\n')
  .filter((l) => /assets\/|\.json/.test(l))
  .map((l) => l.trim().replace(/\s+/g, ' '));
// Signed out: REDCap's login page, not the file.
const anon = await fetch(ncUrl, { redirect: 'manual' });
out.netcanvasSignedOut = {
  status: anon.status,
  type: anon.headers.get('content-type'),
};
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${outDir}/media-security.json`, JSON.stringify(out, null, 1));
await browser.close();
