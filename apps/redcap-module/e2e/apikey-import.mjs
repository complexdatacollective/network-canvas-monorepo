// API keys: import a .netcanvas with a Mapbox key through the protocol
// editor's "Protocol file > Import a protocol file", and wait for the save
// (and, in development, the publication).
//   node e2e/apikey-import.mjs <state> <screenshots> <file.netcanvas> [shot-number]
import { chromium } from 'playwright';

import * as E from './editor-lib.mjs';
import { loadProject, signIn } from './lib.mjs';

const [state, shots, file, n] = process.argv.slice(2);
const { pid } = loadProject(state);
const browser = await chromium.launch({ headless: true });
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await signIn(page);
let { frame } = await E.openEditor(page, pid);
frame = await E.importProtocol(page, frame, pid, file);
if (n) await page.screenshot({ path: `${shots}/apikey-${n}-imported.png` });
console.log(
  JSON.stringify({
    pid,
    revision: E.revision(pid),
    publish: await E.publishLabel(frame),
    errors,
  }),
);
await browser.close();
