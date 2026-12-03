// "Back to the REDCap project" straight after a change: Architect saves the
// change before it leaves (sync.ts, saveAndLeave), so the change is still
// there when Architect is opened again. REDCap's answers to the module's
// requests are delayed by two seconds, so that the save is still running
// when the button is selected. Then, with every save refused, the button
// leaves Architect open and says why.
//
//   python3 -I scripts/setup_architect.py <state> --title "NC tmp – leave"
//   node e2e/arch-leave.mjs <state>
//
// Exits 1 if the change is lost.
import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { loadProject, signIn } from './lib.mjs';

const [state] = process.argv.slice(2);
if (!state) {
  console.error('usage: node e2e/arch-leave.mjs <state>');
  process.exit(2);
}
const { pid } = loadProject(state);
if (!Number.isInteger(pid) || pid === 50)
  throw new Error(`refusing to use pid ${pid}`);
const NAME = `Leave test ${Date.now()}`;

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);

let { frame } = await A.openArchitect(page, pid);
// The first save of a new project.
await A.waitForState(frame, (s) => !s.saving && !s.queued && s.revision > 0, {
  what: 'the first save',
});

/** Adds an Information stage and returns to the timeline. */
async function addStage(name) {
  await A.createStage(frame, 'Information', 0);
  await A.setStageName(frame, name);
  const text = frame.locator('[contenteditable="true"]').first();
  await text.click();
  await text.fill('Thank you.');
  // The toolbar can be below the frame's visible area: the buttons are
  // selected through the page, as a keyboard would.
  await frame
    .getByRole('button', { name: 'Finished Editing' })
    .evaluate((b) => b.click());
  await frame.waitForFunction(() => location.pathname === '/protocol', null, {
    timeout: 30000,
  });
}
const back = () =>
  frame.locator('[data-nc-action="back"]').evaluate((b) => b.click());

const slow = async (route) => {
  if ((route.request().postData() ?? '').includes('architect-save'))
    await new Promise((r) => setTimeout(r, 2000));
  await route.continue();
};
await context.route('**/*', slow);
await addStage(NAME);
await back();
await page.waitForURL((url) => !url.href.includes('pages%2Farchitect'), {
  timeout: 60000,
});
await context.unroute('**/*', slow);

({ frame } = await A.openArchitect(page, pid));
const kept = await frame
  .getByRole('list', { name: 'Protocol stages' })
  .getByRole('heading', { level: 4, name: NAME })
  .count();
console.log(
  kept ? 'ok  ' : 'FAIL',
  'the stage added just before leaving is kept',
);

// Every save is refused: Architect stays open and shows the reason.
const refuse = async (route) => {
  if ((route.request().postData() ?? '').includes('architect-save'))
    await route.fulfill({ status: 500, body: 'refused by the test' });
  else await route.continue();
};
await context.route('**/*', refuse);
await addStage(`${NAME} (refused)`);
await back();
const dialog = frame.getByRole('alertdialog', {
  name: 'Your changes could not be saved',
});
const refusedShown = await dialog
  .or(frame.getByRole('dialog', { name: 'Your changes could not be saved' }))
  .first()
  .waitFor({ timeout: 30000 })
  .then(
    () => true,
    () => false,
  );
const stayed = page.url().includes('pages%2Farchitect');
console.log(
  refusedShown && stayed ? 'ok  ' : 'FAIL',
  'a refused save leaves Architect open and shows why',
  JSON.stringify({ refusedShown, stayed }),
);
await context.unroute('**/*', refuse);
console.log('page errors', errors);
await browser.close();
process.exit(kept && refusedShown && stayed ? 0 : 1);
