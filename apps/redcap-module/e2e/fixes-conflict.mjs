// Interview and storage fixes: the co-produced exit wording,
// and the "saved somewhere else" dialog. One record's interview is opened
// from the data entry form in two windows; the first saves; the second's
// next save is refused and it shows the dialog.
//
//   node e2e/fixes-conflict.mjs <state-dir> <screenshots-dir> <record> <first-shot-number>
import fs from 'node:fs';

import { chromium } from 'playwright';

import { BASE, loadProject, signIn } from './lib.mjs';

const [state, shots, rec, first] = process.argv.slice(2);
const project = loadProject(state);
const ids = JSON.parse(fs.readFileSync(`${state}/ids.json`, 'utf8'));
let n = Number(first);
const shot = (page, what) =>
  page.screenshot({
    path: `${shots}/fixes-${String(n++).padStart(2, '0')}-${what}.png`,
  });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const out = {};
const open = async () => {
  const page = await context.newPage();
  await page.goto(
    `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${rec}&page=interview&event_id=${project.event_id}`,
  );
  await page.click('#nc-launch-btn');
  const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
  await frame
    .getByRole('button', { name: 'Next Step' })
    .waitFor({ timeout: 60000 });
  return { page, frame };
};
const saved = (page, count) =>
  page.waitForFunction(
    (above) => (window.NC_TIMINGS.progressSaves ?? 0) > above,
    count,
    {
      timeout: 15000,
    },
  );
try {
  const loginPage = await context.newPage();
  await signIn(loginPage);
  await loginPage.close();
  const a = await open();
  const b = await open();
  // Co-produced exit wording (window A).
  await a.frame.getByRole('button', { name: 'Settings' }).click();
  await a.frame.getByTestId('exit-button').click();
  const dialog = a.frame
    .getByRole('alertdialog')
    .or(a.frame.getByRole('dialog', { name: /exit/i }))
    .first();
  await dialog.waitFor();
  await a.page.waitForTimeout(600);
  out.coproducedExitDialog = (await dialog.innerText()).replace(/\s+/g, ' ');
  await shot(a.page, 'coproduced-exit-dialog');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  // A saves first.
  await a.frame
    .locator(`[data-field-name="${ids.egoName}"]`)
    .getByRole('textbox')
    .fill('From window A');
  await a.frame.getByRole('button', { name: 'Next Step' }).click();
  await saved(a.page, 0);
  // B has not seen A's save: its save is refused.
  await b.frame
    .locator(`[data-field-name="${ids.egoName}"]`)
    .getByRole('textbox')
    .fill('From window B');
  await b.frame.getByRole('button', { name: 'Next Step' }).click();
  const notice = b.frame.getByTestId('nc-conflict');
  await notice.waitFor({ timeout: 20000 });
  await b.page.waitForTimeout(800);
  out.conflict = (await notice.innerText()).replace(/\s+/g, ' ');
  out.conflictRole = await b.frame
    .getByRole('dialog', { name: 'This interview was saved somewhere else' })
    .count();
  await shot(b.page, 'conflict-dialog');
  await b.frame.getByRole('button', { name: 'Reload the page' }).click();
  await b.page.waitForLoadState('load');
  out.reloaded = true;
} catch (e) {
  out.error = String(e).slice(0, 600);
}
console.log(JSON.stringify(out, null, 1));
await browser.close();
