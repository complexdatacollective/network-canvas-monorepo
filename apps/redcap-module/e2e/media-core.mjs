// Protocol resources through REDCap's own file download (core with byte
// ranges and revalidation), and ordinary File Upload downloads beside them.
//   node e2e/media-core.mjs <state> <out-dir> <upload-file>
// The project's protocol has a video on its first stage and a GeoJSON
// resource; its consent survey has a File Upload field `h_file`.
// 1. Survey (not signed in): consent with a file uploaded, the interview's
//    video plays and seeks, the GeoJSON loads, a reload of the page; every
//    file_download.php response is recorded.
// 2. Signed in: the consent form's file is downloaded from the data entry
//    form, whole and in part, and the log entries that each download adds.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, loadProject, signIn, sql } from './lib.mjs';

const [state, outDir, uploadFile] = process.argv.slice(2);
const project = loadProject(state);
const pid = Number(project.pid);
fs.mkdirSync(outDir, { recursive: true });
const out = { pid };
const browser = await chromium.launch({ headless: true });

function track(page, list) {
  page.on('response', async (res) => {
    const url = res.url();
    if (!/file_download\.php/.test(url)) return;
    const req = res.request();
    list.push({
      status: res.status(),
      range: (await req.allHeaders()).range ?? null,
      contentRange: res.headers()['content-range'] ?? null,
      fromCache: res.fromServiceWorker() ? 'sw' : null,
      id: new URL(url).searchParams.get('id'),
    });
  });
}

async function interview(page, label) {
  const frameEl = await page.waitForSelector('#nc-frame', { timeout: 60000 });
  const frame = await frameEl.contentFrame();
  await frame.waitForSelector('video', { timeout: 60000 });
  const video = await frame.evaluate(async () => {
    const v = document.querySelector('video');
    v.muted = true;
    const ready = await new Promise((res) => {
      if (v.readyState >= 1) return res(true);
      v.addEventListener('loadedmetadata', () => res(true), { once: true });
      v.addEventListener('error', () => res(false), { once: true });
      setTimeout(() => res(false), 30000);
    });
    if (!ready)
      return { ready, error: v.error?.code ?? null, src: v.currentSrc };
    await v.play().catch(() => {});
    const t0 = performance.now();
    v.currentTime = v.duration - 5;
    await new Promise((res) =>
      v.addEventListener('seeked', res, { once: true }),
    );
    const seekMs = Math.round(performance.now() - t0);
    await new Promise((res) => {
      const start = v.currentTime;
      const tick = () =>
        v.currentTime > start + 0.5 ? res() : setTimeout(tick, 100);
      tick();
      setTimeout(res, 10000);
    });
    return {
      ready,
      duration: v.duration,
      seekedTo: v.currentTime,
      seekMs,
      playing: !v.paused,
      src: v.currentSrc,
    };
  });
  await page.screenshot({ path: `${outDir}/${label}.png` });
  return { frame, video };
}

// 1. Survey
const anon = await browser.newContext({
  viewport: { width: 1280, height: 800 },
});
const page = await anon.newPage();
const survey = [];
track(page, survey);
let payload = null;
page.on('response', async (res) => {
  if (res.request().method() !== 'POST') return;
  try {
    const text = await res.text();
    if (!text.includes('"assets"')) return;
    const find = (o) =>
      o && typeof o === 'object'
        ? o.assets && o.protocol
          ? o
          : Object.values(o).map(find).find(Boolean)
        : null;
    const j = find(JSON.parse(text));
    if (j) payload = j;
  } catch {}
});
await page.goto(project.public_survey);
await page.fill('input[name="consent_name"]', 'Pat');
await page.check('input[name="consent_agree___radio"][value="1"]');
// Page 2 (the record exists): REDCap's own File Upload field on a survey:
// upload, then download it back.
await page.click('button[name="submit-btn-saverecord"]');
await page.waitForSelector('#h_file-linknew a', { timeout: 30000 });
await page.click('#h_file-linknew a');
await page.setInputFiles('input[name="myfile"]', uploadFile);
await page.click('button.btn-fileupload:visible');
await page.waitForFunction(
  () =>
    /file_download\.php/.test(
      document.querySelector('a.filedownloadlink[name="h_file"]')?.href ?? '',
    ),
  null,
  { timeout: 30000 },
);
// Previous page saves page 2; Next page renders the saved file's link on the server.
await page.click('button[name="submit-btn-saveprevpage"]');
await page.waitForSelector('input[name="consent_name"]');
await page.click('button[name="submit-btn-saverecord"]');
await page.waitForSelector('a.filedownloadlink[name="h_file"]');
const surveyFileHref = await page
  .locator('a.filedownloadlink[name="h_file"]')
  .getAttribute('href');
const surveyFile = await page.evaluate(async (href) => {
  const r = await fetch(href);
  const b = new Uint8Array(await r.arrayBuffer());
  const p = await fetch(href, { headers: { Range: 'bytes=5-12' } });
  const pb = new Uint8Array(await p.arrayBuffer());
  return {
    partial: {
      status: p.status,
      contentRange: p.headers.get('content-range'),
      head: Array.from(pb),
    },
    status: r.status,
    bytes: b.length,
    text: /text\/html/.test(r.headers.get('content-type') ?? '')
      ? new TextDecoder()
          .decode(b)
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .slice(-300)
      : null,
    head: Array.from(b.slice(0, 16)),
    headers: Object.fromEntries(
      [
        'content-type',
        'content-disposition',
        'content-length',
        'etag',
        'cache-control',
        'accept-ranges',
      ].map((h) => [h, r.headers.get(h)]),
    ),
  };
}, surveyFileHref);
out.surveyFileDownload = {
  href: surveyFileHref.replace(/doc_id_hash[^&]*/g, '…'),
  ...surveyFile,
};
await page.click('button[name="submit-btn-saverecord"]');

const first = await interview(page, 'h-survey-1');
out.surveyVideo = first.video;
out.interviewUrl = page.url();
const geo =
  payload &&
  Object.values(payload.assets).find(
    (a) => /geo/.test(a.type) || /json/.test(a.type),
  );
const vid =
  payload &&
  Object.values(payload.assets).find((a) => a.type.startsWith('video/'));
out.assets =
  payload &&
  Object.fromEntries(
    Object.entries(payload.assets).map(([k, a]) => [
      k,
      { type: a.type, size: a.size, core: /file_download\.php/.test(a.url) },
    ]),
  );
fs.writeFileSync(
  `${outDir}/urls.json`,
  JSON.stringify(
    { video: vid?.url, geo: geo?.url, surveyFile: surveyFileHref },
    null,
    1,
  ),
);
out.geo = await first.frame.evaluate(async (url) => {
  const t0 = performance.now();
  const r = await fetch(url);
  const text = await r.text();
  const j = JSON.parse(text);
  return {
    status: r.status,
    chars: text.length,
    features: j.features.length,
    ms: Math.round(performance.now() - t0),
    encoding: r.headers.get('content-encoding'),
  };
}, geo.url);
out.surveyFirstLoad = survey.splice(0);
const tReload = new Date();
await page.reload();
const again = await interview(page, 'h-survey-2-reload');
out.surveyReloadVideo = again.video;
out.geoAgain = await again.frame.evaluate(async (url) => {
  const r = await fetch(url);
  return { status: r.status, chars: (await r.text()).length };
}, geo.url);
out.sameUrlsAfterReload =
  payload &&
  vid &&
  Object.values(payload.assets).find((a) => a.type.startsWith('video/'))
    ?.url === vid.url;
out.surveyReload = survey.splice(0);
out.reloadAt = tReload.toISOString();
out.record = await page.evaluate(() => window.NC_REDCAP_HOST?.record ?? null);

// 2. Data entry form (signed in)
const authed = await browser.newContext();
const admin = await authed.newPage();
await signIn(admin);
const rec = out.record ?? '1';
await admin.goto(
  `${BASE}/DataEntry/index.php?pid=${pid}&id=${encodeURIComponent(rec)}&page=consent&event_id=${project.event_id}`,
);
const deHref = await admin
  .locator('a.filedownloadlink[name="h_file"]')
  .getAttribute('href');
const logCount = () =>
  Number(
    sql(
      `select count(*) from ${sql(`select log_event_table from redcap_projects where project_id = ${pid}`)} where project_id = ${pid} and description = 'Download uploaded document'`,
    ),
  );
const dl = async (headers) => {
  const r = await admin.request.get(new URL(deHref, BASE).toString(), {
    headers,
  });
  const b = await r.body();
  return {
    status: r.status(),
    bytes: b.length,
    contentRange: r.headers()['content-range'] ?? null,
    disposition: r.headers()['content-disposition'],
    etag: r.headers().etag ?? null,
    head: Array.from(b.slice(0, 8)),
  };
};
const l0 = logCount();
const whole = await dl({});
const l1 = logCount();
const tail = await dl({ Range: 'bytes=5-' });
const l2 = logCount();
const fromStart = await dl({ Range: 'bytes=0-9' });
const l3 = logCount();
const revalidated = await dl({ 'If-None-Match': whole.etag });
const l4 = logCount();
out.dataEntryDownload = {
  whole,
  tail,
  fromStart,
  revalidated,
  logEntriesAdded: {
    whole: l1 - l0,
    rangeFrom5: l2 - l1,
    rangeFrom0: l3 - l2,
    notModified: l4 - l3,
  },
};
const expected = Array.from(fs.readFileSync(uploadFile).subarray(0, 16));
out.uploadMatches = {
  survey:
    JSON.stringify(surveyFile.head) === JSON.stringify(expected) &&
    surveyFile.bytes === fs.statSync(uploadFile).size,
  dataEntry:
    JSON.stringify(whole.head) === JSON.stringify(expected.slice(0, 8)) &&
    whole.bytes === fs.statSync(uploadFile).size,
  tail:
    JSON.stringify(tail.head) ===
    JSON.stringify(Array.from(fs.readFileSync(uploadFile).subarray(5, 13))),
};
await browser.close();
fs.writeFileSync(`${outDir}/media-core.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
