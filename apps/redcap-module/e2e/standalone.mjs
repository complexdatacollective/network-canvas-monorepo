// Step 1 check: the bundle outside REDCap, with the standalone adapter.
import { chromium } from 'playwright';

import { driveSnaaps } from './drive.mjs';
const [url, shots] = process.argv.slice(2);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const t0 = Date.now();
await page.goto(url);
await page
  .getByRole('button', { name: 'Next Step' })
  .waitFor({ timeout: 60000 });
console.log('first stage visible after', Date.now() - t0, 'ms');
const result = await driveSnaaps(page, page, {
  log: (s) => console.log(' -', s),
  shot: async (n) => page.screenshot({ path: `${shots}/standalone-${n}.png` }),
});
await page.waitForFunction(() => window.NC_STANDALONE?.finished, null, {
  timeout: 15000,
});
const f = await page.evaluate(() => window.NC_STANDALONE.finished);
await page.screenshot({ path: `${shots}/standalone-finished.png` });
console.log(
  JSON.stringify(
    {
      result,
      saves: await page.evaluate(() => window.NC_STANDALONE.saves),
      counts: f.counts,
      warnings: f.warnings,
      finish: f.finish,
      nodes: f.snapshot.network.nodes.length,
      edges: f.snapshot.network.edges.length,
      rows: f.rows.length,
      sampleRow: f.rows.find(
        (r) => r.redcap_repeat_instrument === 'nc_node_person',
      ),
      egoRow: f.rows[0],
      errors,
    },
    null,
    1,
  ),
);
await browser.close();
