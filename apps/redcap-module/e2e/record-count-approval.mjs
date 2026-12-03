// Does REDCap's Draft Mode auto-approval ("no records" options) approve a
// critical change on a production project whose records came from a public
// survey, when its cached record count is stale?
//
//   node e2e/record-count-approval.mjs <state-dir> <label> <screenshots-dir> <shot-prefix> [autoProdChanges=1]
//
// Uses the project that `record-count.mjs <state> <label> public --states ...`
// made (production, one instrument with s1_color = 1 stored). Sets the system
// setting auto_prod_changes for the test and restores it at the end.
// The change removes choice 1 of s1_color, which has data: a critical change.
import fs from 'node:fs';

import { chromium } from 'playwright';

import { API, BASE, signIn, sql, uploadThroughRedcap } from './lib.mjs';

const [state, label, shots, prefix, policy = '1'] = process.argv.slice(2);
const project = JSON.parse(
  fs.readFileSync(`${state}/project-${label}.json`, 'utf8'),
);
const pid = project.pid;
const out = { pid, policy };
const original = sql(
  `select value from redcap_config where field_name = 'auto_prod_changes'`,
);
out.originalSetting = original;

const cacheRow = () =>
  sql(
    `select concat(record_count, ' ', record_list_status) from redcap_record_counts where project_id = ${pid}`,
  ) || 'no row';
const actual = () =>
  Number(
    sql(
      `select count(distinct record) from redcap_data2 where project_id = ${pid} and field_name = 'record_id'`,
    ),
  );

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const shot = (name) =>
  page.screenshot({ path: `${shots}/${prefix}-${name}.png`, fullPage: false });
try {
  sql(
    `update redcap_config set value = ${Number(policy)} where field_name = 'auto_prod_changes'`,
  );
  await signIn(page);
  out.before = { cache: cacheRow(), records: actual() };

  // A signed-in visit to the project home page builds the record list.
  await page.goto(`${BASE}/index.php?pid=${pid}`);
  await page.waitForLoadState('load');
  out.afterHomeVisit = { cache: cacheRow(), records: actual() };

  // The dictionary with choice 1 of s1_color removed.
  const meta = JSON.parse(
    await (
      await fetch(API, {
        method: 'POST',
        body: new URLSearchParams({
          token: project.token,
          content: 'metadata',
          format: 'json',
        }),
      })
    ).text(),
  );
  const cols = Object.keys(meta[0]);
  const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = [
    'Variable / Field Name',
    'Form Name',
    'Section Header',
    'Field Type',
    'Field Label',
    'Choices, Calculations, OR Slider Labels',
    'Field Note',
    'Text Validation Type OR Show Slider Number',
    'Text Validation Min',
    'Text Validation Max',
    'Identifier?',
    'Branching Logic (Show field only if...)',
    'Required Field?',
    'Custom Alignment',
    'Question Number (surveys only)',
    'Matrix Group Name',
    'Matrix Ranking?',
    'Field Annotation',
  ];
  const rows = meta.map((m) =>
    cols.map((c) =>
      m.field_name === 's1_color' && c === 'select_choices_or_calculations'
        ? '2, Blue'
        : m[c],
    ),
  );
  const csv = `${[header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')}\n`;
  const csvPath = `${state}/approval-${label}.csv`;
  fs.writeFileSync(csvPath, csv);

  // Enter Draft Mode (REDCap's own button), upload, review.
  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  const enter = page.getByRole('button', { name: 'Enter Draft Mode' });
  if (await enter.count())
    await Promise.all([page.waitForNavigation(), enter.click()]);
  out.upload = await uploadThroughRedcap(page, pid, csvPath);

  await page.goto(`${BASE}/Design/project_modifications.php?pid=${pid}`);
  const mods = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  out.modifications = {
    recordsInProject: mods.match(/Records in project:\s*\d+/)?.[0] ?? null,
    autoApprove:
      mods.match(
        /Will these changes be automatically approved\?\s*\S+[^.]*\.?/,
      )?.[0] ?? null,
    dataMightBeLost: /Data MIGHT be lost/.test(mods),
  };
  out.cacheAtReview = cacheRow();
  await shot('1-project-modifications');

  await page.goto(`${BASE}/Design/online_designer.php?pid=${pid}`);
  await page.locator('input[value="Submit Changes for Review"]').click();
  const confirm = page.locator('#confirm-review');
  await confirm.waitFor({ state: 'visible' });
  await Promise.all([
    page.waitForNavigation({ timeout: 60000 }),
    page
      .locator('.ui-dialog')
      .filter({ has: confirm })
      .getByRole('button', { name: 'Submit', exact: true })
      .click(),
  ]);
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  out.afterSubmit = {
    madeAutomatically:
      /changes you just submitted were made AUTOMATICALLY/i.test(text),
    awaitingReview: /Awaiting review of project changes/i.test(text),
  };
  await shot('2-after-submit');
  out.choicesNow = sql(
    `select element_enum from redcap_metadata where project_id = ${pid} and field_name = 's1_color'`,
  );
  out.storedValues = sql(
    `select group_concat(value) from redcap_data2 where project_id = ${pid} and field_name = 's1_color'`,
  );
} finally {
  sql(
    `update redcap_config set value = ${Number(original)} where field_name = 'auto_prod_changes'`,
  );
  out.settingRestored = sql(
    `select value from redcap_config where field_name = 'auto_prod_changes'`,
  );
  await browser.close();
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(
  `${state}/approval-${label}.json`,
  JSON.stringify(out, null, 1),
);
