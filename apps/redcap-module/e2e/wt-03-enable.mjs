// Walkthrough: administrator makes the module discoverable; researcher asks
// for it on the project; administrator approves from the To-Do List.
//   node e2e/wt-03-enable.mjs <state> [discoverable|request|approve|configure]
import * as W from './wt-lib.mjs';

const [state, part] = process.argv.slice(2);
const { pid } = W.readState(state);
const r = W.researcher(state);
const { browser, page, errors } = await W.launch();
const dump = async (label, sel = 'body', n = 1500) =>
  console.log(`${label}:`, (await W.text(page, sel)).slice(0, n));

if (part === 'discoverable') {
  await W.signInAdmin(page);
  await page.goto(`${W.BASE}/ExternalModules/manager/control_center.php`);
  await page.waitForLoadState('networkidle');
  await page
    .locator(
      'tr[data-module="network_canvas"] button.external-modules-configure-button',
    )
    .first()
    .click();
  const modal = page.locator('#external-modules-configure-modal');
  await modal.waitFor({ state: 'visible' });
  await W.sleep(800);
  await modal
    .locator(
      'tr:has-text("Make module discoverable by users") input[type=checkbox]',
    )
    .check();
  await W.shot(page, '09-admin-make-discoverable');
  await modal.locator('button:has-text("Save")').click();
  await W.sleep(2500);
}

if (part === 'request') {
  await W.signInAs(page, r.username, r.password);
  await page.goto(`${W.BASE}/ExternalModules/manager/project.php?pid=${pid}`);
  await page.waitForLoadState('networkidle');
  await dump('EM page', '#center, #pagecontent, body', 900);
  await page
    .locator(
      'button:has-text("View available modules"), button:has-text("Enable a module"), #external-modules-enable-modules-button',
    )
    .first()
    .click();
  await W.sleep(2000);
  await W.shot(page, '10-researcher-available-modules');
  await dump('available', '.modal.show, body', 1500);
  const req = page
    .locator(
      'tr[data-module="network_canvas"] button:has-text("Request"), .modal.show button:has-text("Request Activation")',
    )
    .first();
  if (await req.count()) {
    await req.click();
    await W.sleep(2500);
    await W.shot(page, '11-researcher-requested-activation');
    await dump('after request', '.modal.show, body', 800);
  } else console.log('no request button');
}

if (part === 'approve') {
  await W.signInAdmin(page);
  await page.goto(`${W.BASE}/ToDoList/index.php`);
  await page.waitForLoadState('networkidle');
  await W.shot(page, '12-admin-todo-list');
  await dump('todo', '#pagecontent, body', 2500);
  await page.goto(
    `${W.BASE}/ExternalModules/manager/activation-request.php?pid=${pid}&prefix=network_canvas&request_id=${process.argv[4]}`,
  );
  await page.waitForLoadState('networkidle');
  await W.shot(page, '13-admin-activation-request');
  await page
    .locator('.external-module-activation-request button.enable-button')
    .click();
  await W.sleep(1500);
  await W.shot(page, '13b-admin-activation-confirm');
  await dump('confirm', '.ui-dialog:visible, body', 800);
  const ok = page
    .locator('.ui-dialog:visible button:has-text("Enable")')
    .first();
  if (await ok.count()) await ok.click();
  await W.sleep(4000);
  await dump('after enable', '#center, #pagecontent, body', 800);
}

if (part === 'configure') {
  await W.signInAs(page, r.username, r.password);
  await page.goto(`${W.BASE}/ExternalModules/manager/project.php?pid=${pid}`);
  await page.waitForLoadState('networkidle');
  await W.shot(page, '14-researcher-module-enabled');
  await dump('EM page', '#center, #pagecontent, body', 1500);
  await page
    .locator(
      'tr[data-module="network_canvas"] button.external-modules-configure-button',
    )
    .first()
    .click();
  const modal = page.locator('#external-modules-configure-modal');
  await modal.waitFor({ state: 'visible' });
  await W.sleep(1000);
  await W.shot(page, '15-researcher-module-project-settings');
  await dump('settings', '#external-modules-configure-modal', 1500);
}
console.log('errors', errors);
await browser.close();
