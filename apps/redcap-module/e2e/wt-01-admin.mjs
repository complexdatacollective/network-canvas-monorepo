// Walkthrough, administrator: the module in Control Center, and a researcher
// account (table-based) whose password is set through the emailed link.
//   node e2e/wt-01-admin.mjs <state>
import crypto from 'node:crypto';
import fs from 'node:fs';

import { MAILPIT } from './lib.mjs';
import * as W from './wt-lib.mjs';

const [state] = process.argv.slice(2);
const { browser, page, errors } = await W.launch();
await W.signInAdmin(page);

// Control Center → External Modules → Manage
await page.goto(`${W.BASE}/ExternalModules/manager/control_center.php`);
await page.waitForLoadState('networkidle');
await W.shot(page, '01-admin-control-center-modules');
console.log(
  'CC modules:',
  (await W.text(page, '#external-modules-enabled, body')).slice(0, 1500),
);
// The module's system settings dialog (look only)
const cfg = page
  .locator(
    'tr[data-module="network_canvas"] button.external-modules-configure-button',
  )
  .first();
if (await cfg.count()) {
  await cfg.click();
  await page.waitForSelector('#external-modules-configure-modal', {
    state: 'visible',
  });
  await W.sleep(800);
  await W.shot(page, '02-admin-module-system-settings');
  console.log(
    'system settings:',
    (await W.text(page, '#external-modules-configure-modal')).slice(0, 2500),
  );
  await page.keyboard.press('Escape');
  await W.sleep(500);
} else console.log('no configure button found');

// Create the researcher account
const username = 'nc_researcher';
const before = Date.now();
await page.goto(`${W.BASE}/ControlCenter/create_user.php`);
await W.csrfReady(page);
await page.fill('input[name="username"]', username);
await page.fill('input[name="user_firstname"]', 'Rita');
await page.fill('input[name="user_lastname"]', 'Researcher');
await page.fill('input[name="user_email"]', 'rita.researcher@redcap.test');
await W.shot(page, '03-admin-create-researcher');
await Promise.all([
  page.waitForLoadState('load'),
  page.click('input[name="submit"], button[name="submit"]'),
]);
console.log(
  'create user:',
  (await W.text(page, '#control_center_window, body')).slice(0, 600),
);

// The emailed link
let msg;
for (let i = 0; i < 30 && !msg; i++) {
  const list = await (await fetch(`${MAILPIT}/messages?limit=20`)).json();
  msg = list.messages.find(
    (m) =>
      m.To.some((t) => t.Address === 'rita.researcher@redcap.test') &&
      Date.parse(m.Created) >= before - 5000,
  );
  if (!msg) await W.sleep(1000);
}
if (!msg) throw new Error('no account email');
const full = await (await fetch(`${MAILPIT}/message/${msg.ID}`)).json();
W.writeState(state, { mail: [...(W.readState(state).mail ?? []), msg.ID] });
console.log('email subject:', msg.Subject);
const link = (full.HTML || full.Text)
  .match(/https?:\/\/[^"'\s<>]+/g)
  .find((u) => /resetpass|password|action=/i.test(u));
console.log('link kind:', link?.replace(/[?].*/, '?…'));
const password = `Nc-${crypto.randomBytes(9).toString('base64url')}9a`;
fs.writeFileSync(
  `${state}/researcher.json`,
  JSON.stringify({ username, password }),
  { mode: 0o600 },
);

await page.context().clearCookies();
await page.goto(link.replace(/&amp;/g, '&'));
await page.waitForLoadState('load');
await W.shot(page, '04-researcher-set-password');
const pw = page.locator('input[type="password"]');
console.log(
  'password inputs:',
  await pw.count(),
  (await W.text(page)).slice(0, 400),
);
await pw.nth(0).fill(password);
await pw.nth(1).fill(password);
await Promise.all([
  page.waitForLoadState('load'),
  page
    .locator('button, input[type=submit]')
    .filter({ hasText: /Submit|Set|Save/i })
    .first()
    .click(),
]);
console.log('after set:', (await W.text(page)).slice(0, 500));
console.log('errors', errors);
await browser.close();
