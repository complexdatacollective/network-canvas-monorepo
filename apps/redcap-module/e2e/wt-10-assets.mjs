// Protocol resources in Architect inside REDCap.
//   node e2e/wt-10-assets.mjs <state> <part> [file]
// parts: library   screenshot of the resource library
//        delete    delete a resource by name (file = resource name)
//        upload    upload a file (file = path)
//        missing   open Architect, show missing resources, supply file (file = path)
//        bar       print the status bar and state
import path from 'node:path';

import * as A from './architect-lib.mjs';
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
const { frame, ms } = await A.openArchitect(page, pid);
console.log('opened in', ms, 'ms');
const library = frame.getByRole('listbox', { name: 'Resource library' });

async function toLibrary() {
  await A.go(frame, '/protocol/assets');
  await library.waitFor({ timeout: 30000 });
  await W.sleep(800);
  await library.scrollIntoViewIfNeeded();
  await W.sleep(400);
}

if (part === 'library') {
  await toLibrary();
  await W.ashot(page, arg ?? '07-architect-resource-library');
  console.log((await library.innerText()).replace(/\s+/g, ' '));
}

if (part === 'delete') {
  await toLibrary();
  const before = await A.archState(frame);
  await frame.getByRole('button', { name: `Delete ${arg}` }).click();
  const dlg = frame.getByRole('dialog', { name: 'Delete Resource?' });
  await dlg.waitFor();
  await dlg.getByTestId('dialog-primary').click();
  const s = await A.waitForSave(frame, before.revision);
  console.log('deleted; revision', s.revision);
  await W.sleep(600);
  await W.ashot(page, `11-architect-deleted-${arg.replace(/\W+/g, '-')}`);
}

if (part === 'upload') {
  await toLibrary();
  const before = await A.archState(frame);
  const input = frame
    .getByRole('button', { name: 'Upload file' })
    .locator('input[type="file"]');
  const t = Date.now();
  await input.setInputFiles(arg);
  try {
    const s = await A.waitForSave(frame, before.revision, 180000);
    console.log(
      'uploaded',
      path.basename(arg),
      'saved in',
      Date.now() - t,
      'ms; revision',
      s.revision,
    );
  } catch (e) {
    console.log('upload save failed:', e.message);
  }
  await W.sleep(1500);
  console.log('state:', JSON.stringify(await A.archState(frame)).slice(0, 500));
  console.log('bar:', await A.barText(page));
  await W.ashot(
    page,
    `12-architect-upload-${path.basename(arg).replace(/\W+/g, '-')}`,
  );
}

if (part === 'missing') {
  await toLibrary();
  await W.ashot(page, '13-architect-resource-missing');
  console.log('library:', (await library.innerText()).replace(/\s+/g, ' '));
  const before = await A.archState(frame);
  const supply = frame.getByRole('button', {
    name: /^Add the file for/,
  });
  console.log(
    'supply buttons:',
    await supply.count(),
    await supply.allInnerTexts().catch(() => []),
  );
  await supply.first().click();
  await frame
    .getByLabel('Choose the missing file for this resource')
    .setInputFiles(arg);
  await W.sleep(4000);
  const after = await A.archState(frame);
  console.log(
    'revision',
    before.revision,
    '->',
    after.revision,
    'saving',
    after.saving,
    'queued',
    after.queued,
    'error',
    after.error,
  );
  await W.ashot(page, '14-architect-missing-file-supplied');
  console.log(
    'library after:',
    (await library.innerText()).replace(/\s+/g, ' '),
  );
}

if (part === 'publish') {
  const t = Date.now();
  await A.clickAction(page, 'publish');
  await A.waitForState(
    frame,
    (s) => !s.publishing && (s.status?.upToDate || s.publishNote),
    { what: 'publish', timeout: 300000 },
  ).catch((e) => console.log(e.message));
  console.log('publish took', Date.now() - t, 'ms');
  console.log('bar:', await A.barText(page));
  await W.ashot(page, arg ?? '16-architect-publish-large');
}

if (part === 'bar') {
  console.log('bar:', await A.barText(page));
  console.log('state:', JSON.stringify(await A.archState(frame)).slice(0, 800));
}
console.log('ajax requests:', JSON.stringify(reqs));
console.log('errors', errors);
await browser.close();
