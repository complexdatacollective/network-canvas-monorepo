// Protocol resources in the protocol editor inside REDCap.
//   node e2e/wt-10-assets.mjs <state> <part> [file]
// parts: library   screenshot of the Resources page
//        delete    remove a resource by name (file = resource name)
//        upload    add a file (file = path)
//        missing   show missing resources, supply the first one's file (file = path)
//        publish   publish for interviews (file = screenshot name)
//        bar       print the editor's REDCap bar
import path from 'node:path';

import * as E from './editor-lib.mjs';
import * as W from './wt-lib.mjs';

const [state, part, arg] = process.argv.slice(2);
const { pid } = W.readState(state);
const r = W.researcher(state);
const { browser, page, errors } = await W.launch();
const reqs = [];
page.on('requestfinished', async (req) => {
  if (req.method() !== 'POST' || !req.url().includes('ExternalModules')) return;
  const size = (await req.sizes().catch(() => null)) ?? {};
  const body = req.postData() ?? '';
  reqs.push({
    action:
      body.match(/action=([a-z-]+)/)?.[1] ??
      body.match(/"action":"([a-z-]+)"/)?.[1],
    post: body.length,
    resBody: size.responseBodySize,
    ms: Math.round(req.timing().responseEnd),
  });
});
page.on('requestfailed', (req) =>
  reqs.push({ failed: req.failure()?.errorText, url: req.url().slice(0, 80) }),
);
await W.signInAs(page, r.username, r.password);
const { frame, ms } = await E.openEditor(page, pid);
console.log('opened in', ms, 'ms');
const rows = frame.locator('[data-nc="resource"]');
const rowNamed = (name) =>
  rows.filter({ has: frame.getByRole('heading', { name, level: 3 }) });
const bar = async () =>
  `${await E.chip(frame)}; ${await E.savedLabel(frame)}; ${await E.publishLabel(frame)}`;
const listing = async () =>
  (await rows.allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));

async function toLibrary() {
  await E.openSection(frame, 'Resources');
  await W.sleep(800);
}

/** Runs a change on the Resources page and reports the save. */
async function saved(label, change, timeout = 60000) {
  const before = E.revision(pid);
  const started = Date.now();
  await change();
  try {
    await E.waitForRevision(pid, before, timeout);
    console.log(
      label,
      'saved in',
      Date.now() - started,
      'ms; revision',
      E.revision(pid),
    );
  } catch (e) {
    console.log(label, 'save failed:', e.message);
  }
}

if (part === 'library') {
  await toLibrary();
  await W.ashot(page, arg ?? '07-editor-resources');
  console.log(await listing());
}

if (part === 'delete') {
  await toLibrary();
  await saved('removed', async () => {
    await rowNamed(arg).locator('[data-nc-action="remove-resource"]').click();
    await frame.getByRole('button', { name: 'Remove the resource' }).click();
    await frame.getByText(`${arg} was removed.`).waitFor();
  });
  await W.sleep(600);
  await W.ashot(page, `11-editor-deleted-${arg.replace(/\W+/g, '-')}`);
}

if (part === 'upload') {
  await toLibrary();
  const name = path.basename(arg);
  await saved(
    'uploaded',
    async () => {
      await frame.locator('[data-nc="resource-input"]').setInputFiles(arg);
      await frame
        .getByText(`${name} was added and saved to REDCap.`)
        .waitFor({ timeout: 180000 });
    },
    180000,
  );
  await W.sleep(1500);
  console.log('bar:', await bar());
  await W.ashot(page, `12-editor-upload-${name.replace(/\W+/g, '-')}`);
}

if (part === 'missing') {
  await toLibrary();
  await W.ashot(page, '13-editor-resource-missing');
  const missing = rows.filter({
    has: frame.locator('[data-nc="resource-missing"]'),
  });
  console.log('missing:', await missing.count(), await listing());
  await saved('supplied', async () => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      missing.first().locator('[data-nc-action="replace-resource"]').click(),
    ]);
    await chooser.setFiles(arg);
    await frame
      .getByText(/was replaced with .* and saved to REDCap\./)
      .waitFor({
        timeout: 180000,
      });
  });
  await W.ashot(page, '14-editor-missing-file-supplied');
  console.log('library after:', await listing());
}

if (part === 'publish') {
  const started = Date.now();
  await E.publish(frame).catch((e) => console.log(e.message));
  console.log('publish took', Date.now() - started, 'ms');
  console.log('bar:', await bar());
  await W.ashot(page, arg ?? '16-editor-publish-large');
}

if (part === 'bar') console.log('bar:', await bar());
console.log('ajax requests:', JSON.stringify(reqs));
console.log('errors', errors);
await browser.close();
