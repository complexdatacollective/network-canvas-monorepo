// Write-path check after the security-scan fixes, on a throwaway project
// (never pid 50): the project title in Architect's page context, and a
// resource uploaded in three pieces through pages/resource-upload.php.
//   node e2e/scan-fix-upload.mjs <state> <screenshots>
import crypto from 'node:crypto';

import { chromium } from 'playwright';

import { BASE, loadProject, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
if (project.pid === 50) throw new Error('refusing to write to pid 50');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await signIn(page);
await page.goto(
  `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Farchitect&pid=${project.pid}`,
);
await page.waitForFunction(() => window.NC_ARCHITECT);
const out = {
  pid: project.pid,
  title: await page.evaluate(() => window.NC_ARCHITECT.ctx.title),
};
const bytes = crypto.randomBytes(2500);
const hash = crypto.createHash('sha256').update(bytes).digest('hex');
out.hash = hash;
out.upload = await page.evaluate(
  async ({ b64, hash: sha }) => {
    const load = await window.NC_ARCHITECT.ajax('architect-load', {});
    const data = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const send = async (h, offset, piece) => {
      const form = new FormData();
      form.append('redcap_csrf_token', load.upload.csrf);
      form.append('redcap_external_module_csrf_token', load.upload.csrf);
      form.append('hash', h);
      form.append('size', String(data.length));
      form.append('offset', String(offset));
      form.append('name', 'scan-fix.bin');
      form.append('chunk', new Blob([piece]), 'chunk');
      const res = await fetch(load.upload.url, {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      });
      return res.json();
    };
    const result = {};
    result.badHash = await send('xyz', 0, data.slice(0, 10));
    result.missingBefore = (
      await window.NC_ARCHITECT.ajax('architect-have', { hashes: [sha] })
    ).missing;
    const pieces = [];
    for (let offset = 0; offset < data.length; offset += 1000)
      pieces.push(await send(sha, offset, data.slice(offset, offset + 1000)));
    result.pieces = pieces;
    result.missingAfter = (
      await window.NC_ARCHITECT.ajax('architect-have', { hashes: [sha] })
    ).missing;
    // Upper case is lower-cased before the check, as before.
    result.again = await send(sha.toUpperCase(), 0, data.slice(0, 10));
    return result;
  },
  { b64: bytes.toString('base64'), hash },
);
await page.screenshot({ path: `${shots}/scan-fix-tmp-architect.png` });
console.log(JSON.stringify(out, null, 1));
await browser.close();
