// The protocol editor's resources, development: add an image and a roster
// on the Resources page, use the roster in a stage, reload, replace the
// image, remove a resource no stage uses, check that the published protocol
// file carries the files, and import a .netcanvas file with a resource.
//   python3 -I scripts/setup_architect.py <state> --title "Resources demo"
//   node e2e/editor-resources.mjs <state> <screenshots>
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

import { strFromU8, unzipSync, zipSync } from 'fflate';
import { chromium } from 'playwright';

import {
  addPrompt,
  editorUrl,
  field,
  selectOrCreateNodeType,
  setStageName,
} from './editor-lib.mjs';
import { loadProject, signIn, sql } from './lib.mjs';

const [state, shots] = process.argv.slice(2);
const project = loadProject(state);
const work = mkdtempSync(join(tmpdir(), 'nc-resources-'));

/** A square PNG of one colour. */
function png(size, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 2;
  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.alloc(size * 3, Buffer.from([r, g, b])),
  ]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array(size).fill(row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const files = {
  house: join(work, 'house.png'),
  newHouse: join(work, 'house-2.png'),
  roster: join(work, 'people.csv'),
  spare: join(work, 'spare.png'),
  friends: join(work, 'friends.csv'),
};
writeFileSync(files.house, png(64, [40, 120, 200]));
writeFileSync(files.newHouse, png(64, [220, 80, 40]));
writeFileSync(files.spare, png(32, [40, 200, 90]));
writeFileSync(files.roster, 'name,age\nAda,36\nGrace,45\nKaren,52\n');
// Large enough to be uploaded in several pieces, so its progress is shown.
writeFileSync(
  files.friends,
  `name,notes\n${Array.from(
    { length: 40000 },
    (_, i) => `Person ${i},${'n'.repeat(400)}`,
  ).join('\n')}\n`,
);

const setting = (key) =>
  sql(
    `select value from redcap_external_module_settings where project_id = ${project.pid} and \`key\` = '${key}'`,
  );
const workingMap = () => JSON.parse(setting('architect-resources') || '{}');
const stored = () => JSON.parse(setting('nc-resources') || '{}');

const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (n) => page.screenshot({ path: `${shots}/resources-${n}.png` });

let frame;
async function openEditor() {
  await page.goto(editorUrl(project.pid));
  frame = await (await page.waitForSelector('#nc-arch-frame')).contentFrame();
  await frame
    .getByRole('heading', { name: 'Network Canvas protocol editor' })
    .waitFor({ timeout: 60000 });
  await frame
    .locator('[data-nc="saved"]')
    .filter({ hasText: 'Saved to REDCap' })
    .waitFor();
}
const outline = () =>
  frame.getByRole('navigation', { name: 'Protocol sections' });
async function openResources() {
  await outline()
    .getByRole('button', { name: 'Resources', exact: true })
    .click();
  await frame.getByRole('heading', { name: 'Resources', level: 2 }).waitFor();
}
const resourceRow = (name) =>
  frame.locator('[data-nc="resource"]').filter({
    has: frame.getByRole('heading', { name, level: 3 }),
  });

/** Waits until a resource's picture has been drawn from its file. */
const pictureShown = (name) =>
  resourceRow(name)
    .locator('img')
    .evaluate(
      (img) =>
        new Promise((resolve, reject) => {
          if (img.complete && img.naturalWidth > 0) resolve(true);
          img.addEventListener('load', () => resolve(true));
          img.addEventListener('error', () => reject(new Error(img.src)));
        }),
    );

async function addResource(path, name) {
  await frame.locator('[data-nc="resource-input"]').setInputFiles(path);
  await frame
    .getByText(`${name} was added and saved to REDCap.`)
    .waitFor({ timeout: 60000 });
  await resourceRow(name).waitFor();
}

await signIn(page);
await openEditor();
await openResources();
await frame.getByText('The protocol has no resources yet.').waitFor();
await shot('01-empty');

await addResource(files.house, 'house.png');
await addResource(files.roster, 'people.csv');
await addResource(files.spare, 'spare.png');
await pictureShown('house.png');
await shot('02-added');
let map = workingMap();
assert.equal(Object.keys(map).length, 3, JSON.stringify(map));
for (const hash of Object.values(map)) assert.ok(stored()[hash], hash);

await frame.locator('[data-nc="add-stage"]').click();
await frame.locator('[data-stage-type="NameGeneratorRoster"]').click();
await frame
  .getByRole('textbox', { name: 'Stage name' })
  .waitFor({ timeout: 30000 });
await setStageName(frame, 'People you know');
await selectOrCreateNodeType(frame, 'Person');
const source = field(frame, 'dataSource');
await source.scrollIntoViewIfNeeded();
await shot('03-roster-stage');
await source.getByRole('button').first().click();
const browserDialog = frame.getByRole('dialog', { name: 'Choose a data file' });
await browserDialog.waitFor();
await shot('04-browser');
// A roster imported in the stage: staged, and uploaded with the stage's save.
await browserDialog.locator('input[type="file"]').setInputFiles(files.friends);
await browserDialog.waitFor({ state: 'detached', timeout: 30000 });
await source.getByText('friends.csv').first().waitFor({ timeout: 30000 });
await shot('05-roster-chosen');
await addPrompt(frame, 'Who do you know from this list?');
assert.equal(
  Object.keys(workingMap()).length,
  3,
  'staged file not uploaded yet',
);
const progress = frame.waitForFunction(
  () =>
    /^Uploading friends\.csv: [\d.]+ of [\d.]+ MB…$/.test(
      document.querySelector('[data-nc="saved"]')?.getAttribute('data-label') ??
        '',
    ),
  null,
  { timeout: 60000, polling: 50 },
);
await frame.getByRole('button', { name: 'Save stage' }).click();
await progress;
await shot('05c-uploading');
await outline()
  .getByRole('button', { name: /^People you know/ })
  .waitFor();
await frame
  .locator('[data-nc="saved"]')
  .filter({ hasText: 'Saved to REDCap' })
  .waitFor();
map = workingMap();
assert.equal(Object.keys(map).length, 4, JSON.stringify(map));
for (const hash of Object.values(map)) assert.ok(stored()[hash], hash);
const saved = JSON.parse(setting('architect-protocol'));
const rosterStage = saved.stages.find((s) => s.type === 'NameGeneratorRoster');
const friendsId = rosterStage.dataSource;
assert.equal(saved.assetManifest[friendsId].name, 'friends.csv');
assert.ok(map[friendsId]);

// Reloaded: every resource comes from REDCap.
await openEditor();
await openResources();
await resourceRow('friends.csv').waitFor();
assert.match(
  await resourceRow('friends.csv').innerText(),
  /Used in: People you know/,
);
await pictureShown('house.png');
assert.match(
  (await resourceRow('house.png').locator('img').getAttribute('src')) ?? '',
  /pages\/resource|page=pages%2Fresource|resource/,
);
await shot('06-reloaded');

// Replaced: the id stays, the file changes.
const houseId = await resourceRow('house.png').getAttribute('data-resource-id');
const oldHouse = map[houseId];
await resourceRow('house.png')
  .getByRole('button', { name: 'Replace house.png' })
  .click();
await frame.locator('[data-nc="resource-input"]').setInputFiles(files.newHouse);
await frame
  .getByText('house.png was replaced with house-2.png and saved to REDCap.')
  .waitFor({ timeout: 60000 });
map = workingMap();
assert.notEqual(map[houseId], oldHouse);
assert.equal(Object.keys(map).length, 4, JSON.stringify(map));

// Removed: only a resource that no stage uses.
assert.equal(
  await resourceRow('friends.csv')
    .getByRole('button', { name: 'Remove friends.csv' })
    .isDisabled(),
  true,
);
await resourceRow('spare.png')
  .getByRole('button', { name: 'Remove spare.png' })
  .click();
await frame.getByRole('button', { name: 'Remove the resource' }).click();
await frame.getByText('spare.png was removed.').waitFor({ timeout: 30000 });
map = workingMap();
assert.equal(Object.keys(map).length, 3, JSON.stringify(map));
await shot('07-replaced-removed');

// Published (development publishes each save): the file carries the files.
await frame
  .locator('[data-nc="saved"]')
  .filter({ hasText: 'Saved to REDCap' })
  .waitFor();
await page.waitForTimeout(1500);
await frame.locator('[data-nc-action="file-menu"]').click();
const downloading = page.waitForEvent('download');
await frame.locator('[data-nc-action="download-netcanvas"]').click();
const download = await downloading;
const netcanvas = join(work, 'published.netcanvas');
await download.saveAs(netcanvas);
const zip = unzipSync(readFileSync(netcanvas));
const published = JSON.parse(strFromU8(zip['protocol.json']));
const entries = Object.entries(published.assetManifest);
assert.equal(entries.length, 3, JSON.stringify(published.assetManifest));
for (const [, entry] of entries)
  assert.ok(zip[`assets/${entry.source}`], `missing assets/${entry.source}`);
const houseEntry = published.assetManifest[houseId];
assert.deepEqual(
  Buffer.from(zip[`assets/${houseEntry.source}`]),
  readFileSync(files.newHouse),
);

// Imported: a .netcanvas file replaces the protocol, with its resources.
const imported = { ...published, name: 'Imported protocol' };
imported.assetManifest = {
  ...published.assetManifest,
  logo: { id: 'logo', name: 'Logo', type: 'image', source: 'logo.png' },
};
const importFile = join(work, 'imported.netcanvas');
writeFileSync(
  importFile,
  zipSync({
    ...zip,
    'protocol.json': new TextEncoder().encode(JSON.stringify(imported)),
    'assets/logo.png': new Uint8Array(png(48, [150, 60, 200])),
  }),
);
await frame.locator('[data-nc="import-input"]').setInputFiles(importFile);
await frame.getByRole('button', { name: 'Replace the protocol' }).click();
await page.waitForTimeout(3000);
frame = await (await page.waitForSelector('#nc-arch-frame')).contentFrame();
await frame
  .locator('[data-nc="saved"]')
  .filter({ hasText: 'Saved to REDCap' })
  .waitFor({ timeout: 60000 });
await openResources();
await pictureShown('Logo');
await pictureShown('house.png');
await shot('08-imported');
map = workingMap();
assert.equal(Object.keys(map).length, 4, JSON.stringify(map));
assert.ok(map.logo && stored()[map.logo]);
assert.equal(
  JSON.parse(setting('architect-protocol')).name,
  'Imported protocol',
);

assert.deepEqual(errors, []);
console.log(JSON.stringify({ pid: project.pid, map }));
await browser.close();
