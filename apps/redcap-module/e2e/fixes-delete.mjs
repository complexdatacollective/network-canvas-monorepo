// Interview and storage fixes: delete a record the way the
// record home page does (its "Delete record" action posts to
// DataEntryController:deleteRecord), or erase all of a project's data the way
// Project Setup > Other Functionality does. Then the module's progress
// entries are checked by the caller.
//
//   node e2e/fixes-delete.mjs <state-dir> record <id> [shot]
//   node e2e/fixes-delete.mjs <state-dir> erase [shot]
//
// The action must be named: any other action, or none, prints this usage and
// exits without changing the project.
import { chromium } from 'playwright';

import { BASE, loadProject, signIn } from './lib.mjs';

const USAGE = `usage:
  node e2e/fixes-delete.mjs <state-dir> record <id> [shot]
  node e2e/fixes-delete.mjs <state-dir> erase [shot]`;

const [state, what, ...rest] = process.argv.slice(2);
if (!state || !['record', 'erase'].includes(what)) {
  console.error(USAGE);
  process.exit(2);
}
const [id, shot] = what === 'record' ? rest : [null, rest[0]];
if (what === 'record' && !id) {
  console.error(USAGE);
  process.exit(2);
}
const project = loadProject(state);
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await signIn(page);
if (what === 'record') {
  await page.goto(
    `${BASE}/DataEntry/record_home.php?pid=${project.pid}&id=${encodeURIComponent(id)}`,
  );
  const res = page.waitForResponse((r) =>
    r.url().includes('DataEntryController:deleteRecord'),
  );
  await page.evaluate((recordId) => window.deleteRecord(recordId, 1), id);
  console.log('delete status', (await res).status());
  await page.waitForLoadState('load');
  if (shot) await page.screenshot({ path: shot });
} else if (what === 'erase') {
  await page.goto(
    `${BASE}/ProjectSetup/other_functionality.php?pid=${project.pid}`,
  );
  const res = await page.evaluate(async (pid) => {
    const body = new URLSearchParams({
      action: 'erase_data',
      redcap_csrf_token: window.redcap_csrf_token,
    });
    const r = await fetch(
      `${window.app_path_webroot}ProjectGeneral/erase_project_data.php?pid=${pid}`,
      { method: 'POST', body },
    );
    return `${r.status} ${(await r.text()).slice(0, 80)}`;
  }, project.pid);
  console.log('erase', res);
  if (shot) {
    await page.reload();
    await page.screenshot({ path: shot });
  }
}
await browser.close();
