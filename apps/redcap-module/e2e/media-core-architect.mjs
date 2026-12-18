// Architect's resource addresses (architect-load): fetched signed in, and
// without cookies. With core downloads the address is REDCap's file
// download, which needs the signed-in user; the older signed address of
// pages/resource.php needs no sign-in.
//   node e2e/media-core-architect.mjs <state>
import { chromium } from 'playwright';

import { BASE, loadProject, signIn } from './lib.mjs';

const [state] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext()).newPage();
await signIn(page);
await page.goto(
  `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Farchitect&pid=${project.pid}`,
);
await page.waitForFunction(() => window.NC_ARCHITECT);
const load = await page.evaluate(() =>
  window.NC_ARCHITECT.ajax('architect-load', {}),
);
const out = [];
for (const r of Object.values({
  ...load.startFrom?.resources,
  ...load.resources,
})) {
  const signedIn = await page.evaluate(async (url) => {
    const res = await fetch(url, { credentials: 'same-origin' });
    return { status: res.status, bytes: (await res.arrayBuffer()).byteLength };
  }, r.url);
  const res = await fetch(new URL(r.url, BASE), { redirect: 'manual' });
  const body = Buffer.from(await res.arrayBuffer());
  out.push({
    type: r.type,
    size: r.size,
    address: /file_download\.php/.test(r.url)
      ? 'core file_download.php'
      : /resource/.test(r.url)
        ? 'module resource.php'
        : r.url,
    signedIn,
    noCookies: {
      status: res.status,
      bytes: body.length,
      isFile: body.length === r.size,
    },
  });
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
