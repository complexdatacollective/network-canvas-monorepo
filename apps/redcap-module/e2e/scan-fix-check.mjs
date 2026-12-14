// Read-only checks after the security-scan fixes, on a project with an
// interview in progress. Every module action that can
// write is aborted in the browser, so nothing is saved or published.
//   node e2e/scan-fix-check.mjs <screenshots> <pid> <event_id> <record>
// 1. The protocol editor: the project title in the page context, the
//    outline, and resources served by pages/resource.php (status, ETag), plus a changed
//    hash and a malformed hash (403).
// 2. The data entry form of the record: the launch button's wording (from
//    the status allow-list) and the interview loading in its frame.
// 3. Record Status Dashboard: the in-progress marker.
import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { BASE, signIn } from './lib.mjs';

const [shots, pidArg, eventArg, recordArg] = process.argv.slice(2);
if (!shots || !pidArg || !eventArg || !recordArg)
  throw new Error(
    'usage: node e2e/scan-fix-check.mjs <screenshots> <pid> <event_id> <record>',
  );
const pid = Number(pidArg);
// The editor's first open saves the protocol, which this script blocks.
if (E.revision(pid) === 0)
  throw new Error(
    `the protocol editor of project ${pid} has never been opened: open it once (it saves the protocol), then run this script`,
  );
const READS = new Set([
  'load',
  'get-protocol',
  'previous-wave',
  'architect-load',
  'architect-status',
  'architect-have',
  'architect-compare',
  'architect-fields',
]);
const out = { pid, blocked: [], actions: [] };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const actionOf = (req) => {
  const body = req.postData() ?? '';
  const m = /name="action"\r?\n\r?\n([^\r\n]+)/.exec(body);
  if (m) return m[1];
  try {
    return new URLSearchParams(body).get('action');
  } catch {
    return null;
  }
};
await context.route('**/*', (route) => {
  const req = route.request();
  const url = req.url();
  if (req.method() === 'POST') {
    if (/resource-upload\.php|DataEntry\/index\.php/.test(url)) {
      out.blocked.push(url.replace(/^.*\//, '').slice(0, 80));
      return route.abort();
    }
    if (
      /ExternalModules\/\?.*ajax|redcap_module_ajax|module_ajax/.test(url) ||
      /ajax/.test(url)
    ) {
      const action = actionOf(req);
      if (action) {
        out.actions.push(action);
        if (!READS.has(action)) {
          out.blocked.push(action);
          return route.abort();
        }
      }
    }
  }
  return route.continue();
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const resources = [];
page.on('response', (res) => {
  const u = res.url();
  if (/page=pages%2Fresource(&|$)/.test(u) && /[?&]h=/.test(u))
    resources.push({
      url: u,
      h: new URL(u).searchParams.get('h'),
      status: res.status(),
      etag: res.headers().etag,
      type: res.headers()['content-type'],
    });
});
await signIn(page);

// 1. The protocol editor
const { frame, ms } = await E.openEditor(page, pid);
out.editor = {
  openMs: ms,
  title: await page.evaluate(() => window.NC_ARCHITECT.ctx.title),
  titleInFrame: await frame.evaluate(
    () => window.parent.NC_ARCHITECT?.ctx?.title,
  ),
  stages: await E.outline(frame).locator('ol > li').count(),
};
out.editor.titleHasEntity = /&[a-z#0-9]+;/i.test(out.editor.title);
await page.screenshot({ path: `${shots}/scan-fix-editor.png` });
await E.openSection(frame, 'Resources').catch((e) => errors.push(String(e)));
await frame
  .locator('img')
  .first()
  .waitFor({ timeout: 30000 })
  .catch(() => {});
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: `${shots}/scan-fix-editor-resources.png` });
out.editor.imagesShown = await frame.evaluate(
  () =>
    [...document.querySelectorAll('img')].filter(
      (i) => i.complete && i.naturalWidth > 0,
    ).length,
);
out.resources = {
  requests: resources.length,
  statuses: [...new Set(resources.map((r) => r.status))],
  etagMatchesHash: resources.every((r) => r.etag === `"${r.h}"`),
  mismatches: resources
    .filter((r) => r.etag !== `"${r.h}"`)
    .map((r) => ({
      h: r.h,
      etag: r.etag,
      status: r.status,
      url: r.url.replace(/[?&]t=[^&]+/, '&t=…'),
    })),
  sample: resources[0] && {
    status: resources[0].status,
    etag: resources[0].etag,
    type: resources[0].type,
  },
};
// The signed addresses the editor was given (architect-load), fetched without
// cookies, as a participant's browser would.
const load = await page.evaluate(() =>
  window.NC_ARCHITECT.ajax('architect-load', {}),
);
const [, r0] = Object.entries(load.resources ?? {})[0] ?? [];
if (r0) {
  const get = async (url, headers = {}) => {
    const res = await fetch(url, { headers, redirect: 'manual' });
    await res.arrayBuffer();
    return { status: res.status, etag: res.headers.get('etag') };
  };
  const u = new URL(r0.url);
  const h = u.searchParams.get('h');
  const direct = await get(r0.url);
  const reval = await get(r0.url, { 'If-None-Match': `"${h}"` });
  const changed = new URL(u);
  changed.searchParams.set('h', (h[0] === 'a' ? 'b' : 'a') + h.slice(1));
  const upper = new URL(u);
  upper.searchParams.set('h', h.toUpperCase());
  const junk = new URL(u);
  junk.searchParams.set('h', `${h.slice(0, 63)}/`);
  out.resourceChecks = {
    hash: h,
    direct,
    etagMatches: direct.etag === `"${h}"`,
    ifNoneMatch: reval.status,
    changedHash: (await get(changed)).status,
    uppercaseHash: (await get(upper)).status,
    malformedHash: (await get(junk)).status,
  };
}

// 2. Data entry form
await page.goto(
  `${BASE}/DataEntry/index.php?pid=${pid}&id=${recordArg}&page=interview&event_id=${eventArg}`,
);
const btn = page.locator('#nc-launch-btn');
await btn.waitFor({ timeout: 30000 });
out.dataEntry = {
  launchButton: await btn.textContent(),
  cfgStatus: await page.evaluate(() => window.NC_REDCAP_HOST?.status ?? null),
};
await page.screenshot({ path: `${shots}/scan-fix-dataentry-form.png` });
await btn.click();
const nc = await (
  await page.waitForSelector('#nc-frame', { timeout: 30000 })
).contentFrame();
await nc
  .getByRole('button', { name: /Next|Continue|Previous/ })
  .first()
  .waitFor({ timeout: 60000 })
  .catch((e) => errors.push(`interview: ${e.message.split('\n')[0]}`));
await new Promise((r) => setTimeout(r, 2000));
out.dataEntry.interviewText = (await nc.locator('body').innerText())
  .replace(/\s+/g, ' ')
  .slice(0, 200);
await page.screenshot({ path: `${shots}/scan-fix-dataentry-interview.png` });
await page.goto('about:blank');

// 3. Record Status Dashboard
await page.goto(`${BASE}/DataEntry/record_status_dashboard.php?pid=${pid}`);
const marker = page
  .locator(
    `a[href*="id=${recordArg}&"][href*="page=interview"] img, a[href*="page=interview"][href*="id=${recordArg}&"] img`,
  )
  .first();
await marker.waitFor({ timeout: 30000 });
await page
  .waitForSelector('img[data-nc-marker="in-progress"]', { timeout: 10000 })
  .catch(() => {});
out.dashboard = {
  markers: await page.locator('img[data-nc-marker="in-progress"]').count(),
  icon: (await marker.getAttribute('src'))?.split('/').pop(),
  title: await marker.getAttribute('title'),
};
await page.screenshot({ path: `${shots}/scan-fix-dashboard.png` });

out.errors = errors;
console.log(JSON.stringify(out, null, 1));
await browser.close();
