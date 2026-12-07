// Walkthrough: a co-produced interview. The researcher adds a record, saves
// the first instrument, opens the interview instrument and presses Start.
//   node e2e/wt-07-coproduced.mjs <state> <record> <shot-prefix> [as=researcher|admin]
import { runInterview } from './wt-interview.mjs';
import * as W from './wt-lib.mjs';

const [state, rec = '2', prefix = '25-coproduced', as = 'researcher'] =
  process.argv.slice(2);
const { pid } = W.readState(state);
const r = W.researcher(state);
const { browser, page, errors } = await W.launch();
if (as === 'admin') await W.signInAdmin(page);
else await W.signInAs(page, r.username, r.password);
// Add / Edit Records → Add new record (the first instrument opens)
await page.goto(
  `${W.BASE}/DataEntry/record_home.php?pid=${pid}&id=${rec}&auto=1`,
);
await page.waitForLoadState('networkidle');
await page.goto(
  `${W.BASE}/DataEntry/index.php?pid=${pid}&id=${rec}&page=form_1&auto=1`,
);
await W.csrfReady(page);
await Promise.all([
  page.waitForLoadState('load'),
  page.locator('#__SUBMITBUTTONS__-div #submit-btn-saverecord').click(),
]);
await page.waitForLoadState('networkidle');
// The interview instrument
await page.goto(
  `${W.BASE}/DataEntry/index.php?pid=${pid}&id=${rec}&page=network_canvas`,
);
await page.waitForLoadState('networkidle');
await W.shot(page, `${prefix}-1-form-start-button`);
console.log(
  'form:',
  (await W.text(page, '#questiontable, #form, body')).slice(0, 400),
);
await page.click('#nc-launch-btn');
const frame = await (await page.waitForSelector('#nc-frame')).contentFrame();
const out = await runInterview(page, frame, {
  people: ['Cara', 'Dev'],
  shot: async (n) => {
    if (n === 'roster-added') await W.shot(page, `${prefix}-2-roster-added`);
  },
});
console.log('interview:', JSON.stringify(out));
await W.sleep(1500);
const back = frame.getByRole('button', { name: /Return to the REDCap record/ });
if (await back.count()) {
  await W.shot(page, `${prefix}-3-completed`);
  await Promise.all([page.waitForLoadState('load'), back.click()]);
}
await page.waitForLoadState('networkidle');
await page.goto(`${W.BASE}/DataEntry/record_home.php?pid=${pid}&id=${rec}`);
await page.waitForLoadState('networkidle');
await W.shot(page, `${prefix}-4-record-home`);
console.log('errors', errors);
await browser.close();
