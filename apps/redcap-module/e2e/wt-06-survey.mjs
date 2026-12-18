// Walkthrough: the self-administered interview. The researcher copies the
// public survey link; a participant (no REDCap session) opens it, submits the
// first survey, and REDCap continues to the interview survey.
//   node e2e/wt-06-survey.mjs <state> <shot-prefix> [names...]
import * as W from './wt-lib.mjs';

const [state, prefix = 'survey', ...names] = process.argv.slice(2);
const people = names.length ? names : ['Ana', 'Ben'];
const { pid } = W.readState(state);
const r = W.researcher(state);
const { browser, page, errors } = await W.launch();
await W.signInAs(page, r.username, r.password);
await page.goto(`${W.BASE}/Surveys/invite_participants.php?pid=${pid}`);
await page.waitForLoadState('networkidle');
const link = await page
  .locator('input#longurl, input[id*="url"]')
  .first()
  .inputValue();
console.log('public link', link);
W.writeState(state, { publicLink: link });
if (prefix === 'survey') await W.shot(page, '24-public-survey-link');
await page.context().clearCookies();

// The participant
await page.goto(link);
await page.waitForLoadState('networkidle');
await W.shot(page, `${prefix}-1-welcome`);
await Promise.all([
  page.waitForLoadState('load'),
  page.locator('button[name="submit-btn-saverecord"]').click(),
]);
const el = await page.waitForSelector('#nc-frame', { timeout: 60000 });
const frame = await el.contentFrame();
const next = frame.getByRole('button', { name: 'Next Step' });
await next.waitFor({ timeout: 90000 });
const t = async () =>
  (await frame.locator('main').first().innerText()).replace(/\s+/g, ' ').trim();
async function settle(before) {
  let last = '';
  let stable = 0;
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    await W.sleep(150);
    const now = await t().catch(() => '');
    if (now !== before && now === last) stable += 1;
    else stable = 0;
    last = now;
    if (stable >= 4) return now;
  }
  return last;
}
let screen = await settle('');
console.log('1:', screen.slice(0, 200));
// Information stage: the image from the protocol's resources
const img = frame.locator('main img').first();
await img.waitFor({ timeout: 20000 });
const imgInfo = await img.evaluate((i) => ({
  src: i.src.slice(0, 60),
  w: i.naturalWidth,
  h: i.naturalHeight,
  complete: i.complete,
}));
console.log('image:', JSON.stringify(imgInfo));
await W.sleep(800);
await W.ashot(
  page,
  `${prefix === 'survey' ? '08' : '08b'}-interview-information-image`,
);
await next.click();
screen = await settle(screen);
console.log('2:', screen.slice(0, 200));
// Quick add
for (const n of people) {
  const toggle = frame.getByTestId('quick-add-toggle');
  if ((await toggle.getAttribute('aria-pressed')) !== 'true')
    await toggle.click();
  const input = frame.getByTestId('quick-add-input');
  await input.fill(n);
  await input.press('Enter');
  await W.sleep(700);
}
await W.shot(page, `${prefix}-2-name-generator`);
await next.click();
screen = await settle(screen);
console.log('3:', screen.slice(0, 400));
await W.sleep(1000);
await W.ashot(
  page,
  `${prefix === 'survey' ? '09' : '09b'}-interview-roster-loaded`,
);
// Roster: choose the first two people listed
const options = frame.locator(
  'main [role="option"], main [data-testid*="roster"] [role="button"], main li',
);
console.log(
  'roster items:',
  await options.count(),
  (await options.allInnerTexts())
    .slice(0, 8)
    .map((s) => s.replace(/\s+/g, ' ')),
);
for (let i = 0; i < 2 && i < (await options.count()); i++) {
  await options
    .nth(i)
    .click()
    .catch((e) => console.log('click', e.message.slice(0, 100)));
  await W.sleep(500);
}
await W.ashot(
  page,
  `${prefix === 'survey' ? '10' : '10b'}-interview-roster-selected`,
);
await next.click();
screen = await settle(screen);
console.log('4:', screen.slice(0, 200));
// Ego form
const box = frame.locator('main input[type="text"], main textarea').first();
if (await box.count()) {
  await box.fill('Chicago');
  await W.sleep(600);
}
await W.shot(page, `${prefix}-3-ego-form`);
await next.click();
screen = await settle(screen);
console.log('5:', screen.slice(0, 200));
await W.shot(page, `${prefix}-4-finish`);
const finish = frame.getByRole('button', { name: /^Finish/ });
await finish.first().click();
const confirm = frame
  .getByRole('dialog')
  .getByRole('button', { name: /Finish|Confirm|Yes/ });
await W.sleep(800);
if (await confirm.count()) await confirm.first().click();
await page.waitForLoadState('load');
await W.sleep(5000);
await W.shot(page, `${prefix}-5-after-finish`);
console.log(
  'after finish:',
  page.url().slice(0, 80),
  (await W.text(page)).slice(0, 300),
);
console.log('errors', errors);
await browser.close();
