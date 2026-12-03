// Set the researcher's password through the link in the newest
// "REDCap access granted" / password email; check the sign-in.
//   node e2e/wt-setpw.mjs <state>
import { MAILPIT } from './lib.mjs';
import * as W from './wt-lib.mjs';

const [state] = process.argv.slice(2);
const r = W.researcher(state);
const list = await (await fetch(`${MAILPIT}/messages?limit=20`)).json();
const msg = list.messages.find((m) =>
  m.To.some((t) => t.Address === 'rita.researcher@redcap.test'),
);
const full = await (await fetch(`${MAILPIT}/message/${msg.ID}`)).json();
const link = (full.HTML || full.Text)
  .match(/https?:\/\/[^"'\s<>]+/g)
  .find((u) => /index\.php\?/.test(u))
  .replace(/&amp;/g, '&');
const { browser, page } = await W.launch();
await page.goto(link);
await W.csrfReady(page);
const form = await page.evaluate(() =>
  [...document.querySelectorAll('form')].map((f) => ({
    action: f.getAttribute('action')?.replace(/[?].*/, '?…'),
    inputs: [...f.querySelectorAll('input,button')].map(
      (i) => `${i.tagName}:${i.type}:${i.name}:${i.id}:${i.value?.length}`,
    ),
  })),
);
console.log(JSON.stringify(form));
const pw = page.locator('input[type="password"]');
await pw.nth(0).fill(r.password);
await pw.nth(1).fill(r.password);
const btn = page.locator('form input[type=submit], form button').first();
await Promise.all([page.waitForLoadState('load'), btn.click()]);
await W.sleep(1500);
console.log('after:', (await W.text(page)).slice(0, 300));
await page.context().clearCookies();
await W.signInAs(page, r.username, r.password);
console.log('login:', (await W.text(page)).slice(0, 300));
await browser.close();
