// "Back to the REDCap project" straight after a change: the editor waits for
// the save before it leaves, so the change is still there when the editor is
// opened again. REDCap's answers to the module's saves are delayed by two
// seconds, so that the save is still running when the button is selected.
// Then, with every save refused, the button leaves the editor open and says
// why.
//   python3 -I scripts/setup_architect.py <state> --title "Leave demo"
//   node e2e/editor-leave.mjs <state>
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { loadProject, signIn } from './lib.mjs';

const [state] = process.argv.slice(2);
const { pid } = loadProject(state);
const NAME = `Leave test ${Date.now()}`;

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);

let { frame } = await E.openEditor(page, pid);

/** Adds an Information stage and selects "Save stage" (without waiting). */
async function addStage(name) {
  await E.addStage(frame, 'Information', name);
  const text = frame.locator('[contenteditable="true"]').first();
  await text.click();
  await text.fill('Thank you.');
  await frame.getByRole('button', { name: 'Save stage' }).click();
}
const back = () => frame.locator('[data-nc-action="back"]').click();
const isSave = (route) =>
  (route.request().postData() ?? '').includes('architect-save');

const slow = async (route) => {
  if (isSave(route)) await new Promise((r) => setTimeout(r, 2000));
  await route.continue();
};
await context.route('**/*', slow);
await addStage(NAME);
await back();
await page.waitForURL((url) => !url.href.includes('pages%2Farchitect'), {
  timeout: 60000,
});
await context.unroute('**/*', slow);

({ frame } = await E.openEditor(page, pid));
const kept = await E.outline(frame)
  .getByRole('button', { name: new RegExp(`^${NAME}`) })
  .count();
console.log(
  kept ? 'ok  ' : 'FAIL',
  'the stage added just before leaving is kept',
);

// Every save is refused: the editor stays open and shows the reason.
const refuse = async (route) => {
  if (isSave(route))
    await route.fulfill({ status: 500, body: 'refused by the test' });
  else await route.continue();
};
await context.route('**/*', refuse);
await addStage(`${NAME} (refused)`);
await back();
const refusedShown = await frame
  .getByText(/Your changes could not be saved, so the editor stays open/)
  .waitFor({ timeout: 30000 })
  .then(
    () => true,
    () => false,
  );
const stayed = page.url().includes('pages%2Farchitect');
console.log(
  refusedShown && stayed ? 'ok  ' : 'FAIL',
  'a refused save leaves the editor open and shows why',
  JSON.stringify({ refusedShown, stayed }),
);
await context.unroute('**/*', refuse);
assert.deepEqual(errors, []);
await browser.close();
process.exit(kept && refusedShown && stayed ? 0 : 1);
