// Walkthrough, researcher: what the protocol editor left in REDCap (Online Designer,
// Project Setup), then surveys: enable surveys, make the first instrument and
// the interview instrument surveys, Save & Return Later on the interview.
//   node e2e/wt-05-surveys.mjs <state> [look|enable|first|interview]
import * as W from './wt-lib.mjs';

const [state, ...parts] = process.argv.slice(2);
const want = (s) => parts.length === 0 || parts.includes(s);
const { pid } = W.readState(state);
const r = W.researcher(state);
const { browser, page, errors } = await W.launch();
await W.signInAs(page, r.username, r.password);

if (want('look')) {
  await page.goto(`${W.BASE}/Design/online_designer.php?pid=${pid}`);
  await page.waitForLoadState('networkidle');
  await W.shot(page, '18-online-designer-after-editor');
  console.log(
    'designer:',
    (await W.text(page, '#table-forms_surveys, #forms_surveys, body')).slice(
      0,
      1200,
    ),
  );
  await page.goto(`${W.BASE}/ProjectSetup/index.php?pid=${pid}`);
  await page.waitForLoadState('networkidle');
  await W.shot(page, '19-project-setup-before-surveys', true);
}

if (want('enable')) {
  await page.goto(`${W.BASE}/ProjectSetup/index.php?pid=${pid}`);
  await W.csrfReady(page);
  await page.click('#setupEnableSurveysBtn');
  await W.sleep(2500);
  await page.reload();
  await page.waitForLoadState('networkidle');
  await W.shot(page, '20-project-setup-surveys-enabled');
}

async function surveySettings(form, setup, name) {
  await page.goto(`${W.BASE}/Design/online_designer.php?pid=${pid}`);
  await page.waitForLoadState('networkidle');
  // The "Enable" button in the instrument's Survey column
  const row = page
    .locator(`tr:has(a[href*="page=${form}"]), tr[id*="${form}"]`)
    .first();
  const btn = row.locator('button:has-text("Enable")').first();
  console.log(form, 'enable button:', await btn.count());
  await Promise.all([page.waitForLoadState('load'), btn.click()]);
  await W.csrfReady(page);
  console.log('url', page.url().replace(/.*redcap_v[^/]+/, ''));
  await setup();
  await W.shot(page, name, true);
  await Promise.all([
    page.waitForLoadState('load'),
    page
      .locator('button:has-text("Save Changes"), input[value="Save Changes"]')
      .first()
      .click(),
  ]);
  await page.waitForLoadState('networkidle');
  console.log(
    'after save:',
    (await W.text(page, '#center, body')).slice(0, 300),
  );
}

if (want('first')) {
  await surveySettings(
    'form_1',
    async () => {
      await page.fill('input[name="title"]', 'Welcome');
      // Auto-continue to the next survey (the interview)
      await page.locator('#end_survey_redirect_next_survey').check();
    },
    '21-first-instrument-survey-settings',
  );
}

if (want('interview')) {
  await surveySettings(
    'network_canvas',
    async () => {
      await page.selectOption('select[name="save_and_return"]', '1');
      await W.sleep(300);
      await page.locator('input[name="save_and_return_code_bypass"]').check();
    },
    '22-interview-survey-settings',
  );
  await page.goto(`${W.BASE}/Design/online_designer.php?pid=${pid}`);
  await page.waitForLoadState('networkidle');
  await W.shot(page, '23-online-designer-surveys');
}
console.log('errors', errors);
await browser.close();
