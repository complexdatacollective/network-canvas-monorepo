// Extra views of Architect's integrated REDCap toolbar:
//   node e2e/toolbar-extras.mjs <dev state> <screenshots> [silos pid]
// - the warning when the interview's instrument is the project's first one
//   (the module setting is pointed at form_1 for a moment, then restored);
// - Preview, which opens Architect's preview of the whole interview;
// - SILOS (read only: Architect is opened and its status shown, nothing is changed).
import { chromium } from 'playwright';

import * as A from './architect-lib.mjs';
import { loadProject, signIn, sql } from './lib.mjs';

const [state, shots, silos] = process.argv.slice(2);
const project = loadProject(state);
const pid = project.pid;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await signIn(page);

const mid = sql(
  "select external_module_id from redcap_external_modules where directory_prefix = 'network_canvas'",
);
const host = sql(
  `select value from redcap_external_module_settings where project_id = ${pid} and \`key\` = 'interview-instrument'`,
);
sql(
  `update redcap_external_module_settings set value = 'form_1' where external_module_id = ${mid} and project_id = ${pid} and \`key\` = 'interview-instrument'`,
);
try {
  let { frame } = await A.openArchitect(page, pid);
  const d = await A.openStatus(frame);
  await d
    .locator('text=The interview is on the first instrument')
    .waitFor({ timeout: 20000 });
  await sleep(700);
  await page.screenshot({ path: `${shots}/toolbar-30-host-first-warning.png` });
  console.log(
    'host-first warning shown; chip:',
    await frame.locator('[data-nc="redcap-status"]').getAttribute('aria-label'),
  );
} finally {
  sql(
    `update redcap_external_module_settings set value = '${host}' where external_module_id = ${mid} and project_id = ${pid} and \`key\` = 'interview-instrument'`,
  );
}

let { frame } = await A.openArchitect(page, pid);
const [popup] = await Promise.all([
  context.waitForEvent('page', { timeout: 30000 }),
  frame.locator('[data-nc-action="preview"]').click(),
]);
await popup.setViewportSize({ width: 1280, height: 800 });
await popup.waitForLoadState('load');
await sleep(6000);
await popup.screenshot({ path: `${shots}/toolbar-31-preview-window.png` });
console.log(
  'preview window:',
  popup.url().replace(/\?.*/, ''),
  (await popup.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160),
);
await popup.close();

if (silos) {
  ({ frame } = await A.openArchitect(page, Number(silos)));
  const s = await A.archState(frame);
  await page.screenshot({ path: `${shots}/toolbar-40-silos-toolbar.png` });
  const d = await A.openStatus(frame);
  await d
    .locator("text=REDCap's live fields match the protocol.")
    .waitFor({ timeout: 60000 })
    .catch(() => {});
  await sleep(800);
  await page.screenshot({ path: `${shots}/toolbar-41-silos-status.png` });
  console.log(
    'silos',
    JSON.stringify({
      revision: s.revision,
      upToDate: s.status.upToDate,
      published: s.status.published?.version,
      saving: s.saving,
      queued: s.queued,
      details: (await d.innerText()).replace(/\s+/g, ' ').slice(0, 700),
    }),
  );
}
console.log(JSON.stringify({ errors }));
await browser.close();
