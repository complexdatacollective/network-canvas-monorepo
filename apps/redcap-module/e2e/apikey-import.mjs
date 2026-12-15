// API keys: import a .netcanvas with a Mapbox key through Architect's
// "Protocol file > Import a protocol file", wait for the save (and, in
// development, the publication).
//   node e2e/apikey-import.mjs <state> <screenshots> <file.netcanvas> [shot-number]
import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { loadProject, signIn } from './lib.mjs';

const [state, shots, file, n] = process.argv.slice(2);
const { pid } = loadProject(state);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);
const { frame } = await A.openArchitect(page, pid);
const rev = (await A.archState(frame)).revision;
await frame.locator('[data-nc-action="file-menu"]').click();
const [chooser] = await Promise.all([
  page.waitForEvent('filechooser'),
  frame.getByRole('menuitem', { name: /Import a protocol file/ }).click(),
]);
await chooser.setFiles(file);
await frame
  .getByRole('button', { name: 'Replace the protocol' })
  .click({ timeout: 20000 })
  .catch(async (e) => {
    await page.screenshot({ path: `${state}/import-failed.png` });
    console.log(
      await frame
        .locator('[role="dialog"], [role="alertdialog"]')
        .allInnerTexts(),
    );
    throw e;
  });
await frame.waitForFunction(
  (r) => window.NC_ARCHITECT_STATE?.revision > r,
  rev,
  { timeout: 120000, polling: 200 },
);
await A.waitForState(
  frame,
  (x) => x.status?.upToDate && !x.saving && !x.queued,
  { what: 'published' },
);
await sleep(1500);
if (n) await page.screenshot({ path: `${shots}/apikey-${n}-imported.png` });
console.log(
  JSON.stringify({
    pid,
    revision: (await A.archState(frame)).revision,
    errors,
  }),
);
await browser.close();
