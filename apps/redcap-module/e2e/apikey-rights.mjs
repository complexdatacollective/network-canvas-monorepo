// API keys and REDCap's rights (SecretTrait.php): as <user> (REDCap's
// "View project as user", so that user's rights apply), and as the
// administrator for comparison, record what the export page, the protocol
// editor's page, the architect-load action and the .netcanvas download give back.
//   node e2e/apikey-rights.mjs <state> <screenshots> <user> <shot n> <key file> [<other key file>]
// Never prints a key: only whether a response contains one.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { editorUrl } from './editor-lib.mjs';
import { BASE, loadProject, signIn } from './lib.mjs';

const [state, shots, user, n, ...keyFiles] = process.argv.slice(2);
const { pid } = loadProject(state);
const keys = keyFiles.map((f) => fs.readFileSync(f, 'utf8').trim());
const contains = (s) => keys.some((k) => String(s).includes(k));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const responsesWithKey = [];
page.on('response', async (r) => {
  if (!r.url().includes('localhost:8090')) return;
  const body = await r.text().catch(() => '');
  if (contains(body))
    responsesWithKey.push(
      new URL(r.url()).searchParams.get('page') ?? new URL(r.url()).pathname,
    );
});
await signIn(page);
const impersonate = async (u) => {
  await page.goto(`${BASE}/UserRights/index.php?pid=${pid}`);
  await page.waitForSelector('#impersonate-user-select');
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST'),
    page.selectOption('#impersonate-user-select', u),
  ]);
  await sleep(500);
};

async function check(as) {
  const out = { as };
  responsesWithKey.length = 0;
  // The export page: the protocol that it receives, and a test call to the editor's action.
  await page.goto(
    `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Fexport&pid=${pid}`,
  );
  await page.waitForSelector('#nc-export[data-ready]', { timeout: 60000 });
  const exp = await page.evaluate(async () => {
    const res = await window.NC_EXPORT.ajax('export-protocol', {});
    const p = JSON.parse(res.protocol);
    const apiKeys = Object.values(p.assetManifest)
      .filter((a) => a.type === 'apikey')
      .map((a) => a.value);
    let arch;
    try {
      arch = await window.NC_EXPORT.ajax('architect-load', {});
    } catch (e) {
      arch = { error: String(e) };
    }
    return {
      keys: apiKeys,
      architectLoad:
        arch.error ?? (arch.protocol ? 'protocol returned' : 'no protocol'),
    };
  });
  out.exportPageKeys = exp.keys.map((v) =>
    contains(v)
      ? 'PLAIN KEY'
      : v.startsWith('nc-secret:')
        ? 'encrypted'
        : `"${v}"`,
  );
  out.architectLoadAction = contains(exp.architectLoad)
    ? 'PLAIN KEY'
    : exp.architectLoad;
  if (as !== 'admin')
    await page.screenshot({
      path: `${shots}/apikey-${n}-export-page-no-design-rights.png`,
    });
  // The protocol editor's page.
  await page.goto(editorUrl(pid));
  await sleep(1500);
  out.editorPage = (await page.locator('#nc-arch-frame').count())
    ? 'the editor opened'
    : ((await page.locator('#center, body').first().innerText())
        .replace(/\s+/g, ' ')
        .match(/[^.]*(rights|permission)[^.]*\./i)?.[0] ?? 'not opened');
  if (as !== 'admin')
    await page.screenshot({
      path: `${shots}/apikey-${Number(n) + 1}-editor-page-no-design-rights.png`,
    });
  // The .netcanvas download, with keys asked for.
  const dl = await page.evaluate(async (u) => {
    const r = await fetch(u, { credentials: 'include' });
    const b = new Uint8Array(await r.arrayBuffer());
    return {
      status: r.status,
      zip: b[0] === 0x50 && b[1] === 0x4b,
      text:
        b[0] === 0x50 && b[1] === 0x4b
          ? ''
          : new TextDecoder().decode(b.slice(0, 200)),
    };
  }, `${BASE}/ExternalModules/?prefix=network_canvas&page=pages%2Fresource&pid=${pid}&netcanvas=1&keys=1`);
  out.downloadWithKeys = dl.zip
    ? `HTTP ${dl.status}, a .netcanvas file`
    : `HTTP ${dl.status}: ${dl.text.trim()}`;
  await sleep(500);
  out.responsesContainingAKey = [...new Set(responsesWithKey)];
  return out;
}

const results = [];
await impersonate(user);
results.push(await check(user));
await impersonate('');
results.push(await check('admin'));
console.log(JSON.stringify(results, null, 2));
await browser.close();
