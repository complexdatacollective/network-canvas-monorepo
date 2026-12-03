// Walkthrough, researcher: Create New Project → empty project; then the
// project's External Modules page (request activation of the module).
//   node e2e/wt-02-create.mjs <state>
import * as W from './wt-lib.mjs';

const [state] = process.argv.slice(2);
const r = W.researcher(state);
const { browser, page, errors } = await W.launch();
await W.signInAs(page, r.username, r.password);
await page.goto('http://localhost:8090/redcap/index.php?action=create');
await W.csrfReady(page);
await page.fill('#app_title', 'NC walkthrough (temporary)');
await page.selectOption('#purpose', '0');
const blank = page.locator(
  'input[type=radio][name=project_template_radio][value="0"]',
);
if (await blank.count()) await blank.check();
await W.shot(page, '05-researcher-create-project');
console.log((await W.text(page, '#pagecontent, body')).slice(0, 1200));
await Promise.all([
  page.waitForURL(/pid=\d+/, { timeout: 60000 }),
  page.locator('button:has-text("Create Project")').first().click(),
]);
const pid = Number(new URL(page.url()).searchParams.get('pid'));
W.writeState(state, { pid });
console.log('pid', pid, page.url());
await page.waitForLoadState('networkidle');
await W.shot(page, '06-researcher-project-setup', true);

// Project → External Modules
await page.goto(`${W.BASE}/ExternalModules/manager/project.php?pid=${pid}`);
await page.waitForLoadState('networkidle');
await W.shot(page, '07-researcher-project-external-modules');
console.log('EM page:', (await W.text(page, '#center, body')).slice(0, 1200));
const enable = page.locator(
  '#external-modules-enable-modules-button, button:has-text("Enable a module")',
);
if (await enable.count()) {
  await enable.first().click();
  await W.sleep(1500);
  await W.shot(page, '08-researcher-module-list');
  console.log(
    'module list:',
    (
      await W.text(page, '#external-modules-disabled-modal, .modal.show, body')
    ).slice(0, 1500),
  );
}
console.log('errors', errors);
await browser.close();
