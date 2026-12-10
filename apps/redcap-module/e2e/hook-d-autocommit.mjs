// Spike (hook D): one reset transition, to compare with and without
// SET AUTOCOMMIT=1 before the hook in Design/draft_mode_reset.php.
//   node e2e/hook-d-autocommit.mjs <state>
import { chromium } from 'playwright';

import { BASE, ROOT, loadProject, signIn, sql } from './lib.mjs';

const pid = loadProject(process.argv[2]).pid;
sql(
  `update redcap_projects set status = 1, draft_mode = 0 where project_id = ${pid}`,
);
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext()).newPage();
await signIn(page);
await page.goto(`${ROOT}index.php?action=myprojects`);
const post = (endpoint) =>
  page.evaluate(
    async (url) =>
      (
        await fetch(url, {
          method: 'POST',
          body: new URLSearchParams({
            redcap_csrf_token: window.redcap_csrf_token,
          }),
          redirect: 'manual',
        })
      ).status,
    `${BASE}/${endpoint}?pid=${pid}`,
  );
await post('Design/draft_mode_enter.php');
await post('Design/draft_mode_review.php');
const mark = sql(
  `select ifnull(max(log_id),0) from redcap_external_modules_log where project_id = ${pid}`,
);
await post('Design/draft_mode_reset.php');
console.log(
  JSON.stringify({
    project: sql(
      `select concat(status,'/',draft_mode) from redcap_projects where project_id = ${pid}`,
    ),
    hookLogRowsAfterReset: sql(
      `select count(*) from redcap_external_modules_log where project_id = ${pid} and log_id > ${mark}`,
    ),
    storedEvent: sql(
      `select s.value from redcap_external_module_settings s join redcap_external_modules m on m.external_module_id = s.external_module_id where m.directory_prefix = 'network_canvas' and s.project_id = ${pid} and s.\`key\` = 'architect-draft-event'`,
    ).slice(0, 60),
  }),
);
sql(
  `update redcap_projects set status = 0, draft_mode = 0 where project_id = ${pid}`,
);
await browser.close();
