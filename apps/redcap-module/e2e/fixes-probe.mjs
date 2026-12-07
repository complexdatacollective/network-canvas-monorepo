// Probe: which controls of the module's fields can still change a value.
import { chromium } from 'playwright';

import { BASE, loadProject, signIn } from './lib.mjs';
const [state, rec] = process.argv.slice(2);
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await signIn(page);
await page.goto(
  `${BASE}/DataEntry/index.php?pid=${project.pid}&id=${rec}&page=interview&event_id=${project.event_id}`,
);
await page.waitForSelector('#nc-launch-btn');
console.log(
  JSON.stringify(
    await page.evaluate(() =>
      [...document.querySelectorAll('tr[sq_id^="nc_"]')].flatMap((tr) =>
        [...tr.querySelectorAll('input, select, textarea, button, a, img')]
          .filter((e) => e.type !== 'hidden')
          .map((e) => ({
            f: tr.getAttribute('sq_id'),
            tag: e.tagName,
            type: e.type,
            name: e.name || e.className || e.textContent?.trim(),
            disabled: e.disabled,
            ro: e.readOnly,
            pe: getComputedStyle(e).pointerEvents,
            vis: e.offsetParent !== null,
          })),
      ),
    ),
    null,
    0,
  ),
);
// Try the obvious edits.
await page
  .locator('tr[sq_id="nc_started"] button', { hasText: 'Now' })
  .click({ force: true, timeout: 3000 })
  .catch((e) => console.log('now click', String(e).slice(0, 80)));
await page
  .locator('input[name="nc_status___radio"][value="2"]')
  .click({ force: true, timeout: 3000 })
  .catch((e) => console.log('radio click', String(e).slice(0, 80)));
console.log(
  await page.evaluate(() => ({
    started: document.querySelector('input[name="nc_started"]').value,
    status: document.querySelector('input[name="nc_status"]')?.value,
  })),
);
await browser.close();
