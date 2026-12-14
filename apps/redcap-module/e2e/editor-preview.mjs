// The protocol editor's preview: open it from the start and from a chosen
// stage (with and without example data), step through, and check that the preview reads its resources from
// REDCap, sends nothing to REDCap, and leaves the project without records.
//   python3 -I scripts/setup_architect.py <state> --title "Preview demo" \
//     --protocol ../networkcanvas.com/public/protocols/protocol-gallery/SNAAPS_v1.0.netcanvas
//   node e2e/editor-preview.mjs <state> <screenshots>
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import { editorUrl } from './editor-lib.mjs';
import { api, loadProject, signIn } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (target, n) =>
  target.screenshot({ path: `${shots}/preview-${n}.png` });

const records = async () => {
  const rows = await api(project, { content: 'record', type: 'flat' });
  assert.ok(Array.isArray(rows), JSON.stringify(rows));
  return rows.length;
};

// Every request the preview tabs make, and every module action the editor
// sends while they are open.
const previewRequests = [];
const editorActions = [];
let previewing = false;
const fromPreview = (request) =>
  request.isNavigationRequest()
    ? request.url().includes('app/index.html?preview')
    : request.frame().page() !== page;
context.on('request', (request) => {
  if (fromPreview(request)) {
    previewRequests.push(`${request.method()} ${request.url()}`);
    return;
  }
  if (previewing && request.method() === 'POST') {
    const action = /name="action"\r\n\r\n([^\r]+)/.exec(
      request.postData() ?? '',
    );
    if (action) editorActions.push(action[1]);
  }
});

await signIn(page);
await page.goto(editorUrl(project.pid));
const frame = await (
  await page.waitForSelector('#nc-arch-frame')
).contentFrame();
await frame
  .getByRole('heading', { name: 'Network Canvas protocol editor' })
  .waitFor({ timeout: 60000 });
await frame
  .locator('[data-nc="saved"]')
  .filter({ hasText: 'Saved to REDCap' })
  .waitFor();
const recordsBefore = await records();

await frame
  .getByRole('navigation', { name: 'Protocol sections' })
  .getByRole('button', { name: 'Preview', exact: true })
  .click();
const fromStart = frame.locator('[data-nc="preview-start"]');
await frame.waitForFunction(
  () =>
    document
      .querySelector('[data-nc="preview-start"]')
      ?.getAttribute('aria-disabled') !== 'true',
  null,
  { timeout: 30000 },
);
await fromStart.scrollIntoViewIfNeeded();
await shot(page, '01-section');

previewing = true;
const [tab] = await Promise.all([
  context.waitForEvent('page'),
  fromStart.click(),
]);
tab.on('pageerror', (e) => errors.push(`preview: ${e.message}`));
await frame.getByText('The preview opened in a new tab.').waitFor();
const next = tab.getByRole('button', { name: 'Next Step' });
await next.waitFor({ timeout: 60000 });
assert.match(await tab.title(), /^Preview of /);
await tab
  .getByText('Nothing that you enter here is saved.', { exact: false })
  .waitFor();
await shot(tab, '02-start');
await next.click();
await tab.waitForTimeout(800);
await shot(tab, '03-introduction');
await next.click();
// The roster stage lists the organisations in the protocol's CSV resource,
// which the preview reads from REDCap's signed resource address.
await tab
  .getByText('Abilene Hope Haven')
  .first()
  .waitFor({ timeout: 30000 })
  .catch(async (error) => {
    await shot(tab, '04-roster-failed');
    console.log(previewRequests.join('\n'), errors);
    throw error;
  });
await shot(tab, '04-roster');
const signedResource = (r) => /&h=[0-9a-f]{64}&e=\d+&t=/.test(r);
const rosterRequest = previewRequests.find(signedResource);
assert.ok(rosterRequest, 'the roster was not read from REDCap');

await tab.reload();
await tab
  .getByRole('button', { name: 'Next Step' })
  .waitFor({ timeout: 60000 });
await tab.close();

const select = frame.getByLabel('Stage to start at');
await select.selectOption({ label: '10. Who Knows Who' });
const [stageTab] = await Promise.all([
  context.waitForEvent('page'),
  frame.locator('[data-nc="preview-stage"]').click(),
]);
stageTab.on('pageerror', (e) => errors.push(`preview: ${e.message}`));
await stageTab
  .getByRole('button', { name: 'Next Step' })
  .waitFor({ timeout: 60000 });
await stageTab.waitForTimeout(1500);
await shot(stageTab, '05-from-stage');
const stageText = await stageTab.locator('body').innerText();
// Example data (on by default) puts people on the
// sociogram that the preview opens at.
const placed = () =>
  stageTab
    .getByRole('application', { name: 'Placement area' })
    .getByRole('button')
    .count();
assert.ok((await placed()) > 0, 'the sociogram has no example people');
assert.match(stageText, /Who Knows Who|know each other|knows/i);
await stageTab.close();

// Without example data nobody is placed: the interview passes over a
// sociogram that has no one to place.
await frame
  .getByRole('switch', { name: 'Start preview with example data' })
  .click();
const [emptyTab] = await Promise.all([
  context.waitForEvent('page'),
  frame.locator('[data-nc="preview-stage"]').click(),
]);
emptyTab.on('pageerror', (e) => errors.push(`preview: ${e.message}`));
await emptyTab
  .getByRole('button', { name: 'Next Step' })
  .waitFor({ timeout: 60000 });
await emptyTab.waitForTimeout(1000);
await shot(emptyTab, '06-from-stage-no-example-data');
assert.equal(
  await emptyTab
    .getByRole('application', { name: 'Placement area' })
    .getByRole('button')
    .count(),
  0,
  'the sociogram has people without example data',
);
await emptyTab.close();
await page.waitForTimeout(1000);
previewing = false;

const posts = previewRequests.filter((r) => !r.startsWith('GET '));
assert.deepEqual(posts, [], 'the preview sent a request other than GET');
const moduleCalls = previewRequests.filter(
  (r) =>
    (r.includes('ExternalModules') || r.includes('type=module')) &&
    !signedResource(r),
);
assert.deepEqual(moduleCalls, [], 'the preview called the module');
const writes = editorActions.filter((a) => a !== 'architect-status');
assert.deepEqual(
  writes,
  [],
  'the editor sent a module action other than status',
);
assert.equal(await records(), recordsBefore, 'a record was written');
assert.equal(recordsBefore, 0);
assert.deepEqual(errors, []);
console.log(
  JSON.stringify({
    pid: project.pid,
    records: recordsBefore,
    previewRequests: previewRequests.length,
    editorActions,
  }),
);
await browser.close();
